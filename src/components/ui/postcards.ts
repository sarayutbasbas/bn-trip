// Each composition is drawn in its own frame. Only the current palette is
// materialised, so switching themes never needs a download or a React remount.
const palettes = {
  japan:["ffdce9","f3a5c1","dc4260","283961","5476b3","ffa28a"],
  china:["ffe2af","f1b55b","cc3034","562541","317c74","ffc34c"],
  classic: ["ffdfad", "ffad53", "ed6740", "854155", "529795", "ffe775"],
  christmas: ["a4e0d8", "68b5a0", "d03249", "164d49", "148066", "ffd272"],
  halloween: ["d5bcfa", "a27ada", "ff8221", "382057", "684194", "ffcf54"],
  songkran: ["99eafa", "42c8db", "f05a89", "155a83", "028db9", "ffd24d"],
  snow: ["c7eafa", "85c7f7", "e66651", "254880", "457fc0", "ffcf94"],
  beach: ["9de8e2", "46cfc4", "f86f49", "075962", "028c9c", "ffcb63"],
};
type Theme = keyof typeof palettes;
const path = (d: string, color: string) =>
  '<path fill="#' + color + '" d="' + d + '"/>';
const dot = (x: number, y: number, r: number, color: string) =>
  '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="#' + color + '"/>';
const place = (x: number, y: number, size: number, shape: string) =>
  '<g transform="translate(' +
  x +
  " " +
  y +
  ") scale(" +
  size +
  ')">' +
  shape +
  "</g>";

