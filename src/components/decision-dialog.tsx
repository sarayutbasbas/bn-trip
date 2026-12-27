"use client";
import { useDialog } from "./ui/use-dialog";
import { useId, type ReactNode, type Ref } from "react";
import { AppButton } from "./ui/buttons";

type Props = {
  heading: ReactNode;
  description: ReactNode;
  icon: ReactNode;
  titleId?: string;
  confirmLabel: ReactNode;
  onConfirm: () => void;
  confirmRef?: Ref<HTMLButtonElement>;
  disabled?: boolean;
  cancelLabel?: ReactNode;
  onCancel?: () => void;
  error?: boolean;
};
export function DecisionDialog({
  heading,
  description,
  icon,
  titleId,
  confirmLabel,
  onConfirm,
  confirmRef,
  disabled,
  cancelLabel,
  onCancel,
  error,
}: Props) {
  const id = useId();
  const layer = useDialog(
    "confirm-open",
    disabled ? undefined : (onCancel ?? onConfirm),
  );
  return (
    <div
      ref={layer}
      className={
        error ? "confirm-backdrop error-dialog-backdrop" : "confirm-backdrop"
      }
      role="presentation"
      onMouseDown={(e) => {
        if (!disabled && e.target === e.currentTarget) onCancel?.();
      }}
    >
      <div
        className={error ? "confirm-dialog error-dialog" : "confirm-dialog"}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId || id}
        aria-describedby={id + "-description"}
      >
        <span
          className={error ? "confirm-icon error-dialog-icon" : "confirm-icon"}
          aria-hidden
        >
          {icon}
        </span>
        <h2 id={titleId || id}>{heading}</h2>
        <p
          id={id + "-description"}
          style={
            error
              ? {
                  whiteSpace: "pre-line",
                  maxHeight: "45dvh",
                  overflowY: "auto",
                  textAlign: "start",
                }
              : undefined
          }
        >
          {description}
        </p>
        <div
          className={
            error ? "confirm-actions error-dialog-actions" : "confirm-actions"
          }
        >
          {onCancel && (
            <AppButton variant="cancel" onClick={onCancel} disabled={disabled}>
              {cancelLabel}
            </AppButton>
          )}
          <AppButton
            variant="confirm"
            ref={confirmRef}
            onClick={onConfirm}
            disabled={disabled}
          >
            {confirmLabel}
          </AppButton>
        </div>
      </div>
    </div>
  );
}
