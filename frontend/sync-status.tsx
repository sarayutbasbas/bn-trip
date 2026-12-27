import { Notice } from "@/src/components/ui/toast";
import { AppButton } from "@/src/components/ui/buttons";
import { OnlineButton } from "@/src/components/online-controls";
import { createPortal } from "react-dom";
import { BottomSheet } from "@/src/components/bottom-sheet";
import { useEffect, useState } from "react";
import { CloudUpload, CloudCheck, CloudAlert } from "lucide-react";
import {
  syncState,
  pauseSync,
  sync,
  discardBlocked,
  keepLocal,
  describe,
} from "./offline";

function SyncTime({ at, english = false }: { at: number; english?: boolean }) {
  if (!at)
    return (
      <small>
        {english ? "No sync recorded on this device" : "ยังไม่มีประวัติซิงก์บนเครื่องนี้"}
      </small>
    );
  const date = new Date(at);
  return (
    <small>
      {english ? "Last synced " : "ซิงก์สำเร็จล่าสุด "}
      <time dateTime={date.toISOString()}>
        {date.toLocaleString(english ? "en-GB" : "th-TH", {
          dateStyle: "medium",
          timeStyle: "medium",
        })}
      </time>
    </small>
  );
}
export function SyncSummary({ english }: { english: boolean }) {
  const [state, setState] = useState(syncState);
  useEffect(() => {
    const update = () => setState(syncState());
    window.addEventListener("routerao:sync", update);
    update();
    return () => window.removeEventListener("routerao:sync", update);
  }, []);
  const t = (th: string, en: string) => (english ? en : th);
  const Icon = state.failure
    ? CloudAlert
    : state.count || state.syncing
      ? CloudUpload
      : CloudCheck;
  const label = state.failure
    ? t("ซิงก์ไม่สำเร็จ", "Sync failed")
    : state.syncing
      ? t("กำลังซิงก์", "Syncing")
      : state.count
        ? state.paused
          ? t("พักการซิงก์", "Paused")
          : t("รอซิงก์", "Pending")
        : t("ไม่มีรายการรอซิงก์", "No pending changes");
  return (
    <div className="sync-summary" role="status">
      <Icon size={21} aria-hidden="true" />
      <div>
        <strong>
          {label}
          {state.count ? " · " + state.count : ""}
        </strong>
        <SyncTime at={state.lastSync} english={english} />
      </div>
    </div>
  );
}
export function SyncStatus() {
  const [state, setState] = useState(syncState);
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => {
    let timer: number | undefined;
    let count = syncState().count;
    const update = () => {
      const next = syncState();
      if (count && !next.count) {
        setOpen(false);
        setDone(true);
        clearTimeout(timer);
        timer = window.setTimeout(() => setDone(false), 3200);
      }
      count = next.count;
      if (next.failure && next.blocked) setOpen(false);
      setState(next);
    };
    window.addEventListener("routerao:sync", update);
    update();
    return () => {
      clearTimeout(timer);
      window.removeEventListener("routerao:sync", update);
    };
  }, []);
  if (!state.count && !done) return null;
  return (
    <Notice className="sync-notice" priority={open || state.failure ? 5 : 1.5}>
      <button
        className="sync-pill"
        aria-label={!state.count ? "ซิงก์แล้ว" : undefined}
        disabled={!state.count}
        onClick={() => setOpen(true)}
      >
        {!state.count ? (
          <CloudCheck />
        ) : state.failure ? (
          <CloudAlert />
        ) : (
          <CloudUpload />
        )}
        <strong
          className={!state.count || state.syncing ? "sr-only" : undefined}
        >
          {!state.count
            ? "ซิงก์แล้ว"
            : state.paused
              ? "พักซิงก์ " + state.count
              : state.syncing
                ? "กำลังซิงก์…"
                : "รอซิงก์ " + state.count}
        </strong>
      </button>
      {open &&
        state.count > 0 &&
        createPortal(
          <BottomSheet title="สถานะการซิงก์" onClose={() => setOpen(false)}>
            <SyncTime at={state.lastSync} />
            <p>บันทึกในเครื่องแล้ว {state.count} รายการ</p>
            <div className="smart-list">
              {state.items.map((item, i) => (
                <div key={item.op}>
                  <strong>
                    {i + 1}.{" "}
                    {item.method === "DELETE"
                      ? "ลบ"
                      : item.method === "POST"
                        ? "เพิ่ม"
                        : "แก้ไข"}{" "}
                    · {item.label}
                  </strong>
                  <small>
                    {item.name}{" "}
                    {item.reason ||
                      (item.blocked
                        ? "ต้องตรวจสอบ"
                        : state.paused
                          ? "พักไว้"
                          : "รอซิงก์")}
                  </small>
                </div>
              ))}
            </div>
            <p>
              {state.paused
                ? "พักซิงก์ " + state.count + " รายการในเครื่อง"
                : "แอปจะซิงก์อัตโนมัติเมื่อเชื่อมต่ออินเทอร์เน็ต"}
            </p>
            <AppButton variant="quiet" onClick={() => pauseSync(!state.paused)}>
              {state.paused ? "ซิงก์ต่อ" : "พักการซิงก์"}
            </AppButton>
            <AppButton
              onlineOnly
              variant="primary"
              disabled={state.paused || state.syncing}
              onClick={() => void sync()}
            >
              ซิงก์ตอนนี้
            </AppButton>
          </BottomSheet>,
          document.body,
        )}
      {state.failure && (
        <>
          <p>
            {state.label && state.label + " · "}
            {state.failure}
          </p>
          {state.conflict && (
            <div className="sync-compare">
              <p>
                <b>ในเครื่อง</b> {state.conflict.local}
              </p>
              <p>
                <b>บนเซิร์ฟเวอร์</b> {state.conflict.title}
                {describe(state.conflict.summary)}
              </p>
              <OnlineButton onClick={() => void keepLocal()}>
                {state.conflict.method === "DELETE"
                  ? "ยืนยันลบรายการที่เปลี่ยน"
                  : "ใช้ข้อมูลในเครื่อง"}
              </OnlineButton>
            </div>
          )}
          <OnlineButton
            onClick={() => (state.paused ? pauseSync(false) : void sync())}
          >
            ลองอีกครั้ง
          </OnlineButton>
          {state.blocked && (
            <OnlineButton onClick={() => void discardBlocked()}>
              ใช้ข้อมูลจากเซิร์ฟเวอร์
            </OnlineButton>
          )}
        </>
      )}
    </Notice>
  );
}
