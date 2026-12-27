import { version } from "../package.json";
import { isPreparing } from "./prepare";
import { syncState } from "./offline";

type Status =
  | "idle"
  | "checking"
  | "installing"
  | "current"
  | "ready"
  | "offline"
  | "failed"
  | "unsupported";
export const build = new URL(import.meta.url).pathname.match(
  /\/index-([\w-]+)\.js$/,
)?.[1];
const installed = version + "/" + build;
const expectedKey = "routerao:expected-release";
let expected = "";
let status: Status = "idle";
try {
  const wanted = sessionStorage.getItem(expectedKey);
  if (wanted) status = wanted === installed ? "current" : "failed";
  sessionStorage.removeItem(expectedKey);
} catch {
  /* Storage may be restricted. */
}
const listeners = new Set<() => void>();
export const updateStatus = (): Status => status;
export function subscribeUpdates(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function publish(next: Status) {
  status = next;
  listeners.forEach((fn) => fn());
}

export async function checkUpdate() {
  if (["checking", "installing", "ready"].includes(status)) return;
  if (!navigator.serviceWorker) return publish("unsupported");
  if (!navigator.onLine) return publish("offline");
  publish("checking");
  try {
    const workers = navigator.serviceWorker;
    const timeout = AbortSignal.timeout(30000);
    const response = await fetch("/version.json?nonce=" + Date.now(), {
      cache: "no-store",
      signal: timeout,
    });
    if (!response.ok) throw Error();
    const latest = await response.json();
    if (
      !/^\d+\.\d+\.\d+$/.test(latest.version) ||
      !/^[\w-]+$/.test(latest.build) ||
      !latest.build
    )
      throw Error();
    expected = latest.version + "/" + latest.build;
    const existing = await workers.getRegistration();
    const registration =
      existing ??
      (await workers.register("/sw.js", { updateViaCache: "none" }));
    if (existing && !registration.installing && !registration.waiting)
      await registration.update();
    if (updateStatus() === "ready") return;
    const candidate = registration.installing || registration.waiting;
    if (candidate) {
      publish("installing");
      await new Promise<void>((resolve, reject) => {
        const done = () => {
          if (
            !timeout.aborted &&
            !["activated", "redundant"].includes(candidate.state)
          )
            return;
          candidate.removeEventListener("statechange", done);
          timeout.removeEventListener("abort", done);
          if (candidate.state === "activated") resolve();
          else reject(Error());
        };
        timeout.addEventListener("abort", done);
        candidate.addEventListener("statechange", done);
        done();
      });
    }
    if (updateStatus() === "ready") return;
    if (!registration.active) throw Error();
    if (expected !== installed) scheduleRestart();
    else publish("current");
  } catch {
    if (updateStatus() !== "ready")
      publish(navigator.onLine ? "failed" : "offline");
  }
}

let scheduleRestart = () => publish("failed");

// Activate the new shell immediately, but only restart a quiet client.
export function watchUpdates() {
  if (!("serviceWorker" in navigator)) return;
  const workers = navigator.serviceWorker;
  let controlled = !!workers.controller;
  // Login may replace the document between activation and clients.claim().
  if (!controlled) {
    void workers.ready.then((reg) => {
      if (!workers.controller) reg.active?.postMessage("CLAIM_APP");
    });
    for (const delay of [2000, 6000]) {
      setTimeout(async () => {
        if (workers.controller || !navigator.onLine) return;
        try {
          const current = await workers.getRegistration();
          if (current?.active) current.active.postMessage("CLAIM_APP");
          else if (!current?.installing)
            await workers.register("/sw.js", { updateViaCache: "none" });
        } catch {
          /* A later online event can retry installation. */
        }
      }, delay);
    }
  }
  let lastAction = Date.now();
  const edited = new Set<Element>();
  for (const type of [
    "input",
    "pointerdown",
    "keydown",
    "touchstart",
    "scroll",
  ]) {
    window.addEventListener(
      type,
      (e) => {
        lastAction = Date.now();
        if (
          type === "input" &&
          e.target instanceof Element &&
          !e.target.matches('input[type="search"]')
        )
          edited.add(e.target);
      },
      { capture: true, passive: true },
    );
  }
  // A submit event precedes validation and durable storage. Keep the guard
  // until the editor is actually removed or reset.
  document.addEventListener(
    "reset",
    (event) => {
      for (const field of edited)
        if (event.target instanceof Element && event.target.contains(field))
          edited.delete(field);
    },
    true,
  );
  workers.addEventListener("controllerchange", () => {
    if (!controlled) {
      controlled = true;
      return;
    }
    scheduleRestart();
  });
  scheduleRestart = () => {
    if (status === "ready") return;
    publish("ready");
    const timer = setInterval(() => {
      for (const field of edited) if (!field.isConnected) edited.delete(field);
      const queue = syncState();
      if (
        document.hidden ||
        !navigator.onLine ||
        edited.size ||
        document.querySelector(
          '[aria-busy="true"] form, form [aria-busy="true"], [data-saving="true"]',
        ) ||
        queue.count ||
        queue.syncing ||
        isPreparing() ||
        Date.now() - lastAction < 5000 ||
        document.querySelector(
          "#launch,.sheet-open,.confirm-open,.route-progress,[aria-modal=true],dialog[open],.modal,:focus:is(input,textarea,[contenteditable])",
        )
      )
        return;
      clearInterval(timer);
      try {
        if (expected && expected !== installed)
          sessionStorage.setItem(expectedKey, expected);
      } catch {
        /* Verification unavailable in restricted storage. */
      }
      location.reload();
    }, 1500);
  };
  void workers
    .register("/sw.js", { updateViaCache: "none" })
    .then((reg) => {
      const check = () => {
        if (!document.hidden && navigator.onLine)
          void reg.update().catch(() => {});
      };
      document.addEventListener("visibilitychange", check);
      window.addEventListener("online", check);
      setInterval(check, 3600000);
    })
    .catch(() => {});
}
