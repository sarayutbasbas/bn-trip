import { gestureOwner, gestureAxis, longPressMs, onGestureInterrupted } from "@/src/lib/gestures";
import { useEffect, useRef } from "react";
import { RefreshCw } from "lucide-react";
import { MAIN_TABS } from "@/src/lib/main-tabs";
import { haptic } from "@/src/lib/native-motion";
import { tripData } from "./prepare";
import { router } from "./navigation";

export function PullRefresh({ route }: { route: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const detail =
      /^\/trips\/([a-f0-9-]{36})(?:\/(?:itinerary|expenses))?$/i.exec(
        location.pathname,
      )?.[1];
    const controller = new AbortController();
    const indicator = ref.current!;
    const label = indicator.querySelector("span")!;
    const english = document.documentElement.lang === "en";
    let start: { x: number; y: number } | undefined,
      dragging = false,
      armed = false,
      busy = false;
    let timer = 0, started = 0;
    const reset = () => {
      document.removeEventListener("touchmove", move);
      start = undefined;
      dragging = armed = busy = false;
      clearTimeout(timer);
      indicator.hidden = true;
      indicator.classList.remove("is-ready", "is-refreshing");
    };
    function begin(e: TouchEvent) {
      if (busy || !navigator.onLine) return;
      reset();
      if (
        (!MAIN_TABS.has(location.pathname) && !detail) ||
        scrollY > 0 ||
        e.touches.length !== 1 ||
        e.touches[0].clientX < 22 ||
        !(e.target instanceof Element)
      )
        return;
      if (
        e.target.closest(
          gestureOwner + ",.app-bottom-navigation,.ios-native-back-guard,.sync-notice",
        ) ||
        document.querySelector(
          ".modal-backdrop,.trip-idea-modal-backdrop,[aria-modal=true],.route-progress,.sheet-open,.confirm-open,input:focus,textarea:focus",
        )
      )
        return;
      for (
        let el: Element | null = e.target;
        el && el !== document.body;
        el = el.parentElement
      ) {
        if (
          el.scrollHeight > el.clientHeight &&
          /auto|scroll/.test(getComputedStyle(el).overflowY)
        )
          return;
      }
      document.addEventListener("touchmove", move, { passive: false });
      started = performance.now();
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }
    function move(e: TouchEvent) {
      if (!start || busy) return;
      if (e.touches.length !== 1 || scrollY > 0) return reset();
      const dy = e.touches[0].clientY - start.y,
        dx = Math.abs(e.touches[0].clientX - start.x);
      if (!dragging) {
        if (performance.now() - started >= longPressMs || dy < 0 || gestureAxis(dx, dy) === "horizontal") return reset();
        if (dy < 8 || dy < dx * 1.2) return;
        dragging = true;
      }
      if (e.cancelable) e.preventDefault();
      const ready = dy >= 80;
      if (ready && !armed) haptic();
      armed = ready;
      indicator.hidden = false;
      indicator.classList.toggle("is-ready", ready);
      const title = ready
        ? english
          ? "Release to refresh"
          : "ปล่อยเพื่อรีเฟรช"
        : english
          ? "Pull to refresh"
          : "ดึงลงเพื่อรีเฟรช";
      if (label.textContent !== title) label.textContent = title;
      indicator.style.transform =
        "translate3d(-50%," + Math.min(36, dy * 0.58 - 42) + "px,0)";
    }
    function finish() {
      if (!start || busy) return;
      if (!armed) return reset();
      document.removeEventListener("touchmove", move);
      busy = true;
      indicator.style.transform = "translateX(-50%)";
      if (!navigator.onLine) {
        label.textContent = english
          ? "Offline · using saved data"
          : "ออฟไลน์ · ใช้ข้อมูลในเครื่อง";
        timer = window.setTimeout(reset, 1500);
        return;
      }
      indicator.classList.add("is-refreshing");
      label.textContent = english ? "Refreshing…" : "กำลังอัปเดต…";
      if (detail) {
        const request = new AbortController();
        const abort = () => request.abort();
        controller.signal.addEventListener("abort", abort);
        const signal = request.signal;
        const timeout = window.setTimeout(() => request.abort(), 20000);
        void fetch(tripData(detail), { signal, cache: "no-store" })
          .then(async (response) => {
            if (!response.ok || response.headers.has("X-Offline"))
              throw Error();
            const data = await response.json();
            if (signal.aborted || data.initialTrip?.id !== detail)
              throw Error();
            window.dispatchEvent(
              new CustomEvent("routerao:travel-updated", { detail: data }),
            );
            timer = window.setTimeout(reset, 300);
          })
          .catch(() => {
            if (controller.signal.aborted) return;
            indicator.classList.remove("is-refreshing", "is-ready");
            label.textContent = english ? "Could not refresh" : "รีเฟรชไม่สำเร็จ";
            timer = window.setTimeout(reset, 1500);
          })
          .finally(() => {
            controller.signal.removeEventListener("abort", abort);
            clearTimeout(timeout);
          });
        return;
      }
      const button = document.querySelector<HTMLButtonElement>(
        '[data-tab="' + location.pathname + '"]:not([inert]) .home-refresh-btn',
      );
      if (!button) {
        router.refresh();
        return;
      }
      button.click();
      const end = Date.now() + 20000;
      const check = () => {
        if (button.disabled && Date.now() < end)
          timer = window.setTimeout(check, 120);
        else reset();
      };
      timer = window.setTimeout(check, 450);
    }
    const cancel = () => {
      if (!busy) reset();
    };
    reset();
    const unsubscribe = onGestureInterrupted(cancel);
    document.addEventListener("touchstart", begin, { passive: true });

    document.addEventListener("touchend", finish);
    document.addEventListener("touchcancel", cancel);
    return () => {
      controller.abort();
      reset();
      unsubscribe();
      document.removeEventListener("touchstart", begin);
      document.removeEventListener("touchmove", move);
      document.removeEventListener("touchend", finish);
      document.removeEventListener("touchcancel", cancel);
    };
  }, [route]);
  return (
    <div ref={ref} className="pull-refresh-indicator" hidden role="status">
      <RefreshCw size={16} />
      <span />
    </div>
  );
}
