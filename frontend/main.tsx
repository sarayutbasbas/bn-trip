import { pendingTripCover } from "@/src/lib/timeline-position";
import { PullRefresh } from "./pull";
import { TabStack, type Screen } from "./tab-stack";
import "@fontsource/ibm-plex-sans-thai/thai-400.css";
import "@fontsource/ibm-plex-sans-thai/thai-500.css";
import "@fontsource/ibm-plex-sans-thai/thai-600.css";
import "@fontsource/ibm-plex-sans-thai/thai-700.css";
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "@fontsource/ibm-plex-sans/latin-700.css";
import "../app/globals.css";
import "./shell.css";
import "../src/components/ui/controls.css";
import "../src/components/ui/page-ux.css";
import "../src/components/ui/art.css";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import {
  startTransition,
  useLayoutEffect,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AppGlassScene } from "@/src/components/app-glass-scene";
import { Toast } from "@/src/components/ui/toast";

import { GlobalFormValidationDialog } from "@/src/components/form-error-dialog";
import { SyncStatus } from "./sync-status";
import { PwaRuntime } from "@/src/components/pwa-runtime";
import { UpdateSetting, UpdatePrompt } from "./update-setting";
import { watchUpdates } from "./updates";
import { LoginScreen } from "@/src/components/login-screen";
import { BNTripApp } from "@/src/components/bn-trip-app";
import { MAIN_TABS, LAST_TAB_COOKIE } from "@/src/lib/main-tabs";
import { currentRoute, positions, router, useRoute } from "./navigation";
import { recentlyRead, enableReads, snapshot, startSession } from "./offline";

