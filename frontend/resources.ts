import { splitFlightIdent } from "@/src/lib/flight-ident";
import {
  resourcePath,
  resourceRows,
  resourceVersion,
  type Resource,
  type Row,
} from "@/src/lib/offline-resources";
import { resolveMultiCountryDestinations } from "@/src/lib/trip-countries";
import { countryByCode, formatTripDestination } from "@/src/lib/countries";
import { inferChecklistCategoryIcon } from "@/src/lib/checklist-category-icons";
import type { Account, Change } from "./changes";

type Payload = { kind: Resource; input: Row; base: string | null };
const body = (change: Change) => change.body as Payload;
const idPattern = /^[a-f0-9-]{36}$/i;
export function resourceTarget(path: string, method: string) {
  if (!["POST", "PATCH", "DELETE"].includes(method)) return;
  const [, , part, id, sub, item, extra] = path.split("/");
  if (extra !== undefined) return;
  const post = method === "POST";
  if (
    part === "trips" &&
    idPattern.test(id) &&
    ["flights", "insurance", "accommodations"].includes(sub)
  ) {
    if (
      sub === "insurance" ? !post && !item : post ? !item : idPattern.test(item)
    )
      return sub as Resource;
  }
  if (part === "checklist-master") {
    if (post && !id) return "items";
    if (
      !post &&
      idPattern.test(sub) &&
      !item &&
      (id === "categories" || id === "items")
    )
      return id;
  }
  if (sub === undefined && (part === "cards" || part === "trip-ideas")) {
    if (part === "cards" && !id && method === "PATCH") return "order";
    if (post ? !id : idPattern.test(id))
      return part === "cards" ? "cards" : "ideas";
  }
}
function snake(input: Row): Row {
  return Object.fromEntries(
    Object.entries(input).map(([k, v]) => [
      k.replace(/[A-Z]/g, (c) => "_" + c.toLowerCase()),
      v,
    ]),
  );
}
function policies(input: Row) {
  return ((input.policies as Row[]) || []).map((p) => ({
    ...snake(p),
    id: p.id || p.localId,
    user_id: input.userId,
    document_id: p.documentId || null,
  }));
}
function record(change: Change, old?: Row) {
  const { kind, input } = body(change);
  const row: Row = {
    created_at: new Date().toISOString(),
    ...old,
    ...snake(input),
    id: change.id,
  };
  if (kind === "ideas") {
    const country = countryByCode(String(input.countryCode));
    if (!country) throw Error("กรุณาเลือกประเทศ");
    const places = resolveMultiCountryDestinations(
      country.code,
      input.locationIds as string[],
      input.countryCodes as string[],
    );
    return {
      members: [],
      access_role: "owner",
      owner_id: change.user,
      ...row,
      updated_at: row.created_at,
      trip_destinations: places,
      destination: formatTripDestination(
        places.map((x) => x.nameTh).join(" · "),
        country.code,
        country.nameTh,
        places,
      ),
    };
  }
  if (kind === "categories")
    row.icon_key ||= inferChecklistCategoryIcon(String(input.name));
  if (kind === "cards")
    Object.assign(row, {
      is_active: true,
      is_own: true,
      owner_id: change.user,
      last_four: input.lastFour || old?.last_four,
    });
  if (kind === "flights") {
    const flight = String(input.flightIdent).replace(/\s/g, "").toUpperCase();
    const parts = splitFlightIdent(flight);
    Object.assign(row, {
      trip_id: change.trip,
      airline_code: parts.airlineCode,
      flight_number: parts.flightNumber,
      airline_name: input.manualAirlineName || old?.airline_name || "",
      provider: "manual",
      status: "scheduled",
      passengers: (input.passengers as Row[]).map((p) => ({
        ...snake(p),
        display_name: "",
      })),
      documents: old?.documents || [],
    });
    for (const side of ["departure", "arrival"]) {
      row["entered_" + side + "_local_text"] =
        row["entered_" + side + "_local"];
      for (const field of ["code", "name"]) {
        const key = side + "_airport_" + field;
        row[key] = row["manual_" + key] || old?.[key] || "";
      }
    }
  }
  if (kind === "accommodations")
    Object.assign(row, {
      trip_id: change.trip,
      created_by: old?.created_by || change.user,
    });
  return row;
}
export function applyResources(
  url: URL,
  raw: string | undefined,
  queue: Change[],
) {
  const path = url.pathname,
    page = url.searchParams.get("page");
  let data;
  for (const change of queue) {
    if (change.entity !== "resource") continue;
    const { kind, input } = body(change);
    const reader = path === "/api/reader";
    const ideas =
      kind === "ideas" && reader && (page === "ideas" || page === "dashboard");
    const cards =
      (kind === "cards" || kind === "order") &&
      ((reader && page === "trip") ||
        /^\/api\/trips\/[^/]+\/cards$/.test(path));
    if (path !== resourcePath(kind, change.trip) && !ideas && !cards) continue;
    if (!raw && reader) continue;
    data ??= raw
      ? JSON.parse(raw)
      : kind === "flights"
        ? {
            segments: [],
            referenceData: { airports: [], airlines: [] },
            documentUploadMode: "server",
          }
        : kind === "insurance"
          ? { insurance: null, documentUploadMode: "server" }
          : kind === "items" || kind === "categories"
            ? { categories: [], items: [] }
            : [];
    if (kind === "insurance") {
      const insurance = (data.insurance ??= {
        policies: [],
        declined_user_ids: [],
      });
      insurance.policies = insurance.policies.filter(
        (p: Row) => p.user_id !== change.id,
      );
      insurance.declined_user_ids = insurance.declined_user_ids.filter(
        (id: string) => id !== change.id,
      );
      if (change.method !== "DELETE") {
        insurance.policies.push(...policies(input));
        if (input.noInsurance) insurance.declined_user_ids.push(change.id);
      }
      continue;
    }
    const rows: Row[] = ideas
      ? page === "ideas"
        ? data.initialIdeas
        : data.initialDashboard?.tripIdeas
      : cards && reader
        ? data.initialTripCards
        : resourceRows(kind, data);
    if (!Array.isArray(rows)) continue;
    if (kind === "order") {
      const order = input.orderedIds as string[];
      rows.sort(
        (a, b) => order.indexOf(String(a.id)) - order.indexOf(String(b.id)),
      );
      continue;
    }
    const index = rows.findIndex((x) => x.id === change.id);
    const old = index < 0 ? undefined : rows.splice(index, 1)[0];
    if (change.method === "DELETE") {
      if (kind === "categories")
        data.items = data.items.filter((r: Row) => r.category_id !== change.id);
      continue;
    }
    rows.splice(index < 0 ? 0 : index, 0, record(change, old));
  }
  return data ? JSON.stringify(data) : raw;
}

