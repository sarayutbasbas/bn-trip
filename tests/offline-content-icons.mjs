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
  await p.route("**/api/reader?page=trip&*", async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    Object.assign(json.initialTrip, { has_flights: false, total_days: 1 });
    await route.fulfill({ response, json });
  });
  await p.route("**/api/trips?mode=list*",async route=>{
    const response=await route.fetch();
    const json=await response.json();
    for(const trip of json.items) Object.assign(trip,{has_flights:false,total_days:1});
    await route.fulfill({response,json});
  });
  await p.goto("/trips");
  await p.locator(".compact-trip-link").first().click();
  const icon = (parent) =>
    p.locator(parent + " .trip-menu-contents svg").first();
  await p.waitForSelector(".trip-section-nav");
  console.log(await p.locator(".trip-section-nav").first().innerText(),errors);
  await icon(".trip-section-nav").waitFor();
  await p.locator(".trip-menu-more").click();
  await icon(".trip-menu-sheet-grid").waitFor();
  for (const dark of [false, true]) {
    await p.evaluate(
      (on) => document.documentElement.classList.toggle("dark", on),
      dark,
    );
    const color = (el) => getComputedStyle(el).color;
    const nav = await icon(".trip-section-nav").evaluate(color);
    assert.equal(nav, await icon(".trip-menu-sheet-grid").evaluate(color));
    console.log(engine, "matched", nav);
  }
  assert.deepEqual(errors, []);
  console.log(engine, "content icons passed");
} finally {
  await browser.close();
}
