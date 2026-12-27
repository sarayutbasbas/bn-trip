import {
  gestureOwner,
  gestureAxis,
  longPressMs,
  onGestureInterrupted,
} from "@/src/lib/gestures";
import { useEffect, type RefObject } from "react";
import { MAIN_TABS } from "@/src/lib/main-tabs";
import { router, currentRoute } from "./navigation";

const tabs = [...MAIN_TABS];
export function useTabSwipe(
  container: RefObject<HTMLDivElement | null>,
  path: string,
  waiting: boolean,
) {
  useEffect(() => {
    const page = container.current;
    const index = tabs.indexOf(path);
    if (!page || waiting || index < 0) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let started = 0,
      start: Touch | undefined,
      dx = 0,
      frame = 0;
    const reset = () => {
      document.removeEventListener("touchmove", move);
      cancelAnimationFrame(frame);
      if (page.style.translate) {
        const from = page.style.translate;
        page.style.translate = "";
        if (!reduced.matches && page.isConnected)
          page.animate([{ translate: from }, { translate: "0px" }], {
            duration: 150,
            easing: "ease-out",
          });
      }
      start = undefined;
      dx = 0;
    };
    const begin = (e: TouchEvent) => {
      reset();
      const target = e.target;
      if (
        e.touches.length !== 1 ||
        !(target instanceof Element) ||
        !page.contains(target) ||
        target.closest(gestureOwner) ||
        document.querySelector(
          ".modal-backdrop,[aria-modal=true],.native-keyboard,.sheet-open,.confirm-open",
        )
      )
        return;
      for (
        let el: Element | null = target;
        el && el !== page;
        el = el.parentElement
      ) {
        if (
          el.scrollWidth > el.clientWidth + 2 &&
          /auto|scroll/.test(getComputedStyle(el).overflowX)
        )
          return;
      }
      started = performance.now();
      start = e.touches[0];
      document.addEventListener("touchmove", move, { passive: false });
    };
    function move(e: TouchEvent) {
      if (!start || e.touches.length !== 1 || !e.cancelable) return reset();
      const x = e.touches[0].clientX - start.clientX,
        y = e.touches[0].clientY - start.clientY;
      if (!dx && performance.now() - started >= longPressMs) return reset();
      const axis = gestureAxis(x, y);
      if (!dx && !axis) return;
      if (axis === "vertical") return reset();
      e.preventDefault();
      dx = x;
      if (!reduced.matches) {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          page!.style.translate = Math.max(-48, Math.min(48, dx * 0.25)) + "px";
        });
      }
    }
    const end = () => {
      const delta = dx < 0 ? 1 : -1;
      const commit = Math.abs(dx) >= Math.min(84, innerWidth * 0.17);
      reset();
      if (
        commit &&
        currentRoute().pathname === path &&
        !document.querySelector(".modal-backdrop,[aria-modal=true]")
      )
        router.push(tabs[(index + delta + tabs.length) % tabs.length]);
    };
    document.addEventListener("touchstart", begin, { passive: true });
    document.addEventListener("touchend", end);
    document.addEventListener("touchcancel", reset);
    const unsubscribe = onGestureInterrupted(reset);
    return () => {
      unsubscribe();
      reset();
      document.removeEventListener("touchstart", begin);
      document.removeEventListener("touchend", end);
      document.removeEventListener("touchcancel", reset);
    };
  }, [container, path, waiting]);
}
