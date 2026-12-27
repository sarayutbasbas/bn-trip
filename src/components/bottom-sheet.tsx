"use client";

import { useSheetForm } from "./ui/sheet-form";
import { DecisionDialog } from "./decision-dialog";
import { AlertTriangle } from "lucide-react";
import { onGestureInterrupted } from "@/src/lib/gestures";
import { useDialog } from "./ui/use-dialog";
import {
  AppButton,
  CloseButton,
  DeleteButton,
} from "@/src/components/ui/buttons";
import { useId } from "react";
import type {
  FormEvent,
  FormEventHandler,
  HTMLAttributes,
  ReactNode,
  Ref,
} from "react";
import {
  useImperativeHandle,
  useCallback,
  useLayoutEffect,
  useEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { haptic } from "@/src/lib/native-motion";

type BottomSheetCommonProps = {
  title: ReactNode;
  titleId?: string;
  subtitle?: ReactNode;
  closeLabel?: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  backdropClassName?: string;
  backdropRef?: Ref<HTMLDivElement>;
  bodyClassName?: string;
  busy?: boolean;
  closeOnBackdrop?: boolean;
  headerActions?: ReactNode;
  submitLabel?: ReactNode;
  submitDisabled?: boolean;
  onAction?: () => void;
  deleteLabel?: string;
  deleteIcon?: ReactNode;
  onDelete?: () => void;
  deleteDisabled?: boolean;
};

type BottomSheetFormProps = BottomSheetCommonProps & {
  onSubmit: FormEventHandler<HTMLFormElement>;
  formRef?: Ref<HTMLFormElement>;
  onChange?: FormEventHandler<HTMLFormElement>;
};

type BottomSheetSectionProps = BottomSheetCommonProps & {
  onSubmit?: undefined;
  formRef?: never;
  onChange?: never;
};

export type BottomSheetProps = BottomSheetFormProps | BottomSheetSectionProps;

type SaveHandler = (event: FormEvent<HTMLFormElement>) => void | Promise<void>;

export function useBlockingSubmit() {
  const locked = useRef(false);
  const [saving, setSaving] = useState(false);
  const guard = useCallback(
    (event: FormEvent<HTMLFormElement>, submit: SaveHandler) => {
      event.preventDefault();
      if (locked.current) return;
      locked.current = true;
      setSaving(true);
      try {
        void Promise.resolve(submit(event))
          .catch((error) => console.error("Save failed", error))
          .finally(() => {
            locked.current = false;
            setSaving(false);
          });
      } catch (error) {
        locked.current = false;
        setSaving(false);
        console.error("Save failed", error);
      }
    },
    [],
  );
  return { saving, guard };
}

export function BlockingSaveOverlay({
  visible,
  title = "กำลังบันทึก…",
  description = "กรุณารอสักครู่",
}: {
  visible: boolean;
  title?: string;
  description?: string;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!visible) return;
    dialogRef.current?.focus();
    const blockKeys = (event: KeyboardEvent) => {
      if (event.key !== "Escape" && event.key !== "Enter") return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    document.addEventListener("keydown", blockKeys, true);
    return () => document.removeEventListener("keydown", blockKeys, true);
  }, [visible]);
  if (!visible || typeof document === "undefined") return null;
  return createPortal(
    <div className="save-progress-backdrop" role="presentation">
      <div
        ref={dialogRef}
        className="save-progress-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="save-progress-title"
        aria-describedby="save-progress-description"
        tabIndex={-1}
      >
        <span className="save-progress-spinner" aria-hidden="true" />
        <strong id="save-progress-title">{title}</strong>
        <span id="save-progress-description">{description}</span>
      </div>
    </div>,
    document.body,
  );
}

export function BottomSheetHeader({
  title,
  titleId,
  subtitle,
  closeLabel = "ปิด",
  onClose,
  busy = false,
  actions,
}: {
  title: ReactNode;
  titleId?: string;
  subtitle?: ReactNode;
  closeLabel?: string;
  onClose: () => void;
  busy?: boolean;
  actions?: ReactNode;
}) {
  return (
    <div className="modal-head bottom-sheet-head">
      <div>
        <h2 id={titleId}>{title}</h2>
        {subtitle ? <p>{subtitle}</p> : null}
      </div>
      <div className="bottom-sheet-head-actions">
        {actions}
        <CloseButton
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label={closeLabel}
        />
      </div>
    </div>
  );
}

