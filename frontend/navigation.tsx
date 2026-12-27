import { captureNavigation, haptic } from "@/src/lib/native-motion";
import { MAIN_TABS } from "@/src/lib/main-tabs";
import { useSyncExternalStore, useMemo } from "react";

const event = "routerao:navigate";
function subscribe(fn: () => void) {
  window.addEventListener(event, fn);
  window.addEventListener("popstate", fn);
  return () => {
    window.removeEventListener(event, fn);
    window.removeEventListener("popstate", fn);
  };
}
// WebKit limits history mutations. During bursts, paint every tab immediately
// and commit just the final URL after the taps stop.
let deferred: URL | undefined;
let timer: number | undefined;
let taps: number[] = [];
export function currentRoute() {
  return deferred ?? location;
}
function commitTab() {
  clearTimeout(timer);
  if (!deferred) return;
  const url = deferred;
  deferred = undefined;
  if (url.href !== location.href)
    history.pushState({ appEntry: true }, "", url);
}
let version = 0;
export const positions = new Map<string, number>();
export let preserveScroll = false;
history.scrollRestoration = "manual";
let active = "";
export function markVisible(path: string) {
  active = path;
}
function leave() {
  if (!active) return;
  positions.delete(active);
  positions.set(active, Math.max(0, window.scrollY));
  if (positions.size > 40) {
    const oldest = [...positions.keys()].find((path) => !MAIN_TABS.has(path));
    if (oldest) positions.delete(oldest);
  }
}
window.addEventListener("popstate", () => {
  clearTimeout(timer);
  deferred = undefined;
  taps = [];
  preserveScroll = false;
  leave();
  version++;
});
export function useRoute() {
  return useSyncExternalStore(subscribe, () => String(version));
}
export function usePathname() {
  useRoute();
  return currentRoute().pathname;
}
export function useSearchParams() {
  useRoute();
  const query = currentRoute().search;
  return useMemo(() => new URLSearchParams(query), [query]);
}
function navigate(
  href: string,
  replace = false,
  options?: { scroll?: boolean },
) {
  const url = new URL(href, location.href);
  if (url.origin !== location.origin || url.pathname.startsWith("/api/")) {
    if (/^https?:$/.test(url.protocol)) location.assign(url);
    return;
  }
  const now = performance.now();
  taps = taps.filter((at) => now - at < 3000);
  const betweenTabs =
    !replace &&
    MAIN_TABS.has(currentRoute().pathname) &&
    MAIN_TABS.has(url.pathname) &&
    !url.search &&
    !url.hash;
  if (betweenTabs) taps.push(now);
  if (betweenTabs && (deferred || taps.length > 10)) {
    clearTimeout(timer);
    if (url.pathname !== currentRoute().pathname) haptic();
    deferred = url;
    timer = window.setTimeout(commitTab, 350);
  } else {
    commitTab();
    if (replace) history.replaceState(history.state, "", url);
    else {
      const preview = MAIN_TABS.has(url.pathname)
        ? undefined
        : captureNavigation(url.pathname);
      if (url.pathname !== location.pathname) haptic();
      history.pushState({ preview, appEntry: true }, "", url);
    }
  }
  preserveScroll = options?.scroll === false;
  leave();
  version++;
  window.dispatchEvent(new Event(event));
}
export const router = {
  push: (url: string, opts?: { scroll?: boolean }) =>
    navigate(url, false, opts),
  replace: (url: string, opts?: { scroll?: boolean }) =>
    navigate(url, true, opts),
  back: () => history.back(),
  refresh: () => {
    version++;
    window.dispatchEvent(new Event(event));
  },
  prefetch: (href: string) =>
    window.dispatchEvent(
      new CustomEvent("routerao:prefetch", { detail: href }),
    ),
};
export const useRouter = () => router;
