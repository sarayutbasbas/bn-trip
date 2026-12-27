"use client";
import { useState } from "react";

export function singleLineName(value: string) {
  return value.replace(/[ \t]*[\r\n]+[ \t]*/g, " ");
}

export function TripNameInput({defaultValue = "", value, onChange, placeholder}: {
  defaultValue?: string; value?: string; onChange?: (value: string) => void; placeholder?: string;
}) {
  const [draft, setDraft] = useState(defaultValue);
  return <input name="name" aria-label="ชื่อทริป" className="trip-name-input" required maxLength={160}
    value={singleLineName(value ?? draft)} placeholder={placeholder}
    onChange={event => {const next = event.target.value;setDraft(next);onChange?.(next)}}
    onPaste={event => {
      const text = event.clipboardData.getData("text");
      if (!/[\r\n]/.test(text)) return;
      event.preventDefault();
      event.currentTarget.setRangeText(singleLineName(text));
      const next = event.currentTarget.value.slice(0,160);
      setDraft(next); onChange?.(next);
    }} />;
}
