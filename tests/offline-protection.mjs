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
  const page = await context.newPage();
  await page.goto("/");
  await page.locator(".local-login button").click();
  await page.waitForSelector(".app-bottom-navigation-item");
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.goto("/settings");
  await page.waitForSelector(".app-update-setting");
  // Isolate the input guard from focus, overlays and pending work.
  await page.evaluate(() => {
    const form = document.body.appendChild(document.createElement("form"));
    const field = form.appendChild(document.createElement("input"));
    field.id = "in-progress";
    field.value = "not submitted";
    field.dispatchEvent(new Event("input", { bubbles: true }));
    navigator.serviceWorker.dispatchEvent(new Event("controllerchange"));
  });
  await page.waitForTimeout(6900);
  assert.equal(
    await page.locator("#in-progress").inputValue(),
    "not submitted",
  );
  await context.setOffline(true);
  await page.evaluate(async () => {
    const cache = await caches.open("bn-trip-private-documents-v1");
    await cache.put("/api/trips/test/documents/a/file", new Response("saved"));
    const result = await fetch("/api/trips", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Pending test",
        countryCode: "JP",
        locationIds: ["JP:kyoto"],
        outboundDate: "2027-01-04",
        outboundTime: "08:00",
        returnDate: "2027-01-06",
        returnTime: "17:00",
        budgetThb: 9000,
        hasFlights: false,
      }),
    });
    if (!result.headers.get("X-Queued")) throw Error("Write was not queued");
  });
  await page
    .locator(".offline-documents-setting button")
    .filter({ hasText: "เคลียร์ทั้งหมด" })
    .click();
  await page.getByText("เคลียร์ทั้งหมด", { exact: true }).last().click();
  await page
    .getByText(/ยังมีรายการรอซิงก์ กรุณาซิงก์ก่อนล้างข้อมูล/)
    .first()
    .waitFor();
  assert.ok(
    await page.evaluate(
      async () =>
        !!(await (
          await caches.open("bn-trip-private-documents-v1")
        ).match("/api/trips/test/documents/a/file")),
    ),
  );
  await page.reload();
  await page.locator(".sync-pill").click();
  await page
    .locator(".smart-list strong")
    .getByText(/Pending test/)
    .waitFor();
  console.log(engine, "input and unsynced data protection passed");
} finally {
  await browser.close();
}
