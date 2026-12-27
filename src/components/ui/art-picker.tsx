"use client";
import { applyPostcards } from "./postcards";
import { Check } from "lucide-react";
import { useState } from "react";

const themes = [
  ["classic", "ปกติ", "Classic"],
  ["japan", "ญี่ปุ่น", "Japan"],
  ["china", "จีน", "China"],
  ["christmas", "คริสต์มาส", "Christmas"],
  ["halloween", "ฮัลโลวีน", "Halloween"],
  ["songkran", "สงกรานต์", "Songkran"],
  ["snow", "หิมะ", "Snow"],
  ["beach", "ชายหาด", "Beach"],
] as const;

export function ArtPicker({ english }: { english: boolean }) {
  const [selected, setSelected] = useState(() =>
    typeof document === "undefined" ? "classic" : document.documentElement.dataset.art || "classic"
  );
  const [failed, setFailed] = useState(false);
  const title = english ? "Themes" : "ธีม";
  function choose(id: string) {
    const root = document.documentElement;
    if (id === "classic") delete root.dataset.art;
    else root.dataset.art = id;
    applyPostcards(id);
    setSelected(id);
    try {
      if (id === "classic") localStorage.removeItem("bn-art");
      else localStorage.setItem("bn-art", id);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }
  return (
    <section className="art-picker">
      <h3>{title}</h3>
      <div role="group" aria-label={title}>
        {themes.map(([id, th, en]) => (
          <button key={id} data-art={id} type="button" aria-pressed={selected === id} onClick={() => choose(id)}>
            <span aria-hidden="true" />
            {english ? en : th}
            {selected === id && <Check aria-hidden size={20} strokeWidth={3} />}
          </button>
        ))}
      </div>
      {failed && <small role="status">{english ? "Theme applies to this session only" : "บันทึกไม่ได้ ธีมจะใช้ได้เฉพาะครั้งนี้"}</small>}
    </section>
  );
}