// Small cut-paper illustrations in local 48 × 48 coordinates.
function illustrations(theme: Theme) {
  const [, mist, red, ink, sea, gold] = palettes[theme];
  const white = "ffffff";
  const cabin =
    path("M7 23L24 7l17 16v21H7Z", red) +
    path("M1 24L24 2l23 22-5 3L24 11 6 27Z", white) +
    path("M20 44V28h9v16", ink) +
    path("M10 27h6v7h-6zm23 0h6v7h-6Z", gold);
  const pine =
    path("M21 42h6v6h-6Z", ink) +
    path("M24 2l14 20h-6l13 20H3l13-20h-6Z", sea) +
    path("M24 3v39H3l13-20h-6Z", ink) +
    path("M24 2l9 13-9-4-5 6-3-3Z", white);
  const palm =
    path("M12 47q15-18 8-34l6-1q6 19-5 35Z", ink) +
    path(
      "M23 15Q11-2 0 14l18 4Q0 17 5 34l17-15q6 19 20 14L28 18l19 3Q44 7 27 13L39 1Q22-2 23 15Z",
      sea,
    );
  const tower =
    path("M5 45V21H2L11 4l9 17h-4v6l10-9 8 8V14h-3L39 0l8 14h-3v31Z", ink) +
    path("M9 22h4v7H9zm28-5h4v8h-4zM21 45V34a5 5 0 0110 0v11Z", gold);
  const shrine =
    path("M9 45V22h30v23Z", white) +
    path("M2 25Q18 14 24 0q6 15 22 25L24 15Z", gold) +
    path("M4 30L24 12l20 18-20-9Z", red) +
    path("M19 45V33l5-6 5 6v12Z", sea);
  const peak =
    path("M0 45L23 3l25 42Z", sea) +
    path("M23 3l25 42H31Z", ink) +
    path("M12 23L23 3l12 20-8-4-4 6-5-7Z", white);
  const boat =
    path("M1 35h46l-8 9H10Z", red) +
    path("M21 1v31H4Zm4 6 17 25H25Z", white) +
    path("M22 4h2v31h-2Z", ink);
  const star = path(
    "M24 1l7 15 17 2-13 12 4 16-15-9-15 9 4-16L0 18l17-2Z",
    gold,
  );
  const moon = path("M34 4A21 21 0 101 26Q6 51 34 43Q10 31 34 4Z", gold);
  const cloud = path("M1 30q1-11 11-10 12-25 23 0 10-2 12 10Z", white);
  const present =
    path("M6 19h36v26H6Z", red) +
    path("M3 13h42v10H3Z", sea) +
    path("M21 45V19Q0 8 15 3q7-2 9 10Q32-5 38 7q3 9-11 12v26Z", gold);
  const bat = path(
    "M0 12q12-5 20 7l1-8 4 6 4-6v8q9-12 19-7l-6 6 2 9q-13-6-20 10-6-15-20-10l2-9Z",
    ink,
  );
  const pumpkin =
    path("M21 16L17 3h7l3 12Z", sea) +
    dot(15, 28, 15, red) +
    dot(33, 28, 15, red) +
    dot(24, 26, 17, "ff9d2e") +
    path(
      "M10 26l6-8 5 8zm17 0 5-8 6 8zm-14 4 9 3 3 4 3-4 8-3q-10 18-23 0Z",
      ink,
    );
  const flower =
    [0, 72, 144, 216, 288]
      .map(
        (a) =>
          '<g transform="rotate(' +
          a +
          ' 24 24)">' +
          dot(24, 11, 10, red) +
          "</g>",
      )
      .join("") + dot(24, 24, 8, gold);
  const splash =
    path(
      "M0 45q-1-21 13-9Q-1-10 17 8q3 4 5 22 9-27 19-17 5 5-10 20 20-14 16 12Z",
      mist,
    ) +
    dot(34, 4, 3, sea) +
    dot(3, 13, 3, white);
  const flake = [0, 60, 120]
    .map(
      (a) =>
        '<g transform="rotate(' +
        a +
        ' 24 24)">' +
        path(
          "M22 1h4v7l6-4v5l-6 5v20l6 5v5l-6-4v7h-4v-7l-6 4v-5l6-5V14l-6-5V4l6 4Z",
          white,
        ) +
        "</g>",
    )
    .join("");
  const snowman =
    dot(24, 32, 16, white) +
    dot(24, 15, 11, white) +
    path("M11 10h5V1h16v9h5v3H11Z", ink) +
    path("M12 22h24v5H23v11h-5V27h-6Z", red) +
    dot(21, 16, 1.5, ink) +
    path("M25 16l10 2-10 2Z", "ff8b23");
  const parasol =
    path("M22 19h3v27h-3Z", ink) +
    path("M1 23A23 20 0 0147 23Z", red) +
    path("M13 23Q24-16 35 23Z", white);
  const balloon =
    dot(24, 18, 17, red) +
    path("M24 1q-16 13-3 34h6Q40 14 24 1Z", gold) +
    path("M18 37h12l-2 9h-8Z", ink);
  const city =
    path("M0 45V18h14v27zm16 0V3h15v42zm17 0V13h15v32Z", sea) +
    path(
      "M3 23h8v4H3zm16-14h9v5h-9zm0 10h9v5h-9zm17 0h9v5h-9ZM3 32h8v5H3zm33-3h9v5h-9Z",
      gold,
    );
  const train =
    path("M7 40V12Q7 3 24 3t17 9v28Z", red) +
    path("M11 12h26v13H11Z", white) +
    path("M12 40h7l-5 8H6zm17 0h7l6 8h-8Z", ink) +
    dot(15, 33, 3, gold) +
    dot(33, 33, 3, gold);
  const bag =
    path("M15 18V3h18v15h-4V7H19v11Z", ink) +
    path("M4 13h40v30H4Z", red) +
    path("M11 13h4v30h-4zm22 0h4v30h-4Z", gold) +
    dot(24, 27, 6, white);
  const pin = path("M24 47Q-9 9 24 2q33 7 0 45Z", red) + dot(24, 18, 7, white);
  const globe =
    dot(24, 24, 22, sea) +
    path(
      "M9 10l13-5 3 9-9 3 4 5-2 6-10-5zm20 13 10-7 6 11-8 7-6 8-6-12Z",
      white,
    );
  const coins =
    path("M0 30h28v14H0Z", red) +
    path("M0 27h28v5H0zm0 10h28v4H0Z", gold) +
    dot(31, 23, 17, gold) +
    dot(31, 23, 12, "f89932") +
    path("M29 13h4v20h-4Z", white);
  const book =
    path("M3 5h35v38H3Z", red) +
    path("M8 9h35v36H8Z", white) +
    path("M14 17h23v3H14zm0 8h23v3H14zm0 8h14v3H14Z", sea);
  const gate =
    path("M2 6l22 3 22-3-3 8H5Z", ink) +
    path("M10 14h6v31h-6zm22 0h6v31h-6zM5 20h38v5H5Z", red);
  const tent =
    path("M1 44L24 6l23 38Z", gold) +
    path("M24 6l23 38H24Z", red) +
    path("M13 44l11-21 10 21Z", ink);
  const lighthouse =
    path("M12 44l5-32h14l5 32Z", white) +
    path("M15 24h18l1 8H14ZM10 13 24 2l14 11Z", red) +
    path("M20 14h8v7h-8Z", gold);
  const windmill =
    path("M15 46l6-31h6l6 31Z", red) +
    path("M23 20L1 11l5-7zm1 0 8-20 8 6zm0 0 22 8-5 8zm0 0-9 21-7-5Z", white) +
    dot(24, 20, 3, ink);
  const medal =
    path("M3 1h13l15 27H18zm29 0h13L30 28H17Z", red) +
    dot(24, 31, 16, gold) +
    dot(24, 31, 11, "f59832");
  const flag =
    path("M9 2h4v44H9Z", ink) +
    path("M13 3Q21-2 29 5t16-2v21q-7 7-17 1t-15-1Z", red);
  const pagoda = path("M15 13h18v33H15Z", red)+path("M21 10h6v35h-6Z",gold)+
    path("M7 10q11 1 17-10 6 11 17 10l-5 5H12ZM4 23q12 1 20-10 8 11 20 10l-6 5H10ZM0 37q14 1 24-11 10 12 24 11l-6 5H6Z",ink);
  const lantern = path("M22 0h4v48h-4Z",gold)+dot(24,22,18,red)+
    path("M16 3h16v4H16zm0 34h16v4H16zM22 7q-9 15 0 30-15-15 0-30zm4 0q9 15 0 30 15-15 0-30Z",gold);
  const blossom=flower.replaceAll("#"+red,"#f782ab");
  const symbols = { peak,gate,boat,pagoda,balloon,windmill,

    star,
    medal,
    train,
    globe,
    pin,
    coins,
    bag,
    flag,
    city,
    book,
    lighthouse,
    bat,
    flake,
    cloud,
  };
  const local = {
    japan:[peak,gate,pagoda,blossom,peak+place(22,18,.65,gate)],
    china:[pagoda,lantern,boat,peak,pagoda+place(30,2,.45,lantern)],
    classic: [balloon, peak, tent, city, windmill],
    christmas: [pine, present, cabin, star, pine + place(12, -5, 0.5, star)],
    halloween: [tower, pumpkin, bat, moon, bat + place(10, 21, 0.55, pumpkin)],
    songkran: [
      shrine,
      splash,
      flower,
      gate,
      splash + place(10, 20, 0.55, flower),
    ],
    snow: [peak, snowman, flake, pine, cabin + place(26, -4, 0.5, flake)],
    beach: [
      palm,
      parasol,
      boat,
      lighthouse,
      palm + place(22, 18, 0.65, parasol),
    ],
  }[theme];
  return { symbols, local };
}

