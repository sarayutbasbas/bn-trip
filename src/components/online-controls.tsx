"use client";
import { useState, useSyncExternalStore, type ComponentProps } from "react";

const listeners = new Set<() => void>();
function broadcast() {
  for (const update of listeners) update();
}
function subscribe(update: () => void) {
  if (!listeners.size) {
    window.addEventListener("online", broadcast);
    window.addEventListener("offline", broadcast);
  }
  listeners.add(update);
  return () => {
    listeners.delete(update);
    if (!listeners.size) {
      window.removeEventListener("online", broadcast);
      window.removeEventListener("offline", broadcast);
    }
  };
}
export function useOnline() {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
}
export function OnlineButton({
  allowOffline = false,
  ...props
}: ComponentProps<"button"> & { allowOffline?: boolean }) {
  const offline = !useOnline() && !allowOffline;
  return (
    <button
      {...props}
      data-offline-disabled={offline || undefined}
      disabled={offline || props.disabled}
    />
  );
}
export function OnlineInput(props: ComponentProps<"input">) {
  const offline = !useOnline();
  return (
    <input
      {...props}
      data-offline-disabled={offline || undefined}
      disabled={offline || props.disabled}
    />
  );
}

export function OnlineAnchor({ href, ...props }: ComponentProps<"a">) {
  const offline = !useOnline();
  return (
    <a
      {...props}
      aria-disabled={offline || undefined}
      data-offline-disabled={offline || undefined}
      href={offline ? undefined : href}
    />
  );
}

// Reset only the current view's filters before rendering a disabled filter bar.
// Activity tabs also catch up here when restored after a connectivity change.
export function useOfflineFilterReset(clear: () => void) {
  const online = useOnline();
  const [previous, setPrevious] = useState(true);
  if (previous !== online) {
    setPrevious(online);
    if (!online) clear();
  }
}
