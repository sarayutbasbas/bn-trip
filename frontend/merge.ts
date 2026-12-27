import type { Change } from "./changes";
type Fields = Record<string, unknown>;
const equal = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
const text = (v: unknown) => v ?? "";
const date = (v: unknown) => String(v || "").slice(0, 10);
const clock = (v: unknown) => String(v || "").slice(11, 16);

// Compare in editor units. Related values (times, destinations, photos) move together.
export function fields(entity: Change["entity"], row: Fields): Fields {
  if (entity === "place")
    return {
      placeName: row.place_name,
      address: text(row.address),
      startTime: String(row.start_time || "").slice(0, 5),
      timeSlot: row.time_slot,
      dayNumber: row.day_number,
      transportMode: text(row.transport_mode),
      transportNote: text(row.transport_note),
      imageUrl: row.image_url ?? null,
      costItems: row.cost_items ?? [],
    };
  if (entity === "check")
    return {
      title: row.title,
      completed: !!row.completed_at,
      assignedUserId: row.assigned_user_id ?? null,
      categoryName: row.category_name,
    };
  const destinations = (row.trip_destinations || []) as {
    id: string;
    countryCode: string;
  }[];
  return {
    name: row.name,
    note: text(row.note),
    budgetThb: Number(row.budget_thb),
    shoppingBudgetThb: Number(row.shopping_budget_thb || 0),
    countryCode: row.country_code,
    countryCodes: [
      ...new Set([row.country_code, ...destinations.map((x) => x.countryCode)]),
    ],
    locationIds: destinations.map((x) => x.id),
    hasFlights: row.has_flights,
    googlePhotosUrl: text(row.google_photos_url),
    coverImageUrl: row.cover_image_url,
    coverImageUrls: row.cover_image_urls,
    summaryImageUrl: row.summary_image_url ?? null,
    outboundDate: date(row.outbound_departure_at),
    returnDate: date(row.return_departure_at),
    outboundTime: clock(row.outbound_departure_at),
    returnTime: clock(row.return_departure_at),
  };
}
const groups = [
  ["dayNumber", "timeSlot", "startTime"],
  ["countryCode", "countryCodes", "locationIds"],
  ["coverImageUrl", "coverImageUrls"],
  ["outboundDate", "outboundTime", "returnDate", "returnTime"],
];
export function mergeFields(
  base: Fields,
  local: Fields,
  remote: Fields,
  force = false,
) {
  const merged = { ...local };
  if (Object.keys(local).some((k) => !Object.hasOwn(remote, k))) return;
  const grouped = new Set(groups.flat());
  for (const keys of [
    ...groups,
    ...Object.keys(remote)
      .filter((k) => !grouped.has(k))
      .map((k) => [k]),
  ]) {
    const changed = keys.some((k) => k in local && !equal(base[k], local[k]));
    if (!keys.some((k) => !equal(base[k], remote[k]))) continue;
    if (changed) {
      if (
        !force &&
        keys.some((k) => !equal(k in local ? local[k] : base[k], remote[k]))
      )
        return;
    } else
      for (const k of keys) {
        if (
          k in local ||
          [
            "budgetThb",
            "hasFlights",
            "googlePhotosUrl",
            "summaryImageUrl",
            "address",
            "transportMode",
            "transportNote",
            "costItems",
          ].includes(k)
        )
          merged[k] = remote[k];
      }
  }
  return merged;
}
export function mergeResource(change: Change, version: unknown, force = false) {
  const { kind, input, base } = change.body;
  if (
    change.method !== "PATCH" ||
    typeof version !== "string" ||
    typeof base !== "string" ||
    !input
  )
    return;
  const keys =
    kind === "cards"
      ? ["nickname", "lastFour", "brand"]
      : kind === "items"
        ? ["title", "categoryId"]
        : kind === "categories"
          ? ["name", "iconKey"]
          : null;
  if (!keys) return;
  const decode = (value: string) => {
    const values = JSON.parse(value);
    return Object.fromEntries(keys.map((k, i) => [k, values[i]]));
  };
  const local = input as Fields;
  const merged = mergeFields(decode(base), local, decode(version), force);
  if (merged)
    return {
      ...change,
      previous: undefined,
      body: { kind, base: version, input: merged },
    };
}
export async function reconcile(
  change: Change,
  network: typeof fetch,
  revision: string,
  force = false,
) {
  if (!change.baseline || !revision || change.method !== "PATCH") return;
  const url =
    change.entity === "check"
      ? "/api/trips/" + change.trip + "/workspace?tab=checklist"
      : "/api/reader?page=trip&id=" + change.trip;
  const r = await network(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (
    !r.ok ||
    (r.headers.has("X-Account-Id") &&
      r.headers.get("X-Account-Id") !== change.user)
  )
    return;
  const data = await r.json();
  const remote =
    change.entity === "trip"
      ? data.initialTrip
      : (data.checklist || data.initialItineraries)?.find(
          (row: Fields) => row.id === change.id,
        );
  if (
    !remote ||
    remote.id !== change.id ||
    Date.parse(remote.updated_at) !== Date.parse(revision)
  )
    return;
  const baseline = fields(change.entity, remote);
  const body = mergeFields(change.baseline, change.body, baseline, force);
  if (body) return { ...change, body, baseline, revision, previous: undefined };
}
