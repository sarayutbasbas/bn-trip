// Shared intent thresholds. Native horizontal scrollers own their touches.
export function gestureAxis(x: number, y: number, threshold = 8) {
  if (Math.max(Math.abs(x), Math.abs(y)) < threshold) return null;
  return Math.abs(x) > Math.abs(y) * 1.25 ? "horizontal" : "vertical";
}
export const longPressMs = 550;
export const gestureOwner =
  "input,select,textarea,[contenteditable],[draggable=true],.trip-cover-art,.trip-cover-carousel,[role=slider],.sheet-grip,.timeline-day-shortcuts";

const resets = new Set<() => void>();
function interrupt() {
  for (const reset of resets) reset();
}
export function onGestureInterrupted(reset: () => void) {
  if (!resets.size) {
    window.addEventListener("pagehide", interrupt);
    window.addEventListener("blur", interrupt);
    document.addEventListener("visibilitychange", interrupt);
  }
  resets.add(reset);
  return () => {
    resets.delete(reset);
    if (!resets.size) {
      window.removeEventListener("pagehide", interrupt);
      window.removeEventListener("blur", interrupt);
      document.removeEventListener("visibilitychange", interrupt);
    }
  };
}
