"use client";

import { applyPostcards } from "./ui/postcards";
import { useLayoutEffect, useEffect, type ReactNode } from "react";
import { AppBottomNavigation } from "@/src/components/app-bottom-navigation";
import { IosNavigationMotion } from "@/src/components/ios-navigation-motion";

export function AppGlassScene({
  children,
  visiblePath,
  visibleRoute,
}: {
  children: ReactNode;
  visiblePath?: string;
  visibleRoute?: string;
}) {
  useLayoutEffect(() => {
    applyPostcards(document.documentElement.dataset.art);
  }, []);

  useEffect(() => {
    function blockImageMenu(event: Event) {
      if (event.target instanceof Element && event.target.closest("img, picture, [style*='background-image'], .trip-cover-slide, .attachment-preview-image-viewport")) {
        event.preventDefault();
      }
    }
    document.addEventListener("contextmenu", blockImageMenu, true);
    document.addEventListener("dragstart", blockImageMenu, true);
    return () => {
      document.removeEventListener("contextmenu", blockImageMenu, true);
      document.removeEventListener("dragstart", blockImageMenu, true);
    };
  }, []);

  useEffect(() => {
    const sheetSelector = ".modal-backdrop,.trip-idea-modal-backdrop";
    const editorSelector = "input,textarea,select,[contenteditable='true']";
    const keyboardEditorSelector = [
      "textarea",
      "[contenteditable='true']",
      "input:not([type])",
      "input[type='text']",
      "input[type='search']",
      "input[type='email']",
      "input[type='number']",
      "input[type='password']",
      "input[type='tel']",
      "input[type='url']",
    ].join(",");
    const timers = new Set<number>();
    const isCompactViewport = () =>
      window.matchMedia("(max-width: 900px)").matches;
    let restingViewportHeight =
      window.visualViewport?.height || window.innerHeight;
    let viewportWidth = window.visualViewport?.width || window.innerWidth;
    const syncKeyboardFooter = () => {
      const active = document.activeElement;
      const activeEditor =
        active instanceof HTMLElement && active.matches(keyboardEditorSelector)
          ? active
          : null;
      const currentViewportHeight =
        window.visualViewport?.height || window.innerHeight;
      const currentViewportWidth =
        window.visualViewport?.width || window.innerWidth;
      if (Math.abs(currentViewportWidth - viewportWidth) > 80) {
        viewportWidth = currentViewportWidth;
        restingViewportHeight = currentViewportHeight;
      } else if (!activeEditor) {
        restingViewportHeight = Math.max(
          restingViewportHeight,
          currentViewportHeight,
        );
      }
      const viewportWasReduced = window.visualViewport
        ? restingViewportHeight - currentViewportHeight > 100
        : true;
      const open = !!activeEditor && isCompactViewport() && viewportWasReduced;
      const root = document.documentElement;
      root.classList.toggle("native-keyboard", open);
      if (open) {
        root.style.setProperty(
          "--visible-height",
          currentViewportHeight + "px",
        );
        root.style.setProperty(
          "--visible-top",
          (window.visualViewport?.offsetTop || 0) + "px",
        );
      } else {
        root.style.removeProperty("--visible-height");
        root.style.removeProperty("--visible-top");
      }
      document.querySelectorAll<HTMLElement>(sheetSelector).forEach((sheet) => {
        const keyboardIsOpen =
          isCompactViewport() &&
          Boolean(activeEditor) &&
          viewportWasReduced &&
          sheet.contains(activeEditor);
        sheet.classList.toggle("sheet-keyboard-open", keyboardIsOpen);
        if (keyboardIsOpen && activeEditor) {
          sheet.classList.remove("sheet-keyboard-dismissed");
          const body = activeEditor.closest<HTMLElement>(".bottom-sheet-body");
          if (body) {
            const bounds = body.getBoundingClientRect(),
              field = activeEditor.getBoundingClientRect();
            if (field.bottom > bounds.bottom - 14)
              body.scrollTop += field.bottom - bounds.bottom + 14;
            else if (field.top < bounds.top + 14)
              body.scrollTop += field.top - bounds.top - 14;
          }
        }
      });
    };
    const resetDismissedSheets = () => {
      syncKeyboardFooter();
      const active = document.activeElement;
      if (
        active instanceof HTMLElement &&
        active.matches(editorSelector) &&
        active.closest(sheetSelector)
      )
        return;
      document.querySelectorAll<HTMLElement>(sheetSelector).forEach((sheet) => {
        sheet.style.removeProperty("--modal-viewport-height");
        sheet.style.removeProperty("--modal-viewport-top");
        sheet.classList.add("sheet-keyboard-dismissed");
      });
    };
    let frame = 0;
    const updateViewport = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(syncKeyboardFooter);
    };
    const scheduleReset = () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
      [0, 180, 500].forEach((delay) => {
        const timer = window.setTimeout(() => {
          timers.delete(timer);
          resetDismissedSheets();
        }, delay);
        timers.add(timer);
      });
    };
    const handleFocusIn = (event: FocusEvent) => {
      if (!(event.target instanceof HTMLElement)) return;
      event.target
        .closest(sheetSelector)
        ?.classList.remove("sheet-keyboard-dismissed");
      syncKeyboardFooter();
    };
    document.addEventListener("focusin", handleFocusIn, true);
    document.addEventListener("focusout", scheduleReset, true);
    window.addEventListener("resize", scheduleReset, { passive: true });
    window.visualViewport?.addEventListener("resize", updateViewport, {
      passive: true,
    });
    window.visualViewport?.addEventListener("scroll", updateViewport, {
      passive: true,
    });
    return () => {
      document.removeEventListener("focusin", handleFocusIn, true);
      document.removeEventListener("focusout", scheduleReset, true);
      window.removeEventListener("resize", scheduleReset);
      window.visualViewport?.removeEventListener("resize", updateViewport);
      window.visualViewport?.removeEventListener("scroll", updateViewport);
      cancelAnimationFrame(frame);
      document.documentElement.classList.remove("native-keyboard");
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  return (
    <div className="app-glass-scene">
      <div className="app-glass-scene-content">
        <IosNavigationMotion
          visibleRoute={visibleRoute}
          visiblePath={visiblePath}
        >
          {children}
        </IosNavigationMotion>
      </div>
      <AppBottomNavigation visiblePath={visiblePath} />
    </div>
  );
}
