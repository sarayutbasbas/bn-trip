import {syncCreateId} from "@/src/lib/db";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { getSession } from "@/src/lib/auth";
import { ensureLatestDatabaseSchema } from "@/src/lib/database-migrations";
import { query, transaction } from "@/src/lib/db";
import { getTripRole, tripCardIdsAreMembers, tripMemberIdsAreMembers, tripExpenseGuestIdsBelongToTrip } from "@/src/lib/trip-access";
import { logTripActivity } from "@/src/lib/activity";
import { syncAccommodationLinkedRecords } from "@/src/lib/accommodation-linked-records";
import { accommodationSchema } from "@/src/lib/accommodation-validation";

const selectAccommodations = `SELECT accommodation.*,
  (accommodation.check_out_day-accommodation.check_in_day)::int AS nights,
  accommodation.payment_date::text AS payment_date,
  CASE WHEN accommodation.payment_date IS NULL THEN accommodation.payment_status WHEN accommodation.payment_date <= (now() AT TIME ZONE 'Asia/Bangkok')::date THEN 'paid' ELSE 'pending' END AS payment_status,
  (favorite.favorited_at IS NOT NULL) AS is_favorite,
  favorite.favorited_at
  FROM trip_accommodations accommodation
  LEFT JOIN user_favorite_accommodations favorite
    ON favorite.accommodation_id=accommodation.id AND favorite.user_id=$2`;

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (session.isDemo) return NextResponse.json([]);
  await ensureLatestDatabaseSchema();
  if (!await getTripRole(id, session.userId)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const result = await query(`${selectAccommodations} WHERE accommodation.trip_id=$1 ORDER BY accommodation.check_in_day,accommodation.check_in_time,accommodation.created_at`, [id, session.userId]);
  return NextResponse.json(result.rows);
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.isDemo) return NextResponse.json({ error: "Demo mode is read-only", loginRequired: true }, { status: 403 });
  try {
    const { id } = await params;
    await ensureLatestDatabaseSchema();
    if (!await getTripRole(id, session.userId)) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const input = accommodationSchema.parse(await request.json());
    const breakfastDays = [...new Set(input.breakfastDays ?? (input.includesBreakfast ? Array.from({length: Math.max(0, input.checkOutDay-input.checkInDay)}, (_, index) => input.checkInDay+index+1) : []))].sort((a,b)=>a-b);
    input.includesBreakfast = breakfastDays.length > 0;
    if (!await tripExpenseGuestIdsBelongToTrip(id, input.splitGuestIds)) return NextResponse.json({ error: "คนนอกทริปไม่ถูกต้อง" }, { status: 400 });
    const payers = input.paidBy ? (Array.isArray(input.paidBy) ? input.paidBy : [input.paidBy]) : [];
    if (!await tripMemberIdsAreMembers(id, payers.filter(payer => payer.type === "member").map(payer => payer.id)) || !await tripExpenseGuestIdsBelongToTrip(id, payers.filter(payer => payer.type === "guest").map(payer => payer.id))) return NextResponse.json({ error: "ผู้จ่ายต้องอยู่ในทริปนี้" }, { status: 400 });
    if (!input.splitMemberIds.length && !input.splitGuestIds.length) return NextResponse.json({ error: "กรุณาเลือกผู้หารค่าใช้จ่ายอย่างน้อย 1 คน" }, { status: 400 });
    if (input.checkOutDay <= input.checkInDay) return NextResponse.json({ error: "วันเช็กเอาต์ต้องอยู่หลังวันเช็กอิน" }, { status: 400 });
    if (!await tripCardIdsAreMembers(id, input.creditCardId ? [input.creditCardId] : [])) return NextResponse.json({ error: "บัตรนี้ไม่ได้เป็นของสมาชิกในทริป" }, { status: 400 });
    if (!await tripMemberIdsAreMembers(id, input.splitMemberIds)) return NextResponse.json({ error: "ผู้หารค่าใช้จ่ายต้องเป็นสมาชิกในทริป" }, { status: 400 });
    const saved = await transaction(async (client) => {
      if(input.sourceAccommodationId) {
        const source=await client.query('SELECT id FROM trip_accommodations WHERE id=$1 AND trip_id=$2',[input.sourceAccommodationId,id]);
        if(!source.rows.length) throw new Error('invalid_source_accommodation');
      }
      const trip = await client.query<{ total_days: number }>("SELECT total_days FROM trips WHERE id=$1", [id]);
      if (trip.rows[0]?.total_days <= 1) throw new Error("one_day_trip");
      if (!trip.rows[0] || input.checkOutDay > trip.rows[0].total_days + 1) throw new Error("day_outside_trip");
      const result = await client.query<{
        id: string; cost_item_id: string;
      }>(`INSERT INTO trip_accommodations
        (id,trip_id,name,location,description,night_descriptions,night_bedtimes,check_in_day,check_out_day,check_in_time,check_out_time,
         foreign_amount,currency,exchange_rate,rate_date,payment_method,credit_card_id,
         payment_owner_name,split_member_ids,booking_platform,includes_breakfast,image_url,created_by,booking_url,paid_by,split_guest_ids)
        VALUES (COALESCE($26::uuid,gen_random_uuid()),$1,$2,$3,$4,$5::jsonb,$6::jsonb,$7,$8,$9::time,$10::time,$11,$12,$13,$14,$15,$16,$17,$18::uuid[],$19,$20,$21,$22,$23,$24::jsonb,$25::uuid[])
        RETURNING *`, [id,input.name,input.location,input.description,JSON.stringify(input.nightDescriptions),JSON.stringify(input.nightBedtimes),input.checkInDay,input.checkOutDay,input.checkInTime,input.checkOutTime,input.foreignAmount,input.currency.toUpperCase(),input.exchangeRate,input.rateDate,input.paymentMethod,input.creditCardId||null,input.paymentOwnerName||null,input.splitMemberIds,input.bookingPlatform,input.includesBreakfast,input.imageUrl,session.userId,input.bookingUrl,JSON.stringify(input.paidBy || null),input.splitGuestIds,syncCreateId()]);
      const accommodation = result.rows[0];
      await client.query(`UPDATE trip_accommodations SET payment_date=COALESCE($6::date,payment_date),payment_status=COALESCE($5,payment_status),breakfast_days=$3::int[],hotel_id=COALESCE((SELECT hotel_id FROM trip_accommodations WHERE id=$4 AND trip_id=$2),hotel_id) WHERE id=$1 AND trip_id=$2`,[accommodation.id,id,breakfastDays,input.sourceAccommodationId||null,input.paymentStatus||null,input.paymentDate||null]);
      await syncAccommodationLinkedRecords(client, {
        id: accommodation.id, tripId: id, ...input,
        currency: input.currency.toUpperCase(), costItemId: accommodation.cost_item_id,
      });
      return accommodation;
    });
    const result = await query(`${selectAccommodations} WHERE accommodation.id=$1`, [saved.id, session.userId]);
    await logTripActivity({ tripId: id, actorUserId: session.userId, entityType: "accommodation", entityId: saved.id, action: "create", summary: `เพิ่มที่พัก “${input.name}”`, after: result.rows[0] });
    return NextResponse.json(result.rows[0], { status: 201 });
  } catch (error) {
    console.error("create accommodation failed", error);
    const message = error instanceof ZodError ? `ข้อมูล ${error.issues[0]?.path.join(".") || "ที่พัก"} ไม่ถูกต้อง` : error instanceof Error && error.message === "one_day_trip" ? "ทริปวันเดียวไม่ต้องเพิ่มที่พัก" : error instanceof Error && error.message === "day_outside_trip" ? "ช่วงวันที่พักอยู่นอกทริป" : "บันทึกที่พักไม่สำเร็จ กรุณาลองอีกครั้ง";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
