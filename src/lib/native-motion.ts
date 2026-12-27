export function haptic(duration = 8) {
  if (
    typeof navigator.vibrate === "function" &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    try {
      navigator.vibrate(duration);
    } catch {
      /* Haptics may be disabled by the device. */
    }
  }
}

type Preview = {
  element: HTMLDivElement;
  scroll: number;
  horizontal: number[];
};
const previews = new Map<number, Preview>();
let serial = Date.now();
let cover: { path: string; from: DOMRect } | undefined;
let transition: Animation | undefined;
const tracks = ".trip-cover-carousel,.trip-segmented-filter";
export function captureNavigation(path: string) {
  const key = ++serial;
  cover = undefined;
  transition?.cancel();
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return key;
  const motion = document.querySelector(".ios-navigation-motion");
  const active = motion?.querySelector<HTMLElement>(
    ":scope > [data-screen]:not([inert])",
  );
  if (
    !active ||
    document.querySelector(".modal-backdrop,.trip-idea-modal-backdrop")
  )
    return key;
  if (/^\/trips\/[^/]+$/.test(path)) {
    const id = path.split("/")[2];
    const source = active.querySelector<HTMLElement>(
      '[data-trip-card="' +
        CSS.escape(id) +
        '"] :is(.compact-trip-cover,.trip-cover)',
    );
    const from = source?.getBoundingClientRect();
    if (from && from.width && from.bottom > 0 && from.top < innerHeight)
      cover = { from, path };
  }
  if (!matchMedia("(pointer: coarse)").matches) return key;
  const element = document.createElement("div");
  element.className = "back-preview";
  element.inert = true;
  element.setAttribute("aria-hidden", "true");
  const clone = active.cloneNode(true) as HTMLElement;
  clone.removeAttribute("data-screen");
  clone.removeAttribute("data-tab");
  clone.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
  clone
    .querySelectorAll("iframe,video,script,form input[type=password]")
    .forEach((el) => el.remove());
  element.appendChild(clone);
  const nav = document.querySelector(".app-bottom-navigation");
  if (nav) element.appendChild(nav.cloneNode(true));
  previews.set(key, {
    element,
    scroll: window.scrollY,
    horizontal: Array.from(
      active.querySelectorAll(tracks),
      (el) => el.scrollLeft,
    ),
  });
  if (previews.size > 3) previews.delete([...previews.keys()][0]);
  return key;
}
export function revealPrevious(content: HTMLElement) {
  const saved = previews.get(history.state?.preview);
  if (!saved || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const { element, scroll, horizontal } = saved;
  content.before(element);
  const page = element.firstElementChild as HTMLElement;
  page.style.transform = "translate3d(0," + -scroll + "px,0)";
  page
    .querySelectorAll(tracks)
    .forEach((el, i) => (el.scrollLeft = horizontal[i] || 0));
  return element;
}
export function animateCover(path: string) {
  const pending = cover;
  cover = undefined;
  if (!pending || path !== pending.path) return false;
  const target = document.querySelector<HTMLElement>(
    "[data-screen]:not([inert]) .trip-detail-head.has-cover",
  );
  if (!target) return false;
  const to = target.getBoundingClientRect(),
    from = pending.from;
  if (!to.width || !to.height || to.bottom <= 0) return false;
  transition = target.animate(
    [
      {
        transformOrigin: "0 0",
        transform: `translate3d(${from.left - to.left}px,${from.top - to.top}px,0) scale(${from.width / to.width},${from.height / to.height})`,
        borderRadius: "24px",
        overflow: "hidden",
      },
      {
        transformOrigin: "0 0",
        transform: "none",
        borderRadius: getComputedStyle(target).borderRadius,
        overflow: "hidden",
      },
    ],
    {
      id: "trip-cover-transition",
      duration: 340,
      easing: "cubic-bezier(.2,.8,.2,1)",
    },
  );
  return true;
}
