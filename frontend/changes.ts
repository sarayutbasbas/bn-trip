import { fields } from "./merge";
import type { Attachment, Doc } from "./media";
import { countryByCode, formatTripDestination } from "@/src/lib/countries";
import { resolveMultiCountryDestinations } from "@/src/lib/trip-countries";
import type { Trip, Itinerary } from "@/src/components/bn-trip-app";
import type { getCachedCurrentAccount } from "@/src/lib/client-account";

export type Account = NonNullable<ReturnType<typeof getCachedCurrentAccount>>;
type Version = { updated_at?: string };
export type Detail = {
  initialTrip: Trip & Version;
  initialItineraries: (Itinerary & Version)[];
  initialTripCards: unknown[];
};
export type Change = {
  op: string;
  baseline?: Record<string, unknown>;
  user: string;
  entity: "resource" | "trip" | "place" | "check" | "document";
  doc?: Doc;
  attachment?: Attachment;
  images?: Record<string, Attachment>;
  check?: Check;
  method: string;
  id: string;
  trip: string;
  body: Record<string, unknown>;
  revision: string | null;
  previous?: string;
  detail: Detail | null;
  label: string;
};
export class MissingSnapshot extends Error {}
const missing = "กรุณาเปิดทริปนี้ขณะออนไลน์ก่อน";
export function target(path: string, method: string) {
  const create = method === "POST";
  const doc = path.match(
    /^\/api\/trips\/([a-f0-9-]{36})\/documents(?:\/([a-f0-9-]{36}))?$/i,
  );
  if (
    doc &&
    ((create && !doc[2]) || (["PATCH", "DELETE"].includes(method) && doc[2]))
  )
    return { trip: doc[1], place: "", document: doc[2] || crypto.randomUUID() };
  const check = path.match(
    /^\/api\/trips\/([a-f0-9-]{36})\/checklist(?:\/([a-f0-9-]{36}))?$/i,
  );
  if (
    check &&
    ((create && !check[2]) ||
      (["PATCH", "DELETE"].includes(method) && check[2]))
  )
    return {
      trip: check[1],
      place: "",
      check: check[2] || crypto.randomUUID(),
    };
  if (create && path === "/api/trips")
    return { trip: crypto.randomUUID(), place: "" };
  const add = path.match(/^\/api\/trips\/([a-f0-9-]{36})\/itineraries$/i);
  if (create && add) return { trip: add[1], place: crypto.randomUUID() };
  const match = path.match(/^\/api\/(trips|itineraries)\/([a-f0-9-]{36})$/i);
  if (match && ["PATCH", "DELETE"].includes(method))
    return match[1] === "trips"
      ? { trip: match[2], place: "" }
      : { trip: location.pathname.split("/")[2], place: match[2] };
}
export async function buildChange(
  account: Account,
  request: Request,
  ids: { trip: string; place: string },
  existing: Detail | undefined,
  queue: Change[],
) {
  const { trip, place } = ids;
  const method = request.method;
  const create = method === "POST";
  const remove = method === "DELETE";
  const body = remove ? {} : await request.json();
  const old = existing?.initialTrip;
  const rows = existing?.initialItineraries || [];
  const current = place ? rows.find((item) => item.id === place) : old;
  if (!current && !create) throw new MissingSnapshot(missing);
  if (!place && old && old.access_role === "view") throw Error("ไม่มีสิทธิ์แก้ไขทริป");
  const id = place || trip;
  const previous = queue
    .slice()
    .reverse()
    .find((c) => c.id === id)?.op;
  if (!create && !previous && !current?.updated_at)
    throw new MissingSnapshot(missing);
  const change: Change = {
    op: crypto.randomUUID(),
    user: account.id,
    entity: place ? "place" : "trip",
    id,
    trip,
    method,
    body,
    baseline:
      method === "PATCH" && current
        ? fields(place ? "place" : "trip", current)
        : undefined,
    revision: current?.updated_at || null,
    previous,
    detail: null,
    label: old?.name || body.name,
  };
  if (!place) {
    if (remove) return { change, value: { ok: true } };
    const country = countryByCode(body.countryCode);
    const destinations = resolveMultiCountryDestinations(
      body.countryCode,
      body.locationIds,
      body.countryCodes,
    );
    const days =
      1 +
      (Date.parse(body.returnDate) - Date.parse(body.outboundDate)) / 86400000;
    if (
      !country ||
      !destinations.length ||
      !(days >= 1 && days <= 90) ||
      body.name?.trim().length < 2
    )
      throw Error("ตรวจสอบชื่อ เมือง และวันที่ของทริป");
    const value = {
      owner_id: account.id,
      access_role: "owner" as const,
      members: [{ ...account, role: "owner" as const }],
      ...old,
      id,
      name: body.name,
      note: body.note,
      country_code: country.code,
      country_name: country.nameTh,
      timezone: country.timezone,
      trip_destinations: destinations,
      destination: formatTripDestination(
        destinations.map((d) => d.nameTh).join(" · "),
        country.code,
        country.nameTh,
        destinations,
      ),
      start_date: body.outboundDate,
      total_days: days,
      budget_thb: String(body.budgetThb),
      shopping_budget_thb: String(body.shoppingBudgetThb || 0),
      outbound_departure_at:
        body.outboundDate + "T" + body.outboundTime + ":00",
      return_departure_at: body.returnDate + "T" + body.returnTime + ":00",
      cover_image_url:
        body.coverImageUrl ||
        old?.cover_image_url ||
        "/travel-postcard-fallback.jpg",
      cover_image_urls: body.coverImageUrls,
      summary_image_url: body.summaryImageUrl,
      google_photos_url: body.googlePhotosUrl,
      has_flights: body.hasFlights,
    };
    change.detail = {
      initialTrip: value,
      initialItineraries: rows,
      initialTripCards: existing?.initialTripCards || [],
    };
    return { change, value };
  }
  if (!existing || !old) throw new MissingSnapshot(missing);
  const rest = rows.filter((r) => r.id !== id);
  const row = rows.find((r) => r.id === id);
  if (!remove) {
    if (
      !body.placeName ||
      body.dayNumber < 1 ||
      body.dayNumber > old.total_days
    )
      throw Error("ตรวจสอบวันและชื่อสถานที่");
    if (
      rest.some(
        (r) =>
          r.day_number === body.dayNumber &&
          r.start_time?.slice(0, 5) === body.startTime,
      )
    )
      throw Error("วันและเวลานี้มีแผนอยู่แล้ว");
    rest.push({
      ...row,
      id,
      day_number: body.dayNumber,
      time_slot: body.timeSlot,
      start_time: body.startTime + ":00",
      place_name: body.placeName,
      address: body.address || null,
      image_url:
        body.imageUrl === undefined ? row?.image_url || null : body.imageUrl,
      transport_mode: body.transportMode || null,
      transport_note: body.transportNote || null,
      cost_items: body.costItems || [],
    });
    rest.sort(
      (a, b) =>
        a.day_number - b.day_number ||
        (a.start_time || "99").localeCompare(b.start_time || "99"),
    );
  }
  const total = rest.reduce(
    (sum, item) =>
      sum + item.cost_items.reduce((n, c) => n + Number(c.value || 0), 0),
    0,
  );
  change.detail = {
    ...existing,
    initialTrip: { ...old, actual_spent_thb: total },
    initialItineraries: rest,
  };
  change.label = old.name + " · " + (body.placeName || row?.place_name);
  return {
    change,
    value: remove ? { ok: true } : rest.find((r) => r.id === id),
  };
}

