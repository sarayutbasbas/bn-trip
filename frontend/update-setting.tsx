import { Toast } from "@/src/components/ui/toast";
import { SettingLabel } from "@/src/components/ui/setting-label";
import { AppButton } from "@/src/components/ui/buttons";
import { useOnline } from "@/src/components/online-controls";
import { useEffect, useState, useSyncExternalStore } from "react";
import { RefreshCw } from "lucide-react";
import { version } from "../package.json";
import { build, checkUpdate, subscribeUpdates, updateStatus } from "./updates";

const labels = {
  idle: ["", ""],
  checking: ["กำลังตรวจสอบ…", "Checking…"],
  installing: ["กำลังดาวน์โหลดเวอร์ชันใหม่…", "Downloading update…"],
  current: ["เป็นเวอร์ชันล่าสุดแล้ว", "Up to date"],
  ready: [
    "อัปเดตพร้อมแล้ว แอปจะเปิดใหม่เมื่อซิงก์เสร็จและหยุดใช้งานชั่วครู่",
    "Update ready. The app will restart when synced and idle.",
  ],
  offline: ["เชื่อมต่ออินเทอร์เน็ตเพื่อตรวจสอบ", "Connect to the internet to check."],
  failed: ["ตรวจสอบไม่สำเร็จ ลองอีกครั้ง", "Update check failed. Try again."],
  unsupported: [
    "เบราว์เซอร์นี้ไม่รองรับการอัปเดต",
    "Updates are unavailable in this browser.",
  ],
};
export function UpdateSetting({ english }: { english: boolean }) {
  const status = useSyncExternalStore(subscribeUpdates, updateStatus);
  const online = useOnline();
  const busy = status === "checking" || status === "installing";
  return (
    <article className="card app-update-setting" aria-busy={busy}>
      <div className="setting-row">
        <SettingLabel
          icon={RefreshCw}
          tone="settings-documents-icon"
          title={english ? "Update app" : "อัปเดตแอป"}
        >
          <small>
            {english ? "Version" : "เวอร์ชัน"} {version}
            {build && " · " + build}
          </small>
          <small role="status">
            {labels[online ? status : "offline"][english ? 1 : 0]}
          </small>
        </SettingLabel>
        <AppButton
          onlineOnly
          variant="setting"
          type="button"
          disabled={busy || status === "ready" || status === "unsupported"}
          onClick={() => void checkUpdate()}
        >
          {busy
            ? english
              ? "Updating…"
              : "กำลังตรวจสอบ…"
            : status === "ready"
              ? english
                ? "Ready"
                : "พร้อมแล้ว"
              : english
                ? "Check for updates"
                : "ตรวจสอบอัปเดต"}
        </AppButton>
      </div>
    </article>
  );
}

export function UpdatePrompt() {
  const status = useSyncExternalStore(subscribeUpdates, updateStatus);
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    if (status !== "ready" || !navigator.onLine) return;
    // A worker can also change after a registration repair. Do not announce
    // that as an app upgrade unless the version endpoint confirms it.
    const controller = new AbortController();
    let hide: number | undefined;
    void fetch("/version.json?nonce=" + Date.now(), {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((latest) => {
        if (
          controller.signal.aborted ||
          !latest ||
          !/^\d+\.\d+\.\d+$/.test(latest.version) ||
          latest.version === version
        )
          return;
        setAvailable(true);
        hide = window.setTimeout(() => setAvailable(false), 4000);
      })
      .catch(() => {});
    return () => {
      controller.abort();
      clearTimeout(hide);
    };
  }, [status]);
  return available && status === "ready" ? (
    <Toast info>เวอร์ชันใหม่พร้อมใช้ จะอัปเดตเมื่อซิงก์เสร็จ</Toast>
  ) : null;
}
