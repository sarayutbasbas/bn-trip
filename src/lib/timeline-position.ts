// UI state only. Never retain a copy of the itinerary or its attachments.
type Position = { day?: number; rail?: number; cover?: number };
const positions = new Map<string, Position>();
export function timelinePosition(id: string) {
  return positions.get(id);
}
export function rememberTimeline(id: string, update: Position) {
  const previous = positions.get(id);
  positions.delete(id);
  positions.set(id, { ...previous, ...update });
  if (positions.size > 40) positions.delete(positions.keys().next().value!);
}

import { uploadSources } from "./upload-sources";

let pending: { id: string; ready: Promise<void> } | undefined;

// Start decoding alongside the local data read. Keep the old page visible
// for at most a few frames, even on a slow or unavailable image.
export function prepareTripCover(id: string, url: string) {
  const image = new Image();
  image.fetchPriority = "high";
  const sources = uploadSources(url);
  if (sources) {
    image.sizes = "100vw";
    image.srcset = sources;
  }
  image.src = url;
  if (!image.decode) return;
  const ready = Promise.race([
    image.decode().catch(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, 64)),
  ]);
  pending = { id, ready };
  void ready.then(() => {
    if (pending?.ready === ready) pending = undefined;
  });
}
export function pendingTripCover(id: string) {
  return pending?.id === id ? pending.ready : undefined;
}
