"use client";
import { useState } from "react";

export function formatMoney(value: string | number) {
  const raw = String(value).replace(/[^\d.]/g, "");
  if (!raw) return "";
  const [whole, fraction] = raw.split(".");
  const grouped = (whole || "0")
    .replace(/^0+(?=\d)/, "")
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return fraction === undefined
    ? grouped
    : grouped + "." + fraction.slice(0, 2);
}
export function MoneyInput({
  name,
  defaultValue,
  required,
  placeholder,
}: {
  name: string;
  defaultValue?: string | number;
  required?: boolean;
  placeholder?: string;
}) {
  const [value, setValue] = useState(() => formatMoney(defaultValue ?? ""));
  return (
    <input
      name={name}
      inputMode="decimal"
      value={value}
      required={required}
      placeholder={placeholder}
      onChange={(event) => {
        const input = event.currentTarget;
        const tail = input.value
          .slice(input.selectionStart ?? input.value.length)
          .replace(/,/g, "").length;
        const formatted = formatMoney(input.value);
        setValue(formatted);
        if (tail)
          queueMicrotask(() => {
            if (document.activeElement !== input || input.value !== formatted)
              return;
            let pos = formatted.length,
              left = tail;
            while (pos && left) if (formatted[--pos] !== ",") left--;
            input.setSelectionRange(pos, pos);
          });
      }}
    />
  );
}