export function BottomSheetFooter({
  submitLabel,
  submitDisabled = false,
  onAction,
  deleteLabel = "ลบรายการ",
  deleteIcon,
  onDelete,
  deleteDisabled = false,
}: {
  submitLabel: ReactNode;
  submitDisabled?: boolean;
  onAction?: () => void;
  deleteLabel?: string;
  deleteIcon?: ReactNode;
  onDelete?: () => void;
  deleteDisabled?: boolean;
}) {
  return (
    <div className="modal-submit-actions bottom-sheet-actions">
      <AppButton
        variant="primary"
        type={onAction ? "button" : "submit"}
        onClick={onAction}
        disabled={submitDisabled}
      >
        {submitLabel}
      </AppButton>
      {onDelete ? (
        <DeleteButton
          type="button"
          onClick={onDelete}
          disabled={deleteDisabled}
          aria-label={deleteLabel}
          title={deleteLabel}
        >
          {deleteIcon}
        </DeleteButton>
      ) : null}
    </div>
  );
}

// React can unmount a sheet from a save, a menu selection, or the close button.
// Finish the exit on the detached surface without delaying the action or cloning forms.
function exitSheet(layer: HTMLElement, panel: HTMLElement) {
  const path = location.href;
  const from = panel.style.translate;
  queueMicrotask(() => {
    if (
      layer.isConnected ||
      !layer.contains(panel) ||
      location.href !== path ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    layer.inert = true;
    layer.setAttribute("aria-hidden", "true");
    layer.classList.add("sheet-exiting");
    document.body.append(layer);
    const duration = Number(panel.dataset.exitDuration) || 190;
    panel.animate(
      [{ translate: from || "0px 0px" }, { translate: "0px 105%" }],
      { duration, easing: "cubic-bezier(.4,0,.8,.5)", fill: "forwards" },
    );
    const fade = layer.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration,
      easing: "ease-in",
      fill: "forwards",
    });
    fade.onfinish = fade.oncancel = () => layer.remove();
  });
}

