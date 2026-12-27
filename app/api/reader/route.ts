import { getSession } from "@/src/lib/auth";
import {
  loadDashboard,
  loadTrip,
  loadTripCards,
  loadItineraries,
  loadTravelAnalytics,
  loadTravelBadges,
  loadTripMemoryBook,
} from "@/src/lib/trip-loaders";
import { loadTripIdea, loadTripIdeas } from "@/src/lib/trip-ideas";
import { isStorageAdmin } from "@/src/lib/storage-admin";
import { query } from "@/src/lib/db";
import { getTripRole } from "@/src/lib/trip-access";

export async function GET(req: Request) {
  const session = await getSession();
  if (!session)
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  const params = new URL(req.url).searchParams;
  const id = params.get("id") || "";
  const documentId = params.get("document") || "";
  const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  const json = (data: unknown) =>
    Response.json(data, {
      headers: {
        "Cache-Control": "private, no-store",
        "X-Account-Id": session.userId,
      },
    });
  switch (params.get("page")) {
    case "dashboard": {
      const ideaId = params.get("idea");
      const [initialDashboard, idea] = await Promise.all([
        loadDashboard(session),
        ideaId && uuid.test(ideaId) ? loadTripIdea(session, ideaId) : null,
      ]);
      return json({ initialDashboard, idea });
    }
    case "analytics": {
      const [initialAnalytics, initialBadges] = await Promise.all([
        loadTravelAnalytics(session),
        loadTravelBadges(session),
      ]);
      return json({ initialAnalytics, initialBadges });
    }
    case "ideas":
      return json({ initialIdeas: await loadTripIdeas(session) });
    case "badges":
      return json({ collection: await loadTravelBadges(session) });
    case "album":
      return json({ initialAlbumTrips: await loadTripMemoryBook(session) });
    case "system":
      if (!isStorageAdmin(session)) break;
      return json({});
    case "settings":
      return json({ storageAdmin: isStorageAdmin(session) });
    case "trip": {
      if (!uuid.test(id)) break;
      const initialTrip = await loadTrip(session, id);
      if (!initialTrip) break;
      const [initialItineraries, initialTripCards] = await Promise.all([
        loadItineraries(session, id),
        loadTripCards(session, id),
      ]);
      return json({ initialTrip, initialItineraries, initialTripCards });
    }
    case "document": {
      if (
        !uuid.test(id) ||
        !uuid.test(documentId) ||
        session.isDemo ||
        !(await getTripRole(id, session.userId))
      )
        break;
      const result = await query(
        'SELECT title, original_filename AS filename, mime_type AS "mimeType" FROM trip_documents WHERE id=$1 AND trip_id=$2 LIMIT 1',
        [documentId, id],
      );
      if (result.rows[0]) return json(result.rows[0]);
    }
  }
  return Response.json({ error: "Not found" }, { status: 404 });
}
