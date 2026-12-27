"use client";
import Image, { type ImageLoaderProps } from "next/image";
import { rememberTimeline, timelinePosition } from "@/src/lib/timeline-position";
import { gestureAxis, onGestureInterrupted } from "@/src/lib/gestures";
import { useEffect, useLayoutEffect, useCallback, useRef, useState } from "react";
import { tripCovers, type CoverRecord } from "@/src/lib/trip-covers";
import { AttachmentPreviewOverlay } from "./attachment-preview-overlay";

const privateCoverLoader = ({ src, width, quality }: ImageLoaderProps) =>
  `${src}${src.includes("?") ? "&" : "?"}w=${width}&q=${quality || 76}`;
const coverImageProps = (url: string) => ({
  loader: url.startsWith("/api/uploads/") ? privateCoverLoader : undefined,
  unoptimized: !url.startsWith("/api/uploads/"),
});
export function TripCoverArt({
  record,
  sizes,
  priority = false,
  className = "",
}: {
  record: CoverRecord & { id: string; name: string };
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  const urls = tripCovers(record);
  return (
    <CardCoverSlider
      key={JSON.stringify([record.id, urls])}
      urls={urls}
      name={record.name}
      sizes={sizes}
      priority={priority}
      className={className}
    />
  );
}

function CardCoverSlider({
  urls,
  name,
  sizes,
  priority,
  className,
}: {
  urls: string[];
  name: string;
  sizes: string;
  priority: boolean;
  className: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const gesture = useRef({ x: 0, y: 0, moved: false, id: -1, start: 0 });
  function finishDrag(node: HTMLDivElement, id: number, x?: number) {
    const state = gesture.current;
    if (state.id !== id) return;
    state.id = -1;
    if (!state.moved) return;
    const delta = x === undefined ? 0 : state.x - x;
    const step = Math.abs(delta) >= Math.min(32, node.clientWidth * .2) ? Math.sign(delta) : 0;
    node.style.scrollSnapType = "";
    node.scrollTo({
      left: Math.max(0, Math.min(urls.length - 1, state.start + step)) * node.clientWidth,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }
  const [active, setActive] = useState(0);
  useEffect(() => onGestureInterrupted(() => {
    if (gesture.current.id < 0) return;
    gesture.current.id = -1;
    gesture.current.moved = false;
    if (track.current) track.current.style.scrollSnapType = "";
  }), []);
  const [requested, setRequested] = useState<Set<number>>(() => new Set([0]));
  const requestSlide = (index: number) =>
    setRequested((previous) =>
      previous.has(index) ? previous : new Set([...previous, index]),
    );
  return (
    <div
      className={`trip-cover-art ${className}`}
      onClick={(event) => {
        if (gesture.current.moved) {
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        const link = event.currentTarget
          .closest("article")
          ?.querySelector<HTMLButtonElement>(
            ".trip-card-link, .compact-trip-link",
          );
        if (link) {
          event.stopPropagation();
          link.click();
        }
      }}
    >
      <div
        ref={track}
        className="trip-cover-carousel"
        role="region"
        aria-label={`รูปปก ${name}`}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;
          gesture.current = {
            x: event.clientX, y: event.clientY, moved: false,
            id: event.pointerId, start: active,
          };
          if (urls.length < 2) return;
          // Touch uses the native compositor and scroll snap. Capture only
          // mouse/pen drags, where the browser cannot pan the track.
          if (event.pointerType === "touch") {
            gesture.current.id = -1;
            return;
          }
          event.currentTarget.setPointerCapture(event.pointerId);
          if (active + 1 < urls.length) requestSlide(active + 1);
          if (active > 0) requestSlide(active - 1);
        }}
        onPointerMove={(event) => {
          const state = gesture.current;
          if (state.id !== event.pointerId || urls.length < 2) return;
          const dx = state.x - event.clientX;
          const node = event.currentTarget;
          if (!state.moved) {
            if (gestureAxis(dx, state.y - event.clientY) !== "horizontal") return;
            state.moved = true;
            node.style.scrollSnapType = "none";
          }
          node.scrollLeft = state.start * node.clientWidth + dx;
        }}
        onPointerUp={(event) => finishDrag(event.currentTarget, event.pointerId, event.clientX)}
        onLostPointerCapture={(event) => finishDrag(event.currentTarget, event.pointerId)}
        onPointerCancel={(event) => {
          finishDrag(event.currentTarget, event.pointerId);
          gesture.current.moved = true;
        }}
        onScroll={(event) => {
          const node = event.currentTarget;
          const next = Math.max(
            0,
            Math.min(
              urls.length - 1,
              Math.round(node.scrollLeft / Math.max(1, node.clientWidth)),
            ),
          );
          if (next !== active) {
            requestSlide(next);
            setActive(next);
          }
        }}
      >
        {urls.map((url, index) => (
          <div
            key={url}
            className="trip-cover-slide"
            role="group"
            aria-label={`รูปที่ ${index + 1} จาก ${urls.length}`}
          >
            {(requested.has(index) || Math.abs(index - active) === 1) && (
              <Image
                src={url}
                alt={`รูปปก ${name} รูปที่ ${index + 1}`}
                fill
                sizes={sizes}
                priority={priority && index === 0}
                {...coverImageProps(url)}
                draggable={false}
              />
            )}
          </div>
        ))}
      </div>
      {urls.length > 1 && (
        <div
          className="trip-cover-pagination"
          aria-label={`รูปที่ ${active + 1} จาก ${urls.length}`}
        >
          {urls.map((_, index) => (
            <button
              key={index}
              type="button"
              aria-label={`ดูรูปที่ ${index + 1}`}
              aria-current={index === active ? "true" : undefined}
              onKeyDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                requestSlide(index);
                track.current?.scrollTo({
                  left: index * track.current.clientWidth,
                  behavior: window.matchMedia(
                    "(prefers-reduced-motion: reduce)",
                  ).matches
                    ? "instant"
                    : "smooth",
                });
              }}
            >
              <span />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function TripCoverCarousel({
  record,
}: {
  record: CoverRecord & { id: string; name: string };
}) {
  const urls = tripCovers(record);
  const track = useRef<HTMLDivElement>(null);
  const gesture = useRef({ x: 0, y: 0, moved: false });
  const previewTrigger = useRef<HTMLButtonElement | null>(null);
  const [initial] = useState(() => {
    const index = timelinePosition(record.id)?.cover ?? 0;
    return urls[index] ? index : 0;
  });
  const [active, setActive] = useState(initial);
  useLayoutEffect(() => {
    const node = track.current;
    if (node && initial) node.scrollLeft = initial * node.clientWidth;
  }, [initial]);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const closePreview = useCallback(() => {
    setPreviewIndex(null);
    previewTrigger.current?.focus({ preventScroll: true });
  }, [setPreviewIndex]);
  return (
    <>
      <div className="trip-detail-image-frame">
        <div
          ref={track}
          className="trip-cover-carousel"
          role="region"
          aria-label="รูปปกทริป"
          onPointerDown={(event) => {
            gesture.current = {
              x: event.clientX,
              y: event.clientY,
              moved: false,
            };
          }}
          onPointerMove={(event) => {
            if (
              Math.abs(event.clientX - gesture.current.x) > 8 ||
              Math.abs(event.clientY - gesture.current.y) > 8
            )
              gesture.current.moved = true;
          }}
          onPointerCancel={() => {
            gesture.current.moved = true;
          }}
          onScroll={(event) => {
            gesture.current.moved = true;
            const node = event.currentTarget;
            const next = Math.max(
              0,
              Math.min(
                urls.length - 1,
                Math.round(node.scrollLeft / Math.max(1, node.clientWidth)),
              ),
            );
            if (next !== active) rememberTimeline(record.id, { cover: next });
            setActive((current) => (current === next ? current : next));
          }}
        >
          {urls.map((url, index) => (
            <button
              key={`${index}-${url}`}
              type="button"
              className="trip-cover-slide trip-cover-preview-trigger"
              tabIndex={index === active ? 0 : -1}
              aria-label={`ดูรูปปก ${record.name} รูปที่ ${index + 1} แบบเต็ม`}
              aria-haspopup="dialog"
              onClick={(event) => {
                event.stopPropagation();
                if (event.detail !== 0 && gesture.current.moved) {
                  event.preventDefault();
                  return;
                }
                previewTrigger.current = event.currentTarget;
                setPreviewIndex(index);
              }}
            >
              <Image
                src={url}
                alt={`รูปปก ${record.name} รูปที่ ${index + 1}`}
                fill
                sizes="100vw"
                priority={index === initial}
                decoding={index === initial ? "auto" : "async"}
                {...coverImageProps(url)}
                draggable={false}
              />
            </button>
          ))}
        </div>
      </div>
      {urls.length > 1 && (
        <div
          className="trip-cover-pagination"
          aria-label={`รูปที่ ${active + 1} จาก ${urls.length}`}
        >
          {urls.map((_, index) => (
            <button
              key={index}
              type="button"
              aria-label={`ดูรูปที่ ${index + 1}`}
              aria-current={index === active ? "true" : undefined}
              onClick={() =>
                track.current?.scrollTo({
                  left: index * track.current.clientWidth,
                  behavior: window.matchMedia(
                    "(prefers-reduced-motion: reduce)",
                  ).matches
                    ? "instant"
                    : "smooth",
                })
              }
            >
              <span />
            </button>
          ))}
        </div>
      )}
      {previewIndex !== null && (
        <AttachmentPreviewOverlay
          gallery={
            urls.length > 1
              ? {
                  urls,
                  index: previewIndex,
                  select(index) {
                    setPreviewIndex(index);
                    setActive(index);
                    const node = track.current;
                    if (node) {
                      node.scrollTo({
                        left: node.clientWidth * index,
                        behavior: "instant",
                      });
                      previewTrigger.current =
                        node.querySelectorAll<HTMLButtonElement>(
                          ".trip-cover-preview-trigger",
                        )[index];
                    }
                  },
                }
              : undefined
          }
          preview={{
            url: urls[previewIndex],
            title: `รูปปก ${record.name} · ${previewIndex + 1}/${urls.length}`,
            mimeType: "image/jpeg",
          }}
          onClose={closePreview}
          closeLabel="ปิดรูป"
        />
      )}
    </>
  );
}
