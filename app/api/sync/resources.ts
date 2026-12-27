import * as cards from "@/app/api/cards/route";
import * as card from "@/app/api/cards/[id]/route";
import * as master from "@/app/api/checklist-master/route";
import * as item from "@/app/api/checklist-master/items/[itemId]/route";
import * as category from "@/app/api/checklist-master/categories/[categoryId]/route";
import * as ideas from "@/app/api/trip-ideas/route";
import * as idea from "@/app/api/trip-ideas/[id]/route";
import * as flights from "@/app/api/trips/[id]/flights/route";
import * as flight from "@/app/api/trips/[id]/flights/[segmentId]/route";
import * as stays from "@/app/api/trips/[id]/accommodations/route";
import * as stay from "@/app/api/trips/[id]/accommodations/[accommodationId]/route";
import * as insurance from "@/app/api/trips/[id]/insurance/route";
import { resources, resourceVersion } from "@/src/lib/offline-resources";
import { createHash } from "node:crypto";
import { query } from "@/src/lib/db";
import { z } from "zod";

const payload = z.object({
  kind: z.enum(resources),
  base: z.string().nullable(),
  input: z.record(z.string(), z.unknown()),
});
export class Rejected extends Error {
  constructor(public response: Response) {
    super();
  }
}
function digest(value: string | null) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}
export async function replayResource(
  url: string,
  change: {
    op: string;
    id: string;
    trip: string;
    user: string;
    method: "POST" | "PATCH" | "DELETE";
    body: Record<string, unknown>;
    previous?: string;
  },
) {
  const parsed = payload.safeParse(change.body);
  const invalid = () =>
    new Rejected(Response.json({ error: "ข้อมูลที่บันทึกไม่ถูกต้อง" }, { status: 400 }));
  if (!parsed.success) throw invalid();
  const { kind, input, base } = parsed.data;
  const { method, trip, id, user, op, previous } = change;
  const add = method === "POST",
    remove = method === "DELETE";
  const personal = ["cards", "order", "items", "categories", "ideas"].includes(
    kind,
  );
  if (
    (personal && trip !== user) ||
    (kind === "order" && method !== "PATCH") ||
    (kind === "insurance" && (add || input.userId !== id)) ||
    (add && kind === "items" && input.kind !== "item") ||
    (add && kind === "categories" && input.kind !== "category")
  )
    throw invalid();
  const target = new URL(url);
  if (kind === "insurance") target.searchParams.set("userId", id);
  const req = new Request(target, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  const ctx = {
    params: Promise.resolve({ id: trip, segmentId: id, accommodationId: id }),
  };
  const own = { params: Promise.resolve({ id, itemId: id, categoryId: id }) };
  await query("SELECT pg_advisory_xact_lock(hashtext($1))", [
    "resource:" + trip,
  ]);
  async function version() {
    const res = await (kind === "flights"
      ? flights.GET(req, ctx)
      : kind === "accommodations"
        ? stays.GET(req, ctx)
        : kind === "insurance"
          ? insurance.GET(req, ctx)
          : kind === "ideas"
            ? ideas.GET()
            : kind === "cards" || kind === "order"
              ? cards.GET()
              : master.GET());
    if (!res.ok) throw new Rejected(res);
    return resourceVersion(kind, await res.json(), id);
  }
  if (!add) {
    const current = await version();
    const expected = previous
      ? (
          await query(
            "SELECT resource_version FROM offline_receipts WHERE user_id=$1 AND operation_id=$2 AND entity_id=$3",
            [user, previous, id],
          )
        ).rows[0]?.resource_version
      : digest(base);
    if (current === null || digest(current) !== expected)
      throw new Rejected(
        Response.json(
          {
            error: "ข้อมูลเปลี่ยนบนเซิร์ฟเวอร์แล้ว กรุณาตรวจสอบก่อนซิงก์",
            conflict:
              current === null
                ? null
                : { base: current, title: "มีการแก้ไขจากอุปกรณ์อื่น", summary: null },
          },
          { status: 409 },
        ),
      );
  }
  const action = remove ? "DELETE" : "PATCH";
  const response = await (() => {
    switch (kind) {
      case "flights":
        return add ? flights.POST(req, ctx) : flight[action](req, ctx);
      case "accommodations":
        return add ? stays.POST(req, ctx) : stay[action](req, ctx);
      case "insurance":
        return insurance[action](req, ctx);
      case "ideas":
        return add ? ideas.POST(req) : idea[action](req, own);
      case "cards":
        return add ? cards.POST(req) : card[action](req, own);
      case "order":
        return cards.PATCH(req);
      case "items":
        return add ? master.POST(req) : item[action](req, own);
      case "categories":
        return add ? master.POST(req) : category[action](req, own);
    }
  })();
  if (!response.ok) throw new Rejected(response);
  const next = remove && kind !== "insurance" ? null : await version();
  await query(
    "INSERT INTO offline_receipts(user_id,operation_id,entity_id,resource_version) VALUES($1,$2,$3,$4)",
    [user, op, id, digest(next)],
  );
  return Response.json({ revision: null });
}
