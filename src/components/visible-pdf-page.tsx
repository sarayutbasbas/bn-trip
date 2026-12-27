"use client";
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { useEffect, useRef, useState } from "react";

const listeners = new WeakMap<Element, (visible: boolean) => void>();
let observer: IntersectionObserver | undefined;
// Keep the layout when a page leaves the reading window, but release its bitmap.
export function VisiblePdfPage({
  pdf,
  pageNumber,
  className,
}: {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  className: string;
}) {
  const ref = useRef<HTMLElement>(null);
  const [near, setNear] = useState(
    () => typeof IntersectionObserver === "undefined",
  );
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    observer ??= new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          listeners.get(entry.target)?.(entry.isIntersecting);
      },
      { rootMargin: "700px 0px" },
    );
    listeners.set(node, setNear);
    observer.observe(node);
    return () => {
      observer?.unobserve(node);
      listeners.delete(node);
    };
  }, []);
  return (
    <article
      ref={ref}
      className={className}
      style={{ aspectRatio: "1 / 1.4142", alignSelf: "start" }}
      aria-label={`หน้า ${pageNumber}`}
    >
      <span>หน้า {pageNumber}</span>
      {near && <PageCanvas pdf={pdf} pageNumber={pageNumber} />}
    </article>
  );
}
function PageCanvas({
  pdf,
  pageNumber,
}: {
  pdf: PDFDocumentProxy;
  pageNumber: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let active = true;
    let task: { cancel: () => void } | undefined;
    let page: PDFPageProxy | undefined;
    void pdf
      .getPage(pageNumber)
      .then((value) => {
        if (!active) return;
        page = value;
        const natural = page.getViewport({ scale: 1 });
        // Limit exceptionally large scans to four megapixels and 4096px per side.
        const scale = Math.min(
          1.75,
          4096 / Math.max(natural.width, natural.height),
          Math.sqrt(4000000 / (natural.width * natural.height)),
        );
        const viewport = page.getViewport({ scale });
        const context = canvas.getContext("2d");
        if (!context) throw Error();
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        if (canvas.parentElement)
          canvas.parentElement.style.aspectRatio =
            canvas.width + " / " + canvas.height;
        const render = page.render({
          canvas,
          canvasContext: context,
          viewport,
        });
        task = render;
        return render.promise;
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      task?.cancel();
      canvas.width = canvas.height = 0;
      page?.cleanup();
    };
  }, [pdf, pageNumber]);
  return failed ? <p>แสดงหน้านี้ไม่สำเร็จ</p> : <canvas ref={ref} />;
}
