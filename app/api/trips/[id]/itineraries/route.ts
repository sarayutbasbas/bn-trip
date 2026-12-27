import { NextResponse } from "next/server";
import { z } from "zod";
import { expensePayerSchema } from "@/src/lib/expense-payer-validation";
import { getSession } from "@/src/lib/auth";
import { query,syncCreateId } from "@/src/lib/db";
import { getDemoItineraries,isDemoTrip } from "@/src/lib/demo-data";
import { getTripRole,tripCardIdsAreMembers,tripExpenseGuestIdsBelongToTrip,tripMemberIdsAreMembers } from "@/src/lib/trip-access";
import { logTripActivity } from "@/src/lib/activity";
import { clearFirstItineraryTransport } from "@/src/lib/itinerary-order";
import { ensureLatestDatabaseSchema } from "@/src/lib/database-migrations";
import { linkedExpenseIds } from "@/src/lib/linked-expense";
import { accommodationExpenseItemsSql } from "@/src/lib/accommodation-expense-sql";

const costItem=z.object({
  paidBy:z.union([expensePayerSchema,z.array(expensePayerSchema).min(1).max(50)]).optional(),
  id:z.string().optional(),key:z.string().trim().min(1).max(100),value:z.number().min(0),category:z.string().max(60).optional(),currency:z.string().length(3).optional(),foreignAmount:z.number().min(0).optional(),exchangeRate:z.number().positive().optional(),rateDate:z.string().optional(),paymentMethod:z.string().max(260).optional(),creditCardId:z.string().uuid().optional(),paymentOwnerName:z.string().max(120).optional(),splitMemberIds:z.array(z.string().uuid()).max(20).optional(),splitGuestIds:z.array(z.string().uuid()).max(30).optional(),splitCount:z.number().int().min(1).max(100).optional(),
});
const schema=z.object({dayNumber:z.number().int().min(1),timeSlot:z.enum(["morning","afternoon","evening"]).optional(),startTime:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),placeName:z.string().min(1),address:z.string().optional(),imageUrl:z.string().max(2000).nullable().optional(),transportMode:z.string().optional(),transportNote:z.string().optional(),costItems:z.array(costItem).max(30).optional()});

export async function GET(_:Request,{params}:{params:Promise<{id:string}>}){
  const session=await getSession();if(!session)return NextResponse.json({error:"Unauthorized"},{status:401});const {id}=await params;
  if(session.isDemo)return isDemoTrip(id)?NextResponse.json(getDemoItineraries(id)):NextResponse.json({error:"Not found"},{status:404});
  await ensureLatestDatabaseSchema();
  if(!await getTripRole(id,session.userId))return NextResponse.json({error:"Not found"},{status:404});
  const result=await query(`SELECT i.*,${accommodationExpenseItemsSql("i")},
      COALESCE((SELECT jsonb_agg(jsonb_build_object('id',document.id,'title',document.title,'original_filename',document.original_filename,'mime_type',document.mime_type,'file_size',document.file_size,'itinerary_id',document.itinerary_id) ORDER BY document.created_at,document.id) FROM trip_documents document WHERE document.itinerary_id=i.id),'[]'::jsonb) AS documents,
      COALESCE(accommodation.booking_platform,'') AS accommodation_booking_platform,
      COALESCE(accommodation.image_url,address_accommodation.image_url) AS accommodation_image_url,
      COALESCE(accommodation.image_url,address_accommodation.image_url,address_itinerary.image_url) AS location_image_url
    FROM itineraries i
    LEFT JOIN trip_accommodations accommodation ON accommodation.id=i.accommodation_id
    LEFT JOIN LATERAL (
      SELECT candidate.image_url FROM itineraries candidate
      WHERE candidate.id<>i.id AND candidate.trip_id=i.trip_id AND candidate.image_url IS NOT NULL
        AND BTRIM(COALESCE(candidate.address,''))<>''
        AND regexp_replace(lower(BTRIM(candidate.address)),'[[:space:]]+',' ','g')=
            regexp_replace(lower(BTRIM(COALESCE(i.address,''))),'[[:space:]]+',' ','g')
      ORDER BY candidate.image_added_at ASC NULLS LAST,candidate.id LIMIT 1
    ) address_itinerary ON true
    LEFT JOIN LATERAL (
      SELECT candidate.image_url
      FROM trip_accommodations candidate
      WHERE i.accommodation_id IS NULL
        AND candidate.trip_id=i.trip_id
        AND candidate.image_url IS NOT NULL
        AND BTRIM(candidate.location)<>''
        AND regexp_replace(lower(BTRIM(candidate.location)),'[[:space:]]+',' ','g')=
            regexp_replace(lower(BTRIM(COALESCE(i.address,''))),'[[:space:]]+',' ','g')
      ORDER BY candidate.updated_at DESC,candidate.id
      LIMIT 1
    ) address_accommodation ON true
    WHERE i.trip_id=$1 AND i.place_name IS NOT NULL
    ORDER BY i.day_number,i.start_time NULLS LAST,i.sort_order`,[id]);const linked_cost_item_ids=await linkedExpenseIds(id);return NextResponse.json(result.rows.map(row=>({...row,linked_cost_item_ids})));
}

