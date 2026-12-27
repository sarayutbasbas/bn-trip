"use client";
import type { ReactNode } from "react";
import { CheckCircle2 } from "lucide-react";
import { CloseButton, AppButton } from "./ui/buttons";
import { useDialog } from "./ui/use-dialog";
type Props = {
  title: string;
  hint?: string;
  cancelLabel?: string;
  applyLabel: string;
  error?: string;
  disabled?: boolean;
  onClose: () => void;
  onApply: () => void;
  children: ReactNode;
};
export function CropEditor({
  title,
  hint = "ลากด้วยหนึ่งนิ้ว · จีบเข้า–ออกด้วยสองนิ้ว",
  cancelLabel = "ยกเลิก",
  applyLabel,
  error,
  disabled,
  onClose,
  onApply,
  children,
}: Props) {
  const ref = useDialog("sheet-open", onClose);
  return (
    <div
      ref={ref}
      className="crop-editor"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <header>
        <CloseButton onClick={onClose} aria-label={cancelLabel} />
        <div>
          <strong>{title}</strong>
          <small>{hint}</small>
        </div>
        <span />
      </header>
      {children}
      <footer>
        {error && (
          <p className="cover-error" role="alert">
            {error}
          </p>
        )}
        <AppButton
          variant="primary"
          className="crop-apply"
          onClick={onApply}
          disabled={disabled}
        >
          <CheckCircle2 size={18} />
          {applyLabel}
        </AppButton>
      </footer>
    </div>
  );
}
