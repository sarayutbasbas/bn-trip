// Run against the isolated Docker dev stack with Playwright installed.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const engine = process.argv[2] || "chromium";
const browser = await require("playwright")[engine].launch({
  executablePath: process.env.BROWSER_PATH || undefined,
});
try {
  const context = await browser.newContext({
    baseURL: "http://localhost:8011",
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await context.addInitScript(() =>
    Object.defineProperty(navigator, "standalone", { value: true }),
  );
  const p = await context.newPage();
  await context.request.get("/api/auth/demo", { maxRedirects: 0 });
  p.setDefaultTimeout(7000);
  await p.goto("/");
  const nav = p.locator(".app-bottom-navigation-item");
  await nav.last().tap();
  const picker = p.locator(".art-picker");
  await picker.waitFor();
  await p.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  for (const width of [320, 390, 430]) {
    await p.setViewportSize({ width, height: 844 });
    for (const dark of [false, true]) {
      await p.locator(".theme-segmented button").nth(Number(dark)).tap();
      for (const id of [
        "japan",
        "china",
        "christmas",
        "halloween",
        "snow",
        "songkran",
        "beach",
        "classic",
      ]) {
        const choice = picker.locator('[data-art="' + id + '"]');
        await choice.tap();
        if (width === 320 && !dark && id !== "classic") {
          const logo = p.locator(".brand img.route-mark:visible").first();
          assert.ok((await logo.evaluate(el => getComputedStyle(el).content)).includes("/theme-marks/" + id + ".svg"));
          await p.evaluate(async name => {
            const manifest = document.querySelector('link[rel="manifest"]').href;
            if (!manifest.endsWith("/"+name+".webmanifest")) throw Error("Wrong theme manifest");
            const data = await (await fetch(manifest)).json();
            for (const icon of data.icons) {
              const installed = new Image();
              installed.src = icon.src;
              await installed.decode();
            }
            const image = new Image();
            image.src = "/theme-marks/" + name + ".svg";
            await image.decode();
          }, id);
        }
        assert.equal(await choice.getAttribute("aria-pressed"), "true");
        assert.equal(
          await p.evaluate(
            () => document.documentElement.dataset.art || "classic",
          ),
          id,
        );
        assert.equal(
          await p.evaluate(() =>
            document.documentElement.classList.contains("dark"),
          ),
          dark,
        );
        assert.ok(
          await choice.evaluate(
            (el) =>
              el.scrollWidth <= el.clientWidth &&
              getComputedStyle(el.firstChild).backgroundImage.includes("url("),
          ),
        );
        if (width === 390 && !dark) {
          const counts = await p.evaluate(async () => {
            const sheet = document.querySelector("#route-postcards").sheet;
            const images = Array.from(sheet.cssRules, (r) =>
              r.style.getPropertyValue("--scene").trim(),
            );
            const urls = images.map((img) =>
              img.slice(4, -1).replace(/^["']|["']$/g, ""),
            );
            const canvas = document.createElement("canvas");
            canvas.width = 96;
            canvas.height = 60;
            const ctx = canvas.getContext("2d", { willReadFrequently: true });
            await Promise.all(
              urls.map(async (url) => {
                const img = new Image();
                img.src = url;
                await img.decode();
                ctx.clearRect(0, 0, 96, 60);
                ctx.drawImage(img, 0, 0, 96, 60);
                const pixels = ctx.getImageData(0, 0, 96, 60).data;
                for (let i = 3; i < pixels.length; i += 4)
                  if (pixels[i] < 250) throw Error("Missing artwork at " + i);
              }),
            );
            return [images.length, new Set(images).size];
          });
          assert.equal(counts[0], 28);
          assert.equal(counts[0], counts[1]);
          console.log(id, counts[0], "unique scenes");
        }
        if (width === 390 && id === "christmas" && process.env.ART_PREVIEW)
          await picker.screenshot({
            path: "/tmp/art-" + engine + dark + ".png",
          });
      }
    }
  }
  await picker.locator('[data-art="christmas"]').tap();
  await p.reload({ waitUntil: "domcontentloaded" });
  await picker.waitFor();
  assert.equal(await p.locator("html").getAttribute("data-art"), "christmas");
  await nav.first().tap();
  await p.locator(".dashboard-home").waitFor();
  if (process.env.ART_PREVIEW)
    await p.screenshot({ path: "/tmp/home-" + engine + ".png" });
  console.log(engine, "artwork passed");
} finally {
  await browser.close();
}