type Profile = NonNullable<Awaited<ReturnType<typeof startSession>>>;
const pages: Record<string, string> = {
  "/": "dashboard",
  "/analytics": "analytics",
  "/settings": "settings",
  "/trip-ideas": "ideas",
  "/album": "album",
  "/badges": "badges",
  "/settings/system": "system",
};
import {
  SmartSync,
  Prepare,
  PreparationNotice,
  directory,
  tripData,
} from "./prepare";
function source(path: string, q: URLSearchParams) {
  if (path === "/trips" || path === "/settings/checklists") return "";
  const [, section, id, part, doc] = path.split("/");
  if (section === "trips" && id) {
    if (part === "documents" && doc)
      return (
        "/api/reader?page=document&id=" +
        encodeURIComponent(id) +
        "&document=" +
        encodeURIComponent(doc)
      );
    if (!part || ["itinerary", "expenses", "contents"].includes(part))
      return tripData(id);
  }
  if (!pages[path]) throw Error("ไม่พบหน้านี้");
  return (
    "/api/reader?page=" +
    pages[path] +
    (path === "/" && q.get("tripIdea")
      ? "&idea=" + encodeURIComponent(q.get("tripIdea")!)
      : "")
  );
}
function message(text: string, signedIn = false) {
  return (
    <main className="vite-start">
      <strong>{text}</strong>
      <button onClick={() => (signedIn ? router.refresh() : location.reload())}>
        ลองอีกครั้ง
      </button>
      <button
        onClick={() => (signedIn ? router.replace("/") : location.replace("/"))}
      >
        หน้าแรก
      </button>
    </main>
  );
}
async function screen(
  account: Profile,
  show: (node: ReactNode, sourceBody?: string) => void,
  signal: AbortSignal,
  switchingTab: boolean,
  directoryVersion: string,
  restoredBody?: string,
) {
  const path = currentRoute().pathname;
  const q = new URLSearchParams(currentRoute().search);
  if (path === "/settings/system" && !navigator.onLine)
    throw Error("ต้องเชื่อมต่ออินเทอร์เน็ตเพื่อดูภาพรวมระบบ");
  const directoryKey = "trip-filters:" + account.id;
  if (path === "/trips" && !q.size && navigator.onLine) {
    try {
      new URLSearchParams(sessionStorage.getItem(directoryKey) || "").forEach((value,key)=>q.set(key,value));
    } catch { /* private storage unavailable */ }
  }
  const endpoint = source(path, q);
  const [saved, list, cards, contents] = await Promise.all([
    endpoint && path !== "/settings/system" ? snapshot(endpoint) : undefined,
    path === "/trips" && !q.size ? snapshot(directory) : undefined,
    path === "/settings" ? snapshot("/api/cards") : undefined,
    path.endsWith("/contents") ? snapshot("/api" + path) : undefined,
  ]);
  if (signal.aborted) return;
  const demo = Boolean(account.isDemo);
  const base = { authenticated: true, demo };
  const [, , id, part, doc] = path.split("/");
  const back = q.get("returnTo") || "";
  const returnTo = /^\/trips(?:\?.*)?$/.test(back) ? back : undefined;
  async function render(body: string) {
    const data = JSON.parse(body);
    switch (path) {
      case "/": {
        const idea = data.idea;
        const preset =
          idea?.kind === "planned" && idea.target_year && idea.target_month
            ? {
                sourceIdeaId: idea.id,
                destination: idea.name,
                note: idea.note,
                countryCode: idea.country_code || undefined,
                locationIds: idea.trip_destinations.map(
                  (d: { id: string }) => d.id,
                ),
                tripDestinations: idea.trip_destinations.map(
                  (d: { nameTh: string; nameEn: string }) => ({
                    ...d,
                    searchTerms: [d.nameTh, d.nameEn].filter(Boolean),
                  }),
                ),
                coverImageUrl: idea.cover_image_url,
                coverImageUrls: idea.cover_image_urls,
                outboundDate:
                  idea.target_year +
                  "-" +
                  String(idea.target_month).padStart(2, "0") +
                  "-01",
                outboundTime: "09:00",
              }
            : null;
        return (
          <BNTripApp
            {...base}
            page="dashboard"
            initialDashboard={data.initialDashboard}
            initialTripPreset={preset}
          />
        );
      }
      case "/trips":
        return (
          <BNTripApp
            {...base}
            key={directoryVersion}
            page="trips"
            initialTripDirectory={list && JSON.parse(list.body)}
            initialTripFilters={{
              directoryKey,
              status: "",
              type: "",
              year: q.getAll("year").join(","),
              sort: "",
              q: "",
              focus: "",
              loaded: "20",
              ...Object.fromEntries(q),
            }}
          />
        );
      case "/trip-ideas": {
        const { TripIdeasPage } =
          await import("@/src/components/trip-ideas-page");
        return (
          <TripIdeasPage
            demo={demo}
            currentUserId={account.id}
            initialIdeas={data.initialIdeas}
            initialEditId={q.get("edit") || undefined}
          />
        );
      }
      case "/settings":
        return (
          <BNTripApp
            {...base}
            page="settings"
            initialCards={cards && JSON.parse(cards.body)}
            updateSettings={(english) => <UpdateSetting english={english} />}
            offlineSettings={(english) => (
              <Prepare account={account.id} english={english} />
            )}
            storageAdmin={data.storageAdmin}
          />
        );
      case "/settings/checklists": {
        const { ChecklistMasterPage } =
          await import("@/src/components/checklist-master-page");
        return (
          <ChecklistMasterPage
            demo={demo}
            returnTo={/^\/(?![\\/])/.test(back) ? back : "/settings"}
          />
        );
      }
      case "/settings/system": {
        const { SystemOverviewPage } =
          await import("@/src/components/system-overview-page");
        return <SystemOverviewPage />;
      }
      case "/analytics":
        return <BNTripApp {...base} page="analytics" {...data} />;
      case "/album":
        return <BNTripApp {...base} page="album" {...data} />;
      case "/badges": {
        const { TravelBadgesPage } =
          await import("@/src/components/travel-badges-page");
        return (
          <TravelBadgesPage
            {...data}
            initialCategory={q.get("category") || undefined}
            initialFocus={q.get("focus") || undefined}
          />
        );
      }
    }
    if (part === "documents") {
      const { DocumentViewerPage } =
        await import("@/src/components/document-viewer-page");
      return <DocumentViewerPage {...data} tripId={id} documentId={doc} />;
    }
    if (part === "contents") {
      const { TripContentsPage } =
        await import("@/src/components/trip-contents-page");
      return (
        <TripContentsPage accountId={account.id}
          demo={demo}
          trip={data.initialTrip}
          initialItems={contents && JSON.parse(contents.body).items}
        />
      );
    }
    if (!part || part === "itinerary") await pendingTripCover(id);
    const workspace = q.get("workspace"),
      view = q.get("view");
    return (
      <BNTripApp
        {...base}
        {...data}
        tripId={id}
        returnTo={returnTo}
        page={
          part === "itinerary"
            ? "timeline"
            : part === "expenses"
              ? "expenses"
              : "trip"
        }
        workspaceTab={
          workspace === "documents" || workspace === "checklist"
            ? workspace
            : undefined
        }
        tripView={
          view === "flights" || view === "insurance" || view === "stays"
            ? view
            : undefined
        }
        accommodationId={q.get("accommodation") || undefined}
      />
    );
  }
  // A restored screen already displays this exact response. Avoid parsing
  // and passing a second set of identical objects into the retained tab.
  if (!endpoint) {
    const body = path === "/trips" ? (list?.body ?? "{}") : undefined;
    if (body !== undefined && body === restoredBody) return;
    return show(await render("{}"), body);
  }
  if (saved && saved.body !== restoredBody)
    show(await render(saved.body), saved.body);
  if (!saved && part === "documents" && !navigator.onLine) {
    const workspace = await snapshot(
      "/api/trips/" + id + "/workspace?tab=documents",
    );
    const file =
      workspace &&
      JSON.parse(workspace.body).documents?.find(
        (item: { id: string }) => item.id === doc,
      );
    if (file)
      return show(
        await render(
          JSON.stringify({
            title: file.title,
            filename: file.original_filename,
            mimeType: file.mime_type,
          }),
        ),
      );
  }
  if (signal.aborted) return;
  if (saved && (!navigator.onLine || (switchingTab && recentlyRead(endpoint))))
    return;
  const response = await fetch(endpoint, { signal });
  if (!response.ok) {
    if (saved && response.status >= 500) return;
    throw Error(
      response.status === 503
        ? "ยังไม่มีข้อมูลหน้านี้ในเครื่อง กรุณาเปิดขณะออนไลน์ก่อน"
        : "ไม่พบข้อมูลหรือไม่มีสิทธิ์เข้าถึง",
    );
  }
  const body = await response.text();
  if (!signal.aborted && body !== (saved?.body ?? restoredBody))
    show(await render(body), body);
}

