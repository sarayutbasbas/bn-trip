import { Notice } from "@/src/components/ui/toast";
import { SettingLabel } from "@/src/components/ui/setting-label";
import { AppButton } from "@/src/components/ui/buttons";

import { SyncSummary } from "./sync-status";
import { keepImages, keepDocument, docPath, markSaved } from "./media";
import { useState, useSyncExternalStore } from "react";
import { CloudDownload } from "lucide-react";
import {
  readiness,
  groups,
  inventory,
  removeTrip,
  tripKey,
} from "./trip-storage";
import type { Trip } from "@/src/components/bn-trip-app";
import { createPortal } from "react-dom";
import { BottomSheet } from "@/src/components/bottom-sheet";
import { useEffect } from "react";
import { snapshot, syncState } from "./offline";

export const directory =
  "/api/trips?mode=list&status=all&type=all&sort=latest&limit=20&offset=0";
export const tripData = (id: string) =>
  "/api/reader?page=trip&id=" + encodeURIComponent(id);

async function store(path: string, signal: AbortSignal) {
  const response = await fetch(path, { signal });
  if (
    !response.ok ||
    response.headers.has("X-Offline") ||
    !(await snapshot(path))
  )
    throw Error(path);
  return response.json();
}
async function prepare(
  selected: Set<string> | undefined,
  signal: AbortSignal,
  media: boolean,
  completed: Set<string>,
  report: (done: number, count: number) => void,
) {
  if (!navigator.onLine || !navigator.serviceWorker?.controller) throw Error();
  const trips = new Set<string>();
  const flags = new Set<string>();
  const shared = [
    "/api/checklist-master",
    "/api/cards",
    "/api/trip-ideas",
    ...["dashboard", "settings", "ideas", "analytics", "badges", "album"].map(
      (page) => "/api/reader?page=" + page,
    ),
  ];
  // Limit concurrent transfers on mobile, without a round trip per screen.
  for (let i = 0; i < shared.length; i += 3) {
    await Promise.all(
      shared.slice(i, i + 3).map((path) => store(path, signal)),
    );
  }
  for (let offset = 0; ;) {
    const url = new URL(directory, location.origin);
    url.searchParams.set("offset", String(offset));
    const data = await store(url.pathname + url.search, signal);
    for (const item of data.items) {
      if (selected && !selected.has(item.id)) continue;
      trips.add(item.id);
      for (const code of [
        item.country_code,
        ...(item.trip_destinations || []).map(
          (d: { countryCode?: string }) => d.countryCode,
        ),
      ]) {
        if (typeof code === "string" && /^[a-z]{2}$/i.test(code))
          flags.add(code.toLowerCase());
      }
    }
    if (!data.hasMore || !data.items.length) break;
    offset += data.items.length;
  }
  if (selected && trips.size !== selected.size) throw Error();
  for (const code of flags) await fetch("/flags/" + code + ".svg", { signal });
  let done = [...trips].filter((id) => completed.has(id)).length;
  report(done, trips.size);
  for (const id of trips) {
    if (completed.has(id)) continue;
    const prefix = "/api/trips/" + id + "/";
    const detail = await store(tripData(id), signal);
    if (media) await keepImages(detail, signal);
    for (const group of groups) {
      const rows = await Promise.all(
        group.map((path) => store(prefix + path, signal)),
      );
      if (media) {
        await keepImages(rows, signal);
        for (const row of rows) {
          for (const doc of row.documents || []) {
            const path = doc.file_url || docPath(id, doc.id);
            if (!path.startsWith("/api/")) continue;
            await keepDocument(path, doc, signal);
            markSaved(id, doc.id, true);
          }
        }
      }
    }
    completed.add(id);
    report(++done, trips.size);
  }
  return done;
}
function waitForConnection(signal: AbortSignal) {
  signal.throwIfAborted();
  if (navigator.onLine) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const finish = () => {
      window.removeEventListener("online", finish);
      signal.removeEventListener("abort", finish);
      if (signal.aborted) reject(signal.reason);
      else resolve();
    };
    window.addEventListener("online", finish);
    signal.addEventListener("abort", finish);
  });
}
let task: AbortController | undefined;
let progress = { busy: false, done: 0, total: 0, status: "" };
const listeners = new Set<() => void>();
function publish(next: typeof progress) {
  progress = next;
  listeners.forEach((notify) => notify());
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function isPreparing() {
  return !!task;
}
export function stopPreparation() {
  task?.abort();
}
function usePreparation() {
  return useSyncExternalStore(subscribe, () => progress);
}
export function PreparationNotice() {
  const { busy, done, total } = usePreparation();
  if (!busy) return null;
  return (
    <Notice className="prep-notice">
      <CloudDownload size={15} />
      เก็บทริป {total ? done + " / " + total : "…"}
    </Notice>
  );
}

export function Prepare({
  english,
  account,
}: {
  english: boolean;
  account: string;
}) {
  const [media, setMedia] = useState(false);
  const { busy, status, done, total } = usePreparation();
  const stampKey = "bn-trip-offline-prepared-" + account;
  let last = "";
  try {
    const value = localStorage.getItem(stampKey);
    if (value)
      last = new Date(Number(value)).toLocaleString(
        english ? "en-GB" : "th-TH",
        { dateStyle: "medium", timeStyle: "short" },
      );
  } catch {}
  const [open, setOpen] = useState(false);
  return (
    <article className="card offline-documents-setting offline-trips-setting">
      <SyncSummary english={english} />
      <div className="setting-row">
        <SettingLabel
          icon={CloudDownload}
          tone="settings-documents-icon"
          title={english ? "Offline trips" : "ทริปออฟไลน์"}
        >
          <small>
            {english
              ? "Save trip details on this device."
              : "เก็บข้อมูลทุกทริปไว้ในเครื่อง"}
          </small>
          <label className="offline-media-option">
            <input
              type="checkbox"
              disabled={busy}
              checked={media}
              onChange={(e) => setMedia(e.target.checked)}
            />
            {english ? "Include photos and documents" : "รวมรูปและเอกสาร"}
          </label>
          {busy && (
            <progress
              className="prep-progress"
              aria-label={english ? "Saving trips" : "กำลังเก็บทริป"}
              value={total ? done : undefined}
              max={total || 1}
            />
          )}
          <small role="status">{status}</small>
          {last && (
            <small>
              {english ? "Last completed " : "เก็บครบล่าสุด "}
              {last}
            </small>
          )}
        </SettingLabel>
        <AppButton
          onlineOnly
          variant="setting"
          allowOffline={busy}
          type="button"
          onClick={() => void run(account, english, media)}
        >
          {busy
            ? english
              ? "Stop"
              : "หยุด"
            : english
              ? "Save trips"
              : "เก็บทุกทริป"}
        </AppButton>
      </div>
      <AppButton variant="quiet" onClick={() => setOpen(true)}>
        {english ? "Manage offline trips" : "จัดการทริปออฟไลน์"}
      </AppButton>
      {open &&
        createPortal(
          <Manager
            account={account}
            english={english}
            close={() => setOpen(false)}
          />,
          document.body,
        )}
    </article>
  );
}
async function download(
  account: string,
  english: boolean,
  media: boolean,
  selected?: Set<string>,
) {
  const stampKey = "bn-trip-offline-prepared-" + account;
  if (task) {
    stopPreparation();
    return;
  }
  const controller = new AbortController();
  task = controller;
  let failed = false;
  const onFailure = () => {
    failed = true;
  };
  window.addEventListener("reader:storage-error", onFailure);
  publish({
    busy: true,
    status: english ? "Preparing…" : "กำลังเตรียมข้อมูล…",
    done: 0,
    total: 0,
  });
  let result = "";
  try {
    if (!navigator.onLine) throw Error();
    if (!navigator.serviceWorker?.controller) {
      await Promise.race([
        navigator.serviceWorker?.ready,
        new Promise((resolve) => setTimeout(resolve, 4000)),
      ]);
    }
    const completed = new Set<string>();
    let count: number;
    for (;;) {
      controller.signal.throwIfAborted();
      try {
        count = await prepare(
          selected,
          controller.signal,
          media,
          completed,
          (done, total) =>
            publish({
              busy: true,
              done,
              total,
              status: (english ? "Saved " : "บันทึกแล้ว ") + done + " / " + total,
            }),
        );
        break;
      } catch (error) {
        if (controller.signal.aborted || navigator.onLine) throw error;
        publish({
          ...progress,
          status: english
            ? "Paused · waiting for internet"
            : "พักการดาวน์โหลด · รออินเทอร์เน็ต",
        });
        await waitForConnection(controller.signal);
        publish({
          ...progress,
          status: english ? "Resuming…" : "กำลังดาวน์โหลดต่อ…",
        });
      }
    }
    controller.signal.throwIfAborted();
    const { rows } = await inventory(account, false);
    controller.signal.throwIfAborted();
    if (failed) throw Error();
    const incomplete = [...completed].filter(
      (id) => !readiness(rows.get(id)).complete,
    ).length;
    for (const id of completed) {
      const row = rows.get(id);
      if (
        !row?.ready ||
        (media && [...row.required].some((path) => !row.files.has(path)))
      )
        throw Error();
    }
    for (const id of completed)
      localStorage.setItem(tripKey(account, id), String(Date.now()));
    if (!selected) localStorage.setItem(stampKey, String(Date.now()));
    result = english
      ? "Ready offline · " + count + " trips"
      : "พร้อมอ่านออฟไลน์ " + count + " ทริป";
    if (count)
      window.dispatchEvent(
        new CustomEvent("smart-ready", {
          detail: incomplete
            ? english
              ? "Photos or documents missing · " + incomplete + " trips"
              : "รูปหรือเอกสารยังไม่ครบ " + incomplete + " ทริป · ตรวจในทริปออฟไลน์"
            : (english
                ? "Saved offline · " + count
                : "เก็บครบแล้ว · " + count + " ทริป") +
              (media
                ? english
                  ? " · Includes media"
                  : " · รวมรูปและเอกสาร"
                : ""),
        }),
      );
  } catch {
    result = controller.signal.aborted
      ? english
        ? "Stopped"
        : "หยุดแล้ว"
      : !navigator.onLine
        ? english
          ? "Reconnect and retry"
          : "เชื่อมต่ออินเทอร์เน็ตแล้วลองอีกครั้ง"
        : english
          ? "Incomplete. Check connection and storage."
          : "บันทึกไม่ครบ ตรวจสอบอินเทอร์เน็ตและพื้นที่ในเครื่อง";
    if (progress.total)
      result += " · " + progress.done + " / " + progress.total;
  } finally {
    controller.abort();
    window.removeEventListener("reader:storage-error", onFailure);
    task = undefined;
    publish({ ...progress, busy: false, status: result });
  }
}
const autoKey = (account: string) => "bn-trip-offline-auto-" + account;
async function tripList(signal: AbortSignal) {
  const trips = new Map<string, Trip>();
  for (let offset = 0; ;) {
    const response = await fetch(
      directory.replace("offset=0", "offset=" + offset),
      { signal },
    );
    if (!response.ok) throw Error();
    const data = await response.json();
    for (const trip of data.items) trips.set(trip.id, trip);
    if (!data.hasMore || !data.items.length) return [...trips.values()];
    offset += data.items.length;
  }
}
function upcoming(trip: Trip) {
  let today;
  try {
    today = Date.parse(
      new Intl.DateTimeFormat("sv-SE", {
        timeZone: trip.timezone || "Asia/Bangkok",
      }).format(new Date()),
    );
  } catch {
    return false;
  }
  const start = Date.parse(trip.start_date.slice(0, 10));
  const end = trip.return_departure_at
    ? Date.parse(trip.return_departure_at.slice(0, 10))
    : start + Math.max(trip.total_days - 1, 0) * 86400000;
  return start <= today + 7 * 86400000 && end >= today;
}
async function run(
  account: string,
  english: boolean,
  media: boolean,
  selected?: Set<string>,
  auto = false,
) {
  if (task) {
    if (!auto) stopPreparation();
    return;
  }
  async function start() {
    if (task) return;
    if (auto) {
      if (
        !navigator.onLine ||
        syncState().count ||
        document.hidden ||
        !navigator.serviceWorker?.controller ||
        localStorage.getItem(autoKey(account)) === "off"
      )
        return;
      const trips = await tripList(AbortSignal.timeout(20000));
      selected = new Set(
        trips
          .filter((t) => {
            const stamp = localStorage.getItem(tripKey(account, t.id));
            return (
              upcoming(t) &&
              stamp !== "skip" &&
              Date.now() - Number(stamp) > 43200000
            );
          })
          .map((t) => t.id),
      );
      if (
        !selected.size ||
        task ||
        localStorage.getItem(autoKey(account)) === "off" ||
        syncState().count
      )
        return;
    }
    await download(account, english, media, selected);
  }
  try {
    if (navigator.locks)
      await navigator.locks.request(
        "smart-" + account,
        { ifAvailable: true },
        (lock) => {
          if (lock) return start();
          if (!auto)
            publish({
              ...progress,
              status: english ? "Busy in another tab" : "กำลังจัดการในอีกแท็บ",
            });
        },
      );
    else await start();
  } catch {
    if (!auto)
      publish({
        ...progress,
        status: english ? "Storage unavailable" : "เข้าถึงพื้นที่ในเครื่องไม่ได้",
      });
  }
}
export function SmartSync({ account }: { account: string }) {
  const [message, setMessage] = useState("");
  useEffect(() => {
    let timer: number, hide: number;
    const ready = (event: Event) => {
      setMessage((event as CustomEvent).detail);
      clearTimeout(hide);
      hide = window.setTimeout(() => setMessage(""), 4500);
    };
    const check = () =>
      void run(
        account,
        document.documentElement.lang === "en",
        false,
        undefined,
        true,
      );
    const schedule = () => {
      clearTimeout(timer);
      timer = window.setTimeout(check, 10000);
    };
    schedule();
    const periodic = window.setInterval(check, 3600000);
    window.addEventListener("online", schedule);
    window.addEventListener("focus", schedule);
    document.addEventListener("visibilitychange", schedule);
    window.addEventListener("smart-ready", ready);
    return () => {
      clearTimeout(timer);
      clearTimeout(hide);
      clearInterval(periodic);
      window.removeEventListener("online", schedule);
      window.removeEventListener("focus", schedule);
      document.removeEventListener("visibilitychange", schedule);
      window.removeEventListener("smart-ready", ready);
    };
  }, [account]);
  return message ? <Notice className="ready-notice">{message}</Notice> : null;
}
function Manager({
  account,
  english,
  close,
}: {
  account: string;
  english: boolean;
  close: () => void;
}) {
  const t = (th: string, en: string) => (english ? en : th);
  const { busy, status } = usePreparation();
  const [automatic, setAuto] = useState(
    () => localStorage.getItem(autoKey(account)) !== "off",
  );
  const [persistent, setPersistent] = useState(() =>
    typeof navigator.storage?.persist === "function" &&
    typeof navigator.storage.persisted === "function"
      ? "check"
      : "unsupported",
  );
  const [media, setMedia] = useState(false);
  const [selected, setSelected] = useState(new Set<string>());
  const [list, setList] = useState<
    {
      id: string;
      name: string;
      date: string;
      bytes: number;
      ready: boolean;
      files: number;
      due: boolean;
      report: ReturnType<typeof readiness>;
      skip: boolean;
    }[]
  >();
  const [error, setError] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [cleanup, setCleanup] = useState("");
  async function clean() {
    setClearing(true);
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      if (
        !registration?.active ||
        registration.installing ||
        registration.waiting
      )
        throw Error();
      const channel = new MessageChannel();
      const count = await new Promise<number>((resolve, reject) => {
        const timeout = setTimeout(() => reject(Error()), 6000);
        channel.port1.onmessage = (e) => {
          clearTimeout(timeout);
          resolve(e.data);
        };
        registration.active!.postMessage("CLEAN_UNUSED", [channel.port2]);
      });
      setCleanup(t("ล้างแคชเก่าแล้ว ", "Removed unused caches · ") + count);
    } catch {
      setCleanup(
        t("ยังล้างไม่ได้ ลองใหม่อีกครั้ง", "Cleanup unavailable. Retry later."),
      );
    } finally {
      setClearing(false);
    }
  }
  const [space, setSpace] = useState<StorageEstimate>();
  const [clearing, setClearing] = useState(false);
  useEffect(() => {
    if (
      typeof navigator.storage?.persisted === "function" &&
      typeof navigator.storage?.persist === "function"
    )
      navigator.storage
        .persisted()
        .then((ok) => setPersistent(ok ? "yes" : "no"))
        .catch(() => setPersistent("unsupported"));
  }, []);
  useEffect(() => {
    if (busy || clearing) return;
    const controller = new AbortController();
    async function load() {
      if (navigator.storage?.estimate)
        setSpace(await navigator.storage.estimate().catch(() => undefined));
      const trips = await tripList(controller.signal);
      const { rows } = await inventory(account);
      const names = new Map(
        trips.map((trip) => [
          trip.id,
          { name: trip.name, date: trip.start_date.slice(0, 10) },
        ]),
      );
      for (const [id, row] of rows)
        if (!names.has(id)) names.set(id, { name: row.name || id, date: "" });
      if (controller.signal.aborted) return;
      const imminent = new Set(trips.filter(upcoming).map((trip) => trip.id));
      setList(
        [...names].map(([id, info]) => {
          const entry = rows.get(id);
          return {
            id,
            ...info,
            bytes: entry?.bytes || 0,
            due: imminent.has(id),
            report: readiness(entry),
            files: entry?.files.size || 0,
            ready: !!entry?.ready,
            skip: localStorage.getItem(tripKey(account, id)) === "skip",
          };
        }),
      );
    }
    load().catch(() => {
      if (!controller.signal.aborted) setError(true);
    });
    return () => controller.abort();
  }, [account, busy, refresh, clearing]);
  async function clear(id: string, name: string) {
    if (
      !confirm(
        t("ล้างข้อมูลออฟไลน์ของ ", "Clear offline data for ") +
          name +
          "? " +
          t(
            "ทริปบนเซิร์ฟเวอร์และแบบร่างจะยังอยู่",
            "Server data and drafts will remain.",
          ),
      )
    )
      return;
    setClearing(true);
    setError(false);
    try {
      await removeTrip(account, id);
      setSelected((old) => {
        const next = new Set(old);
        next.delete(id);
        return next;
      });
      publish({ ...progress, status: "" });
    } catch {
      setError(true);
    } finally {
      setClearing(false);
    }
  }
  return (
    <BottomSheet
      title={t("จัดการทริปออฟไลน์", "Manage offline trips")}
      onClose={close}
    >
      <div className="smart-panel">
        <label>
          <input
            type="checkbox"
            checked={automatic}
            disabled={busy || clearing}
            onChange={(e) => {
              const on = e.target.checked;
              localStorage.setItem(autoKey(account), on ? "on" : "off");
              setAuto(on);
              if (on) void run(account, english, false, undefined, true);
            }}
          />
          {t(
            "เก็บอัตโนมัติ · ระหว่างทริปและล่วงหน้า 7 วัน",
            "Auto-save current trips and those starting within 7 days",
          )}
        </label>
        <small>
          {t(
            "เมื่อเปิดแอปและมีเน็ต เฉพาะข้อมูลทริป ไม่รวมรูปและเอกสาร",
            "While online in the app. Trip data only, excluding media.",
          )}
        </small>
        {persistent === "yes" ? (
          <small>
            {t("อนุญาตให้เก็บข้อมูลถาวรแล้ว", "Persistent storage granted")}
          </small>
        ) : persistent === "unsupported" ? (
          <small>
            {t(
              "เบราว์เซอร์นี้ไม่รองรับการขอเก็บถาวร",
              "Persistent storage unavailable",
            )}
          </small>
        ) : (
          <AppButton
            variant="quiet"
            disabled={persistent === "check"}
            onClick={async () => {
              try {
                setPersistent(
                  (await navigator.storage.persist()) ? "yes" : "denied",
                );
              } catch {
                setPersistent("unsupported");
              }
            }}
          >
            {persistent === "denied"
              ? t("ยังไม่ได้รับอนุญาต · ขออีกครั้ง", "Not granted · retry")
              : t("ขอเก็บข้อมูลถาวรในเครื่อง", "Request persistent storage")}
          </AppButton>
        )}
        <small>
          {t(
            "ขนาดโดยประมาณรวมไฟล์ที่ใช้ร่วมกัน ไม่นับหน้ารวมและแบบร่าง เมื่อล้างจะหยุดเก็บอัตโนมัติสำหรับทริปนั้น",
            "Estimated sizes include shared files and exclude summaries and drafts. Clearing disables auto-save for that trip.",
          )}
        </small>
        <AppButton
          variant="quiet"
          disabled={busy || clearing}
          onClick={() => void clean()}
        >
          {t("ล้างแคชแอปที่ไม่ได้ใช้", "Clear unused app caches")}
        </AppButton>
        {cleanup && <small role="status">{cleanup}</small>}
        {space?.quota && (
          <small>
            {t("พื้นที่ว่างโดยประมาณ", "Estimated free space")}{" "}
            {Math.floor((space.quota - (space.usage || 0)) / 1048576)} MB
          </small>
        )}
        {list?.some((item) => item.due && !item.report.complete) && (
          <strong role="status">
            {t("ก่อนเดินทาง · ยังเก็บไม่ครบ", "Before departure · incomplete")}{" "}
            {list
              .filter((item) => item.due && !item.report.complete)
              .map((item) => item.name)
              .join(", ")}
          </strong>
        )}
        <div className="smart-list">
          {list?.map((item) => (
            <div key={item.id} data-smart-trip={item.id}>
              <label>
                <input
                  type="checkbox"
                  disabled={busy || clearing || !item.date}
                  checked={selected.has(item.id)}
                  onChange={() => {
                    const next = new Set(selected);
                    if (!next.delete(item.id)) next.add(item.id);
                    setSelected(next);
                  }}
                />
                <span>
                  <strong>{item.name}</strong>
                  <small>
                    {item.date} ·{" "}
                    {item.ready
                      ? t("พร้อมอ่าน", "Ready")
                      : item.skip
                        ? t("ปิดอัตโนมัติ", "Auto off")
                        : item.bytes
                          ? t("บางส่วน", "Partial")
                          : t("ยังไม่เก็บ", "Not saved")}
                  </small>
                  <small className="offline-breakdown">
                    {[
                      [t("ข้อมูล", "Data"), item.report.data, item.report.total],
                      [
                        t("รูป", "Photos"),
                        item.report.savedPhotos,
                        item.report.photos,
                      ],
                      [
                        t("เอกสาร", "Documents"),
                        item.report.savedDocs,
                        item.report.docs,
                      ],
                    ].map(([label, saved, total]) => (
                      <span key={label} data-missing={saved !== total}>
                        {label}{" "}
                        {total ? saved + "/" + total : item.ready ? "—" : "?"}
                      </span>
                    ))}
                  </small>
                  <small>
                    {item.bytes >= 1048576
                      ? (item.bytes / 1048576).toFixed(2) + " MB"
                      : Math.ceil(item.bytes / 1024) + " KB"}{" "}
                    · {item.files} {t("ไฟล์", "files")}
                  </small>
                </span>
              </label>
              {!!item.bytes && (
                <AppButton
                  variant="quiet"
                  disabled={
                    clearing ||
                    busy ||
                    syncState().items.some((op) => op.trip === item.id)
                  }
                  onClick={() => void clear(item.id, item.name)}
                >
                  {t("ล้าง", "Clear")}
                </AppButton>
              )}
            </div>
          ))}
          {!list && !error && !busy && t("กำลังตรวจพื้นที่…", "Checking storage…")}
        </div>
        {error && (
          <AppButton
            onlineOnly
            variant="quiet"
            onClick={() => {
              setError(false);
              setRefresh(refresh + 1);
            }}
          >
            {t(
              "ตรวจพื้นที่และรายการรอซิงก์ · ลองอีกครั้ง",
              "Check storage and pending changes · retry",
            )}
          </AppButton>
        )}
        <label>
          <input
            type="checkbox"
            checked={media}
            disabled={busy}
            onChange={(e) => setMedia(e.target.checked)}
          />
          {t("รวมรูปและเอกสาร", "Include photos and documents")}
        </label>
        <small role="status">{status}</small>
        <AppButton
          onlineOnly
          variant="primary"
          allowOffline={busy}
          disabled={clearing || (!busy && !selected.size)}
          onClick={() => void run(account, english, media, selected)}
        >
          {busy
            ? t("หยุด", "Stop")
            : t("เก็บที่เลือก", "Save selected") + " (" + selected.size + ")"}
        </AppButton>
      </div>
    </BottomSheet>
  );
}
