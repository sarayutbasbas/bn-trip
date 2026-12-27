"use client";
import { useEffect, useLayoutEffect, useRef } from "react";
import { getCachedCurrentAccount } from "@/src/lib/client-account";

type Draft<T> = {
  id: string;
  values: T;
  fields: Record<string, string | boolean>;
  file: boolean;
};
function storageKey(scope: string) {
  const user = getCachedCurrentAccount();
  if (!user || !document.getElementById("root")) return "";
  return (
    "bn-trip-offline-draft-v1:" +
    user.id +
    ":" +
    location.pathname +
    ":" +
    scope
  );
}
function read<T>(key: string): Draft<T> | undefined {
  try {
    if (key)
      return JSON.parse(localStorage.getItem(key) || "null") || undefined;
  } catch {}
}
function remove(key: string) {
  try {
    if (key) localStorage.removeItem(key);
  } catch {}
}

// Reopen only when the target record exists in the current account's data.
// Explicit dismissal clears the draft; unloading the app leaves it intact.
export function useReopenDraft(
  scope: string,
  id: string | undefined,
  open: (id: string) => boolean,
) {
  const previous = useRef("");
  const checked = useRef(false);
  useEffect(() => {
    const key = storageKey(scope);
    if (id) {
      previous.current = key;
      checked.current = true;
      return;
    }
    if (previous.current) {
      remove(previous.current);
      previous.current = "";
      return;
    }
    if (checked.current) return;
    const draft = read(key);
    if (!draft || open(draft.id)) checked.current = true;
  });
}

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
function controls(form: Element) {
  return Array.from(
    form.querySelectorAll<Control>("input[name],textarea[name],select[name]"),
  ).filter(
    (node) =>
      !["hidden", "password", "file", "submit", "button", "search"].includes(
        node.type,
      ),
  );
}
function fieldName(node: Control) {
  return node.type === "radio" ? node.name + ":" + node.value : node.name;
}
function restore(node: Control, value: string | boolean) {
  if (typeof value === "boolean" && node instanceof HTMLInputElement) {
    if (node.checked !== value) node.click();
  } else if (typeof value === "string" && node.value !== value) {
    Object.getOwnPropertyDescriptor(
      Object.getPrototypeOf(node),
      "value",
    )?.set?.call(node, value);
    node.dispatchEvent(
      new Event(node instanceof HTMLSelectElement ? "change" : "input", {
        bubbles: true,
      }),
    );
  }
}
export function useEditorDraft<T>(
  scope: string,
  id: string | undefined,
  selector: string,
  values: T,
  apply: (saved: T) => void,
) {
  const current = useRef({ values, apply });
  const save = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    current.current = { values, apply };
    save.current?.();
  });
  useEffect(() => {
    if (!id) return;
    const key = storageKey(scope);
    const form = document.querySelector(selector);
    if (!form || !key) return;
    let dirty = false;
    const old = read<T>(key);
    if (old?.id === id) {
      current.current.apply(old.values);
      for (const node of controls(form)) {
        const value = old.fields[fieldName(node)];
        if (value !== undefined) restore(node, value);
      }
      form.setAttribute("data-resumed", old.file ? "file" : "yes");
    }
    function capture() {
      if (!dirty || !form?.isConnected || key !== storageKey(scope)) return;
      const fields: Draft<T>["fields"] = {};
      for (const node of controls(form)) {
        fields[fieldName(node)] =
          node instanceof HTMLInputElement &&
          ["checkbox", "radio"].includes(node.type)
            ? node.checked
            : node.value;
      }
      const file = Array.from(
        form.querySelectorAll<HTMLInputElement>('input[type="file"]'),
      ).some((input) => input.files?.length);
      try {
        localStorage.setItem(
          key,
          JSON.stringify({ id, values: current.current.values, fields, file }),
        );
        form.setAttribute("data-drafted", "true");
      } catch {
        window.dispatchEvent(new Event("reader:storage-error"));
      }
    }
    function change(event: Event) {
      // Only interactive clicks can change custom fields. The drag handle,
      // title and empty space must not create a draft.
      if (event.type === "click" && (!(event.target instanceof Element) ||
          !event.target.closest("button,[role=button],[role=option],[role=checkbox],[role=radio],[role=switch]") ||
          event.target.closest(".sheet-grip,.ui-close"))) return;
      dirty = true;
      capture();
    }
    save.current = capture;
    for (const event of ["input", "change", "click"])
      form.addEventListener(event, change);
    const flush = () => { if (document.hidden) capture(); };
    document.addEventListener("visibilitychange", flush);
    window.addEventListener("pagehide", capture);
    return () => {
      save.current = null;
      for (const event of ["input", "change", "click"])
        form.removeEventListener(event, change);
      document.removeEventListener("visibilitychange", flush);
      window.removeEventListener("pagehide", capture);
    };
  }, [scope, id, selector]);
}
