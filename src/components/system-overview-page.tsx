"use client";

import { AnimalAvatar } from "./ui/animal-avatar";
import { SearchField } from "./ui/search-field";
import { AppButton, BackButton } from "@/src/components/ui/buttons";
import { OnlineButton } from "@/src/components/online-controls";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Cloud,
  Database,
  Files,
  ShieldCheck,
  RefreshCw,
  Users,
  HardDrive,
  ChevronDown,
  Info,
  Luggage,
} from "lucide-react";
import "./system-overview.css";
import { FetchSkeleton } from "./fetch-skeleton";
import type { AccountStorageReport } from "@/src/lib/account-storage";

type Metric = {
  id: string;
  label: string;
  usedBytes: number | null;
  limitBytes: number | null;
  percent: number | null;
  status: string;
  detail: string;
  itemCount?: number;
};
type Providers = { metrics: Metric[]; updatedAt: string };
function bytes(value: number | null) {
  if (value === null) return "—";
  if (value <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(
    Math.floor(Math.log(value) / Math.log(1024)),
    units.length - 1,
  );
  return `${(value / 1024 ** index).toLocaleString("th-TH", { maximumFractionDigits: 2 })} ${units[index]}`;
}

async function fetchAdminData<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.any([signal, AbortSignal.timeout(28000)]),
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || "โหลดข้อมูลไม่สำเร็จ");
  return payload;
}
function requestError(reason: unknown) {
  return reason instanceof Error && reason.name !== "TimeoutError"
    ? reason.message
    : "ใช้เวลานานเกินไป กรุณาลองอีกครั้ง";
}
function useAdminData<T>(url: string) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);
  const load = async () => {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setLoading(true);
    setError("");
    try {
      const payload = await fetchAdminData<T>(url, controller.signal);
      if (!controller.signal.aborted) setData(payload);
    } catch (reason) {
      if (!controller.signal.aborted) setError(requestError(reason));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };
  useEffect(() => {
    const controller = new AbortController();
    active.current = controller;
    fetchAdminData<T>(url, controller.signal)
      .then((payload) => {
        if (!controller.signal.aborted) setData(payload);
      })
      .catch((reason) => {
        if (!controller.signal.aborted) setError(requestError(reason));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => active.current?.abort();
  }, [url]);
  return { data, loading, error, load };
}

export function SystemOverviewPage() {
  const accounts = useAdminData<AccountStorageReport>(
    "/api/admin/accounts-usage",
  );
  const providers = useAdminData<Providers>("/api/admin/storage-usage");
  const [search, setSearch] = useState("");
  const filtered = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase();
    return (accounts.data?.accounts || []).filter((account) =>
      `${account.displayName} ${account.email || ""}`
        .toLocaleLowerCase()
        .includes(keyword),
    );
  }, [accounts.data, search]);
  const busy = accounts.loading || providers.loading;
  const report = accounts.data;
  return (
    <div className="app-shell flow-shell dashboard-page-shell system-page-shell">
      <main>
        <div className="screen system-screen">
          <header className="system-heading">
            <BackButton href="/settings" aria-label="กลับหน้าตั้งค่า" />
            <div>
              <h1>ภาพรวมระบบ</h1>
              <small>
                <ShieldCheck size={14} /> เฉพาะผู้ดูแลระบบ
              </small>
            </div>
            <AppButton
              onlineOnly
              variant="toolbar"
              type="button"
              className="system-refresh"
              disabled={busy}
              aria-label="รีเฟรชภาพรวมระบบ"
              onClick={() => {
                void accounts.load();
                void providers.load();
              }}
            >
              <RefreshCw size={19} className={busy ? "is-refreshing" : ""} />
            </AppButton>
          </header>
          {accounts.loading && !report ? (
            <FetchSkeleton rows={3} label="กำลังอ่านข้อมูลบัญชีและพื้นที่…" />
          ) : null}
          {accounts.error && (
            <div className="system-error" role="alert">
              <p>{accounts.error}</p>
              <OnlineButton
                type="button"
                onClick={() => void accounts.load()}
                disabled={accounts.loading}
              >
                ลองอีกครั้ง
              </OnlineButton>
            </div>
          )}
          {report && (
            <>
              <section className="system-summary-grid" aria-label="ยอดรวมระบบ">
                <article className="system-hero">
                  <small>
                    <Luggage size={16} /> ทริปทั้งหมด
                  </small>
                  <strong>
                    {report.totals.trips.toLocaleString()} <span>ทริป</span>
                  </strong>
                  <p>เล็งไว้ {report.totals.ideas.toLocaleString()} ทริป</p>
                </article>
                <article className="is-mint">
                  <small>
                    <Users size={16} /> บัญชีทั้งหมด
                  </small>
                  <strong>{report.totals.accounts.toLocaleString()}</strong>
                  <p>บัญชีผู้ใช้</p>
                </article>
                <article className="is-blue">
                  <small>
                    <Files size={16} /> ไฟล์ในระบบ
                  </small>
                  <strong>{bytes(report.totals.fileBytes)}</strong>
                  <p>
                    {!report.inventory.available
                      ? "ยังอ่านไม่ได้"
                      : report.totals.fileCount.toLocaleString() +
                        " ไฟล์" +
                        (report.inventory.complete ? "" : " · บางส่วน")}
                  </p>
                </article>
              </section>
              <div className="system-stamp">
                <span>
                  {report.inventory.backend === "blob"
                    ? "Vercel Blob"
                    : "Local storage"}
                </span>
                <time dateTime={report.updatedAt}>
                  อัปเดต{" "}
                  {new Date(report.updatedAt).toLocaleString("th-TH", {
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </time>
              </div>
              {!report.inventory.complete && (
                <p className="system-warning" role="status">
                  ตรวจพื้นที่ไฟล์ยังไม่ครบ ตัวเลขที่อ่านได้เป็นเพียงบางส่วน
                  ไม่ใช่ยอดรวมทั้งหมด กรุณารีเฟรชอีกครั้ง
                </p>
              )}
            </>
          )}
          <section className="system-providers">
            <h2>
              <HardDrive size={19} /> พื้นที่จัดเก็บตามบริการ
            </h2>
            {providers.loading && !providers.data ? (
              <FetchSkeleton rows={3} label="กำลังตรวจสอบบริการ…" />
            ) : null}
            {providers.error && (
              <div className="system-error" role="alert">
                <p>{providers.error}</p>
                <OnlineButton
                  type="button"
                  onClick={() => void providers.load()}
                  disabled={providers.loading}
                >
                  ลองอีกครั้ง
                </OnlineButton>
              </div>
            )}
            <div className="system-services">
              {providers.data?.metrics.map((metric) => {
                const Icon =
                  metric.id === "neon"
                    ? Database
                    : metric.id === "blob"
                      ? Files
                      : Cloud;
                const percentage =
                  metric.percent === null
                    ? null
                    : Math.min(100, Math.max(0, metric.percent));
                return (
                  <details
                    key={metric.id}
                    data-provider={metric.id}
                    data-status={metric.status}
                    data-high={
                      percentage !== null && percentage >= 90 ? "" : undefined
                    }
                  >
                    <summary>
                      <span className="provider-symbol">
                        <Icon size={19} />
                      </span>
                      <span className="provider-label">
                        {metric.label}
                        <small>
                          {metric.status === "unavailable"
                            ? "ไม่พร้อมใช้งาน"
                            : metric.status === "estimated"
                              ? "ค่าประมาณ"
                              : "ข้อมูลล่าสุด"}
                          {percentage !== null &&
                            percentage >= 90 &&
                            (percentage === 100
                              ? " · เต็มแล้ว"
                              : " · ใกล้เต็ม")}
                        </small>
                      </span>
                      {percentage !== null && (
                        <b>{metric.percent?.toFixed(1)}%</b>
                      )}
                      <ChevronDown size={16} className="service-chevron" />
                      <span className="provider-usage">
                        <strong>{bytes(metric.usedBytes)}</strong>
                        <span>
                          {metric.limitBytes !== null
                            ? "จาก " + bytes(metric.limitBytes)
                            : "ไม่ระบุโควตา"}
                        </span>
                      </span>
                      {percentage !== null && (
                        <span
                          className="provider-track"
                          role="progressbar"
                          aria-label={metric.label}
                          aria-valuenow={percentage}
                          aria-valuemin={0}
                          aria-valuemax={100}
                        >
                          <i style={{ width: percentage + "%" }} />
                        </span>
                      )}
                    </summary>
                    <p>
                      {metric.detail}
                      {metric.itemCount !== undefined &&
                        " · " + metric.itemCount.toLocaleString() + " ไฟล์"}
                    </p>
                  </details>
                );
              })}
            </div>
          </section>
          {report && (
            <section className="system-accounts">
              <h2>
                <Users size={19} /> พื้นที่แต่ละบัญชี{" "}
                <span>{filtered.length.toLocaleString()}</span>
              </h2>
              <p className="system-caption">
                เรียงจากพื้นที่มากไปน้อย · นับตามเจ้าของทริป
              </p>
              <SearchField
                value={search}
                onChange={setSearch}
                placeholder="ค้นหาชื่อหรืออีเมล"
                label="ค้นหาบัญชี"
              />
              <div className="system-account-list">
                {filtered.map((account) => (
                  <article className="card system-account" key={account.id}>
                    <header>
                      <span className="system-account-avatar">
                        <AnimalAvatar id={account.id} />
                      </span>
                      <div>
                        <h3>{account.displayName}</h3>
                        <p>{account.email || "ไม่มีอีเมล"}</p>
                      </div>
                    </header>
                    <small>
                      {account.tripCount} ทริป · {account.ideaCount}{" "}
                      ทริปที่เล็งไว้
                    </small>
                    <dl>
                      <div>
                        <dt>ข้อมูลระบบ ≈</dt>
                        <dd>{bytes(account.dataBytes)}</dd>
                      </div>
                      <div>
                        <dt>
                          ไฟล์{!report.inventory.complete ? " (บางส่วน)" : ""}
                        </dt>
                        <dd>{bytes(account.fileBytes)}</dd>
                      </div>
                    </dl>
                    <footer>
                      {account.fileCount} ไฟล์ที่ตรวจพบ
                      {account.missingFileCount > 0 && (
                        <span>
                          {" "}
                          · ยังตรวจขนาดไม่ได้ {account.missingFileCount} ไฟล์
                        </span>
                      )}
                    </footer>
                  </article>
                ))}
              </div>
              {!filtered.length && (
                <div className="card system-empty">
                  {search
                    ? "ไม่พบบัญชีที่ตรงกับคำค้นหา"
                    : "ยังไม่มีบัญชีในระบบ"}
                </div>
              )}
              <details className="card system-method">
                <summary>
                  <Info size={17} /> วิธีคำนวณพื้นที่จัดเก็บ{" "}
                  <ChevronDown size={16} />
                </summary>
                <p>
                  ข้อมูลระบบ ≈ ผลรวมขนาดแถวข้อมูลของบัญชีและทริปที่เป็นเจ้าของ
                  ไม่รวม index, พื้นที่ว่าง, ข้อมูลระบบและพื้นที่ส่วนกลาง
                  จึงไม่เท่ากับ NeonDB ทั้งก้อน
                </p>
                <p>
                  ไฟล์รวมรูปปก รูปแพลน ไทม์ไลน์ ที่พัก และเอกสารของทริป
                  รวมถึงทริปที่เล็งไว้ ไฟล์เดียวกันในบัญชีเดียวไม่นับซ้ำ
                  และไม่นับเพิ่มตามผู้ร่วมทริป
                </p>
                <p>
                  ไฟล์ที่ยังจับคู่กับบัญชีไม่ได้:{" "}
                  {bytes(report.totals.unmatchedBytes)} (
                  {report.totals.unmatchedCount} ไฟล์)
                  อาจเป็นไฟล์เก่าหรืออัปโหลดแล้วแต่ยังไม่บันทึก
                  ไม่ได้ลบไฟล์เหล่านี้
                </p>
                {report.totals.sharedFileCount > 0 && (
                  <p>
                    มี {report.totals.sharedFileCount} ไฟล์ใช้งานร่วมข้ามบัญชี
                    แสดงในแต่ละบัญชีที่ใช้ แต่ยอดไฟล์ทั้งระบบนับเพียงครั้งเดียว
                  </p>
                )}
                <p>
                  เป็นขนาดที่ตรวจพบ ไม่ใช่ยอดเรียกเก็บเงิน ·
                  รายการไฟล์อาจแคชสูงสุด 30 วินาที
                </p>
              </details>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
