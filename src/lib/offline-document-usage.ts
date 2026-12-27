export const OFFLINE_DOCUMENT_CACHE = "bn-trip-private-documents-v1";
export const OFFLINE_DOCUMENTS_CHANGED = "routerao:offline-documents-changed";
export type OfflineDocumentUsage = { count: number; bytes: number };

export function notifyOfflineDocumentsChanged() {
  window.dispatchEvent(new Event(OFFLINE_DOCUMENTS_CHANGED));
}

export async function readOfflineDocumentUsage(
  storage: CacheStorage,
  signal?: AbortSignal,
): Promise<OfflineDocumentUsage> {
  if (!(await storage.has(OFFLINE_DOCUMENT_CACHE)))
    return { count: 0, bytes: 0 };
  const cache = await storage.open(OFFLINE_DOCUMENT_CACHE);
  let count = 0;
  let bytes = 0;
  // Read one response at a time and stream the body instead of holding every file in memory.
  for (const request of await cache.keys()) {
    signal?.throwIfAborted();
    const response = await cache.match(request);
    if (!response) continue;
    bytes += await cachedFileSize(response, signal);
    count += 1;
  }
  return { count, bytes };
}

export function offlineDocumentMegabytes(bytes: number) {
  return (bytes / 1_000_000).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export async function cachedFileSize(response: Response, signal?: AbortSignal) {
  const recorded = Number(response.headers.get("X-Document-Bytes"));
  if (Number.isSafeInteger(recorded) && recorded > 0) return recorded;
  const length = response.headers.get("content-length");
  if (
    length &&
    !response.headers.has("content-encoding") &&
    /^\d+$/.test(length)
  )
    return Number(length);
  const reader = response.body?.getReader();
  if (!reader) return 0;
  let size = 0;
  try {
    for (;;) {
      if (signal?.aborted) {
        await reader.cancel();
        signal.throwIfAborted();
      }
      const chunk = await reader.read();
      if (chunk.done) return size;
      size += chunk.value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
}

type DocumentMetadata = { updated_at?: string; file_size: number | null };
export function documentVersion(file: DocumentMetadata) {
  return file.updated_at && file.file_size != null
    ? file.updated_at + "-" + file.file_size
    : null;
}

export function versionedDocument(response: Response, file: DocumentMetadata) {
  const version = documentVersion(file);
  if (!version) return response;
  const headers = new Headers(response.headers);
  headers.set("X-Document-Version", version);
  if (file.file_size) headers.set("X-Document-Bytes", String(file.file_size));
  return new Response(response.body, { headers });
}
