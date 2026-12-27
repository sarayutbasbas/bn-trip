"use client";

import { onGestureInterrupted } from "@/src/lib/gestures";
import { useDialog } from "./ui/use-dialog";
import { LockKeyhole } from "lucide-react";
import { AppButton, CloseButton } from "@/src/components/ui/buttons";
import Image from "next/image";
import { createPortal } from "react-dom";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { VisiblePdfPage } from "./visible-pdf-page";
import type { PDFDocumentProxy } from "pdfjs-dist";

export type AttachmentMediaPreview = {
  url: string;
  title: string;
  mimeType: string;
  temporary?: boolean;
  filename?: string;
};

function AttachmentPdfPreview({ url }: { url: string }) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<
    | {
        mode: "pan";
        pointerId: number;
        startX: number;
        startY: number;
        scrollLeft: number;
        scrollTop: number;
      }
    | {
        mode: "pinch";
        distance: number;
        scale: number;
        localX: number;
        localY: number;
        scrollLeft: number;
        scrollTop: number;
      }
    | null
  >(null);
  const passwordInput = useRef<HTMLInputElement>(null);
  const unlock = useRef<((value: string) => void) | null>(null);
  const [challenge, setChallenge] = useState<"required" | "incorrect" | null>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState("");
  const [scale, setScale] = useState(1);

  const distance = () => {
    const points = [...pointers.current.values()];
    return points.length < 2
      ? 0
      : Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
  };
  const midpoint = () => {
    const points = [...pointers.current.values()];
    return points.length < 2
      ? { x: 0, y: 0 }
      : {
          x: (points[0].x + points[1].x) / 2,
          y: (points[0].y + points[1].y) / 2,
        };
  };
  const beginPinch = () => {
    const viewport = viewportRef.current;
    if (!viewport || pointers.current.size < 2) return;
    const center = midpoint();
    const rect = viewport.getBoundingClientRect();
    gesture.current = {
      mode: "pinch",
      distance: distance(),
      scale,
      localX: center.x - rect.left,
      localY: center.y - rect.top,
      scrollLeft: viewport.scrollLeft,
      scrollTop: viewport.scrollTop,
    };
  };

  useEffect(() => {
    let active = true;
    let loadingTask: { destroy: () => Promise<void> } | null = null;
    void import("pdfjs-dist")
      .then(async (pdfjs) => {
        if (!active) return;
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/build/pdf.worker.min.mjs",
          import.meta.url,
        ).toString();
        const task = pdfjs.getDocument({ url, withCredentials: true });
        loadingTask = task;
        // Resume this same PDF.js worker, including when the file is cached offline.
        task.onPassword = (resume: (value: string) => void, reason: number) => {
          if (!active) return;
          unlock.current = resume;
          setChallenge(reason === pdfjs.PasswordResponses.INCORRECT_PASSWORD
            ? "incorrect" : "required");
        };
        const loaded = await task.promise;
        if (active) setPdf(loaded);
      })
      .catch(() => {
        if (active) setError("เปิด PDF ไม่สำเร็จ");
      });
    return () => {
      active = false;
      unlock.current = null;
      if (loadingTask) void loadingTask.destroy().catch(() => undefined);
    };
  }, [url]);

  if (error) return <p className="attachment-preview-status error">{error}</p>;
  if (challenge) return (
    <div className="pdf-unlock">
      <form autoComplete="off" onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        const input = passwordInput.current;
        const resume = unlock.current;
        if (!resume || !input?.value) return;
        unlock.current = null;
        const value = input.value;
        input.value = "";
        setChallenge(null);
        resume(value);
      }}>
        <LockKeyhole size={28} aria-hidden="true" />
        <strong>เอกสารนี้มีรหัสผ่าน</strong>
        <label>รหัสผ่าน PDF
          <input ref={passwordInput} type="password" required autoComplete="off"
            autoCapitalize="none" spellCheck={false} enterKeyHint="go"
            aria-invalid={challenge === "incorrect"} placeholder="กรอกรหัสผ่าน" />
        </label>
        {challenge === "incorrect" && <span role="alert">รหัสผ่านไม่ถูกต้อง กรุณาลองอีกครั้ง</span>}
        <AppButton type="submit" variant="primary" allowOffline>เปิด PDF</AppButton>
      </form>
    </div>
  );
  if (!pdf) return <p className="attachment-preview-status">กำลังเปิด PDF…</p>;

  return (
    <div
      ref={viewportRef}
      className={`attachment-pdf-viewport${scale > 1 ? " is-zoomed" : ""}`}
      onPointerDown={(event) => {
        const viewport = viewportRef.current;
        if (!viewport) return;
        pointers.current.set(event.pointerId, {
          x: event.clientX,
          y: event.clientY,
        });
        event.currentTarget.setPointerCapture(event.pointerId);
        if (pointers.current.size >= 2) beginPinch();
        else {
          gesture.current = {
            mode: "pan",
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            scrollLeft: viewport.scrollLeft,
            scrollTop: viewport.scrollTop,
          };
        }
      }}
      onPointerMove={(event) => {
        const viewport = viewportRef.current;
        if (!viewport || !pointers.current.has(event.pointerId)) return;
        pointers.current.set(event.pointerId, {
          x: event.clientX,
          y: event.clientY,
        });
        const currentGesture = gesture.current;
        if (!currentGesture) return;
        if (pointers.current.size >= 2) {
          if (currentGesture.mode !== "pinch") {
            beginPinch();
            return;
          }
          if (currentGesture.distance <= 0) return;
          const nextScale = Math.max(
            1,
            Math.min(
              5,
              currentGesture.scale * (distance() / currentGesture.distance),
            ),
          );
          const ratio = nextScale / currentGesture.scale;
          setScale(nextScale);
          requestAnimationFrame(() => {
            viewport.scrollLeft =
              (currentGesture.scrollLeft + currentGesture.localX) * ratio -
              currentGesture.localX;
            viewport.scrollTop =
              (currentGesture.scrollTop + currentGesture.localY) * ratio -
              currentGesture.localY;
          });
          return;
        }
        if (currentGesture.mode === "pan") {
          viewport.scrollLeft =
            currentGesture.scrollLeft - (event.clientX - currentGesture.startX);
          viewport.scrollTop =
            currentGesture.scrollTop - (event.clientY - currentGesture.startY);
        }
      }}
      onPointerUp={(event) => {
        const viewport = viewportRef.current;
        pointers.current.delete(event.pointerId);
        if (event.currentTarget.hasPointerCapture(event.pointerId))
          event.currentTarget.releasePointerCapture(event.pointerId);
        const remaining = [...pointers.current.entries()][0];
        gesture.current =
          remaining && viewport
            ? {
                mode: "pan",
                pointerId: remaining[0],
                startX: remaining[1].x,
                startY: remaining[1].y,
                scrollLeft: viewport.scrollLeft,
                scrollTop: viewport.scrollTop,
              }
            : null;
      }}
      onPointerCancel={(event) => {
        pointers.current.delete(event.pointerId);
        gesture.current = null;
      }}
      onDoubleClick={() => {
        const viewport = viewportRef.current;
        if (!viewport) return;
        if (scale > 1) {
          setScale(1);
          viewport.scrollTo({ top: 0, left: 0 });
        } else setScale(2);
      }}
    >
      <div
        className="attachment-pdf-pages"
        style={{ width: `${scale * 100}%` }}
      >
        {Array.from({ length: pdf.numPages }, (_, index) => (
          <VisiblePdfPage
            className="attachment-pdf-page"
            key={index + 1}
            pdf={pdf}
            pageNumber={index + 1}
          />
        ))}
      </div>
    </div>
  );
}

