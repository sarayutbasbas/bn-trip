"use client";

import { DecisionDialog } from "@/src/components/decision-dialog";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle } from "lucide-react";

function fieldLabel(field: HTMLElement) {
  const labelledBy = field.getAttribute("aria-labelledby");
  const labelled = labelledBy
    ? document.getElementById(labelledBy)?.textContent
    : "";
  const wrapped = field.closest("label")?.querySelector("span")?.textContent;
  const nearby = field.closest(".field")?.querySelector("label")?.textContent;
  return (
    labelled ||
    nearby ||
    wrapped ||
    field.getAttribute("aria-label") ||
    "ข้อมูลที่จำเป็น"
  )
    .replace(/\s+/g, " ")
    .trim();
}

function validationMessage(
  field: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement,
) {
  const label = fieldLabel(field);
  if (field.validity.valueMissing) return `กรุณากรอกหรือเลือก “${label}”`;
  if (field.validity.typeMismatch) return `รูปแบบ “${label}” ไม่ถูกต้อง`;
  if (field.validity.rangeUnderflow)
    return `“${label}” ต้องไม่น้อยกว่า ${field.getAttribute("min") || "ค่าที่กำหนด"}`;
  if (field.validity.rangeOverflow)
    return `“${label}” ต้องไม่เกิน ${field.getAttribute("max") || "ค่าที่กำหนด"}`;
  if (field.validity.tooShort) return `“${label}” สั้นกว่าที่กำหนด`;
  if (field.validity.tooLong) return `“${label}” ยาวเกินกว่าที่กำหนด`;
  if (field.validity.patternMismatch) return `รูปแบบ “${label}” ไม่ถูกต้อง`;
  return field.validationMessage || `กรุณาตรวจสอบ “${label}”`;
}

export function FormErrorDialog({
  title = "กรุณาตรวจสอบข้อมูล",
  description,
  onClose,
}: {
  title?: string;
  description: string;
  onClose: () => void;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => buttonRef.current?.focus(), []);
  if (typeof document === "undefined") return null;
  return createPortal(
    <DecisionDialog
      heading={title}
      description={description}
      icon={<AlertTriangle size={22} />}
      titleId="form-error-title"
      confirmLabel="ตกลง"
      onConfirm={onClose}
      confirmRef={buttonRef}
      error
    />,
    document.body,
  );
}

export function GlobalFormValidationDialog() {
  const [error, setError] = useState<{
    message: string;
    field: HTMLElement;
    host: HTMLElement | null;
  } | null>(null);
  useEffect(() => {
    let first = true;
    const handleInvalid = (event: Event) => {
      const field = event.target;
      if (!(
        field instanceof HTMLInputElement ||
        field instanceof HTMLSelectElement ||
        field instanceof HTMLTextAreaElement
      ))
        return;
      event.preventDefault();
      if (!first) return;
      first = false;
      queueMicrotask(() => {
        first = true;
      });
      const host = field.closest<HTMLElement>(".field") ?? field.parentElement;
      setError({
        message: validationMessage(field),
        field,
        host: host && field.getClientRects().length ? host : null,
      });
    };
    document.addEventListener("invalid", handleInvalid, true);
    return () => document.removeEventListener("invalid", handleInvalid, true);
  }, []);
  useEffect(() => {
    if (!error?.host) return;
    const { field } = error;
    const clear = () => setError(null);
    const old = field.getAttribute("aria-describedby");
    field.setAttribute("aria-invalid", "true");
    field.setAttribute(
      "aria-describedby",
      [old, "field-validation-message"].filter(Boolean).join(" "),
    );
    field.focus();
    field.addEventListener("input", clear);
    field.addEventListener("change", clear);
    return () => {
      field.removeAttribute("aria-invalid");
      if (old) field.setAttribute("aria-describedby", old);
      else field.removeAttribute("aria-describedby");
      field.removeEventListener("input", clear);
      field.removeEventListener("change", clear);
    };
  }, [error]);
  if (!error) return null;
  if (error.host)
    return createPortal(
      <small id="field-validation-message" role="alert">
        {error.message}
      </small>,
      error.host,
    );
  return (
    <FormErrorDialog
      description={error.message}
      onClose={() => setError(null)}
    />
  );
}