export async function buildResource(
  account: Account,
  kind: Resource,
  request: Request,
  queue: Change[],
  read: (path: string) => Promise<string | undefined>,
) {
  const url = new URL(request.url),
    method = request.method;
  const input: Row = method === "DELETE" ? {} : await request.json();
  if (method !== "DELETE") {
    const schema =
      kind === "insurance"
        ? (await import("@/src/lib/insurance-validation")).insuranceSchema
        : kind === "flights"
          ? (await import("@/src/lib/flight-validation")).flightSegmentSchema
          : kind === "accommodations"
            ? (await import("@/src/lib/accommodation-validation"))
                .accommodationSchema
            : kind === "ideas"
              ? (await import("@/src/lib/trip-idea-validation")).tripIdeaSchema
              : null;
    const parsed = schema?.safeParse(input);
    if (parsed && !parsed.success)
      throw Error(parsed.error.issues[0]?.message || "ข้อมูลไม่ถูกต้อง");
    if (parsed?.success) Object.assign(input, parsed.data);
    if (
      kind === "cards" &&
      Object.keys(input).some(
        (key) => !["brand", "nickname", "lastFour"].includes(key),
      )
    )
      throw Error("ข้อมูลบัตรไม่ถูกต้อง");
  }
  if (kind === "items" && input.kind === "category") kind = "categories";
  const trip = url.pathname.startsWith("/api/trips/")
    ? url.pathname.split("/")[3]
    : account.id;
  if (kind === "insurance") {
    if (method === "DELETE") input.userId = url.searchParams.get("userId");
    else
      input.policies = (input.policies as Row[]).map((p) =>
        p.id ? p : { ...p, localId: crypto.randomUUID() },
      );
  }
  const id =
    kind === "insurance"
      ? String(input.userId)
      : kind === "order"
        ? account.id
        : method === "POST"
          ? crypto.randomUUID()
          : url.pathname.split("/").pop()!;
  if (!idPattern.test(id)) throw Error("ข้อมูลไม่ถูกต้อง");
  if (
    kind === "cards" &&
    input.lastFour &&
    !/^\d{4}$/.test(String(input.lastFour))
  )
    throw Error("ใช้เลขบัตรสี่หลักท้ายเท่านั้น");
  let raw = await read(resourcePath(kind, trip));
  if (!raw && kind === "ideas") {
    const ideas = await read("/api/reader?page=ideas");
    if (ideas) raw = JSON.stringify(JSON.parse(ideas).initialIdeas);
  }
  const data = raw ? JSON.parse(raw) : undefined;
  const previous = queue
    .slice()
    .reverse()
    .find(
      (c) =>
        c.trip === trip &&
        c.entity === "resource" &&
        body(c).kind === kind &&
        c.id === id,
    );
  const base = resourceVersion(kind, data, id);
  if (
    method !== "POST" &&
    !previous &&
    (base === null || (!raw && kind !== "insurance"))
  )
    throw Error("เปิดรายการขณะออนไลน์ก่อนแก้ไข");
  const old = resourceRows(kind, data).find((x) => x.id === id);
  const change: Change = {
    entity: "resource",
    user: account.id,
    op: crypto.randomUUID(),
    trip,
    id,
    method,
    previous: previous?.op,
    revision: null,
    detail: null,
    label: String(
      input.name ||
        input.title ||
        input.nickname ||
        input.flightIdent ||
        old?.name ||
        kind,
    ),
    body: { kind, input, base },
  };
  const value =
    method === "DELETE"
      ? { ok: true }
      : kind === "insurance"
        ? { policies: policies(input), noInsurance: input.noInsurance }
        : kind === "order"
          ? JSON.parse(applyResources(url, raw, [change])!)
          : record(change, old);
  return { change, value };
}
export function resourcePaths(queue: Change[], trip: string) {
  return [
    ...new Set(
      queue
        .filter((c) => c.entity === "resource" && c.trip === trip)
        .map((c) => resourcePath(body(c).kind, trip)),
    ),
  ];
}
