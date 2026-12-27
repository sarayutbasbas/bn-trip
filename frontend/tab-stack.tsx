import { useTabSwipe } from "./tab-swipe";
import {
  Activity, memo,
  useState,
  useLayoutEffect,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import { MAIN_TABS } from "@/src/lib/main-tabs";
import { markVisible, positions, preserveScroll } from "./navigation";

export type Screen = {
  route: string;
  path: string;
  node: ReactNode;
  tab: boolean;
};
const tabTitles: Record<string, string> = {
  "/": "หน้าแรก",
  "/trip-ideas": "เล็งไว้",
  "/trips": "ทริป",
  "/analytics": "สถิติ",
  "/settings": "ฉัน",
};
const order = Array.from(MAIN_TABS);
export function TabStack({
  page,
  opening,
  waiting,
}: {
  page: Screen;
  opening: boolean;
  waiting: boolean;
}) {
  // Drop idle DOM trees without touching saved data.
  const [retained, setRetained] = useState<string[]>([]);
  useEffect(() => {
    const trim = () => setRetained(old => old.filter(path => path === old.at(-1) || path === "/trips"));
    const release = () => setRetained(old => old.slice(-1));
    const timer = window.setTimeout(trim, 90000);
    document.addEventListener("freeze", trim);
    window.addEventListener("memorypressure", release);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("freeze", trim);
      window.removeEventListener("memorypressure", release);
    };
  }, [page.path]);
  const previous = useRef("");
  const current = useRef<HTMLDivElement>(null);
  useTabSwipe(current, page.path, waiting);
  useLayoutEffect(() => {
    markVisible(page.path);
    const from = previous.current;
    previous.current = page.path;
    if (from === page.path) return;
    const target = positions.get(page.path) ?? 0;
    const element = current.current;
    if (!element || location.hash || preserveScroll) return;
    const restore = () => window.scrollTo({ top: target, behavior: "instant" });
    restore();
    if (!target || Math.abs(scrollY - target) < 2) return;
    const observer = new ResizeObserver(() => {
      restore();
      if (Math.abs(scrollY - target) < 2) stop();
    });
    const stop = () => {
      observer.disconnect();
      clearTimeout(timer);
      for (const event of ["pointerdown", "wheel", "keydown"])
        window.removeEventListener(event, stop);
    };
    const timer = setTimeout(stop, 1400);
    for (const event of ["pointerdown", "wheel", "keydown"])
      window.addEventListener(event, stop);
    observer.observe(element);
    return stop;
  }, [page.path, page.tab]);
  if (page.tab && retained.at(-1) !== page.path) {
    const limit =
      Number(Reflect.get(navigator, "deviceMemory") || 8) <= 2
        ? 2
        : order.length;
    const next = [...retained.filter((path) => path !== page.path), page.path];
    // Keep the trip directory's filters when cycling through the other tabs.
    if (next.length > limit)
      next.splice(
        next.findIndex((path) => path !== "/trips" && path !== page.path),
        1,
      );
    setRetained(next);
  }
  return (
    <>
      {order
        .filter((path) => retained.includes(path))
        .map((path) => {
          const active = page.tab && page.path === path;
          return (
            <Activity key={path} mode={active ? "visible" : "hidden"}>
              <Tab
                path={path}
                screen={active && !opening ? page : undefined}
                waiting={active && waiting}
                container={active ? current : undefined}
              />
            </Activity>
          );
        })}
      {!page.tab && (
        <div
          data-screen={page.path}
          key={page.route}
          ref={current}
          inert={waiting}
        >
          {page.node}
        </div>
      )}
    </>
  );
}

// Activity suspends effects while keeping the tab's component state and DOM.
const Tab = memo(function Tab({
  screen,
  container,
  waiting,
  path,
}: {
  screen?: Screen;
  container?: React.Ref<HTMLDivElement>;
  waiting: boolean;
  path: string;
}) {
  const [last, setLast] = useState(screen);
  if (screen && screen !== last) setLast(screen);
  return (
    <div
      data-screen={path}
      ref={container}
      data-tab={path}
      inert={!screen || waiting}
    >
      {(screen ?? last)?.node ?? (
        <main className="tab-loading" role="status">
          <h1>{tabTitles[path]}</h1>
          <div className="tab-placeholders" aria-label="กำลังโหลด"><i/><i/><i/></div>
        </main>
      )}
    </div>
  );
});
