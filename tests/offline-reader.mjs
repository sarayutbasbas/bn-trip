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
  await context.addInitScript(() => {
    const orig = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      if (
        new URL(input.url || input, location.href).pathname ===
          "/api/checklist-master" &&
        window.delayPrep
      )
        await new Promise((resolve) => (window.resumePrep = resolve));
      return orig(input, init);
    };
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const login = await context.request.get("/api/auth/demo", {
    maxRedirects: 0,
  });
  assert.equal(login.status(), 307);
  await page.goto("/settings");
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.evaluate(() => (window.delayPrep = true));
  await page.getByText("เก็บทุกทริป", { exact: true }).click();
  await page.waitForFunction(() => !!window.resumePrep);
  await page.locator(".app-bottom-navigation-item").nth(0).tap();
  await page.locator('[data-tab="/"]:visible').waitFor();
  await page.locator(".prep-notice").waitFor();
  await context.setOffline(true);
  await page.evaluate(() => {
    window.delayPrep = false;
    window.resumePrep();
  });
  await page.locator(".app-bottom-navigation-item").nth(4).tap();
  await page.getByText(/พักการดาวน์โหลด/).waitFor();
  await context.setOffline(false);
  await page.locator(".app-bottom-navigation-item").nth(0).tap();
  await page.locator(".prep-notice").waitFor({ state: "detached" });
  await page.locator(".app-bottom-navigation-item").nth(4).tap();
  await page.getByText(/พร้อมอ่านออฟไลน์ [1-9]/).waitFor();
  await page.close();

  await context.setOffline(true);
  const cold = await context.newPage();
  cold.setDefaultTimeout(10000);
  await cold.goto("/?launch=1");
  await cold.getByText("เก็บทุกทริป", { exact: true }).waitFor();
  assert.equal(new URL(cold.url()).pathname, "/settings");
  await cold.getByText(/เก็บครบล่าสุด/).waitFor();
  await cold.locator(".app-bottom-navigation-item").nth(2).tap();
  await cold.getByText("Kyoto Slow Days").first().waitFor();
  const search = cold.locator('[data-tab="/trips"] input[type=search]');
  assert.ok(await search.isDisabled());
  for (const button of await cold
    .locator(
      '[data-tab="/trips"] :is(.trip-directory-filter-toggle,.status-filter button)',
    )
    .all())
    assert.ok(await button.isDisabled());
  const list = async (params) =>
    cold.evaluate(
      async (query) => (await fetch("/api/trips?mode=list&" + query)).json(),
      params,
    );
  assert.equal((await list("q=เกียวโต")).items[0].name, "Kyoto Slow Days");
  assert.equal((await list("type=domestic")).total, 0);
  assert.equal((await list("q=not-a-trip")).total, 0);
  const first = await list("sort=name&limit=1");
  assert.equal(first.items[0].name, "Fukuoka Food Trip");
  assert.equal(first.hasMore, true);
  assert.equal(
    (await list("sort=name&offset=1&limit=1")).items[0].name,
    "Hokkaido Winter Memory",
  );
  assert.equal((await list("from=2100-01-01")).total, 0);
  const trip = "/trips/d1000000-0000-4000-8000-000000000001";
  for (const suffix of ["/expenses", "/itinerary", "?view=flights"]) {
    await cold.goto(trip + suffix);
    await cold
      .getByText(/Kyoto Slow Days/)
      .first()
      .waitFor();
    await cold.locator(".offline-status").waitFor();
  }
  await cold.goto("/settings/system");
  await cold.getByText(/ต้องเชื่อมต่ออินเทอร์เน็ต/).waitFor();
  await context.setOffline(false);
  await cold.evaluate(() =>
    fetch("/api/auth/logout", { method: "POST" }).then((r) => r.ok),
  );
  await context.setOffline(true);
  await cold.goto("/");
  await cold.getByText(/กรุณาเชื่อมต่ออินเทอร์เน็ตเพื่อเปิดแอปครั้งแรก/).waitFor();
  console.log(engine, "offline reader passed");
} finally {
  await browser.close();
}
