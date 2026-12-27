"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";

import { animateCover, revealPrevious, haptic } from "@/src/lib/native-motion";
type BackAction = () => void;
type IosNavigationMotionValue = { back: (action: BackAction) => void };

const IosNavigationMotionContext = createContext<IosNavigationMotionValue>({
  back: (action) => action(),
});

const DETAIL_ROUTE =
  /^\/trips\/[^/]+(?:\/(?:itinerary|expenses|contents|documents\/[^/]+))?$/;
const scrollPositions = new Map<string, number>();

function isDetailRoute(pathname: string) {
  return (
    [
      "/badges",
      "/settings/checklists",
      "/settings/system",
      "/album",
    ].includes(pathname) || DETAIL_ROUTE.test(pathname)
  );
}

export function IosNavigationMotion({
  children,
  visiblePath,
  visibleRoute,
}: {
  children: ReactNode;
  visiblePath?: string;
  visibleRoute?: string;
}) {
  const router = useRouter();
  const routePath = usePathname();
  const pathname = visiblePath ?? routePath;
  const preview = useRef<HTMLElement | undefined>(undefined);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const edgeGuardRef = useRef<HTMLDivElement | null>(null);
  const previousPathRef = useRef(pathname);

  const pendingBackRef = useRef(false);
  const completingRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const gestureRef = useRef({
    active: false,
    startX: 0,
    startY: 0,
    currentX: 0,
    startedAt: 0,
  });

  const clearMotion = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    completingRef.current = false;
    preview.current?.remove();
    preview.current = undefined;
    const content = contentRef.current;
    if (!content) return;
    content.classList.remove(
      "ios-route-enter-forward",
      "ios-route-enter-back",
      "ios-route-exit-back",
      "ios-route-swiping",
      "ios-route-swipe-cancel",
      "ios-route-swipe-complete",
    );
    content.style.removeProperty("transform");
    content.style.removeProperty("opacity");
    content.style.removeProperty("transition");
  }, []);

  const back = useCallback(
    (action: BackAction) => {
      if (completingRef.current) return;
      pendingBackRef.current = isDetailRoute(pathname);
      action();
    },
    [pathname],
  );

  useLayoutEffect(() => {
    const previousPath = previousPathRef.current;
    if (previousPath === pathname) {
      if (
        completingRef.current &&
        routePath === pathname &&
        pendingBackRef.current
      ) {
        pendingBackRef.current = false;
        clearMotion();
      }
      return;
    }
    previousPathRef.current = pathname;
    const wasBack = pendingBackRef.current;
    pendingBackRef.current = false;
    const interactive = completingRef.current;
    clearMotion();
    const shared = animateCover(pathname);
    if (
      !interactive &&
      !shared &&
      // A full-width slide exposes the background and temporarily changes
      // the containing block of fixed controls on the trip timeline.
      !/^\/trips\/[^/]+(?:\/itinerary)?$/.test(pathname) &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches &&
      isDetailRoute(pathname)
    ) {
      contentRef.current?.classList.add(
        wasBack ? "ios-route-enter-back" : "ios-route-enter-forward",
      );
      timerRef.current = setTimeout(clearMotion, 280);
    }
    if (wasBack && history.scrollRestoration !== "manual") {
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          window.scrollTo({
            top: scrollPositions.get(pathname) || 0,
            behavior: "auto",
          });
        }),
      );
    }
  }, [clearMotion, pathname, routePath, visibleRoute]);

  useEffect(() => {
    const saveScroll = () => scrollPositions.set(pathname, window.scrollY);
    saveScroll();
    window.addEventListener("scroll", saveScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", saveScroll);
    };
  }, [pathname]);

  const onTouchStart = useCallback(
    (event: TouchEvent) => {
      if (
        event.touches.length !== 1 ||
        completingRef.current ||
        document.querySelector(
          ".modal-backdrop,.trip-idea-modal-backdrop,.route-progress",
        )
      )
        return;
      clearMotion();
      if (contentRef.current)
        preview.current = revealPrevious(contentRef.current);
      event.preventDefault();
      const touch = event.touches[0];
      gestureRef.current = {
        active:
          isDetailRoute(pathname) &&
          !document.documentElement.matches(".sheet-open,.confirm-open"),
        startX: touch.clientX,
        startY: touch.clientY,
        currentX: touch.clientX,
        startedAt: performance.now(),
      };
    },
    [pathname, clearMotion],
  );

  const onTouchMove = useCallback(
    (event: TouchEvent) => {
      // The edge guard owns the gesture so Safari cannot turn it into browser history navigation.
      event.preventDefault();
      const gesture = gestureRef.current;
      const content = contentRef.current;
      if (!gesture.active || !content) return;
      if (event.touches.length !== 1) {
        gesture.active = false;
        clearMotion();
        return;
      }
      const touch = event.touches[0];
      const dx = Math.max(0, touch.clientX - gesture.startX);
      const dy = Math.abs(touch.clientY - gesture.startY);
      if (dy > dx && dx < 12) {
        if (dy > 10) {
          gesture.active = false;
          clearMotion();
        }
        return;
      }
      gesture.currentX = touch.clientX;
      const progress = Math.min(1, dx / Math.max(1, window.innerWidth));
      content.classList.add("ios-route-swiping");
      content.style.transform = `translate3d(${dx}px,0,0)`;
      if (preview.current) {
        preview.current.style.transform =
          "translate3d(" + -18 * (1 - progress) + "%,0,0)";
        preview.current.style.opacity = String(0.72 + progress * 0.28);
      }
    },
    [clearMotion],
  );

  const finishSwipe = useCallback(() => {
    const gesture = gestureRef.current;
    const content = contentRef.current;
    const wasActive = gesture.active;
    gesture.active = false;
    if (!wasActive || !content) return;
    const distance = Math.max(0, gesture.currentX - gesture.startX);
    const elapsed = Math.max(1, performance.now() - gesture.startedAt);
    const shouldGoBack =
      distance >= Math.min(110, window.innerWidth * 0.28) ||
      (distance >= 32 && distance / elapsed > 0.55);
    content.classList.remove("ios-route-swiping");
    if (!shouldGoBack) {
      content.classList.add("ios-route-swipe-cancel");
      content.style.transform = "translate3d(0,0,0)";
      content.style.opacity = "1";
      if (preview.current)
        preview.current.style.transform = "translate3d(-18%,0,0)";
      timerRef.current = setTimeout(clearMotion, 190);
      return;
    }
    completingRef.current = true;
    haptic(12);
    const commit = () => {
      pendingBackRef.current = true;
      timerRef.current = setTimeout(clearMotion, 2000);
      if (history.state?.appEntry) router.back();
      else if (pathname.startsWith("/settings/")) router.replace("/settings");
      else if (pathname === "/album")
        router.replace("/");
      else if (pathname === "/badges")
        router.replace("/analytics#travel-badges");
      else {
        const parent = pathname.split("/").slice(0, 3).join("/");
        router.replace(parent === pathname ? "/trips" : parent);
      }
    };
    if (!preview.current) {
      commit();
      return;
    }
    content.classList.add("ios-route-swipe-complete");
    content.style.transform = "translate3d(100%,0,0)";
    preview.current.style.transition = "transform 180ms ease-out,opacity 180ms";
    preview.current.style.transform = "none";
    preview.current.style.opacity = "1";
    timerRef.current = setTimeout(commit, 200);
  }, [clearMotion, pathname, router]);

  useEffect(() => () => clearMotion(), [clearMotion]);
  useEffect(() => {
    const guard = edgeGuardRef.current;
    if (!guard) return;
    const finish = () => finishSwipe();
    const cancel = () => {
      gestureRef.current.active = false;
      clearMotion();
    };
    guard.addEventListener("touchstart", onTouchStart, { passive: false });
    guard.addEventListener("touchmove", onTouchMove, { passive: false });
    guard.addEventListener("touchend", finish, { passive: false });
    guard.addEventListener("touchcancel", cancel, { passive: false });
    return () => {
      guard.removeEventListener("touchstart", onTouchStart);
      guard.removeEventListener("touchmove", onTouchMove);
      guard.removeEventListener("touchend", finish);
      guard.removeEventListener("touchcancel", cancel);
    };
  }, [clearMotion, finishSwipe, onTouchMove, onTouchStart]);

  return (
    <IosNavigationMotionContext.Provider value={{ back }}>
      <div ref={contentRef} className="ios-navigation-motion">
        {children}
      </div>
      <div
        ref={edgeGuardRef}
        style={isDetailRoute(pathname) ? undefined : { display: "none" }}
        className="ios-native-back-guard"
        aria-hidden="true"
      />
    </IosNavigationMotionContext.Provider>
  );
}

export function useIosNavigationMotion() {
  return useContext(IosNavigationMotionContext);
}
