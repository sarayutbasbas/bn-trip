"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { packExpenseTags } from "@/src/lib/pack-expense-tags";

import { FileText } from "lucide-react";
import type { TimelineDocument } from "./bn-trip-app";
import { AttachmentPreviewOverlay } from "./attachment-preview-overlay";

type Tag = { id?: string; key: string; value: number };
const currency = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

type Props = { tripId: string; documents?: TimelineDocument[] } & (
  | { costs: Tag[]; onOpen: (index: number) => void }
  | { costs?: undefined; onOpen?: never }
);

export function TimelineExpenseTags({
  costs = [],
  onOpen,
  documents = [],
  tripId,
}: Props) {
  const [preview, setPreview] = useState<TimelineDocument | null>(null);
  const tags = [...costs, ...(documents ?? [])];
  const container = useRef<HTMLDivElement>(null);
  const measurements = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<{
    signature: string;
    rows: number[][];
  } | null>(null);
  const signature = JSON.stringify(
    tags.map((tag) =>
      "title" in tag ? [tag.id, tag.title] : [tag.id, tag.key, tag.value],
    ),
  );
  const rows =
    layout?.signature === signature
      ? layout.rows
      : [tags.map((_, index) => index)];

  useLayoutEffect(() => {
    const element = container.current,
      measure = measurements.current;
    if (!element || !measure) return;
    let disposed = false;
    const update = () => {
      if (disposed) return;
      const width = element.getBoundingClientRect().width;
      if (!width) return;
      const widths = Array.from(
        measure.children,
        (child) => child.getBoundingClientRect().width,
      );
      const next = packExpenseTags(widths, width, 5);
      setLayout((previous) =>
        previous?.signature === signature &&
        JSON.stringify(previous.rows) === JSON.stringify(next)
          ? previous
          : { signature, rows: next },
      );
    };
    update();
    // The hidden measuring strip follows width but never changes height
    // when tags wrap. Do not observe the rows that this effect lays out.
    let frame = 0;
    const schedule = () => {
      if (disposed || frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        update();
      });
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(measure);
    void document.fonts.ready.then(schedule);
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [signature]);

  const content = (cost: Tag) => (
    <>
      <span className="timeline-expense-tag-name">
        {cost.key || "ค่าใช้จ่าย"}
      </span>
      <span className="timeline-expense-tag-amount">
        ฿{currency.format(cost.value)}
      </span>
    </>
  );
  function badge(index: number, measuring = false) {
    const tag = tags[index];
    const doc = "title" in tag;
    const className = doc ? "timeline-document-badge" : "timeline-expense-tag";
    const label = doc
      ? tag.title
      : tag.key + " · ฿" + currency.format(tag.value);
    const children = doc ? (
      <>
        <FileText size={11} aria-hidden="true" />
        <span>{tag.title}</span>
      </>
    ) : (
      content(tag)
    );
    const key = className + (tag.id || index);
    if (measuring)
      return (
        <span key={key} className={className}>
          {children}
        </span>
      );
    return (
      <button
        type="button"
        key={key}
        className={className}
        title={label}
        aria-label={
          doc
            ? tag.title
            : "เปิดค่าใช้จ่าย " + tag.key + " ฿" + currency.format(tag.value)
        }
        onClick={(event) => {
          event.stopPropagation();
          if (doc) setPreview(tag);
          else onOpen?.(index);
        }}
      >
        {children}
      </button>
    );
  }
  return (
    <div ref={container} className="timeline-expense-tags">
      <div
        ref={measurements}
        className="timeline-expense-tag-measure"
        aria-hidden="true"
        inert
      >
        {tags.map((_, index) => badge(index, true))}
      </div>
      {rows.map((row, rowIndex) => (
        <div className="timeline-expense-tag-row" key={rowIndex}>
          {row.map((index) => badge(index))}
        </div>
      ))}
      {preview && (
        <AttachmentPreviewOverlay
          preview={{
            url: "/api/trips/" + tripId + "/documents/" + preview.id + "/file",
            title: preview.title,
            filename: preview.original_filename,
            mimeType: preview.mime_type,
          }}
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  );
}