export function AttachmentPreviewOverlay({
  preview,
  gallery,
  onClose,
  closeLabel = "ปิดตัวอย่างเอกสาร",
  footer,
  busy = false,
}: {
  preview: AttachmentMediaPreview;
  gallery?: { urls: string[]; index: number; select: (index: number) => void };
  onClose: () => void;
  closeLabel?: string;
  footer?: ReactNode;
  busy?: boolean;
}) {
  const imageViewportRef = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<
    | {
        mode: "pan";
        pointerId: number;
        startX: number;
        startY: number;
        panX: number;
        panY: number;
      }
    | {
        mode: "pinch";
        distance: number;
        scale: number;
        contentX: number;
        contentY: number;
      }
    | null
  >(null);
  const axis = useRef<"pending" | "horizontal" | "down" | null>(null);
  const [pull, setPull] = useState(0);
  const [failed, setFailed] = useState("");
  const mime = preview.mimeType?.toLowerCase() || "";
  const name = preview.filename || preview.title;
  const isPdf =
    mime.includes("pdf") ||
    (!mime.startsWith("image/") && /\.pdf$/i.test(name));
  const isImage =
    !isPdf &&
    (mime.startsWith("image/") ||
      /\.(png|jpe?g|heic|webp|avif|gif)$/i.test(name));
  const [offset, setOffset] = useState(0);
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });

  useEffect(() => onGestureInterrupted(() => {
    pointers.current.clear();
    gesture.current = null;
    axis.current = null;
    setOffset(0);
    setPull(0);
  }), []);
  const select = (index: number) => {
    if (
      !gallery ||
      index < 0 ||
      index >= gallery.urls.length ||
      index === gallery.index
    )
      return;
    setScale(1);
    setPan({ x: 0, y: 0 });
    setOffset(0);
    gallery.select(index);
  };
  const clampPan = (next: { x: number; y: number }, nextScale = scale) => {
    const viewport = imageViewportRef.current;
    if (!viewport || nextScale <= 1) return { x: 0, y: 0 };
    const limitX = (viewport.clientWidth * (nextScale - 1)) / 2;
    const limitY = (viewport.clientHeight * (nextScale - 1)) / 2;
    return {
      x: Math.max(-limitX, Math.min(limitX, next.x)),
      y: Math.max(-limitY, Math.min(limitY, next.y)),
    };
  };
  const pointerDistance = () => {
    const points = [...pointers.current.values()];
    return points.length < 2
      ? 0
      : Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
  };
  const pointerMidpoint = () => {
    const points = [...pointers.current.values()];
    return points.length < 2
      ? { x: 0, y: 0 }
      : {
          x: (points[0].x + points[1].x) / 2,
          y: (points[0].y + points[1].y) / 2,
        };
  };
  const beginPinch = () => {
    const viewport = imageViewportRef.current;
    if (!viewport || pointers.current.size < 2) return;
    const midpoint = pointerMidpoint();
    const rect = viewport.getBoundingClientRect();
    gesture.current = {
      mode: "pinch",
      distance: pointerDistance(),
      scale,
      contentX: (midpoint.x - (rect.left + rect.width / 2) - pan.x) / scale,
      contentY: (midpoint.y - (rect.top + rect.height / 2) - pan.y) / scale,
    };
  };

  const layer = useDialog("sheet-open", busy ? undefined : onClose);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      ref={layer}
      className="attachment-preview-overlay"
      data-image={isImage || undefined}
      role="dialog"
      aria-modal="true"
      aria-label={preview.title}
      onMouseDown={(event) => {
        if (!busy && event.target === event.currentTarget) onClose();
      }}
      onPointerDown={(event) => event.stopPropagation()}
      onPointerMove={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
      onPointerCancel={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
    >
      <header>
        <strong aria-live="polite">{preview.title}</strong>
        <CloseButton
          type="button"
          disabled={busy}
          onClick={onClose}
          aria-label={closeLabel}
        />
      </header>
      <div className="attachment-preview-content">
        {isImage ? (
          <div
            ref={imageViewportRef}
            className={`attachment-preview-image-viewport${scale > 1 ? " is-zoomed" : ""}`}
            onPointerDown={(event) => {
              axis.current =
                !pointers.current.size && scale === 1 ? "pending" : null;
              setPull(0);
              setOffset(0);
              pointers.current.set(event.pointerId, {
                x: event.clientX,
                y: event.clientY,
              });
              event.currentTarget.setPointerCapture(event.pointerId);
              if (pointers.current.size >= 2) {
                beginPinch();
              } else {
                gesture.current = {
                  mode: "pan",
                  pointerId: event.pointerId,
                  startX: event.clientX,
                  startY: event.clientY,
                  panX: pan.x,
                  panY: pan.y,
                };
              }
            }}
            onPointerMove={(event) => {
              if (!pointers.current.has(event.pointerId)) return;
              pointers.current.set(event.pointerId, {
                x: event.clientX,
                y: event.clientY,
              });
              const currentGesture = gesture.current;
              if (!currentGesture) return;
              if (pointers.current.size >= 2) {
                if (currentGesture.mode !== "pinch") {
                  beginPinch();
                  return;
                }
                const viewport = imageViewportRef.current;
                if (!viewport || currentGesture.distance <= 0) return;
                const nextScale = Math.max(
                  1,
                  Math.min(
                    5,
                    currentGesture.scale *
                      (pointerDistance() / currentGesture.distance),
                  ),
                );
                const midpoint = pointerMidpoint();
                const rect = viewport.getBoundingClientRect();
                const nextPan = clampPan(
                  {
                    x:
                      midpoint.x -
                      (rect.left + rect.width / 2) -
                      currentGesture.contentX * nextScale,
                    y:
                      midpoint.y -
                      (rect.top + rect.height / 2) -
                      currentGesture.contentY * nextScale,
                  },
                  nextScale,
                );
                setScale(nextScale);
                setPan(nextPan);
                return;
              }
              if (axis.current && currentGesture.mode === "pan") {
                const dx = event.clientX - currentGesture.startX;
                const dy = event.clientY - currentGesture.startY;
                if (
                  axis.current === "pending" &&
                  Math.max(Math.abs(dx), Math.abs(dy)) >= 9
                ) {
                  if (dy > Math.abs(dx) * 1.2 && !busy) axis.current = "down";
                  else if (Math.abs(dx) > Math.abs(dy) * 1.2 && gallery)
                    axis.current = "horizontal";
                  else axis.current = null;
                }
                if (axis.current === "down") setPull(Math.max(0, dy));
                if (axis.current === "horizontal" && gallery) {
                  const edge =
                    dx > 0
                      ? gallery.index === 0
                      : gallery.index === gallery.urls.length - 1;
                  setOffset(dx * (edge ? 0.18 : 1));
                }
              }
              if (currentGesture.mode === "pan" && scale > 1) {
                setPan(
                  clampPan({
                    x:
                      currentGesture.panX +
                      event.clientX -
                      currentGesture.startX,
                    y:
                      currentGesture.panY +
                      event.clientY -
                      currentGesture.startY,
                  }),
                );
              }
            }}
            onPointerUp={(event) => {
              const start = gesture.current;
              const dismiss =
                !busy &&
                axis.current === "down" &&
                scale === 1 &&
                start?.mode === "pan" &&
                start.pointerId === event.pointerId &&
                event.clientY - start.startY >=
                  Math.min(90, event.currentTarget.clientHeight * 0.14);
              if (
                gallery &&
                axis.current === "horizontal" &&
                start?.mode === "pan" &&
                start.pointerId === event.pointerId
              ) {
                const dx = event.clientX - start.startX;
                const dy = event.clientY - start.startY;
                if (
                  Math.abs(dx) >
                  Math.max(
                    Math.abs(dy) * 1.2,
                    Math.min(64, event.currentTarget.clientWidth * 0.15),
                  )
                )
                  select(gallery.index + (dx < 0 ? 1 : -1));
              }
              axis.current = null;
              setPull(0);
              setOffset(0);
              pointers.current.delete(event.pointerId);
              if (event.currentTarget.hasPointerCapture(event.pointerId))
                event.currentTarget.releasePointerCapture(event.pointerId);
              const remaining = [...pointers.current.entries()][0];
              if (dismiss) onClose();
              gesture.current = remaining
                ? {
                    mode: "pan",
                    pointerId: remaining[0],
                    startX: remaining[1].x,
                    startY: remaining[1].y,
                    panX: pan.x,
                    panY: pan.y,
                  }
                : null;
            }}
            onPointerCancel={(event) => {
              axis.current = null;
              setPull(0);
              setOffset(0);
              pointers.current.delete(event.pointerId);
              gesture.current = null;
            }}
            onDoubleClick={() => {
              if (scale > 1) {
                setScale(1);
                setPan({ x: 0, y: 0 });
              } else {
                setScale(2);
              }
            }}
          >
            <div
              className="preview-strip"
              style={{
                transform: `translate3d(calc(${-100 * (gallery?.index ?? 0)}% + ${offset}px),${pull}px,0)`,
                opacity: Math.max(0.45, 1 - pull / 360),
                transition: offset || pull ? "none" : undefined,
              }}
            >
              {(gallery?.urls ?? [preview.url]).map((url, index) => {
                if (Math.abs(index - (gallery?.index ?? 0)) > 1) return null;
                const current = index === (gallery?.index ?? 0);
                return (
                  <div
                    key={url}
                    aria-hidden={!current}
                    className="attachment-preview-image-canvas"
                    style={{
                      left: index * 100 + "%",
                      width: "100%",
                      transform: current
                        ? `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${scale})`
                        : "none",
                    }}
                  >
                    {failed === url ? (
                      <p
                        role="alert"
                        className="attachment-preview-status error"
                      >
                        เปิดรูปไม่สำเร็จ
                      </p>
                    ) : (
                      <Image
                        onError={() => setFailed(url)}
                        src={url}
                        alt={current ? preview.title : ""}
                        fill
                        sizes="100vw"
                        unoptimized
                        draggable={false}
                        loading="eager"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : isPdf ? (
          <AttachmentPdfPreview key={preview.url} url={preview.url} />
        ) : (
          <iframe src={preview.url} title={preview.title} />
        )}
        {footer && scale === 1 && (
          <div className="preview-footer">{footer}</div>
        )}
        {gallery && scale === 1 && (
          <div className="preview-pages">
            {gallery.urls.map((url, i) => (
              <button
                type="button"
                key={url}
                aria-label={`ดูรูปปกที่ ${i + 1}`}
                aria-current={i === gallery.index ? "true" : undefined}
                onClick={() => select(i)}
              >
                <span />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
