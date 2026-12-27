import { compressImageFile } from "@/src/lib/client-image-compression";
import { MissingSnapshot } from "./changes";
import { validateDocument } from "@/src/lib/document-storage";
import {
  OFFLINE_DOCUMENT_CACHE,
  documentVersion,
  versionedDocument,
  notifyOfflineDocumentsChanged,
} from "@/src/lib/offline-document-usage";
import type { Account, Change, Detail } from "./changes";

export const staging = "bn-trip-private-staged-v1";
export const docPath = (trip: string, id: string) =>
  "/api/trips/" + trip + "/documents/" + id + "/file";
export const docList = (trip: string) =>
  "/api/trips/" + trip + "/workspace?tab=documents";
export type Doc = {
  id: string;
  trip_id: string;
  title: string;
  original_filename: string;
  mime_type: string;
  file_size: number;
  itinerary_id: string | null;
  updated_at?: string;
  created_at: string;
};
// WebKit private contexts cannot persist Blob objects reliably in IndexedDB.
export type Attachment = {
  bytes: ArrayBuffer;
  type: string;
  name: string;
  purpose: string;
};
const asBlob = (file: Attachment) =>
  new Blob([file.bytes], { type: file.type });
const imagePrefix = "/api/uploads/offline-";
const fileResponse = (file: Attachment) =>
  new Response(file.bytes, {
    headers: {
      "Content-Type": file.type,
      "Content-Length": String(file.bytes.byteLength),
      "X-Content-Type-Options": "nosniff",
    },
  });
