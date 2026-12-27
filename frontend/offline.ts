import {
  applyResources,
  buildResource,
  resourceTarget,
  resourcePaths,
} from "./resources";
import { mergeResource, reconcile } from "./merge";
import { recordId } from "./trip-storage";
import { localDirectory } from "./local-directory";
import {
  stageImage,
  attachImages,
  documentChange,
  restoreFiles,
  sendChange,
  settleMedia,
  keepImages,
  docList,
  docPath,
  markSaved,
} from "./media";
import {
  MissingSnapshot,
  checklistChange,
  type Change,
  buildChange,
  target,
  latest,
  overlay,
} from "./changes";
import { directory, tripData, stopPreparation } from "./prepare";
import { clearPrivateOfflineData } from "@/src/components/pwa-runtime";
import { updateCurrentAccount } from "@/src/lib/client-account";

type Account = Parameters<typeof updateCurrentAccount>[0] & {
  isDemo?: boolean;
};
type RecordData = { body: string; at: number };
declare global {
  interface Window {
    readerBoot?: Promise<{
      db: IDBDatabase;
      session?: RecordData;
      queue?: Change[];
      endpoint?: string;
      dashboard?: RecordData;
    }>;
  }
}
let homeRead:
  { endpoint: string; account: string; record: RecordData } | undefined;
let startup = window.readerBoot;
delete window.readerBoot;
const database = startup!.then(({ db }) => db);
void database.catch(() => {});
let recovering: Promise<void> | undefined;
const storage = (
  operation: (store: IDBObjectStore) => IDBRequest,
  write = false,
) =>
  database
    .then(
      (db) =>
        new Promise((resolve, reject) => {
          const tx = db.transaction("reads", write ? "readwrite" : "readonly");
          const request = operation(tx.objectStore("reads"));
          tx.oncomplete = () => resolve(request.result);
          tx.onabort = () => reject(tx.error);
        }),
    )
    .catch(() => {
      window.dispatchEvent(new Event("reader:storage-error"));
      return undefined;
    });
const read = async (key: string) =>
  (await storage((s) => s.get(key))) as RecordData | undefined;
const save = (key: string, body: string) =>
  storage((s) => s.put({ body, at: Date.now() }, key), true);
const network = window.fetch.bind(window);
let owner = "";
let generation = 0;
// Only reuse reads verified in this foreground session. Never cache explicit refreshes.
const recent = new Map<string, number>();
function expireReads() {
  recent.clear();
}
window.addEventListener("online", expireReads);
window.addEventListener("routerao:synced", expireReads);
document.addEventListener("visibilitychange", expireReads);
export function recentlyRead(path: string) {
  const until = recent.get(key(new URL(path, location.origin)));
  return !pending.length && !!until && performance.now() < until;
}
const channel =
  typeof BroadcastChannel === "function"
    ? new BroadcastChannel("routerao-session")
    : null;
if (channel) channel.onmessage = () => location.reload();

async function forget(notify = true) {
  stopPreparation();
  generation++;
  expireReads();
  owner = "";
  homeRead = undefined;
  pending = [];
  profile = null;
  clearTimeout(retry);
  await Promise.all([
    storage((s) => s.clear(), true),
    clearPrivateOfflineData(),
  ]);
  if (notify) channel?.postMessage("reset");
}
let validation: Promise<void> | undefined;
async function accountFromServer(timeout: number): Promise<Account | null> {
  const response = await network("/api/me", {
    cache: "no-store",
    signal: AbortSignal.timeout(timeout),
  });
  if ([401, 403, 404].includes(response.status)) return null;
  if (!response.ok) throw Error("กรุณาเชื่อมต่ออินเทอร์เน็ตเพื่อเปิดแอปครั้งแรก");
  return response.json();
}
async function validateSaved(previous: Account) {
  let fresh: Account | null;
  try {
    fresh = await accountFromServer(5000);
  } catch {
    return;
  }
  if (owner !== previous.id) return;
  if (
    !fresh ||
    fresh.id !== previous.id ||
    !!previous.isDemo !== !!fresh.isDemo
  ) {
    await forget();
    location.replace("/");
    return;
  }
  if (JSON.stringify(previous) !== JSON.stringify(fresh)) {
    profile = fresh;
    await save("session", JSON.stringify(fresh));
    if (owner === fresh.id) updateCurrentAccount(fresh);
  }
}
export async function startSession(): Promise<Account | null> {
  const boot = await startup?.catch(() => undefined);
  startup = undefined;
  const saved =
    boot && "session" in boot ? boot.session : await read("session");
  const previous: Account | undefined = saved && JSON.parse(saved.body);
  if (!previous && !navigator.onLine)
    throw Error("กรุณาเชื่อมต่ออินเทอร์เน็ตเพื่อเปิดแอปครั้งแรก");
  const account =
    previous ||
    (await accountFromServer(7000).catch(() => {
      throw Error("กรุณาเชื่อมต่ออินเทอร์เน็ตเพื่อเปิดแอปครั้งแรก");
    }));
  if (!account) return null;
  if (!previous) await save("session", JSON.stringify(account));
  owner = account.id;
  profile = account;
  if (previous && boot?.dashboard && boot.endpoint)
    homeRead = {
      endpoint: boot.endpoint,
      account: account.id,
      record: boot.dashboard,
    };
  pending =
    previous && boot?.session
      ? (boot.queue ?? [])
      : await loadQueue().catch(() => []);
  updateCurrentAccount(account);
  if (previous && navigator.onLine)
    validation = validateSaved(previous).finally(() => {
      validation = undefined;
    });
  // The service worker can serve queued files directly from IndexedDB during recovery.
  if (pending.length)
    recovering = restoreFiles(pending)
      .catch(() => {
        notify();
      })
      .finally(() => {
        recovering = undefined;
      });
  return account;
}
function cacheable(url: URL) {
  return (
    /^\/api\/(reader|trips|trip-ideas|cards|badges|checklists|checklist-templates|checklist-master|flights|invitations|analytics)(\/|$)/.test(
      url.pathname,
    ) &&
    url.searchParams.get("page") !== "system" &&
    !/\/(file|export|import)(\/|$)/.test(url.pathname)
  );
}
function key(url: URL) {
  const params = new URLSearchParams(url.search);
  params.sort();
  return owner + ":" + url.pathname + "?" + params;
}
let profile: Account | null = null;
let pending: Change[] = [];
let syncing = false;
let failure = "";
let blocked = "";
let blockedOp = "";
const reasons = new Map<string, string>();
let conflict:
  | {
      op: string;
      base?: string;
      updated_at: string;
      title: string;
      summary: unknown;
      local: string;
      method: string;
    }
  | undefined;
