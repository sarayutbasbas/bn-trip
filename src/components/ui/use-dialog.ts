"use client";
import { useEffectEvent, useLayoutEffect, useRef } from "react";

type Layer = "sheet-open" | "confirm-open";
const layers = new Map<HTMLElement, Layer>();
// A nested dialog must not release its parent's scroll lock or handle its Escape.
export function useDialog(kind: Layer, onDismiss?: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const dismiss = useEffectEvent(() => onDismiss?.());
  useLayoutEffect(() => {
    const host = ref.current;
    if (!host) return;
    const previous = document.activeElement;
    const parent = [...layers.keys()].at(-1);
    const body = parent?.querySelector<HTMLElement>(".bottom-sheet-body");
    const offset = body?.scrollTop;
    const suspend = parent && !parent.contains(host) && !parent.inert;
    if (suspend) parent.inert = true;
    const dialog =
      host.querySelector<HTMLElement>(
        ':scope > [role="dialog"],:scope > [role="alertdialog"]',
      ) || host;
    layers.set(host, kind);
    document.documentElement.classList.add(kind);
    dialog.tabIndex = -1;
    if (!host.contains(previous)) dialog.focus({ preventScroll: true });
    function keyboard(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        [...layers.keys()].at(-1) !== host
      )
        return;
      if (e.key === "Escape") {
        e.preventDefault();
        dismiss();
        return;
      }
      if (e.key !== "Tab") return;
      const controls = [
        ...dialog.querySelectorAll<HTMLElement>(
          'button:enabled,input:enabled,select:enabled,textarea:enabled,a[href],[tabindex="0"]',
        ),
      ].filter(
        (el) =>
          el.tabIndex >= 0 &&
          el.getClientRects().length &&
          !el.closest("[inert]"),
      );
      const first = controls[0] || dialog,
        last = controls.at(-1) || dialog;
      if (
        document.activeElement === dialog ||
        !dialog.contains(document.activeElement) ||
        document.activeElement === (e.shiftKey ? first : last)
      ) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    }
    document.addEventListener("keydown", keyboard);
    return () => {
      document.removeEventListener("keydown", keyboard);
      const top = [...layers.keys()].at(-1) === host;
      layers.delete(host);
      if (suspend && parent) parent.inert = false;
      if (top && body?.isConnected && offset !== undefined) body.scrollTop = offset;
      if (![...layers.values()].includes(kind))
        document.documentElement.classList.remove(kind);
      if (
        top &&
        previous instanceof HTMLElement &&
        previous.isConnected &&
        !host.contains(previous)
      )
        previous.focus({ preventScroll: true });
    };
  }, [kind]);
  return ref;
}