async function optimizeImage(file: File) {
  if (file.size < 350 * 1024) return file;
  try {
    const small = await compressImageFile(file, {
      maxWidth: 1920,
      maxHeight: 1920,
      quality: 0.82,
      minQuality: 0.72,
      targetBytes: 560 * 1024,
      suffix: "offline",
    });
    return small.size < file.size ? small : file;
  } catch {
    return file;
  }
}
export async function stageImage(request: Request) {
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (
      !(file instanceof File) ||
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      !file.size ||
      file.size > 8 * 1024 * 1024
    )
      return Response.json(
        { error: "เลือกรูป JPG, PNG หรือ WebP ไม่เกิน 8 MB" },
        { status: 400 },
      );
    const url = imagePrefix + crypto.randomUUID() + ".webp";
    const compact = await optimizeImage(file);
    const response = fileResponse({
      bytes: await compact.arrayBuffer(),
      type: compact.type,
      name: compact.name,
      purpose: "cover",
    });
    response.headers.set(
      "X-Purpose",
      form.get("purpose") === "trip-plan" ? "trip-plan" : "cover",
    );
    await (await caches.open(staging)).put(url, response);
    return Response.json(
      { url },
      { status: 201, headers: { "X-Queued": "1" } },
    );
  } catch {
    return Response.json(
      { error: "เก็บรูปไม่ได้ กรุณาตรวจสอบพื้นที่ว่าง" },
      { status: 507 },
    );
  }
}
export function mediaUrls(data: unknown, all = false) {
  const urls = new Set<string>();
  JSON.stringify(data, (_, v) => {
    if (
      typeof v === "string" &&
      (v.startsWith(imagePrefix) ||
        (all && /^\/api\/uploads\/[a-f0-9-]+\.(webp|jpg|png)$/i.test(v)))
    )
      urls.add(v);
    return v;
  });
  return urls;
}
export async function attachImages(change: Change) {
  for (const path of mediaUrls(change.body)) {
    const saved = await (await caches.open(staging)).match(path);
    if (!saved) throw Error("ไม่พบรูปที่เลือก กรุณาเลือกรูปอีกครั้ง");
    (change.images ??= {})[path] = {
      bytes: await saved.arrayBuffer(),
      type: saved.headers.get("Content-Type") || "image/webp",
      name: "offline.webp",
      purpose: saved.headers.get("X-Purpose") || "cover",
    };
  }
}
export async function documentChange(
  account: Account,
  request: Request,
  trip: string,
  id: string,
  detail: Detail | undefined,
  queue: Change[],
  raw?: string,
) {
  if (!detail) throw new MissingSnapshot("กรุณาเปิดทริปขณะออนไลน์ก่อน");
  const method = request.method;
  const old: Doc | undefined =
    raw && JSON.parse(raw).documents?.find((doc: Doc) => doc.id === id);
  const previous = queue
    .slice()
    .reverse()
    .find((c) => c.id === id)?.op;
  if (method !== "POST" && (!old || (!old.updated_at && !previous)))
    throw new MissingSnapshot("กรุณาอัปเดตรายการเอกสารขณะออนไลน์ก่อน");
  if (method !== "POST" && detail.initialTrip.access_role === "view")
    throw Error("ไม่มีสิทธิ์แก้ไขเอกสาร");
  const form = request.headers
    .get("content-type")
    ?.includes("multipart/form-data")
    ? await request.formData()
    : null;
  const body =
    method === "DELETE"
      ? {}
      : form
        ? Object.fromEntries(form)
        : await request.json();
  const file = form?.get("file");
  delete body.file;
  if (method !== "DELETE" && (!body.title?.trim() || body.title.length > 180))
    throw Error("กรุณาตั้งชื่อเอกสาร");
  if (file instanceof File) {
    const error = validateDocument(file.type, file.size);
    if (error) throw Error(error);
  } else if (method === "POST") throw Error("กรุณาเลือกไฟล์");
  const doc: Doc | undefined =
    method === "DELETE"
      ? undefined
      : {
          id,
          trip_id: trip,
          title: body.title.trim(),
          original_filename:
            file instanceof File ? file.name : old!.original_filename,
          mime_type: file instanceof File ? file.type : old!.mime_type,
          file_size: file instanceof File ? file.size : old!.file_size,
          created_at: old?.created_at || new Date().toISOString(),
          updated_at: old?.updated_at,
          itinerary_id: body.itineraryId || old?.itinerary_id || null,
        };
  const change: Change = {
    id,
    trip,
    op: crypto.randomUUID(),
    user: account.id,
    entity: "document",
    method,
    body,
    previous,
    revision: old?.updated_at || null,
    label: detail.initialTrip.name + " · " + (doc?.title || old?.title),
    doc,
    detail: structuredClone(detail),
  };
  if (file instanceof File)
    change.attachment = {
      bytes: await file.arrayBuffer(),
      type: file.type,
      name: file.name,
      purpose: "document",
    };
  for (const row of change.detail!.initialItineraries) {
    row.documents = (row.documents || []).filter((item) => item.id !== id);
    if (doc?.itinerary_id === row.id) row.documents.push(doc);
  }
  return { change, value: doc || { ok: true } };
}
export async function restoreFiles(list: Change[]) {
  if (!list.length) return;
  const cache = await caches.open(staging);
  // Image URLs are immutable. For documents only the newest edit needs staging.
  const seen = new Set<string>();
  for (const change of [...list].reverse()) {
    for (const [path, image] of Object.entries(change.images || {})) {
      if (seen.has(path)) continue;
      seen.add(path);
      if (await cache.match(path)) continue;
      const response = fileResponse(image);
      response.headers.set("X-Purpose", image.purpose);
      await cache.put(path, response);
    }
    if (
      change.entity !== "document" ||
      (!change.attachment && change.method !== "DELETE")
    )
      continue;
    const path = docPath(change.trip, change.id);
    if (seen.has(path)) continue;
    seen.add(path);
    if ((await cache.match(path))?.headers.get("X-Offline-Op") === change.op)
      continue;
    const response =
      change.method === "DELETE"
        ? new Response(null, { status: 404 })
        : fileResponse(change.attachment!);
    response.headers.set("X-Offline-Op", change.op);
    await cache.put(path, response);
  }
}
export function uploadBody(operation: unknown, file?: Attachment) {
  if (!file)
    return {
      body: JSON.stringify(operation),
      headers: { "Content-Type": "application/json" },
    };
  const form = new FormData();
  form.set("operation", JSON.stringify(operation));
  form.set("file", asBlob(file), file.name);
  form.set("purpose", file.purpose);
  return { body: form };
}
export async function sendChange(change: Change, network: typeof fetch) {
  const {
    baseline,
    detail,
    label,
    check,
    attachment,
    images,
    doc,
    ...payload
  } = change;
  void baseline;
  void detail;
  void label;
  void check;
  void doc;
  const send = (op: unknown, file?: Attachment) =>
    network("/api/sync", {
      method: "POST",
      ...uploadBody(op, file),
      signal: AbortSignal.timeout(file ? 120000 : 25000),
    });
  const replacements = new Map<string, string>();
  for (const [path, image] of Object.entries(images || {})) {
    const id = path.slice(imagePrefix.length, -5);
    const response = await send(
      {
        entity: "image",
        user: change.user,
        op: id,
        id,
        trip: change.trip,
        method: "POST",
        revision: null,
        body: {},
      },
      image,
    );
    if (!response.ok) return response;
    const { media_url } = await response.json();
    replacements.set(path, media_url);
  }
  if (replacements.size)
    payload.body = JSON.parse(
      JSON.stringify(
        payload.body,
        (_, value) => replacements.get(value) || value,
      ),
    );
  if (attachment) {
    const form = uploadBody(payload, attachment).body as FormData;
    for (const [key, value] of Object.entries(payload.body))
      if (
        typeof value === "string" &&
        ["title", "itineraryId", "flightSegmentId"].includes(key)
      )
        form.set(key, value);
    return network("/api/sync", {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(120000),
    });
  }
  return send(payload);
}
async function keepFile(
  cache: Cache,
  path: string,
  signal?: AbortSignal,
  doc?: { updated_at?: string; file_size: number | null },
) {
  signal?.throwIfAborted();
  const image = path.startsWith("/api/uploads/");
  const version = doc && !image ? documentVersion(doc) : null;
  const saved = await cache.match(path);
  if (
    saved?.ok &&
    (image || (version && saved.headers.get("X-Document-Version") === version))
  )
    return;

  const fresh = await fetch(path + "?offline-refresh=1", {
    cache: "no-store",
    signal,
  });
  if (
    !fresh.ok ||
    fresh.status === 206 ||
    fresh.headers.get("Content-Type")?.includes("text/html")
  )
    throw Error("ดาวน์โหลดไฟล์ไม่สำเร็จ");
  if (
    path.startsWith("/api/uploads/") &&
    /^image\/(webp|jpeg|png)/.test(fresh.headers.get("content-type") || "")
  ) {
    const file = new File([await fresh.blob()], "image", {
      type: fresh.headers.get("content-type")!,
    });
    const optimized = await optimizeImage(file);
    await cache.put(
      path,
      new Response(optimized, {
        headers: {
          "Content-Type": optimized.type,
          "Content-Length": String(optimized.size),
        },
      }),
    );
    return;
  }
  await cache.put(path, doc ? versionedDocument(fresh, doc) : fresh);
}
export async function keepDocument(
  path: string,
  doc: { updated_at?: string; file_size: number | null },
  signal: AbortSignal,
) {
  await keepFile(await caches.open(OFFLINE_DOCUMENT_CACHE), path, signal, doc);
}
export async function keepImages(data: unknown, signal?: AbortSignal) {
  const cache = await caches.open(OFFLINE_DOCUMENT_CACHE);
  for (const path of mediaUrls(data, true)) {
    if (!path.startsWith(imagePrefix)) await keepFile(cache, path, signal);
  }
}
export function markSaved(trip: string, id: string, saved: boolean) {
  const key = "bn-trip-offline-documents:" + trip;
  // Cache Storage is authoritative. Failure of the legacy index must not
  // turn a completed file write into a failed sync.
  try {
    const ids = new Set<string>(JSON.parse(localStorage.getItem(key) || "[]"));
    if (saved) ids.add(id);
    else ids.delete(id);
    localStorage.setItem(key, JSON.stringify([...ids]));
  } catch {
    window.dispatchEvent(new Event("reader:storage-error"));
  }
  notifyOfflineDocumentsChanged();
}
export async function settleMedia(
  group: Change[],
  discard = false,
  receipts = new Map<string, string>(),
) {
  const cache = await caches.open(OFFLINE_DOCUMENT_CACHE);
  const temp = await caches.open(staging);
  for (const c of group) {
    if (c.entity !== "document") continue;
    const path = docPath(c.trip, c.id);
    if (!discard && c.attachment) {
      await cache.put(
        path,
        versionedDocument(fileResponse(c.attachment), {
          updated_at: receipts.get(c.op),
          file_size: c.attachment.bytes.byteLength,
        }),
      );
      markSaved(c.trip, c.id, true);
    }
    if (discard || c.method === "DELETE") {
      await cache.delete(path);
      markSaved(c.trip, c.id, false);
    }
    await temp.delete(path);
  }
  notifyOfflineDocumentsChanged();
}