function SheetGrip({
  disabled = false,
  dismiss,
}: {
  disabled?: boolean;
  dismiss: () => void;
}) {
  const grip = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; y: number; time: number } | null>(null);
  useLayoutEffect(() => {
    const panel = grip.current!.parentElement!;
    const layer = panel.parentElement!;
    return () => exitSheet(layer, panel);
  }, []);
  useLayoutEffect(() => {
    const button = grip.current!;
    const panel = button.parentElement!;
    const start = (e: PointerEvent) => {
      if (
        !e.isPrimary ||
        e.button !== 0 ||
        button.dataset.disabled ||
        !(e.target instanceof Element)
      )
        return;
      const header = e.target.closest(".modal-head");
      if (
        e.target !== button &&
        (!header ||
          header.parentElement !== panel ||
          e.target.closest("button,a,input,select,textarea,[role=button]"))
      )
        return;
      // Capture on the grip so both hit areas use one move and release path.
      button.setPointerCapture(e.pointerId);
      drag.current = { id: e.pointerId, y: e.clientY, time: performance.now() };
      panel.classList.add("sheet-dragging");
    };
    panel.addEventListener("pointerdown", start);
    const unsubscribe = onGestureInterrupted(() => {
      drag.current = null;
      panel.classList.remove("sheet-dragging");
      panel.style.translate = "";
    });
    return () => {
      unsubscribe();
      panel.removeEventListener("pointerdown", start);
    };
  }, []);
  function release(button: HTMLDivElement, id: number, y?: number) {
    const current = drag.current;
    if (!current || current.id !== id) return;
    drag.current = null;
    const panel = button.parentElement!;
    panel.classList.remove("sheet-dragging");
    const distance = (y ?? current.y) - current.y;
    if (
      !disabled &&
      (distance >= 72 ||
        (distance > 34 && distance / (performance.now() - current.time) > 0.55))
    ) {
      const speed = distance / Math.max(1, performance.now() - current.time);
      panel.dataset.exitDuration = String(
        Math.round(Math.max(110, 235 - speed * 65)),
      );
      haptic();
      dismiss();
      requestAnimationFrame(() => {
        if (!panel.closest(".sheet-exiting")) {
          panel.style.translate = "";
          delete panel.dataset.exitDuration;
        }
      });
    } else panel.style.translate = "";
  }
  return (
    <div
      ref={grip}
      className="sheet-grip"
      aria-hidden="true"
      data-disabled={disabled || undefined}
      onPointerMove={(e) => {
        if (drag.current?.id !== e.pointerId) return;
        const dy = e.clientY - drag.current.y;
        e.currentTarget.parentElement!.style.translate =
          "0px " + Math.max(0, dy) + "px";
      }}
      onPointerUp={(e) => release(e.currentTarget, e.pointerId, e.clientY)}
      onLostPointerCapture={(e) => release(e.currentTarget, e.pointerId)}
    />
  );
}
export function BottomSheet(props: BottomSheetProps) {
  const {
    title,
    titleId,
    subtitle,
    closeLabel,
    onClose,
    children,
    className = "",
    backdropClassName = "",
    backdropRef,
    bodyClassName = "bottom-sheet-body",
    busy = false,
    closeOnBackdrop = true,
    headerActions,
    submitLabel,
    submitDisabled,
    onAction,
    deleteLabel,
    deleteIcon,
    onDelete,
    deleteDisabled,
    onSubmit,
    formRef,
    onChange,
  } = props;
  const headingId = useId();
  const { saving: submitting, guard } = useBlockingSubmit();
  const locked = busy || submitting;
  const [discard, setDiscard] = useState(false);
  function requestClose() {
    if (locked) return;
    if (changed.current()) setDiscard(true);
    else onClose();
  }
  const layer = useDialog("sheet-open", locked ? undefined : requestClose);
  const changed = useSheetForm(layer, !!onSubmit);
  useImperativeHandle(backdropRef, () => layer.current!, [layer]);
  const backdropStart = useRef(false);
  const backdropProps: HTMLAttributes<HTMLDivElement> = {
    className: `modal-backdrop ${backdropClassName}`.trim(),
    role: "presentation",
    onPointerDown: (event) => {
      backdropStart.current = event.target === event.currentTarget;
    },
    onPointerCancel: () => {
      backdropStart.current = false;
    },
    onClick: (event) => {
      if (
        backdropStart.current &&
        closeOnBackdrop &&
        !locked &&
        event.target === event.currentTarget
      )
        requestClose();
    },
  };
  const content = (
    <>
      <SheetGrip disabled={locked || !closeOnBackdrop} dismiss={requestClose} />
      <BottomSheetHeader
        title={title}
        titleId={titleId || headingId}
        subtitle={subtitle}
        closeLabel={closeLabel}
        onClose={requestClose}
        busy={locked}
        actions={headerActions}
      />
      <div className={bodyClassName}>{children}</div>
      {submitLabel ? (
        <BottomSheetFooter
          submitLabel={
            submitting || (busy && onAction) ? "กำลังบันทึก…" : submitLabel
          }
          onAction={onAction}
          submitDisabled={submitDisabled || locked}
          deleteLabel={deleteLabel}
          deleteIcon={deleteIcon}
          onDelete={onDelete}
          deleteDisabled={deleteDisabled || locked}
        />
      ) : null}
    </>
  );

  return (
    <div ref={layer} {...backdropProps}>
      {onSubmit ? (
        <form
          ref={formRef}
          className={`modal bottom-sheet ${className}`.trim()}
          onChange={onChange}
          aria-busy={locked}
          onSubmit={(event) => {
            event.preventDefault();
            if (!locked && event.target === event.currentTarget)
              guard(event, onSubmit);
          }}
          aria-labelledby={titleId || headingId}
          role="dialog"
          aria-modal="true"
        >
          {content}
        </form>
      ) : (
        <section
          aria-busy={locked}
          className={`modal bottom-sheet ${className}`.trim()}
          aria-labelledby={titleId || headingId}
          role="dialog"
          aria-modal="true"
        >
          {content}
        </section>
      )}
      {discard &&
        createPortal(
          <DecisionDialog
            heading="ทิ้งการแก้ไข?"
            description="ข้อมูลที่แก้ไขยังไม่ได้บันทึก"
            icon={<AlertTriangle size={22} />}
            confirmLabel="ทิ้งการแก้ไข"
            cancelLabel="กรอกต่อ"
            onCancel={() => setDiscard(false)}
            onConfirm={onClose}
          />,
          document.body,
        )}
    </div>
  );
}
