"use client";

import { CalendarDays, Clock } from "lucide-react";
import type { ComponentProps } from "react";

type PickerProps = Omit<
  ComponentProps<"input">,
  "type" | "value" | "children"
> & {
  type: "date" | "time";
  value: string;
  shortYear?: boolean;
};

export function NativePicker({
  type,
  value,
  shortYear,
  lang = "th-TH-u-ca-gregory",
  ...props
}: PickerProps) {
  const isDate = type === "date";
  const Icon = isDate ? CalendarDays : Clock;
  const placeholder = lang.startsWith("en")
    ? isDate
      ? "Choose date"
      : "Choose time"
    : isDate
      ? "เลือกวันที่"
      : "เลือกเวลา";
  const text =
    isDate && value
      ? new Date(value + "T12:00:00").toLocaleDateString(
          shortYear ? "th-TH" : lang,
          {
            day: "numeric",
            month: "short",
            year: shortYear ? "2-digit" : "numeric",
          },
        )
      : value;
  return (
    <label
      className={`native-picker-control${props.disabled ? " disabled" : ""}`}
      data-empty={!value || undefined}
    >
      <span className="native-picker-value" aria-hidden="true">
        {text || placeholder}
      </span>
      <Icon size={18} aria-hidden="true" />
      <input {...props} lang={lang} type={type} value={value} />
    </label>
  );
}
