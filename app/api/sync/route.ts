import { Rejected, replayResource } from "./resources";
import { POST as addCheck } from "@/app/api/trips/[id]/checklist/route";
import {
  PATCH as editCheck,
  DELETE as removeCheck,
} from "@/app/api/trips/[id]/checklist/[itemId]/route";
import { POST as addDocument } from "@/app/api/trips/[id]/documents/route";
import {
  PATCH as editDocument,
  DELETE as removeDocument,
} from "@/app/api/trips/[id]/documents/[documentId]/route";
import { POST as addImage } from "@/app/api/uploads/route";
import { z } from "zod";
import { getSession } from "@/src/lib/auth";
import { query, withSyncTransaction } from "@/src/lib/db";
import { ensureLatestDatabaseSchema } from "@/src/lib/database-migrations";
import { POST as addTrip } from "@/app/api/trips/route";
import {
  PATCH as editTrip,
  DELETE as removeTrip,
} from "@/app/api/trips/[id]/route";
import { POST as addPlace } from "@/app/api/trips/[id]/itineraries/route";
import {
  PATCH as editPlace,
  DELETE as removePlace,
} from "@/app/api/itineraries/[id]/route";
import { getTripRole } from "@/src/lib/trip-access";

const uuid = z.string().uuid();
const operation = z.object({
  user: uuid,
  op: uuid,
  entity: z.enum(["trip", "place", "check", "document", "image", "resource"]),
  id: uuid,
  trip: uuid,
  method: z.enum(["POST", "PATCH", "DELETE"]),
  body: z.record(z.string(), z.unknown()),
  revision: z.string().datetime().nullable(),
  previous: uuid.optional(),
});
export async function POST(request: Request) {
  const session = await getSession();
  if (!session)
    return Response.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  const form = request.headers
    .get("content-type")
    ?.includes("multipart/form-data")
    ? await request.formData()
    : null;
  const parsed = operation.safeParse(
    form
      ? await new Response(String(form.get("operation")))
          .json()
          .catch(() => null)
      : await request.json().catch(() => null),
  );
  if (!parsed.success)
    return Response.json({ error: "ข้อมูลซิงก์ไม่ถูกต้อง" }, { status: 400 });
  const { user, op, entity, id, trip, method, body, revision, previous } =
    parsed.data;
  if (session.isDemo || session.userId !== user)
    return Response.json({ error: "บัญชีไม่ตรงกับรายการที่บันทึกไว้" }, { status: 403 });
  if (
    entity === "check" &&
    "masterItemIds" in body &&
    (method !== "POST" ||
      !Array.isArray(body.masterItemIds) ||
      body.masterItemIds.length !== 1)
  )
    return Response.json(
      { error: "ซิงก์รายการ Master ทีละรายการ" },
      { status: 400 },
    );
  const isTrip = entity === "trip";
  if (isTrip && trip !== id)
    return Response.json({ error: "Invalid trip" }, { status: 400 });
  await ensureLatestDatabaseSchema();
  try {
    return await withSyncTransaction(
      method === "POST" || entity === "resource" ? id : undefined,
      async () => {
        await query("SELECT pg_advisory_xact_lock(hashtext($1))", [op]);
        const receipt = await query(
          "SELECT revision,media_url FROM offline_receipts WHERE user_id=$1 AND operation_id=$2",
          [user, op],
        );
        if (receipt.rows.length) return Response.json(receipt.rows[0]);
        if (entity === "resource")
          return replayResource(request.url, parsed.data);
        if (entity === "image") {
          if (!form || method !== "POST" || op !== id)
            throw new Rejected(
              Response.json({ error: "Invalid image" }, { status: 400 }),
            );
          const uploaded = await addImage(
            new Request(request.url, { method, body: form }),
          );
          if (!uploaded.ok) throw new Rejected(uploaded);
          const { url } = await uploaded.json();
          await query(
            "INSERT INTO offline_receipts(user_id,operation_id,entity_id,media_url) VALUES ($1,$2,$3,$4)",
            [user, op, id, url],
          );
          return Response.json({ media_url: url });
        }
        if (!(isTrip && method === "POST") && !(await getTripRole(trip, user)))
          throw new Rejected(
            Response.json({ error: "ไม่พบข้อมูลหรือไม่มีสิทธิ์" }, { status: 403 }),
          );
        const table = isTrip
          ? "trips"
          : entity === "check"
            ? "trip_checklist_items"
            : entity === "document"
              ? "trip_documents"
              : "itineraries";
        if (method !== "POST") {
          const current = await query(
            `SELECT updated_at, ${isTrip ? "name" : entity === "place" ? "place_name" : "title"} AS title, ${entity === "place" ? "cost_items" : isTrip ? "budget_thb" : entity === "document" ? "original_filename" : "completed_at"} AS summary FROM ${table} WHERE id=$1${isTrip ? "" : " AND trip_id=$2"} FOR UPDATE`,
            isTrip ? [id] : [id, trip],
          );
          const expected = previous
            ? (
                await query(
                  "SELECT revision FROM offline_receipts WHERE user_id=$1 AND operation_id=$2 AND entity_id=$3",
                  [user, previous, id],
                )
              ).rows[0]?.revision
            : revision;
          if (
            !expected ||
            !current.rows[0] ||
            new Date(expected).getTime() !==
              current.rows[0].updated_at.getTime()
          )
            throw new Rejected(
              Response.json(
                {
                  error: "ข้อมูลเปลี่ยนบนเซิร์ฟเวอร์แล้ว กรุณาตรวจสอบก่อนซิงก์",
                  conflict: current.rows[0] || null,
                },
                { status: 409 },
              ),
            );
        }
        const req = new Request(request.url, {
          method,
          body: JSON.stringify(body),
          headers: { "content-type": "application/json" },
        });
        const context = {
          params: Promise.resolve({ id: method === "POST" ? trip : id }),
        };
        const checkContext = {
          params: Promise.resolve({ id: trip, itemId: id }),
        };
        const docContext = {
          params: Promise.resolve({ id: trip, documentId: id }),
        };
        const result =
          entity === "document"
            ? method === "DELETE"
              ? await removeDocument(req, docContext)
              : await (method === "POST" ? addDocument : editDocument)(
                  form ? new Request(request.url, { method, body: form }) : req,
                  docContext,
                )
            : entity === "check"
              ? method === "POST"
                ? await addCheck(req, checkContext)
                : await (method === "PATCH" ? editCheck : removeCheck)(
                    req,
                    checkContext,
                  )
              : method === "POST"
                ? isTrip
                  ? await addTrip(req)
                  : await addPlace(req, context)
                : method === "PATCH"
                  ? await (isTrip ? editTrip : editPlace)(req, context)
                  : await (isTrip ? removeTrip : removePlace)(req, context);
        if (!result.ok) throw new Rejected(result);
        if (
          entity === "check" &&
          body.masterItemIds &&
          !(await result.json()).items?.length
        )
          throw new Rejected(
            Response.json(
              { error: "รายการนี้ถูกนำเข้าแล้วหรือถูกลบจาก Master" },
              { status: 409 },
            ),
          );
        const next =
          method === "DELETE"
            ? null
            : (await query(`SELECT updated_at FROM ${table} WHERE id=$1`, [id]))
                .rows[0].updated_at;
        await query(
          "INSERT INTO offline_receipts(user_id,operation_id,entity_id,revision) VALUES ($1,$2,$3,$4)",
          [user, op, id, next],
        );
        return Response.json({ revision: next });
      },
    );
  } catch (error) {
    if (error instanceof Rejected) return error.response;
    throw error;
  }
}
