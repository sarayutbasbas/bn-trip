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
  page.setDefaultTimeout(14000);
  page.on("pageerror", (e) => console.log(e.message.slice(0, 150)));
  page.on("response", async (r) => {
    if (r.url().endsWith("/api/sync"))
      console.log("sync", r.status(), await r.text().catch(() => ""));
  });
  await page.goto("/");
  await page.locator(".local-login button").click();
  await page.waitForSelector(".app-bottom-navigation-item");
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.waitForTimeout(750);
  const write = async (path, method, body) =>
    page.evaluate(
      async ({ path, method, body }) => {
        const r = await fetch(path, {
          method,
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        });
        const result = await r.json();
        if (!r.ok || !r.headers.get("X-Queued"))
          throw Error(JSON.stringify(result).slice(0, 130));
        return result;
      },
      { path, method, body },
    );
  const trip = {
    name: "Sync " + Date.now(),
    countryCode: "JP",
    locationIds: ["JP:kyoto"],
    outboundDate: "2027-01-04",
    outboundTime: "08:00",
    returnDate: "2027-01-06",
    returnTime: "17:00",
    budgetThb: 9000,
    hasFlights: false,
  };
  const place = {
    dayNumber: 1,
    timeSlot: "morning",
    startTime: "09:00",
    placeName: "Morning walk",
    costItems: [],
  };
  await context.setOffline(true);
  const { id } = await write("/api/trips", "POST", trip);
  console.log("created", id);
  const path = "/api/trips/" + id;
  await write(path, "PATCH", { ...trip, name: trip.name + " edited" });
  await page.goto("/trips/" + id);
  await page
    .getByText(trip.name + " edited")
    .first()
    .waitFor();
  const row = await write(path + "/itineraries", "POST", place);
  await write(path + "/itineraries", "POST", {
    ...place,
    dayNumber: 2,
    placeName: "Next day",
  });
  await page.reload();
  const stop = page
    .locator(".is-current .event-card-main")
    .filter({ hasText: place.placeName })
    .first();
  await stop.waitFor();
  await stop.evaluate((el) => el.scrollIntoView({ block: "center" }));
  for (let i = 0; i < 20; ++i) {
    const r = await stop.boundingBox();
    const x = r.x + 70,
      y = r.y + 30;
    if (i === 1) {
      await stop.evaluate((el) => {
        const fire = (type, x, y) => {
          const point = { identifier: 7, clientX: x, clientY: y };
          const event = new Event(type, { bubbles: true, cancelable: true });
          Object.assign(event, {
            touches: { length: 1, item: () => point },
            changedTouches: { length: 1, item: () => point },
          });
          el.dispatchEvent(event);
        };
        fire("touchstart", 130, 200);
        fire("touchmove", 146, 200);
        fire("touchend", 146, 238);
      });
    } else {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 15, y);
      await page.mouse.move(x + 15, y + 32);
      await page.mouse.up();
    }
    if (i === 1)
      await stop.getByText(place.placeName, { exact: true }).first().tap();
    else await stop.locator(".event-image").tap();
    await page.locator(".bottom-sheet .ui-close").last().tap();
    await page.locator(".bottom-sheet").waitFor({ state: "detached" });
  }
  await stop.evaluate((el) => {
    for (const [type, x] of [
      ["touchstart", 300],
      ["touchmove", 90],
      ["touchend", 40],
    ]) {
      const point = { identifier: 8, clientX: x, clientY: 260 };
      const touches = { length: 1, item: () => point };
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.assign(event, { touches, changedTouches: touches });
      el.dispatchEvent(event);
    }
  });
  await page
    .locator(".is-current .event-card-main")
    .filter({ hasText: "Next day" })
    .first()
    .tap();
  await page.locator(".bottom-sheet .ui-close").last().tap();
  await page.goto("/trips/" + id + "/expenses");
  const header = page.locator(".expense-day-head:has(.expense-day-actions button:enabled)").first();
  const toggle = header.locator(".expense-day-toggle");
  const state = await toggle.getAttribute("aria-expanded");
  await header.locator(".expense-day-actions button").tap();
  await page.getByText("บันทึกค่าใช้จ่าย", { exact: true }).first().waitFor();
  assert.equal(await toggle.getAttribute("aria-expanded"), state);
  console.log(engine, "20 sheets and day swipe then edit passed");
} finally {
  await browser.close();
}