let retry: number | undefined;
let wait = 3000;
const updates =
  typeof BroadcastChannel === "function"
    ? new BroadcastChannel("routerao-outbox")
    : null;
const lastSyncKey = () => "bn-trip-offline-last-sync-" + owner;
function lastSync() {
  try {
    return Number(localStorage.getItem(lastSyncKey())) || 0;
  } catch {
    return 0;
  }
}
function confirmedSync() {
  if (!owner || pending.length) return;
  try {
    localStorage.setItem(lastSyncKey(), String(Date.now()));
  } catch {
    return;
  }
  notify();
}
const pauseKey = () => "bn-trip-offline-pause-" + owner;
function paused() {
  try {
    return localStorage.getItem(pauseKey()) === "1";
  } catch {
    return false;
  }
}
export function pauseSync(value: boolean) {
  localStorage.setItem(pauseKey(), value ? "1" : "0");
  notify();
  if (!value) void sync();
}
window.addEventListener("storage", (e) => {
  if (e.key === lastSyncKey()) notify();
  if (e.key === pauseKey()) {
    notify();
    if (!paused()) void sync();
  }
});
export const syncState = () => {
  const names = new Map<string, string>();
  for (const change of pending)
    if (change.detail?.initialTrip)
      names.set(change.trip, change.detail.initialTrip.name);
  return {
    lastSync: lastSync(),
    paused: paused(),
    items: pending.map((c) => ({
      op: c.op,
      label: c.label,
      method: c.method,
      trip: c.trip,
      name: names.get(c.trip),
      blocked: c.op === blockedOp,
      reason: reasons.get(c.op),
    })),
    count: pending.length,
    syncing,
    failure,
    blocked,
    label:
      pending.find((c) => c.op === blockedOp)?.label ||
      latest(pending, blocked)?.label,
    conflict,
  };
};
const notify = () => window.dispatchEvent(new Event("routerao:sync"));
async function loadQueue() {
  if (!owner) return [];
  const db = await database;
  return new Promise<Change[]>((resolve, reject) => {
    const request = db.transaction("outbox").objectStore("outbox").get(owner);
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}
async function persist(items: Change[]) {
  const db = await database;
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("outbox", "readwrite");
    const store = tx.objectStore("outbox");
    if (items.length) store.put(items, owner);
    else store.delete(owner);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
  expireReads();
  pending = items;
  const active = new Set(items.map((item) => item.op));
  for (const op of reasons.keys()) if (!active.has(op)) reasons.delete(op);
  updates?.postMessage(owner);
  notify();
}
function locked<T>(fn: () => Promise<T>) {
  return navigator.locks.request("routerao-queue-" + owner, fn);
}
if (updates)
  updates.onmessage = async (event) => {
    if (owner && event.data === owner) {
      expireReads();
      pending = await loadQueue();
      notify();
    }
  };
async function enqueue(
  request: Request,
  ids: NonNullable<ReturnType<typeof target>>,
  allowDirect = false,
) {
  try {
    return await locked(async () => {
      if (!profile || profile.isDemo || profile.id !== owner)
        throw Error("กรุณาเข้าสู่ระบบ");
      const queue = await loadQueue();
      if (ids.place && !ids.trip)
        ids.trip = queue.find((c) => c.id === ids.place)?.trip || "";
      const previous = latest(queue, ids.trip);
      const raw = await read(key(new URL(tripData(ids.trip), location.origin)));
      let detail = previous
        ? previous.detail
        : raw
          ? JSON.parse(raw.body)
          : undefined;
      if (!detail && !previous && !ids.place && request.method !== "POST") {
        const home = await read(
          key(new URL("/api/reader?page=dashboard", location.origin)),
        );
        const dashboard = home && JSON.parse(home.body).initialDashboard;
        const list = await read(key(new URL(directory, location.origin)));
        const rows = [
          ...(list ? JSON.parse(list.body).items : []),
          ...(dashboard?.ongoing || []),
          ...(dashboard?.upcoming || []),
          ...(dashboard?.past || []),
        ];
        const trip = rows.find((t) => t.id === ids.trip);
        if (trip)
          detail = {
            initialTrip: trip,
            initialItineraries: [],
            initialTripCards: [],
          };
      }
      if ("check" in ids && request.method === "POST") {
        const { masterItemIds } = await request.clone().json();
        if (Array.isArray(masterItemIds)) {
          if (!detail || masterItemIds.length > 200)
            throw Error("กรุณาเปิดทริปและตรวจสอบรายการ");
          const workspace = await local(
            new URL(
              "/api/trips/" + ids.trip + "/workspace?tab=checklist",
              location.origin,
            ),
          );
          if (!workspace) throw Error("กรุณาเก็บ Checklist ขณะออนไลน์ก่อน");
          const data = JSON.parse(workspace.body);
          const changes: Change[] = [];
          for (const source of new Set(masterItemIds)) {
            if (
              data.checklist.some(
                (r: { master_item_id: string }) => r.master_item_id === source,
              )
            )
              continue;
            const item = data.masterItems.find(
              (r: { id: string }) => r.id === source,
            );
            const category = data.masterCategories.find(
              (r: { id: string }) => r.id === item?.category_id,
            );
            if (!item || !category)
              throw Error("ไม่พบรายการใน Master Checklist");
            const id = crypto.randomUUID();
            changes.push({
              user: owner,
              trip: ids.trip,
              op: crypto.randomUUID(),
              id,
              entity: "check",
              method: "POST",
              body: { masterItemIds: [source] },
              revision: null,
              detail: null,
              label: item.title,
              check: {
                id,
                title: item.title,
                category_name: category.name,
                master_item_id: item.id,
                created_by: owner,
                assigned_user_id: null,
                completed_at: null,
              },
            });
          }
          if (changes.length) {
            if (previous) previous.detail = null;
            changes[changes.length - 1].detail = detail;
            await persist([...queue, ...changes]);
            if (navigator.onLine) void sync();
          }
          return Response.json(
            { items: changes.map((c) => c.check) },
            { status: 201, headers: { "X-Queued": "1" } },
          );
        }
      }
      const { change, value } =
        "document" in ids && ids.document
          ? await documentChange(
              profile,
              request,
              ids.trip,
              ids.document,
              detail,
              queue,
              (await local(new URL(docList(ids.trip), location.origin)))?.body,
            )
          : "check" in ids && ids.check
            ? await checklistChange(
                profile,
                request,
                ids.trip,
                ids.check,
                detail,
                queue,
                (
                  await local(
                    new URL(
                      "/api/trips/" + ids.trip + "/workspace?tab=checklist",
                      location.origin,
                    ),
                  )
                )?.body,
              )
            : await buildChange(profile, request, ids, detail, queue);
      // Only the newest operation needs the full display snapshot.
      for (const entry of queue)
        if (entry.trip === change.trip) entry.detail = null;
      await attachImages(change);
      await persist([...queue, change]);
      if (change.entity === "document")
        await restoreFiles([change]).catch(() =>
          window.dispatchEvent(new Event("reader:storage-error")),
        );
      if (navigator.onLine) void sync();
      return Response.json(value, {
        status: request.method === "POST" ? 201 : 200,
        headers: { "X-Queued": "1" },
      });
    });
  } catch (error) {
    if (
      allowDirect &&
      error instanceof MissingSnapshot &&
      !pending.length &&
      navigator.onLine
    )
      return null;
    return Response.json(
      { error: error instanceof Error ? error.message : "บันทึกในเครื่องไม่สำเร็จ" },
      { status: 422 },
    );
  }
}
async function refreshTrip(trip: string) {
  const paths =
    trip === owner
      ? ["/api/reader?page=dashboard", "/api/reader?page=ideas"]
      : [tripData(trip), directory, "/api/reader?page=dashboard"];
  if (
    trip === owner ||
    !pending.some(
      (c) => c.entity === "trip" && c.trip === trip && c.method === "DELETE",
    )
  )
    paths.push(...resourcePaths(pending, trip));
  if (
    pending.some((c) => c.trip === trip && c.entity === "check") &&
    latest(pending, trip)?.detail
  )
    paths.push("/api/trips/" + trip + "/workspace?tab=checklist");
  if (
    pending.some((c) => c.entity === "document" && c.trip === trip) &&
    latest(pending, trip)?.detail
  )
    paths.push(docList(trip));
  for (const path of paths) {
    const url = new URL(path, location.origin);
    const response = await network(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    if (response.status === 404 && path === tripData(trip)) {
      await storage((store) => store.delete(key(url)), true);
      const prefix = owner + ":/api/trips/" + trip;
      await storage(
        (store) => store.delete(IDBKeyRange.bound(prefix, prefix + "\uffff")),
        true,
      );
      continue;
    }
    if (
      !response.ok ||
      (response.headers.get("X-Account-Id") &&
        response.headers.get("X-Account-Id") !== owner)
    )
      throw Error();
    const text = await response.text();
    if (!(await save(key(url), text))) throw Error();
    if (path === tripData(trip)) {
      const payload = JSON.parse(text);
      if (pending.some((c) => c.trip === trip && c.images))
        await keepImages(payload).catch(() =>
          window.dispatchEvent(new Event("reader:storage-error")),
        );
      for (const op of pending.filter(
        (c) => c.entity === "document" && c.trip === trip,
      )) {
        const docUrl = new URL(
          "/api/reader?page=document&id=" + trip + "&document=" + op.id,
          location.origin,
        );
        await storage((store) => store.delete(key(docUrl)), true);
      }
      for (const [suffix, value] of [
        ["", payload.initialTrip],
        ["/itineraries", payload.initialItineraries],
      ]) {
        await save(
          key(new URL("/api/trips/" + trip + suffix, location.origin)),
          JSON.stringify(value),
        );
      }
    }
  }
}
export async function sync() {
  if (recovering) await recovering;
  if (validation) await validation;
  if (paused() || syncing || !navigator.onLine || !owner || !pending.length)
    return;
  clearTimeout(retry);
  syncing = true;
  failure = "";
  blocked = "";
  blockedOp = "";
  conflict = undefined;
  notify();
  const account = owner;
  try {
    await navigator.locks.request("routerao-sync-" + account, async () => {
      const queue = await loadQueue();
      // Keep creation order across resources: a later expense may use a new card.
      const failed = new Set<string>();
      const receipts = new Map<string, string>();
      for (const change of queue) {
        if (paused()) return;
        const trip = change.trip;
        if (failed.has(trip)) continue;
        if (account !== owner || !navigator.onLine) throw Error();
        let response: Response;
        try {
          response = await sendChange(change, network);
          if (
            response.status === 409 &&
            (change.baseline || change.entity === "resource")
          ) {
            const issue = await response.clone().json();
            const merged =
              change.entity === "resource"
                ? mergeResource(change, issue.conflict?.base)
                : await reconcile(change, network, issue.conflict?.updated_at);
            // Preserve the operation ID so a lost response can be replayed safely.
            if (merged) {
              await locked(async () => {
                if (owner !== account) throw Error();
                const current = await loadQueue();
                const target = current.find((c) => c.op === change.op);
                if (!target) throw Error();
                Object.assign(target, {
                  body: merged.body,
                  revision: merged.revision,
                  baseline: merged.baseline,
                  previous: undefined,
                });
                recheckChildren(change, [...queue, ...current]);
                await persist(current);
              });
              response = await sendChange(merged, network);
            }
          }
        } catch (error) {
          reasons.set(change.op, "การเชื่อมต่อขาดช่วง · จะลองอีกครั้ง");
          throw error;
        }
        if (response.ok && change.entity === "document" && change.attachment) {
          const receipt = await response.json();
          if (receipt.revision) receipts.set(change.op, receipt.revision);
        }
        if (response.ok) reasons.delete(change.op);
        else reasons.set(change.op, "เซิร์ฟเวอร์ตอบกลับ " + response.status);
        if (!response.ok) {
          if (response.status >= 500 || response.status === 429) throw Error();
          const issue = await response.json();
          failure = issue.error || "ซิงก์ไม่สำเร็จ";
          reasons.set(change.op, failure);
          if (response.status === 409 && issue.conflict) {
            const body = change.body;
            const local =
              change.method === "DELETE"
                ? "ลบรายการนี้"
                : String(
                    body.name || body.title || body.placeName || change.label,
                  );
            const meta =
              body.costItems ||
              body.budgetThb ||
              change.doc?.original_filename ||
              body.completed;
            conflict = {
              ...issue.conflict,
              op: change.op,
              method: change.method,
              local: local + describe(meta),
            };
          }
          if (!issue.conflict) conflict = undefined;
          blocked = trip;
          blockedOp = change.op;
          failed.add(trip);
        }
      }
      for (const trip of new Set(queue.map((c) => c.trip))) {
        if (failed.has(trip)) continue;
        const group = queue.filter((c) => c.trip === trip);
        await refreshTrip(trip);
        await settleMedia(group, false, receipts);
        await locked(async () => {
          if (owner !== account) return;
          const current = await loadQueue();
          const done = new Set(group.map((c) => c.op));
          await persist(current.filter((c) => !done.has(c.op)));
          if (!failed.size && !pending.length) confirmedSync();
        });
        window.dispatchEvent(new Event("routerao:synced"));
        if (trip !== owner && group.some((c) => c.entity === "resource")) {
          const saved = await local(new URL(tripData(trip), location.origin));
          if (saved && owner === account)
            window.dispatchEvent(
              new CustomEvent("routerao:travel-updated", {
                detail: JSON.parse(saved.body),
              }),
            );
        }
        wait = 3000;
      }
    });
  } catch {
    failure = "การเชื่อมต่อขัดข้อง จะลองใหม่อัตโนมัติ";
  } finally {
    syncing = false;
    notify();
    if (!paused() && pending.length && !blocked && navigator.onLine) {
      retry = window.setTimeout(sync, wait);
      wait = Math.min(60000, wait * 2);
    }
  }
}
export function describe(value: unknown) {
  if (value == null) return "";
  if (Array.isArray(value))
    return " · " + value.map((c) => c.key + " ฿" + c.value).join(", ");
  return (
    " · " +
    (typeof value === "boolean"
      ? value
        ? "เสร็จแล้ว"
        : "ยังไม่เสร็จ"
      : String(value))
  );
}
// Later edits were drafted against the local row, before merging the remote fields.
function recheckChildren(change: Change, queue: Change[]) {
  for (const child of queue)
    if (
      child.previous === change.op &&
      child.method === "PATCH" &&
      (child.baseline || child.entity === "resource")
    )
      delete child.previous;
}
export async function keepLocal() {
  const selected = conflict;
  if (!selected || syncing || !navigator.onLine) return;
  if (!confirm("ยืนยันใช้การเปลี่ยนแปลงในเครื่องกับรายการนี้แทนข้อมูลบนเซิร์ฟเวอร์?")) return;
  try {
    await locked(async () => {
      const queue = await loadQueue();
      const change = queue.find((c) => c.op === selected.op);
      if (!change) return;
      if (change.entity === "resource") {
        const merged = mergeResource(change, selected.base, true);
        if (merged) change.body = merged.body;
        else change.body.base = selected.base;
      } else {
        if (change.baseline) {
          const merged = await reconcile(
            change,
            network,
            selected.updated_at,
            true,
          );
          if (!merged) throw Error();
          Object.assign(change, merged);
        }
        change.revision = selected.updated_at;
      }
      delete change.previous;
      recheckChildren(change, queue);
      await persist(queue);
    });
  } catch {
    failure = "ตรวจสอบข้อมูลล่าสุดไม่ได้ · เชื่อมต่อแล้วซิงก์อีกครั้ง";
    reasons.set(selected.op, failure);
    notify();
    return;
  }
  await sync();
}
export async function discardBlocked() {
  const trip = blocked;
  if (!trip || syncing || !navigator.onLine) return;
  const selected = pending.find(
    (c) =>
      c.op === conflict?.op || (c.entity === "resource" && c.op === blockedOp),
  );
  const ids = new Set(
    pending
      .filter(
        (c) =>
          c.trip === trip &&
          (!selected || (c.id === selected.id && c.entity === selected.entity)),
      )
      .map((c) => c.op),
  );
  if (
    !confirm(
      selected
        ? "ใช้ข้อมูลบนเซิร์ฟเวอร์และยกเลิกการแก้ไขเฉพาะรายการนี้ในเครื่อง?"
        : "ใช้ข้อมูลบนเซิร์ฟเวอร์แทนและทิ้งการเปลี่ยนแปลงที่ค้างอยู่ของทริปนี้?",
    )
  )
    return;
  try {
    await refreshTrip(trip);
    await settleMedia(
      pending.filter((c) => ids.has(c.op)),
      true,
    );
    await locked(async () => {
      const queue = await loadQueue();
      const remaining = queue.filter((c) => !ids.has(c.op));
      const last = latest(remaining, trip);
      if (selected && selected.entity !== "resource" && last) {
        const fresh = await read(key(new URL(tripData(trip), location.origin)));
        if (!fresh) throw Error();
        const server: import("./changes").Detail = JSON.parse(fresh.body);
        const detail = latest(queue, trip)?.detail;
        if (detail) {
          if (selected.entity === "trip")
            detail.initialTrip = server.initialTrip;
          if (selected.entity === "place") {
            detail.initialItineraries = detail.initialItineraries.filter(
              (r) => r.id !== selected.id,
            );
            const row = server.initialItineraries.find(
              (r) => r.id === selected.id,
            );
            if (row) detail.initialItineraries.push(row);
          }
          if (selected.entity === "document") {
            for (const row of detail.initialItineraries) {
              row.documents = (row.documents || []).filter(
                (d) => d.id !== selected.id,
              );
              const doc = server.initialItineraries
                .find((r) => r.id === row.id)
                ?.documents?.find((d) => d.id === selected.id);
              if (doc) row.documents.push(doc);
            }
          }
          last.detail = detail;
        }
      }
      await persist(remaining);
    });
    location.reload();
  } catch {
    failure = "ยังโหลดข้อมูลจากเซิร์ฟเวอร์ไม่ได้";
    notify();
  }
}
async function local(url: URL, fallback = false) {
  if (
    url.pathname === "/api/trips" &&
    url.searchParams.get("mode") === "list" &&
    (fallback || !navigator.onLine || pending.length)
  ) {
    const list = await localDirectory(url, (u) => read(key(u)), pending);
    if (list) return list;
  }
  const warm = homeRead;
  homeRead = undefined;
  let raw =
    warm &&
    warm.account === owner &&
    url.pathname + url.search === warm.endpoint
      ? warm.record
      : await read(key(url));
  if (
    !raw &&
    url.pathname === "/api/trips" &&
    url.searchParams.get("mode") === "dashboard"
  ) {
    const home = await read(
      key(new URL("/api/reader?page=dashboard", location.origin)),
    );
    if (home)
      raw = {
        body: JSON.stringify(JSON.parse(home.body).initialDashboard),
        at: home.at,
      };
  }
  const match = url.pathname.match(/^\/api\/trips\/([^/]+)(\/itineraries)?$/);
  if (!raw && match) {
    const saved = await read(key(new URL(tripData(match[1]), location.origin)));
    if (saved)
      raw = {
        body: JSON.stringify(
          JSON.parse(saved.body)[
            match[2] ? "initialItineraries" : "initialTrip"
          ],
        ),
        at: saved.at,
      };
  }
  let cached = overlay(url, raw?.body, pending);
  const isTrip =
    url.pathname === "/api/reader" && url.searchParams.get("page") === "trip";
  const travel = url.pathname.match(
    /^\/api\/trips\/([^/]+)\/(cards|flights|insurance|accommodations)$/,
  );
  if (
    !cached &&
    travel &&
    pending.some(
      (c) => c.entity === "trip" && c.method === "POST" && c.id === travel[1],
    )
  ) {
    cached = JSON.stringify(
      travel[2] === "flights"
        ? {
            segments: [],
            referenceData: { airports: [], airlines: [] },
            documentUploadMode: "server",
          }
        : travel[2] === "insurance"
          ? { insurance: null, documentUploadMode: "server" }
          : [],
    );
  }
  if (cached && (isTrip || travel?.[2] === "cards")) {
    const cards = await read(key(new URL("/api/cards", location.origin)));
    if (cards && (!raw || cards.at >= raw.at)) {
      const model = JSON.parse(cached);
      const tripCards: Record<string, unknown>[] =
        (isTrip ? model.initialTripCards : model) || [];
      const others = tripCards.filter((c) => !c.is_own && c.owner_id !== owner);
      const mine = JSON.parse(cards.body).map((c: Record<string, unknown>) => ({
        ...tripCards.find((old) => old.id === c.id),
        ...c,
        is_own: true,
        owner_id: owner,
        owner_name: profile?.display_name,
        owner_avatar_url: profile?.avatar_url,
      }));
      cached = JSON.stringify(
        isTrip
          ? { ...model, initialTripCards: [...mine, ...others] }
          : [...mine, ...others],
      );
    }
  }
  if (!cached && url.pathname === "/api/trip-ideas") {
    const saved = await read(
      key(new URL("/api/reader?page=ideas", location.origin)),
    );
    if (saved) cached = JSON.stringify(JSON.parse(saved.body).initialIdeas);
  }
  if (
    cached &&
    url.pathname.endsWith("/workspace") &&
    url.searchParams.get("tab") === "checklist"
  ) {
    const masterUrl = new URL("/api/checklist-master", location.origin);
    const master = await read(key(masterUrl));
    const workspace = JSON.parse(cached);
    const source =
      master && master.at >= (raw?.at || 0)
        ? master.body
        : JSON.stringify({
            categories: workspace.masterCategories || [],
            items: workspace.masterItems || [],
          });
    const fresh = JSON.parse(applyResources(masterUrl, source, pending)!);
    cached = JSON.stringify({
      ...workspace,
      masterCategories: fresh.categories,
      masterItems: fresh.items,
    });
  }
  const body = applyResources(url, cached, pending);
  return body ? { body, at: raw?.at || Date.now() } : undefined;
}
export const snapshot = (path: string) => local(new URL(path, location.origin));
// Share concurrent, identical reads only. Each caller owns its abort signal and response.
const flights = new Map<
  string,
  { response: Promise<Response>; users: number; controller: AbortController }
>();
async function sharedRead(request: Request, signal: AbortSignal) {
  signal.throwIfAborted();
  const id = JSON.stringify([
    owner,
    generation,
    request.url,
    request.credentials,
    request.cache,
    [...request.headers],
  ]);
  let entry = flights.get(id);
  if (!entry) {
    const controller = new AbortController();
    const response = network(request, { signal: controller.signal });
    entry = { controller, response, users: 0 };
    flights.set(id, entry);
  }
  entry.users++;
  let rejectAbort: (reason: unknown) => void;
  const interrupted = new Promise<never>((_, reject) => {
    rejectAbort = reject;
  });
  const stop = () => rejectAbort(signal.reason);
  signal.addEventListener("abort", stop, { once: true });
  try {
    const result = await Promise.race([entry.response, interrupted]);
    return entry.users === 1 ? result : result.clone();
  } finally {
    signal.removeEventListener("abort", stop);
    if (!--entry.users) {
      flights.delete(id);
      if (signal.aborted) entry.controller.abort();
    }
  }
}
export function enableReads() {
  window.addEventListener("online", sync);
  window.addEventListener("focus", sync);
  window.addEventListener("pageshow", sync);
  void sync();
  window.fetch = async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.origin !== location.origin || !url.pathname.startsWith("/api/"))
      return network(request);
    if (validation && navigator.onLine && request.method !== "GET") {
      await validation;
      if (!owner) throw Error("Session changed");
    }
    if (
      request.headers.get("X-Tab-Read") === "1" &&
      request.method === "GET" &&
      ["/api/invitations", "/api/cards"].includes(url.pathname) &&
      recentlyRead(request.url)
    ) {
      const saved = await local(url);
      request.signal.throwIfAborted();
      if (saved && recentlyRead(request.url))
        return new Response(saved.body, {
          headers: { "Content-Type": "application/json" },
        });
    }
    if (recovering && request.method !== "GET") await recovering;
    const media =
      url.pathname.startsWith("/api/uploads/") ||
      url.pathname.endsWith("/file");
    if (media && request.method === "GET") return network(request);
    if (
      url.pathname === "/api/uploads" &&
      request.method === "POST" &&
      profile &&
      !profile.isDemo &&
      (!navigator.onLine || pending.length)
    )
      return stageImage(request);
    const kind = resourceTarget(url.pathname, request.method);
    if (
      kind &&
      profile &&
      !profile.isDemo &&
      (!navigator.onLine || pending.length)
    ) {
      try {
        return await locked(async () => {
          if (!profile || owner !== profile.id) throw Error("กรุณาเข้าสู่ระบบ");
          const queue = await loadQueue();
          const { change, value } = await buildResource(
            profile,
            kind,
            request,
            queue,
            async (path) => (await local(new URL(path, location.origin)))?.body,
          );
          await attachImages(change);
          await persist([...queue, change]);
          if (navigator.onLine) void sync();
          return Response.json(value, {
            status: request.method === "POST" ? 201 : 200,
            headers: { "X-Queued": "1" },
          });
        });
      } catch (error) {
        return Response.json(
          { error: error instanceof Error ? error.message : "บันทึกไม่สำเร็จ" },
          { status: 422 },
        );
      }
    }
    const ids = target(url.pathname, request.method);
    if (ids && profile && !profile.isDemo) {
      const json = request.headers
        .get("content-type")
        ?.includes("application/json")
        ? await request.clone().text()
        : "";
      const documentWrite = "document" in ids && ids.document &&
        (request.method === "POST" || request.method === "PATCH");
      const body = json && (request.method === "POST" || documentWrite)
        ? JSON.parse(json)
        : null;
      // A private Blob PUT already transferred the bytes. Finalize through
      // the authenticated document route, not the multipart offline queue.
      const finalizeBlob = documentWrite && body?.blobUrl && body?.pathname;
      // Imports and idea conversions have additional server-side effects.
      if (
        !finalizeBlob &&
        (!body?.masterItemIds || !navigator.onLine || pending.length) &&
        !body?.sourceIdeaId
      ) {
        const direct =
          navigator.onLine &&
          !pending.length &&
          !json.includes("/api/uploads/offline-");
        const result = await enqueue(
          direct ? request.clone() : request,
          ids,
          direct,
        );
        if (result) return result;
      }
      // Only fall back to a direct write before any mutation has been sent.
      if (navigator.onLine) {
        const session = await network("/api/me", {
          cache: "no-store",
          signal: AbortSignal.timeout(3500),
        });
        if (!session.ok || (await session.json()).id !== owner)
          return Response.json({ error: "กรุณาเข้าสู่ระบบอีกครั้ง" }, { status: 401 });
      }
    }
    const logout = url.pathname === "/api/auth/logout";
    if (logout) {
      await locked(async () => {
        if (syncing || (await loadQueue()).length)
          throw Error("ยังมีรายการรอซิงก์ กรุณาซิงก์ก่อนออกจากระบบ");
        await forget(false);
      });
    }
    const cacheKey = key(url);
    const current = generation;
    const canRead =
      Boolean(owner) && request.method === "GET" && cacheable(url);
    let response: Response;
    try {
      if (!navigator.onLine) throw new TypeError("Offline");
      const list =
        canRead &&
        url.pathname === "/api/trips" &&
        url.searchParams.get("mode") === "list";
      const signal =
        list && typeof AbortSignal.any === "function"
          ? AbortSignal.any([request.signal, AbortSignal.timeout(4500)])
          : request.signal;
      response = canRead
        ? await sharedRead(request, signal)
        : await network(request, { signal });
      if (list && response.status >= 500) throw Error("Directory unavailable");
    } catch (error) {
      if (request.signal.aborted) throw error;
      if (url.pathname === "/api/me" && profile) return Response.json(profile);
      if (canRead) {
        const cached = await local(url, true);
        if (cached && current === generation)
          return new Response(cached.body, {
            headers: { "Content-Type": "application/json", "X-Offline": "1" },
          });
      }
      if (request.signal.aborted) throw error;
      return Response.json(
        {
          error:
            request.method === "GET"
              ? "ยังไม่มีข้อมูลนี้ในเครื่อง"
              : "ออฟไลน์อยู่ ยังบันทึกการเปลี่ยนแปลงไม่ได้",
        },
        { status: 503 },
      );
    }
    if (logout) channel?.postMessage("reset");
    if (
      response.ok &&
      ids &&
      "document" in ids &&
      ids.document &&
      request.method !== "POST"
    ) {
      await (
        await caches.open("bn-trip-private-documents-v1")
      ).delete(docPath(ids.trip, ids.document));
      markSaved(ids.trip, ids.document, false);
    }
    if (current !== generation) return response;
    const account = response.headers.get("X-Account-Id");
    if (owner && (response.status === 401 || (account && account !== owner))) {
      await forget();
      location.replace("/");
      throw Error("Session changed");
    }
    if (
      canRead &&
      response.status === 404 &&
      url.searchParams.get("page") === "trip" &&
      pending.some(
        (c) =>
          c.method === "POST" &&
          c.entity === "trip" &&
          c.id === url.searchParams.get("id"),
      )
    ) {
      const data = await local(url);
      if (data)
        return new Response(data.body, {
          headers: { "content-type": "application/json" },
        });
    }
    if (canRead && [403, 404].includes(response.status)) {
      await storage((s) => s.delete(cacheKey), true);
      if (url.searchParams.get("page") === "trip") {
        const id = url.searchParams.get("id");
        if (id) {
          const prefix = owner + ":/api/trips/" + id + "/";
          await storage(
            (s) => s.delete(IDBKeyRange.bound(prefix, prefix + "\uffff")),
            true,
          );
        }
      }
    }
    if (
      canRead &&
      response.ok &&
      response.headers.get("content-type")?.includes("application/json")
    ) {
      const body = await response.clone().text();
      if (current === generation) {
        const stored = await save(cacheKey, body);
        if (
          stored &&
          current === generation &&
          !pending.length &&
          (["/api/invitations", "/api/cards"].includes(url.pathname) ||
            (url.pathname === "/api/reader" &&
              ["dashboard", "settings", "analytics", "ideas"].includes(
                url.searchParams.get("page") || "",
              ) &&
              url.searchParams.size === 1) ||
            url.pathname + url.search === directory)
        )
          recent.set(cacheKey, performance.now() + 15000);
      }
      if (pending.length) {
        const merged = applyResources(
          url,
          overlay(url, body, pending),
          pending,
        );
        if (!merged) return Response.json({ error: "ลบแล้ว" }, { status: 404 });
        if (merged !== body)
          return new Response(merged, {
            headers: { "content-type": "application/json" },
          });
      }
    }
    if (
      !logout &&
      request.method !== "GET" &&
      response.ok &&
      url.pathname !== "/api/flights/nearby"
    ) {
      if (
        ["POST", "PUT", "PATCH", "DELETE"].includes(request.method) &&
        /^\/api\/(trips|trip-ideas|itineraries|expenses|cards|checklist-master|settings|collaborators|invitations|me)(\/|$)/.test(
          url.pathname,
        ) &&
        response.status !== 202
      )
        confirmedSync();
      generation++;
      expireReads();
      const clips = url.pathname.match(
        /^(\/api\/trips\/[^/]+\/contents)(?:\/([^/]+))?$/,
      );
      if (clips) {
        const cacheId = key(new URL(clips[1], location.origin));
        const generationAtWrite = generation;
        const saved = await read(cacheId);
        if (saved && generation === generationAtWrite) {
          const rows: { id: string }[] = JSON.parse(saved.body).items ?? [];
          const item =
            request.method === "DELETE"
              ? null
              : (await response.clone().json()).item;
          const next = rows.filter((row) => row.id !== (item?.id ?? clips[2]));
          if (item) next.push(item);
          if (generation === generationAtWrite)
            await save(cacheId, JSON.stringify({ items: next }));
        }
        return response;
      }
      // Refresh saved screens without dropping unrelated trips if the connection fails.
      const paths = [
        "/api/reader?page=dashboard",
        "/api/trips?mode=list&status=all&type=all&sort=latest&limit=20&offset=0",
      ];
      const id = url.pathname.match(/^\/api\/trips\/([a-f0-9-]{36})/i)?.[1];
      if (id) paths.push("/api/reader?page=trip&id=" + id);
      if (url.pathname.startsWith("/api/trip-ideas"))
        paths.push("/api/reader?page=ideas");
      for (const path of paths) void fetch(path).catch(() => {});
    }
    return response;
  };
}

export async function savedReads(account: string) {
  const db = await database;
  const prefix = account + ":";
  return new Promise<Map<string, RecordData>>((resolve, reject) => {
    const records = new Map<string, RecordData>();
    const tx = db.transaction("reads");
    const cursor = tx
      .objectStore("reads")
      .openCursor(IDBKeyRange.bound(prefix, prefix + "\uffff"));
    cursor.onsuccess = () => {
      const row = cursor.result;
      if (row) {
        records.set(String(row.key).slice(prefix.length), row.value);
        row.continue();
      }
    };
    tx.oncomplete = () =>
      owner === account ? resolve(records) : reject(Error());
    tx.onabort = () => reject(tx.error);
  });
}
export async function clearWhenSynced(clear: () => Promise<void>) {
  if (!owner || !navigator.locks) throw Error("ตรวจสอบรายการซิงก์ไม่ได้");
  await locked(async () => {
    if (syncing || (await loadQueue()).length)
      throw Error("ยังมีรายการรอซิงก์ กรุณาซิงก์ก่อนล้างข้อมูล");
    await clear();
  });
}
export async function clearSavedTrip(
  account: string,
  id: string,
  cleanup: (queue: Change[]) => Promise<void>,
) {
  const clear = () =>
    (navigator.locks ? locked : async (fn: () => Promise<void>) => fn())(
      async () => {
        const queue = await loadQueue();
        if (!account || owner !== account || queue.some((c) => c.trip === id))
          throw Error();
        generation++;
        expireReads();
        await cleanup(queue);
        if (owner !== account) throw Error();
        generation++;
        expireReads();
        const db = await database;
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction("reads", "readwrite");
          const table = tx.objectStore("reads");
          const prefix = account + ":";
          const keys = table.openKeyCursor(
            IDBKeyRange.bound(prefix, prefix + "\uffff"),
          );
          keys.onsuccess = () => {
            const row = keys.result;
            if (!row) return;
            if (recordId(String(row.key).slice(prefix.length)) === id)
              table.delete(row.key);
            row.continue();
          };
          tx.oncomplete = () => resolve();
          tx.onabort = () => reject(tx.error);
        });
      },
    );
  return navigator.locks
    ? navigator.locks.request("smart-" + account, clear)
    : clear();
}
