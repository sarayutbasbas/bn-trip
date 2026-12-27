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
  const warm = await context.newPage();
  await warm.goto("/");
  await warm.locator(".local-login button").click();
  await warm.waitForSelector(".app-bottom-navigation-item");
  await warm.waitForFunction(() => !!navigator.serviceWorker.controller);
  await warm.goto("/settings");
  await warm.getByText("เก็บทุกทริป", { exact: true }).waitFor();
  await warm.close();
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  await page.addInitScript(() => {
    const send = window.fetch.bind(window);
    window.requests = 0;
    let release;
    const gate = new Promise((done) => {
      release = done;
    });
    window.allowServer = release;
    window.fetch = async (input, init) => {
      const url = new URL(input.url || input, location.href);
      if (url.pathname.startsWith("/api/")) {
        if (url.searchParams.has("probe")) window.requests++;
        await gate;
        if (url.searchParams.has("probe"))
          await new Promise((resolve) => setTimeout(resolve, 160));
      }
      return send(input, init);
    };
  });
  await page.goto("/settings");
  await page.getByText("เก็บทุกทริป", { exact: true }).waitFor({ timeout: 3000 });
  const ms = await page.evaluate(() => {
    window.allowServer();
    return Math.round(performance.now());
  });
  console.log(engine, "local settings before API replies", ms, "ms");
  const count = await page.evaluate(async () => {
    const one = new AbortController();
    const calls = Array.from({ length: 6 }, (_, i) =>
      fetch("/api/cards?probe=1", i === 0 ? { signal: one.signal } : {})
        .then((r) => r.json())
        .catch(() => null),
    );
    setTimeout(() => one.abort(), 50);
    const result = await Promise.all(calls);
    if (result[0] !== null || !result.slice(1).every(Array.isArray))
      throw Error("abort isolation");
    return window.requests;
  });
  assert.equal(count, 1);
  await page.locator(".app-bottom-navigation-item").nth(2).tap();
  await page.waitForSelector('[data-tab="/trips"]');
  await page.evaluate(() => window.dispatchEvent(new Event("memorypressure")));
  await page.waitForFunction(
    () => document.querySelectorAll("[data-tab]").length === 1,
  );
  await context.setOffline(true);
  const [input, stored] = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 960;
    canvas.height = 720;
    const ctx = canvas.getContext("2d");
    const pixels = ctx.createImageData(960, 720);
    for (let i = 0; i < pixels.data.length; i += 4) {
      pixels.data[i] = Math.random() * 255;
      pixels.data[i + 1] = Math.random() * 255;
      pixels.data[i + 2] = Math.random() * 255;
      pixels.data[i + 3] = 255;
    }
    ctx.putImageData(pixels, 0, 0);
    const blob = await new Promise((done) => canvas.toBlob(done, "image/png"));
    const form = new FormData();
    form.set("file", blob, "test.png");
    const result = await (
      await fetch("/api/uploads", { method: "POST", body: form })
    ).json();
    const saved = await (await fetch(result.url)).blob();
    if (!saved.type.startsWith("image/")) throw Error("invalid image");
    return [blob.size, saved.size];
  });
  assert.ok(stored > 0 && stored < input);
  console.log(engine, "performance passed", input, stored);
} finally {
  await browser.close();
}