type Subject = keyof ReturnType<typeof illustrations>["symbols"];
type Frame = [
  selector: string,
  subject: Subject,
  width: number,
  seasonal: number,
];
const frames: Frame[] = [];
function row(selector: string, subjects: Subject[], width: number, offset = 0) {
  subjects.forEach((subject, index) =>
    frames.push([
      selector + ":nth-child(" + (index + 1) + ")",
      subject,
      width,
      (index + offset) % 5,
    ]),
  );
}
frames.push(
  [".dashboard-home .dashboard-badge-section > button", "star", 330, 3],
  [".analytics-redesign .dashboard-badge-section > button", "medal", 330, 4],
);
row(
  ".analytics-memory-kpis > article",
  ["train", "globe", "pin", "coins"],
  158,
  1,
);
frames.push([".expense-member-disclosure > summary", "coins", 396, 3]);
frames.push(
  [".system-summary-grid > .is-mint", "city", 165, 2],
  [".system-summary-grid > .is-blue", "book", 165, 3],
);
frames.push([".system-summary-grid > .system-hero", "lighthouse", 260, 4]);
const banners=[".dashboard-home",".trip-ideas-screen",".trips-directory",".analytics-redesign",".settings-page-wrapper"];
const landmarks:Subject[]=["balloon","windmill","train","city","boat"];
banners.forEach((page,i)=>frames.push([page+" .page-intro",landmarks[i],356,i]));
frames.push([".travel-insights > summary","balloon",396,3]);
frames.push([".analytics-ranking-card > summary","globe",380,2]);
row(".dashboard-quick-actions > button", ["balloon","train","windmill"], 170, 1);
frames.push(
  [".timeline-heading", "pin", 380, 0],
  [".expense-page-heading", "coins", 380, 1],
  [".flight-page > .trip-panel-art", "balloon", 380, 2],
  [".accommodation-panel > .trip-panel-art", "city", 380, 3],
  [".workspace-checklist-heading", "flag", 380, 4],
  [".clip-plan", "star", 380, 2],
  [".insurance-page > .trip-panel-art", "lighthouse", 380, 1],
  [".workspace-documents-heading", "book", 380, 0],
);
// Terrain is drawn in percentage coordinates independently from the subjects.
// Shallow buttons and wide banners get a distinct horizon and focal distance.
function paint(theme: Theme) {
  const [sky, mist, red, ink, sea, gold] = palettes[theme];
  const { symbols, local } = illustrations(theme);
  const snow = theme === "snow" || theme === "christmas";
  const night = theme === "halloween";
  const waves = theme === "beach" || theme === "songkran";
  const coast = theme === "beach" ? gold : snow ? "ffffff" : night ? ink : sea;
  const horizons = [
    "M0 74L21 34 42 65 70 21 100 68V100H0Z",
    "M0 60Q18 35 46 57T100 48V100H0Z",
    "M0 58H9V42H18V57H29V32H38V60H54V46H63V53H76V24H87V51H100V100H0Z",
    "M0 45Q32 84 60 56T100 26V100H0Z",
    "M0 60L16 25 36 68 58 39 70 62 88 30 100 56V100H0Z",
  ];
  return frames
    .map(([selector, subject, w, index], i) => {
      const wide = w >= 200;
      const banner=selector.endsWith(".page-intro");
      const focus = banner ? 83 : wide ? 64 : 46 + (i % 4) * 5;
      const right = i % 2 === 0 || wide || selector.includes("kpis");
      const x = right ? w - focus - 4 : 4;
      const seasonal = banner ? 65 : wide ? 54 : 36 + (i % 3) * 6;
      const far = banner ? w*.58 : right ? (wide ? w * 0.55 : 2) : w - seasonal - 2;
      const sunX = banner ? w*.79 : Math.round(w * (0.16 + ((i * 19) % 66) / 100));
      const sunY = 20 + ((i * 7) % 35);
      const variant = (i + (waves ? 1 : night ? 2 : 0)) % 5;
      const decorations = Array.from({ length: 7 }, (_, j) => {
        const dx = (i * 29 + j * 37) % w,
          dy = 5 + ((j * 19 + i * 7) % 46);
        if(theme==="japan"&&j%2===0) return place(dx,dy,.23,local[3]);
        if(theme==="china"&&j%3===0) return place(dx,0,.38,local[1]);
        if (night && j % 3 === 0) return place(dx, dy, 0.24, symbols.bat);
        if (snow && j % 3 === 0) return place(dx, dy, 0.29, symbols.flake);
        return dot(dx, dy, 1 + (j % 3), "ffffff");
      }).join("");
      const shape = banner && (theme==="japan"||theme==="china") ? local[index] : symbols[subject];
      const landmark =
        banner && theme==="japan" ? local[[1,0,0,2,3][index]] :
        banner && theme==="china" ? local[[1,0,3,2,1][index]] :
        local[index] === shape ? local[(index + 1) % 5] : local[index];
      const horizon =
        path(horizons[variant], mist) +
        path(`M0 75Q25 ${40 + (i % 30)} 50 67T100 61V100H0Z`, sea);
      const terrain = (d: string) =>
        `<svg viewBox="0 0 100 100" width="100%" height="100%" preserveAspectRatio="none">${d}</svg>`;
      const object = (
        left: number,
        bottom: number,
        size: number,
        graphic: string,
      ) =>
        `<svg x="${((100 * left) / w).toFixed(2)}%" y="${bottom - size}%" width="${((100 * size) / w).toFixed(2)}%" height="${size}%" viewBox="0 0 48 48" preserveAspectRatio="xMidYMax meet" overflow="visible">${graphic}</svg>`;
      const water = waves
        ? path(
            "M0 85q10-6 20 0t20 0 20 0 20 0 20 0v2q-10-6-20 0t-20 0-20 0-20 0-20 0Z",
            "ffffff",
          )
        : "";
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">
      <defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#${night ? sea : sky}"/><stop offset="1" stop-color="#${night ? red : "ffffff"}"/></linearGradient></defs>
      <rect width="100%" height="100%" fill="url(#sky)"/>
      ${object(sunX - 16, sunY + 16, 32, dot(24, 24, 23, theme==="japan"?"f65a6c":gold))}
      <svg viewBox="0 0 ${w} 100" width="100%" height="100%" preserveAspectRatio="xMidYMin meet">
      ${place((i * 17) % (w - 36), i % 17, 0.78, symbols.cloud)}
      ${decorations}</svg>
      ${terrain(horizon)}
      ${object(far, 87, seasonal, landmark)}
      ${terrain(path(`M0 78Q21 ${101 - (i % 25)} 55 81T100 78V100H0Z`, coast) + water)}
      ${object(x, 92, focus, shape)}
      ${terrain(path(`M0 96Q30 ${75 + (i % 20)} 55 94T100 91V100H0Z`, night ? sea : theme === "beach" ? "ffffff" : mist))}
    </svg>`;
      return `html ${selector}{--scene:url("data:image/svg+xml,${encodeURIComponent(svg.replace(/>\s+</g, "><"))}")}`;
    })
    .join("\n");
}

// Keep only one stylesheet, including when a cached tab is revealed.
export function applyPostcards(id?: string) {
  const theme: Theme =
    id && Object.hasOwn(palettes, id) ? (id as Theme) : "classic";
  let style = document.getElementById("route-postcards");
  if (style?.dataset.palette === theme) return;
  if (!style) {
    style = document.createElement("style");
    style.id = "route-postcards";
    document.head.append(style);
  }
  style.textContent = paint(theme);
  style.dataset.palette = theme;
}
