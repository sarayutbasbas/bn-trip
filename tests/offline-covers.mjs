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
  let page = await context.newPage();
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
  await page.goto("/settings");
  const status = page.locator(".sync-summary");
  await status.waitFor();
  assert.equal(await status.locator("time").count(), 0);
  await context.setOffline(true);
  const covers = [
    "/travel-postcard-fallback.jpg",
    "/travel-postcard-background.jpg",
  ];
  const { id } = await write("/api/trips", "POST", {
    ...trip,
    coverImageUrl: covers[0],
    coverImageUrls: covers,
  });
  try {
    await status.getByText(/รอซิงก์ · 1/).waitFor();
    assert.equal(await status.locator("time").count(), 0);
    await page.goto("/trips/" + id);
    const buttons = page.locator(".trip-cover-preview-trigger");
    await buttons.first().tap();
    const gallery = page.locator(".attachment-preview-overlay");
    const viewport = gallery.locator(".attachment-preview-image-viewport");
    const swipe = async (start, end) => {
      await page.mouse.move(start, 350);
      await page.mouse.down();
      await page.mouse.move(end, 350, { steps: 8 });
      await page.mouse.up();
      await page.waitForTimeout(300);
    };
    await gallery.getByText(/1\/2/).waitFor();
    const down = async (distance) => {
      await page.mouse.move(185, 320);
      await page.mouse.down();
      await page.mouse.move(185, 320 + distance, { steps: 8 });
      await page.mouse.up();
      await page.waitForTimeout(300);
    };
    await page.addStyleTag({
      content:
        ".attachment-preview-overlay > header{padding-top:60px!important}",
    });
    const picture = gallery.locator(
      '.attachment-preview-image-canvas[aria-hidden="false"] img',
    );
    assert.ok(
      await picture.evaluate((img) => {
        const rect = img.getBoundingClientRect();
        return (
          Math.abs(rect.top + rect.height / 2 - innerHeight / 2) < 1 &&
          getComputedStyle(img).objectPosition === "50% 50%"
        );
      }),
    );
    await down(30);
    await swipe(320, 60);
    await gallery.getByText(/2\/2/).waitFor();
    await viewport.dblclick();
    await page.waitForSelector(".attachment-preview-image-viewport.is-zoomed");
    await swipe(60, 300);
    await down(145);
    assert.match(await gallery.innerText(), /2\/2/);
    await viewport.dblclick();
    await swipe(60, 300);
    await gallery.getByText(/1\/2/).waitFor();
    await swipe(300, 60);
    await gallery.getByLabel("ปิดรูป").click();
    await page.waitForFunction(
      () =>
        document.querySelectorAll(".trip-cover-preview-trigger")[1].tabIndex ===
        0,
    );
    await buttons.nth(1).tap();
    await gallery.getByText(/2\/2/).waitFor();
    await down(145);
    await gallery.waitFor({ state: "detached" });
    await page.goto("/settings");
    await context.setOffline(false);
    await status.locator("time").waitFor();
    const stamp = await status.locator("time").getAttribute("datetime");
    await context.setOffline(true);
    await page.reload();
    await status.waitFor();
    assert.equal(await status.locator("time").getAttribute("datetime"), stamp);
    await write("/api/trips/" + id, "PATCH", {
      ...trip,
      name: trip.name + " edited",
    });
    await status.getByText(/รอซิงก์ · 1/).waitFor();
    assert.equal(await status.locator("time").getAttribute("datetime"), stamp);
    await context.setOffline(false);
    await page.waitForFunction(
      (old) => document.querySelector(".sync-summary time")?.dateTime !== old,
      stamp,
    );
    await status.getByText(/ไม่มีรายการรอซิงก์/).waitFor();
    console.log(engine, "covers and sync time passed");
  } finally {
    await context.request.delete("/api/trips/" + id);
  }
} finally {
  await browser.close();
}