export function latest(queue: Change[], trip: string) {
  return queue
    .slice()
    .reverse()
    .find((c) => c.trip === trip && c.entity !== "resource");
}
function period(t: Trip) {
  const now = Date.now();
  return Date.parse(t.outbound_departure_at || t.start_date) > now
    ? "upcoming"
    : Date.parse(t.return_departure_at || t.start_date) < now
      ? "past"
      : "ongoing";
}
export function overlay(url: URL, raw: string | undefined, queue: Change[]) {
  queue = queue.filter((c) => c.entity !== "resource");
  if (!queue.length) return raw;
  const q = url.searchParams;
  const workspace = url.pathname.match(/^\/api\/trips\/([^/]+)\/workspace$/);
  const timeline = url.pathname.match(/^\/api\/trips\/([^/]+)\/documents$/);
  if ((workspace && q.get("tab") === "documents") || timeline) {
    const trip = (workspace || timeline)![1];
    const detail = latest(queue, trip)?.detail;
    if (!raw && !detail) return raw;
    const data = raw
      ? JSON.parse(raw)
      : timeline
        ? []
        : {
            documents: [],
            members: detail?.initialTrip.members || [],
            role: detail?.initialTrip.access_role,
            currentUserId: queue[0].user,
            documentUploadMode: "server",
          };
    const docs: Doc[] = timeline ? data : data.documents;
    for (const entry of queue.filter(
      (c) => c.entity === "document" && c.trip === trip,
    )) {
      const index = docs.findIndex((row) => row.id === entry.id);
      if (index >= 0) docs.splice(index, 1);
      if (
        entry.doc &&
        (!timeline || entry.doc.itinerary_id === q.get("itineraryId"))
      )
        docs.splice(Math.max(index, 0), 0, entry.doc);
    }
    if (!timeline)
      data.documentUsageBytes = docs.reduce(
        (sum, d) => sum + Number(d.file_size),
        0,
      );
    return JSON.stringify(data);
  }
  if (q.get("page") === "document") {
    const match = queue
      .slice()
      .reverse()
      .find(
        (c) =>
          c.entity === "document" &&
          c.id === q.get("document") &&
          c.trip === q.get("id"),
      );
    if (match)
      return match.doc
        ? JSON.stringify({
            title: match.doc.title,
            filename: match.doc.original_filename,
            mimeType: match.doc.mime_type,
          })
        : undefined;
  }
  if (workspace && q.get("tab") === "checklist") {
    const trip = workspace[1];
    const detail = latest(queue, trip)?.detail;
    if (!raw && !detail) return raw;
    const data = raw
      ? JSON.parse(raw)
      : {
          checklist: [],
          masterCategories: [],
          masterItems: [],
          members: detail?.initialTrip.members || [],
          role: detail?.initialTrip.access_role,
          currentUserId: queue[0].user,
        };
    for (const entry of queue.filter(
      (c) => c.entity === "check" && c.trip === trip,
    )) {
      const index = data.checklist.findIndex(
        (row: Check) => row.id === entry.id,
      );
      if (index >= 0) data.checklist.splice(index, 1);
      if (entry.check)
        data.checklist.splice(
          index < 0 ? data.checklist.length : index,
          0,
          entry.check,
        );
    }
    return JSON.stringify(data);
  }
  const reader = url.pathname === "/api/reader";
  const route = url.pathname.match(/^\/api\/trips\/([^/]+)(\/itineraries)?$/);
  if (route || (reader && q.get("page") === "trip")) {
    const item = latest(queue, route?.[1] || q.get("id") || "");
    if (!item) return raw;
    if (!item.detail) return undefined;
    return JSON.stringify(
      reader
        ? item.detail
        : route?.[2]
          ? item.detail.initialItineraries
          : item.detail.initialTrip,
    );
  }
  const dashboard = reader
    ? q.get("page") === "dashboard"
    : url.pathname === "/api/trips" && q.get("mode") === "dashboard";
  const list = url.pathname === "/api/trips" && q.get("mode") === "list";
  if (!dashboard && !list) return raw;
  const data = raw
    ? JSON.parse(raw)
    : list
      ? { items: [], total: 0, hasMore: false, years: [] }
      : reader
        ? { initialDashboard: {} }
        : {};
  const model = data.initialDashboard || data;
  for (const id of new Set(queue.map((c) => c.trip))) {
    const trip = latest(queue, id)?.detail?.initialTrip;
    const created = queue.some(
      (c) => c.trip === id && c.entity === "trip" && c.method === "POST",
    );
    if (list) {
      const items: Trip[] = model.items;
      const index = items.findIndex((t) => t.id === id);
      if (index >= 0) items.splice(index, 1);
      const filter = q.get("status") || "all";
      if (
        trip &&
        (index >= 0 || !Number(q.get("offset"))) &&
        (filter === "all" ||
          filter === period(trip) ||
          (filter === "favorite" && trip.is_favorite)) &&
        (!q.get("q") ||
          trip.name.toLowerCase().includes(q.get("q")!.toLowerCase()))
      )
        items.splice(Math.max(index, 0), 0, trip);
      model.total = Math.max(
        items.length,
        (model.total || 0) +
          (created && index < 0 && trip ? 1 : !trip && index >= 0 ? -1 : 0),
      );
    } else {
      const counts = (model.counts ||= {
        total: 0,
        ongoing: 0,
        upcoming: 0,
        past: 0,
      });
      for (const group of ["ongoing", "upcoming", "past", "favoriteTrips"]) {
        const items: Trip[] = (model[group] ||= []);
        const index = items.findIndex((t) => t.id === id);
        if (index >= 0) items.splice(index, 1);
        const include =
          trip &&
          (group === period(trip) ||
            (group === "favoriteTrips" && trip.is_favorite));
        if (include) items.splice(Math.max(index, 0), 0, trip);
        if (group !== "favoriteTrips") {
          const change = Number(Boolean(include)) - Number(index >= 0);
          counts[group] = Math.max(0, counts[group] + change);
          counts.total = Math.max(0, counts.total + change);
        }
      }
    }
  }
  return JSON.stringify(data);
}