function lastScreen(url: URL) {
  const path = url.pathname;
  if (
    !MAIN_TABS.has(path) &&
    !/^\/(badges|album|settings\/checklists|trips\/[a-f0-9-]{36}(?:\/(?:expenses|itinerary|contents|documents\/[a-f0-9-]{36}))?)$/i.test(
      path,
    )
  )
    return "/";
  const params = new URLSearchParams();
  for (const [name, value] of url.searchParams)
    if (
      [
        "workspace",
        "view",
        "accommodation",
        "year",
        "status",
        "sort",
        "type",
      ].includes(name)
    )
      params.append(name, value);
  return path + (params.size ? "?" + params : "");
}
const resumeKey = (id: string) => "bn-trip-offline-screen-" + id;
function ready() {
  document.getElementById("launch")?.remove();
}
let resuming = false;
function App({ account }: { account: Profile }) {
  const route = useRoute();
  const directoryVersion = useRef("");
  const lastPath = useRef("");
  // Keep just the most recent parent tab. Activity owns its DOM and local UI state.
  const parent = useRef<{ url: string; screen: Screen; body?: string } | null>(
    null,
  );
  useEffect(() => {
    const release = () => {
      parent.current = null;
    };
    window.addEventListener("memorypressure", release);
    return () => window.removeEventListener("memorypressure", release);
  }, []);
  const [page, setPage] = useState<Screen>();
  const [painted, setPainted] = useState(false);
  const [storageError, setStorageError] = useState(false);
  useEffect(() => {
    if (!storageError) return;
    const timer = setTimeout(() => setStorageError(false), 6000);
    return () => clearTimeout(timer);
  }, [storageError]);
  useLayoutEffect(() => {
    const controller = new AbortController();
    const path = currentRoute().pathname;
    const tab =
      MAIN_TABS.has(path) &&
      !new URLSearchParams(currentRoute().search).has("edit") &&
      !new URLSearchParams(currentRoute().search).has("tripIdea");
    const url = path + currentRoute().search;
    const returning =
      tab && !MAIN_TABS.has(lastPath.current) && parent.current?.url === url;
    const remember = () => {
      try {
        localStorage.setItem(
          resumeKey(account.id),
          lastScreen(new URL(currentRoute().href)),
        );
      } catch {}
    };
    // A retained tab can be visible before the local read finishes.
    if (tab) remember();
    if (returning && parent.current) {
      // Restore before paint. Do not wait for IndexedDB, network, or a new render of the list.
      setPage({ ...parent.current.screen, route });
    }
    const show = (node: ReactNode, sourceBody?: string) => {
      if (controller.signal.aborted) return;
      const next = { route, node, path, tab };
      if (tab)
        parent.current = {
          url,
          screen: next,
          body: path === "/" || path === "/trips" ? sourceBody : undefined,
        };
      if (document.getElementById("launch")) flushSync(() => setPage(next));
      else if (returning)
        startTransition(() =>
          setPage((previous) => (controller.signal.aborted ? previous : next)),
        );
      else setPage(next);
      if (!tab) remember();
    };
    const resumed = resuming;
    resuming = false;
    const switchingTab = tab && path !== lastPath.current;
    // Explicit searches must replace the retained directory, even for the same country.
    if (path === "/trips" && switchingTab && !returning && new URL(url, location.origin).searchParams.has("q")) {
      directoryVersion.current = route;
      positions.delete(path);
    }
    lastPath.current = path;
    screen(
      account,
      show,
      controller.signal,
      switchingTab,
      directoryVersion.current,
      returning ? parent.current?.body : undefined,
    ).catch((error) => {
      if (controller.signal.aborted) return;
      if (returning && !navigator.onLine) return;
      if (resumed && currentRoute().pathname !== "/") router.replace("/");
      else
        setPage({
          route,
          path,
          tab: false,
          node: message(error.message, true),
        });
    });
    return () => controller.abort();
  }, [route, account]);
  const hasPage = !!page;
  useEffect(() => {
    if (!hasPage) return;
    const frame = requestAnimationFrame(() => {
      timer = window.setTimeout(() => setPainted(true), 0);
    });
    let timer: number;
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [hasPage]);
  useLayoutEffect(() => {
    if (page) ready();
  }, [page]);
  useEffect(() => {
    if (page?.route === route && currentRoute().hash)
      document.getElementById(currentRoute().hash.slice(1))?.scrollIntoView();
  }, [page, route]);
  useEffect(() => {
    const warn = () => setStorageError(true);
    let warm: AbortController | undefined;
    const stop = () => warm?.abort();
    const prefetch = (event: Event) => {
      if (
        document.hidden ||
        !navigator.onLine ||
        (warm && !warm.signal.aborted)
      )
        return;
      const path = (event as CustomEvent<string>).detail;
      if (path === "/trip-ideas")
        void import("@/src/components/trip-ideas-page").catch(() => {});
      const url =
        path === "/trips" ? directory : source(path, new URLSearchParams());
      if (url && !recentlyRead(url)) {
        const task = new AbortController();
        warm = task;
        void snapshot(url)
          .then((saved) => {
            if (
              saved &&
              Date.now() - saved.at >= 0 &&
              Date.now() - saved.at < 120000
            )
              return;
            if (
              !task.signal.aborted &&
              !document.hidden &&
              navigator.onLine &&
              !recentlyRead(url)
            )
              return fetch(url, { signal: task.signal, priority: "low" });
          })
          .catch(() => {})
          .finally(() => {
            if (warm === task) warm = undefined;
          });
      }
    };
    document.addEventListener("visibilitychange", stop);
    window.addEventListener("routerao:navigate", stop);
    window.addEventListener("routerao:prefetch", prefetch);
    window.addEventListener("reader:storage-error", warn);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", stop);
      window.removeEventListener("routerao:navigate", stop);
      window.removeEventListener("routerao:prefetch", prefetch);
      window.removeEventListener("reader:storage-error", warn);
    };
  }, []);
  if (!page) return null;
  // Commit the tab selection in the same render as the history change.
  // Keep the existing detail/back path for scroll restoration.
  const path = currentRoute().pathname;
  const opening =
    page.route !== route &&
    page.tab &&
    page.path !== path &&
    MAIN_TABS.has(path) &&
    !currentRoute().search;
  const visible = opening ? { path, route, tab: true, node: null } : page;
  return (
    <>
      <AppGlassScene visibleRoute={visible.route} visiblePath={visible.path}>
        {page && page.route !== route && (
          <div
            className="route-progress"
            role="progressbar"
            aria-label="กำลังเปิดหน้า"
          />
        )}
        {page && (
          <TabStack
            page={visible}
            opening={opening}
            waiting={page.route !== route}
          />
        )}
      </AppGlassScene>
      <PullRefresh route={route} />
      <GlobalFormValidationDialog />
      <PwaRuntime registerWorker={false} />
      <SyncStatus />
      <UpdatePrompt />
      {painted && <SmartSync account={account.id} />}
      {painted && currentRoute().pathname !== "/settings" && <PreparationNotice />}
      {storageError && (
        <Toast error>บันทึกข้อมูลออฟไลน์ไม่ได้ กรุณาตรวจสอบพื้นที่ในเครื่อง</Toast>
      )}
    </>
  );
}
// Old bookmarks should open Home, including installed apps resuming an old URL.
if (location.pathname === "/plan-book") history.replaceState(null, "", "/");
const root = createRoot(document.getElementById("root")!);
setTimeout(watchUpdates, 100);
startSession()
  .then((account) => {
    const q = new URLSearchParams(location.search);
    if (!account) {
      ready();
      return root.render(
        <LoginScreen
          localDev={location.origin === "http://localhost:8011"}
          authError={q.get("authError") || undefined}
        />,
      );
    }
    if (location.pathname === "/" && location.search === "?launch=1") {
      let screen = "";
      try {
        const saved = localStorage.getItem(resumeKey(account.id));
        if (saved) screen = lastScreen(new URL(saved, location.origin));
      } catch {}
      resuming = true;
      const tab = document.cookie
        .split("; ")
        .find((c) => c.startsWith(LAST_TAB_COOKIE + "="))
        ?.split("=")[1];
      history.replaceState(
        null,
        "",
        screen || (tab && MAIN_TABS.has(tab) ? tab : "/"),
      );
    }
    enableReads();
    flushSync(() => root.render(<App account={account} />));
  })
  .catch((error) => {
    ready();
    root.render(message(error.message));
  });
