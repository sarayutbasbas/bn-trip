import { useLayoutEffect, useRef, type RefObject } from "react";

const editable =
  "input:not([type=hidden],[type=search],[type=button],[type=submit],[type=checkbox],[type=radio],[type=file],[type=range],[type=date],[type=time])";

function signature(form: HTMLFormElement) {
  return JSON.stringify(
    Array.from(form.elements).flatMap((el) => {
      if (
        !(
          el instanceof HTMLInputElement ||
          el instanceof HTMLSelectElement ||
          el instanceof HTMLTextAreaElement
        ) ||
        el.disabled ||
        el.type === "search" ||
        el.type === "password" ||
        el.closest("[role=search]")
      )
        return [];
      if (el instanceof HTMLInputElement && el.type === "file")
        return [
          Array.from(
            el.files ?? [],
            (f) => f.name + ":" + f.size + ":" + f.lastModified,
          ).join(","),
        ];
      if (
        el instanceof HTMLInputElement &&
        ["radio", "checkbox"].includes(el.type)
      )
        return [String(el.checked)];
      return [el.value];
    }),
  );
}
export function useSheetForm(
  layer: RefObject<HTMLDivElement | null>,
  enabled: boolean,
) {
  const changed = useRef<() => boolean>(() => false);
  useLayoutEffect(() => {
    const form = layer.current?.querySelector<HTMLFormElement>(":scope > form");
    if (!enabled || !form) return;
    let initial: string | undefined;
    function baseline() {
      if (initial === undefined && form) initial = signature(form);
    }
    changed.current = () =>
      initial !== undefined && initial !== signature(form);
    const inputs = () =>
      Array.from(form.querySelectorAll<HTMLInputElement>(editable)).filter(
        (input) =>
          !input.disabled &&
          !input.readOnly &&
          input.tabIndex >= 0 &&
          !input.closest("[inert],[role=combobox],[aria-autocomplete]") &&
          input.getClientRects().length,
      );
    function focus(event: Event) {
      const field = event.target;
      if (!(field instanceof HTMLInputElement) || !field.matches(editable))
        return;
      const list = inputs(),
        i = list.indexOf(field);
      if (i === -1) return;
      field.enterKeyHint = i < list.length - 1 ? "next" : "done";
      if (field.type === "text" && !field.inputMode) {
        const key = field.name + " " + field.id;
        if (/phone|mobile|telephone/i.test(key)) field.inputMode = "tel";
        else if (/url|link/i.test(key)) field.inputMode = "url";
        else if (/email/i.test(key)) field.inputMode = "email";
      }
    }
    function next(event: KeyboardEvent) {
      const field = event.target;
      if (
        event.key !== "Enter" ||
        event.isComposing ||
        event.defaultPrevented ||
        !(field instanceof HTMLInputElement) ||
        field.enterKeyHint !== "next"
      )
        return;
      const list = inputs(),
        i = list.indexOf(field);
      if (i < 0 || !list[i + 1]) return;
      event.preventDefault();
      if (field.reportValidity()) list[i + 1].focus();
    }
    const events = ["pointerdown", "keydown", "beforeinput", "focusin"];
    for (const e of events) form.addEventListener(e, baseline, true);
    form.addEventListener("focusin", focus);
    form.addEventListener("keydown", next);
    return () => {
      changed.current = () => false;
      for (const e of events) form.removeEventListener(e, baseline, true);
      form.removeEventListener("focusin", focus);
      form.removeEventListener("keydown", next);
    };
  }, [layer, enabled]);
  return changed;
}
