import { memo } from "react";

// A stable shuffle keeps one identity across sheets, cards and the offline shell.
const animals = ["cat","fox","bear","panda","rabbit","koala","tiger","dog","penguin","frog"];
const backgrounds = ["#ffc9bd","#ffdd90","#b9e3ef","#c6ddb0","#e8cfff","#ffe9a7","#b6e8d8","#efb9d5","#b9ccfd","#f3d1a4"];
const fur = ["#f5ad65","#ef783b","#b97c50","#fbf7ec","#fff7ef","#94acbb","#ffb647","#ffe1a9","#344864","#88cf73"];
const portraits = animals.map((name,i) => {
  const dark = "#302938", coat = fur[i];
  const ear = [
    '<path d="M10 32 9 9 28 19M36 19 55 9 54 32"/>',
    '<path d="M10 36 3 5 29 20M35 20 61 5 54 36"/>',
    '<circle cx="15" cy="20" r="10"/><circle cx="49" cy="20" r="10"/>',
    '<g fill="#322e3d"><circle cx="15" cy="18" r="10"/><circle cx="49" cy="18" r="10"/></g>',
    '<ellipse cx="21" cy="19" rx="8" ry="17"/><ellipse cx="43" cy="19" rx="8" ry="17"/><path stroke="#ffc0c0" stroke-width="6" stroke-linecap="round" d="M21 9v10m22 0V9"/>',
    '<circle cx="12" cy="26" r="12"/><circle cx="52" cy="26" r="12"/><path stroke="#ffd7d7" stroke-width="12" stroke-linecap="round" d="M11 26h42"/>',
    '<circle cx="15" cy="19" r="9"/><circle cx="49" cy="19" r="9"/>',
    '<path fill="#a36748" d="M19 15Q2 13 3 43T24 26M45 15q17-2 16 28T40 26"/>',
    '',
    '<circle cx="18" cy="20" r="12"/><circle cx="46" cy="20" r="12"/>'
  ][i];
  const face = [
    '<path d="M22 16 26 24 32 15 38 24 42 16" fill="#d28151"/>',
    '<path fill="#fff5df" d="M8 34Q23 33 32 45 41 33 56 34Q53 58 32 58T8 34"/>',
    '<ellipse cx="32" cy="44" rx="13" ry="10" fill="#fce0b1"/>',
    '<g fill="#393443"><circle cx="21" cy="34" r="9"/><circle cx="43" cy="34" r="9"/></g>',
    '', '',
    '<path fill="#603e36" d="M28 15h8l-4 13zM9 27l12 3-13 3zm46 0-12 3 13 3zM17 19l6-3 2 10zm30 0-6-3-2 10z"/>',
    '<ellipse cx="21" cy="33" rx="10" ry="13" fill="#b67e57"/>',
    '<path fill="#fff" d="M11 42Q11 16 32 29 53 16 53 42Q53 57 32 57T11 42"/>',
    '<path stroke="white" stroke-width="15" stroke-linecap="round" d="M18 21h0m28 0h0"/>'
  ][i];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <style>@media(prefers-reduced-motion:no-preference){#face{transform-origin:32px 55px;animation:nod ${5+i*.23}s ease-in-out infinite}#eyes{transform-box:fill-box;transform-origin:center;animation:blink ${3.7+i*.17}s infinite}}@keyframes nod{45%{transform:translateY(-2px) rotate(4deg)}}@keyframes blink{0%,89%,96%,100%{transform:scaleY(1)}93%{transform:scaleY(.1)}}</style>
  <rect width="64" height="64" fill="${backgrounds[i]}"/><circle cx="32" cy="72" r="23" fill="${coat}"/>
  <g id="face" fill="${coat}">${ear}<ellipse cx="32" cy="36" rx="24" ry="22"/>${face}
  <path stroke="#f58d86" stroke-width="5" opacity=".75" stroke-linecap="round" d="M14 42h4m28 0h4"/>
  <g id="eyes" fill="${dark}">${[21,43].map(x=>`<g transform="translate(${i===9?x===21?18:46:x} ${i===9?21:34})"><ellipse rx="3.5" ry="4.3"/><circle cx="-1" cy="-1.5" r="1.4" fill="white"/></g>`).join("")}</g>
  ${i===8?'<path fill="#ffa72e" d="M25 42 32 37 39 42 32 47Z"/>':i===9?'<path fill="none" stroke="#375644" stroke-width="2.5" d="M22 36Q32 47 42 36"/>':`<ellipse cx="32" cy="39" rx="${i===5?5:3.4}" ry="${i===5?7:2.6}" fill="${i===4?'#f18e9a':dark}"/><path d="M25 44q4 5 7-1 3 6 7 1" fill="none" stroke="${dark}" stroke-width="2" stroke-linecap="round"/>`}
  </g></svg>`;
  return "data:image/svg+xml," + encodeURIComponent(svg);
});

// Keep locally assigned portraits across restarts without storing names or addresses.
const key = "route-animal-v1";
const assignments = new Map<number, number>();
if (typeof window !== "undefined") {
  try {
    for (const [person, animal] of JSON.parse(localStorage.getItem(key) || "[]")) {
      if (Number.isInteger(person) && Number.isInteger(animal) && portraits[animal]) assignments.set(person, animal);
    }
  } catch { /* Storage can be unavailable in private mode. */ }
}
let pending = false;
function portrait(id:string) {
  let hash = 2166136261;
  for (const char of id.replace(/^(member|guest):/, "")) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  const assigned = assignments.get(hash);
  if (assigned !== undefined) return assigned;
  if (typeof window === "undefined") return (hash >>> 0) % portraits.length;
  const counts = portraits.map(() => 0);
  for (const index of assignments.values()) counts[index]++;
  const min = Math.min(...counts);
  const choices = counts.flatMap((count,i) => count === min ? [i] : []);
  const index = choices[Math.floor(Math.random()*choices.length)];
  if (assignments.size >= 512) assignments.delete(assignments.keys().next().value!);
  assignments.set(hash,index);
  if (!pending) {
    pending = true;
    queueMicrotask(() => {
      pending = false;
      try { localStorage.setItem(key, JSON.stringify([...assignments])); } catch { /* Session only. */ }
    });
  }
  return index;
}
export const AnimalAvatar = memo(function AnimalAvatar({id}:{id:string}) {
  const index = portrait(id || "guest");
  return <img className="animal-avatar" data-animal={animals[index]} alt="" aria-hidden src={portraits[index]} />;
});
