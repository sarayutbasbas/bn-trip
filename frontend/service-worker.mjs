import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const files = [
  "/index.html",
  "/images/routerao-launch.webp",
  "/manifest.webmanifest",
  "/routerao-icon-192.png",
  "/routerao-icon-512.png",
  "/routerao-logo-transparent-512.png",
  "/travel-postcard-fallback.jpg",
  "/travel-postcard-background.jpg",
  "/assets/flight-world-map.webp",
  ...["theme-marks", "card-brands", "booking-platforms"].flatMap((dir) =>
    readdirSync("dist/" + dir).map((f) => "/" + dir + "/" + f),
  ),
  ...readdirSync("dist/bundle").map((f) => "/bundle/" + f),
];
const worker = readFileSync("frontend/worker.js", "utf8");
const hash = createHash("sha256").update(worker);
for (const f of files) hash.update(readFileSync("dist" + f));
writeFileSync(
  "dist/sw.js",
  "const shell=" +
    JSON.stringify(files) +
    ",version='routerao-shell-" +
    hash.digest("hex").slice(0, 16) +
    "';\n" +
    worker,
);
// Read directly over the network so an older installed shell can detect a release.
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const build = readFileSync("dist/index.html", "utf8").match(
  /\/bundle\/index-([\w-]+)\.js/,
)?.[1];
if (!build) throw Error("Missing frontend entry");
writeFileSync("dist/version.json", JSON.stringify({ version, build }));