export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
  const session=await getSession();if(!session)return NextResponse.json({error:"Unauthorized"},{status:401});if(session.isDemo)return NextResponse.json({error:"Demo mode is read-only",loginRequired:true},{status:403});
  try{
    await ensureLatestDatabaseSchema();
    const {id}=await params;if(!await getTripRole(id,session.userId))return NextResponse.json({error:"Not found"},{status:404});const x=schema.parse(await request.json());
    if(!await tripCardIdsAreMembers(id,(x.costItems||[]).flatMap(item=>item.creditCardId?[item.creditCardId]:[])))return NextResponse.json({error:"บัตรนี้ไม่ได้เป็นของสมาชิกในทริป"},{status:400});
    if(!await tripMemberIdsAreMembers(id,(x.costItems||[]).flatMap(item=>item.splitMemberIds||[])))return NextResponse.json({error:"ผู้หารค่าใช้จ่ายต้องเป็นสมาชิกในทริป"},{status:400});
    if(!await tripMemberIdsAreMembers(id,(x.costItems||[]).flatMap(item=>(Array.isArray(item.paidBy)?item.paidBy:item.paidBy?[item.paidBy]:[]).filter(payer=>payer.type==="member").map(payer=>payer.id))) || !await tripExpenseGuestIdsBelongToTrip(id,(x.costItems||[]).flatMap(item=>(Array.isArray(item.paidBy)?item.paidBy:item.paidBy?[item.paidBy]:[]).filter(payer=>payer.type==="guest").map(payer=>payer.id))))return NextResponse.json({error:"ผู้จ่ายต้องเป็นสมาชิกหรือคนนอกที่เพิ่มไว้ในทริปนี้"},{status:400});
    if(!await tripExpenseGuestIdsBelongToTrip(id,(x.costItems||[]).flatMap(item=>item.splitGuestIds||[])))return NextResponse.json({error:"คนนอกที่เลือกไม่ได้อยู่ในทริปนี้"},{status:400});
    const duplicate=await query("SELECT 1 FROM itineraries WHERE trip_id=$1 AND day_number=$2 AND start_time=$3::time LIMIT 1",[id,x.dayNumber,x.startTime]);if(duplicate.rowCount)return NextResponse.json({error:"วันและเวลานี้มีแผนอยู่แล้ว กรุณาเลือกเวลาอื่น"},{status:409});
    const hour=Number(x.startTime.slice(0,2));const timeSlot=x.timeSlot??(hour<12?"morning":hour<17?"afternoon":"evening");
    const result=await query("INSERT INTO itineraries (id,trip_id,day_number,time_slot,start_time,place_name,address,image_url,image_added_at,transport_mode,transport_note,cost_items,sort_order) SELECT COALESCE($11::uuid,gen_random_uuid()),$1,$2,$3,$4,$5,$6,$7,CASE WHEN $7::text IS NOT NULL THEN now() ELSE NULL END,$8,$9,$10::jsonb,COALESCE((SELECT max(sort_order)+1 FROM itineraries WHERE trip_id=$1 AND day_number=$2),0) FROM trips WHERE id=$1 AND $2 BETWEEN 1 AND total_days RETURNING *",[id,x.dayNumber,timeSlot,x.startTime,x.placeName,x.address||null,x.imageUrl||null,x.transportMode||null,x.transportNote||null,JSON.stringify(x.costItems||[]),syncCreateId()]);
    if(!result.rows[0])return NextResponse.json({error:"Trip not found or day is outside the trip"},{status:404});await clearFirstItineraryTransport(id,[x.dayNumber]);const saved=await query(`SELECT i.*,${accommodationExpenseItemsSql("i")},
      COALESCE((SELECT jsonb_agg(jsonb_build_object('id',document.id,'title',document.title,'original_filename',document.original_filename,'mime_type',document.mime_type,'file_size',document.file_size,'itinerary_id',document.itinerary_id) ORDER BY document.created_at,document.id) FROM trip_documents document WHERE document.itinerary_id=i.id),'[]'::jsonb) AS documents,
      COALESCE(accommodation.booking_platform,'') AS accommodation_booking_platform,
      COALESCE(accommodation.image_url,address_accommodation.image_url) AS accommodation_image_url,
      COALESCE(accommodation.image_url,address_accommodation.image_url,address_itinerary.image_url) AS location_image_url
      FROM itineraries i
      LEFT JOIN trip_accommodations accommodation ON accommodation.id=i.accommodation_id
      LEFT JOIN LATERAL (
        SELECT candidate.image_url FROM itineraries candidate
        WHERE candidate.id<>i.id AND candidate.trip_id=i.trip_id AND candidate.image_url IS NOT NULL
          AND BTRIM(COALESCE(candidate.address,''))<>''
          AND regexp_replace(lower(BTRIM(candidate.address)),'[[:space:]]+',' ','g')=
              regexp_replace(lower(BTRIM(COALESCE(i.address,''))),'[[:space:]]+',' ','g')
        ORDER BY candidate.image_added_at ASC NULLS LAST,candidate.id LIMIT 1
      ) address_itinerary ON true
      LEFT JOIN LATERAL (
        SELECT candidate.image_url FROM trip_accommodations candidate
        WHERE i.accommodation_id IS NULL AND candidate.trip_id=i.trip_id AND candidate.image_url IS NOT NULL
          AND BTRIM(candidate.location)<>''
          AND regexp_replace(lower(BTRIM(candidate.location)),'[[:space:]]+',' ','g')=
              regexp_replace(lower(BTRIM(COALESCE(i.address,''))),'[[:space:]]+',' ','g')
        ORDER BY candidate.updated_at DESC,candidate.id LIMIT 1
      ) address_accommodation ON true
      WHERE i.id=$1`,[result.rows[0].id]);await logTripActivity({tripId:id,actorUserId:session.userId,entityType:"itinerary",entityId:result.rows[0].id,action:"create",summary:`เพิ่มแผน “${x.placeName}”`,after:saved.rows[0]});return NextResponse.json(saved.rows[0],{status:201});
  }catch{return NextResponse.json({error:"Invalid itinerary data"},{status:400});}
}
