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
  const trip = {
    name: "Sync " + Date.now(),
    countryCode: "JP",
    locationIds: ["JP:kyoto"],
    outboundDate: "2027-01-04",
    outboundTime: "08:00",
    returnDate: "2027-01-06",
    returnTime: "17:00",
    budgetThb: 9000,
    hasFlights: true,
  };
  const response = await context.request.post("/api/trips", { data: trip });
  const { id } = await response.json();
  assert.ok(id);
  const path = "/trips/" + id;
  try {
    for (const [view, field, value] of [
      ["flights", "input[name=flightIdent]", "TG123"],
      ["stays", "form.accommodation-sheet input[name=name]", "Draft hotel"],
      ["insurance", 'input[placeholder="เลขอ้างอิงกรมธรรม์"]', "Insurance draft"],
    ]) {
      await page.goto(path + "?view=" + view);
      await page.locator(".trip-section-add:visible").first().click();
      await page.locator(field).fill(value);
      await page.waitForSelector("form[data-drafted]");
      await context.setOffline(true);
      await page.goto("/?launch=1");
      await page.waitForSelector("form[data-resumed]");
      await page.locator(field).waitFor();
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
      assert.equal(await page.locator(field).inputValue(), value);
      console.log("resumed", view);
      await context.setOffline(false);
    }
    console.log(engine, "travel drafts passed");
  } finally {
    await context.setOffline(false);
    await context.request.delete(path.replace("/trips", "/api/trips"));
  }
} finally {
  await browser.close();
}
