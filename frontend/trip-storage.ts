import {
  OFFLINE_DOCUMENT_CACHE,
  documentVersion,
  cachedFileSize,
  notifyOfflineDocumentsChanged,
} from "@/src/lib/offline-document-usage";
import { invalidateClientResourcesContaining } from "@/src/lib/client-resource-cache";
import { savedReads, clearSavedTrip } from "./offline";
import { mediaUrls, docPath } from "./media";

export const tripKey = (account: string, id: string) =>
  "bn-trip-offline-trip-" + account + ":" + id;
export const groups = [
  ["flights", "insurance", "accommodations", "cards"],
  ["contents", "workspace?tab=checklist", "workspace?tab=documents"],
];
export function recordId(path: string) {
  const url = new URL(path, location.origin);
  if (
    url.pathname === "/api/reader" &&
    ["trip", "document"].includes(url.searchParams.get("page") || "")
  )
    return url.searchParams.get("id");
  return url.pathname.match(/^\/api\/trips\/([^/]+)(?:\/|$)/)?.[1];
}
type Usage = {
  bytes: number;
  files: Set<string>;
  cached: Set<string>;
  paths: Set<string>;
  required: Set<string>;
  name?: string;
  ready: boolean;
  documents: Set<string>;
  versions: Map<string, string>;
  pendingPaths: string[];
};
export async function inventory(account: string, measure = true) {
  const reads = await savedReads(account);
  const rows = new Map<string, Usage>();
  const owners = new Map<string, Set<string>>();
  function row(id: string) {
    let entry = rows.get(id);
    if (!entry) {
      entry = {
        bytes: 0,
        files: new Set(),
        cached: new Set(),
        paths: new Set(),
        required: new Set(),
        ready: false,
        documents: new Set(),
        versions: new Map(),
        pendingPaths: [],
      };
      rows.set(id, entry);
    }
    return entry;
  }
  function link(id: string, data: unknown, entry?: Usage) {
    for (const path of mediaUrls(data, true)) {
      entry?.required.add(path);
      if (path.startsWith("/api/uploads/offline-")) continue;
      if (!owners.has(path)) owners.set(path, new Set());
      owners.get(path)!.add(id);
    }
  }
  for (const [path, { body }] of reads) {
    const id = recordId(path);
    if (!id && !path.startsWith("/api/trips?")) continue;
    const data = JSON.parse(body);
    if (!id) {
      if (path.startsWith("/api/trips?"))
        for (const item of data?.items || []) link(item.id, item);
      continue;
    }
    const entry = row(id);
    entry.paths.add(path);
    entry.name ||= data?.initialTrip?.name;
    entry.bytes += new TextEncoder().encode(body).byteLength;
    link(id, data, entry);
    for (const doc of data?.documents || []) {
      const path = new URL(doc.file_url || docPath(id, doc.id), location.origin)
        .pathname;
      entry.documents.add(path);
      const version = documentVersion(doc);
      if (version && !path.startsWith("/api/uploads/"))
        entry.versions.set(path, version);
      entry.required.add(path);
      if (!owners.has(path)) owners.set(path, new Set());
      owners.get(path)!.add(id);
    }
  }
  const cache = await caches.open(OFFLINE_DOCUMENT_CACHE);
  for (const request of await cache.keys()) {
    const path = new URL(request.url).pathname;
    const trip = recordId(path);
    const ids = trip ? [trip] : [...(owners.get(path) || [])];
    if (!ids.length) continue;
    let bytes = 0;
    let version: string | null = null;
    if (measure || ids.some((id) => rows.get(id)?.versions.has(path))) {
      const response = await cache.match(request);
      if (!response) continue;
      if (!response.ok) continue;
      version = response.headers.get("X-Document-Version");
      if (measure) bytes = await cachedFileSize(response);
    }
    for (const id of ids) {
      const entry = row(id);
      entry.bytes += bytes;
      entry.cached.add(path);
      if (!entry.versions.has(path) || version === entry.versions.get(path))
        entry.files.add(path);
    }
  }
  for (const [id, entry] of rows) {
    const expected = [
      "/api/reader?id=" + id + "&page=trip",
      ...groups
        .flat()
        .map(
          (p) => "/api/trips/" + id + "/" + p + (p.includes("?") ? "" : "?"),
        ),
    ];
    entry.pendingPaths = expected.filter((path) => !entry.paths.has(path));
    entry.ready = !entry.pendingPaths.length;
  }
  return { rows, owners, cache };
}
export async function removeTrip(account: string, id: string) {
  await clearSavedTrip(account, id, async (queue) => {
    const { rows, owners, cache } = await inventory(account, false);
    const queued = mediaUrls(queue, true);
    localStorage.setItem(tripKey(account, id), "skip");
    localStorage.removeItem("bn-trip-offline-prepared-" + account);
    for (const path of rows.get(id)?.cached || []) {
      if ((owners.get(path)?.size || 0) > 1 || queued.has(path)) continue;
      await cache.delete(path, { ignoreSearch: true, ignoreVary: true });
    }
    localStorage.removeItem("bn-trip-offline-documents:" + id);
    invalidateClientResourcesContaining("trip:" + id + ":");
    notifyOfflineDocumentsChanged();
  });
}

export function readiness(entry?: Usage) {
  const total = 1 + groups.flat().length;
  const photos = [...(entry?.required || [])].filter(
    (path) => !entry?.documents.has(path),
  );
  const docs = [...(entry?.documents || [])];
  const count = (paths: string[]) =>
    paths.filter((path) => entry?.files.has(path)).length;
  const data = entry ? total - entry.pendingPaths.length : 0;
  const complete =
    data === total &&
    count(photos) === photos.length &&
    count(docs) === docs.length;
  return {
    data,
    total,
    photos: photos.length,
    savedPhotos: count(photos),
    docs: docs.length,
    savedDocs: count(docs),
    complete,
  };
}