type Check = Version & {
  master_item_id?: string;
  id: string;
  title: string;
  category_name: string;
  completed_at: string | null;
  assigned_user_id: string | null;
  created_by: string;
};
export async function checklistChange(
  account: Account,
  request: Request,
  trip: string,
  id: string,
  existing: Detail | undefined,
  queue: Change[],
  workspace?: string,
) {
  const { method } = request;
  const data = workspace ? JSON.parse(workspace) : {};
  const row: Check | undefined = data.checklist?.find(
    (item: Check) => item.id === id,
  );
  const body = method === "DELETE" ? {} : await request.json();

  const previous = queue
    .slice()
    .reverse()
    .find((c) => c.id === id)?.op;
  if (!existing || (method !== "POST" && !previous && !row?.updated_at))
    throw new MissingSnapshot(missing);
  const category = data.masterCategories?.find(
    (c: { id: string }) => c.id === body.categoryId,
  );
  const check =
    method === "DELETE"
      ? undefined
      : {
          created_by: account.id,
          ...row,
          id,
          title: body.title || row?.title,
          category_name:
            category?.name || body.categoryName || row?.category_name,
          completed_at:
            body.completed === undefined
              ? row?.completed_at || null
              : body.completed
                ? new Date().toISOString()
                : null,
          assigned_user_id:
            "assignedUserId" in body
              ? body.assignedUserId
              : row?.assigned_user_id || null,
        };
  if (check && (!check.title || !check.category_name))
    throw Error("กรุณาระบุหมวดหมู่และชื่อรายการ");
  const change: Change = {
    op: crypto.randomUUID(),
    user: account.id,
    entity: "check",
    trip,
    id,
    method,
    body,
    previous,
    baseline: method === "PATCH" && row ? fields("check", row) : undefined,
    revision: row?.updated_at || null,
    detail: existing,
    check,
    label: existing.initialTrip.name + " · " + (body.title || row?.title),
  };
  return { change, value: check || { ok: true } };
}
