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
  const requests = [];
  p.on("request", (r) => {
    if (r.url().includes("/api/"))
      requests.push(r.url().split("/api/")[1].split("&")[0]);
  });
  await p.goto("/");
  await p.waitForFunction(
    () =>
      !!navigator.serviceWorker.controller &&
      !document.querySelector("#launch"),
  );
  await p.waitForTimeout(1200);
  console.log("initial", requests.splice(0));
  const times = [];
  for (const i of [4, 1, 3, 0, 4, 1, 3, 0]) {
    const start = Date.now();
    await p
      .locator(".app-bottom-navigation-item")
      .nth(i)
      .evaluate((el) => el.click());
    await p.waitForFunction(
      (i) =>
        document.querySelector(
          '[data-tab="' +
            ["/", "/trip-ideas", "/trips", "/analytics", "/settings"][i] +
            '"]:not([inert])',
        )?.offsetHeight > 0,
      i,
    );
    times.push(Date.now() - start);
    await p.waitForTimeout(290);
  }
  console.log("tabs", times, "requests", requests.length, requests);
  assert.ok(requests.length <= 4, "Repeated tab reads");
  const fresh = p.waitForResponse(
    (r) =>
      r.url().includes("/api/trips?mode=dashboard") ||
      r.url().includes("/api/reader?page=dashboard"),
  );
  await p.locator('[data-tab="/"] .home-refresh-btn').click();
  await fresh;
  console.log(engine, "tab reads passed");
  console.log(
    "shell",
    await p.evaluate(async () => {
      let bytes = 0,
        count = 0;
      const cache = await caches.open(
        (await caches.keys()).find((s) => s.startsWith("routerao-shell")),
      );
      for (const k of await cache.keys()) {
        if (k.url.includes("/bundle/")) {
          count++;
          bytes += (await (await cache.match(k)).blob()).size;
        }
      }
      return { count, bytes };
    }),
  );
} finally {
  await browser.close();
}
