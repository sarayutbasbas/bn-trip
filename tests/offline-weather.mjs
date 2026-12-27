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
    serviceWorkers: "block",
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await context.addInitScript(() =>
    Object.defineProperty(navigator, "standalone", { value: true }),
  );

  const p = await context.newPage();
  p.setDefaultTimeout(12000);
  await context.request.get("/api/auth/demo", { maxRedirects: 0 });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  let requests = 0;
  await p.route("**/api/weather?*", async route => {
    requests++;
    await route.fulfill({ json: {
      current: { temperature: 23, code: 1 }, days: [], city: "Test",
    } });
  });
  await p.goto("/trips");
  for (let i = 0; i < 3; i++) {
    await p.locator(".compact-trip-link").first().click();
    await p.locator(".timeline-day-shortcut-weather").first().filter({ hasText: "23°C" }).waitFor();
    assert.equal(await p.locator(".timeline-day-shortcut-weather .analytics-refresh-spinning").count(), 0);
    await p.locator(".trip-cover-back").click();
    await p.waitForSelector(".compact-trip-link");
  }
  assert.equal(requests, 1);
  assert.deepEqual(errors, []);
  console.log(engine, "weather passed");
} finally {
  await browser.close();
}
