import type { Trip } from "@/src/components/bn-trip-app";
import { tripMatchesSearch } from "@/src/lib/destination-search";
import { filterDate, flightFilter } from "@/src/lib/trip-range-filter";
import { matchesPlace } from "../src/lib/place-filter";
import { normalizeTripSort } from "@/src/lib/trip-sort";
import { latest, type Change } from "./changes";
import { directory } from "./prepare";

type Page = { items: Trip[]; hasMore: boolean; };
type RecordData = { body: string; at: number };

// Read the unfiltered pages once. Apply pending edits before filtering and slicing
// so changing a name or deleting a row cannot duplicate it on a later page.
export async function localDirectory(
  url: URL,
  readPage: (url: URL) => Promise<RecordData | undefined>,
  queue: Change[],
) {
  queue = queue.filter((c) => c.entity !== "resource");
  const rows = new Map<string, Trip>();
  const source = new URL(directory, url);
  let at = Date.now(),
    offset = 0;
  for (;;) {
    source.searchParams.set("offset", String(offset));
    const saved = await readPage(source);
    if (!saved) {
      if (!offset && !queue.length) return;
      break;
    }
    const page: Page = JSON.parse(saved.body);
    at = Math.min(saved.at, at);
    for (const trip of page.items) rows.set(trip.id, trip);
    if (!page.hasMore || !page.items.length) break;
    offset += page.items.length;
  }
  for (const id of new Set(queue.map((c) => c.trip))) {
    const item = latest(queue, id)?.detail?.initialTrip;
    if (item) rows.set(id, item);
    else rows.delete(id);
  }
  const q = url.searchParams,
    from = filterDate(q.get("from")),
    to = filterDate(q.get("to")),
    flights = flightFilter(q.get("flights"));
  const years = q
      .getAll("year")
      .flatMap((y) => y.split(","))
      .filter(Boolean);
  const status = q.get("status") || "all",
    type = q.get("type"),
    sort = normalizeTripSort(q.get("sort") || "");
  const search = (q.get("q") || "").trim().slice(0, 80);
  const counts = { all: 0, ongoing: 0, upcoming: 0, past: 0, favorite: 0 };
  const now = Date.now(),
    dates = new Set<number>();
  const items = [];
  // Trip timestamps are wall-clock values in the destination time zone.
  const clocks = new Map<string, number>();
  function wallClock(zone: string) {
    if (!clocks.has(zone)) {
      try {
        const parts = new Intl.DateTimeFormat("sv-SE", {
          timeZone: zone,
          dateStyle: "short",
          timeStyle: "medium",
          hourCycle: "h23",
        }).format(now);
        const time = Date.parse(parts.replace(" ", "T") + "Z");
        clocks.set(zone, Number.isFinite(time) ? time : now);
      } catch {
        clocks.set(zone, now);
      }
    }
    return clocks.get(zone)!;
  }
  for (const trip of rows.values()) {
    const date = trip.start_date.slice(0, 10);
    dates.add(Number(date.slice(0, 4)));
    const endDay = new Date(
      Date.parse(date) + Math.max(0, trip.total_days - 1) * 86400000,
    )
      .toISOString()
      .slice(0, 10);
    const finish = trip.return_departure_at?.slice(0, 10) || endDay;
    const foreign = [
      trip.country_code,
      ...(trip.trip_destinations || []).map((d) => d.countryCode),
    ].some((c) => c && c !== "TH");
    if (
      (from && to && from > to) ||
      (from && finish < from) ||
      (to && date > to) ||
      (years.length && !years.includes(date.slice(0, 4))) ||
      (flights !== "all" &&
        (flights === "true") !==
          Boolean(trip.has_flights ?? trip.flight_summaries?.length)) ||
      (type === "domestic" && (foreign || trip.country_code !== "TH")) ||
      (type === "international" && !foreign) ||
      !matchesPlace(trip, type || "all", q.get("place") || "") ||
      !tripMatchesSearch(trip, search)
    )
      continue;
    const shift = now - wallClock(trip.timezone || "Asia/Bangkok");
    const start =
      Date.parse(
        (trip.outbound_departure_at || date + "T00:00:00").slice(0, 19) + "Z",
      ) + shift;
    const end =
      Date.parse(
        (trip.return_departure_at || endDay + "T00:00:00").slice(0, 19) + "Z",
      ) + shift;
    const period = start > now ? "upcoming" : end < now ? "past" : "ongoing";
    counts.all++;
    counts[period]++;
    if (trip.is_favorite) counts.favorite++;
    if (
      status === "all" ||
      status === period ||
      (status === "favorite" && trip.is_favorite)
    )
      items.push({ trip, start, end, period });
  }
  const rank: Record<string, number> = { ongoing: 0, upcoming: 1, past: 2 };
  items.sort((a, b) => {
    switch (sort) {
      case "name":
        return a.trip.name.localeCompare(b.trip.name, "th");
      case "rating":
        return (
          Number(b.trip.review_average || 0) -
            Number(a.trip.review_average || 0) ||
          Number(b.trip.review_count || 0) - Number(a.trip.review_count || 0) ||
          b.start - a.start
        );
      case "nearest":
        return Math.abs(a.start - now) - Math.abs(b.start - now);
      case "newest":
        return b.start - a.start;
      case "oldest":
        return a.start - b.start;
      default:
        return (
          rank[a.period] - rank[b.period] ||
          (a.period === "past" ? b.end - a.end : a.start - b.start)
        );
    }
  });
  const skip = Math.max(0, Number(q.get("offset")) || 0),
    limit = Math.min(50, Math.max(1, Number(q.get("limit")) || 20));
  return {
    at,
    body: JSON.stringify({
      years: [...dates].sort((a, b) => b - a),
      statusCounts: counts,
      total: items.length,
      items: items.slice(skip, skip + limit).map((i) => i.trip),
      hasMore: skip + limit < items.length,
    }),
  };
}
