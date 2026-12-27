"use client";
import { CircleAlert, CheckCircle2, Info } from "lucide-react";
import { createPortal } from "react-dom";
import {
  useLayoutEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

// One visible notice across portals and retained tabs. Actionable errors
// take precedence over transient updates.
const active = new Map<symbol, number>();
const listeners = new Set<() => void>();
let current: symbol | undefined;
function publish() {
  let priority = -1;
  current = undefined;
  for (const [key, value] of active)
    if (value >= priority) {
      priority = value;
      current = key;
    }
  listeners.forEach((fn) => fn());
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function Notice({
  children,
  priority = 0,
  className = "toast",
  live = "polite",
}: {
  children: ReactNode;
  priority?: number;
  className?: string;
  live?: "polite" | "assertive";
}) {
  const [key] = useState(() => Symbol());
  const selected = useSyncExternalStore(
    subscribe,
    () => current,
    () => undefined,
  );
  useLayoutEffect(() => {
    active.set(key, priority);
    publish();
    return () => {
      active.delete(key);
      publish();
    };
  }, [key, priority]);
  if (selected !== key || typeof document === "undefined") return null;
  return createPortal(
    <aside role="status" aria-live={live} className={className}>
      {children}
    </aside>,
    document.body,
  );
}

export function Toast({
  children,
  error,
  onRetry,
  onUndo,
  info,
}: {
  children: ReactNode;
  error?: boolean;
  onRetry?: () => void;
  onUndo?: () => void;
  info?: boolean;
}) {
  if (!children) return null;
  const failed =
    error ??
    (typeof children === "string" &&
      /ไม่สำเร็จ|ผิดพลาด|ล้มเหลว|failed|error/i.test(children));
  const Icon = failed ? CircleAlert : info ? Info : CheckCircle2;
  const action = failed ? onRetry : onUndo;
  return (
    <Notice
      priority={failed ? 4 : action ? 3 : info ? 1 : 2}
      live={failed ? "assertive" : "polite"}
      className={
        "toast " +
        (failed ? "toast-error" : info ? "toast-info" : "toast-success")
      }
    >
      <Icon size={17} aria-hidden />
      <span>{children}</span>
      {action && (
        <button type="button" onClick={action}>
          {failed ? "ลองใหม่" : "เลิกทำ"}
        </button>
      )}
    </Notice>
  );
}
