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
  const members = Array.from({ length: 5 }, (_, i) => ({
    id: String(i),
    role: i ? "collaborator" : "owner",
    display_name: "Test " + i,
  }));
  const verifyMembers = async (selector) => {
    const stack = p.locator(selector).first();
    assert.equal(await stack.locator(".shared-trip-more").textContent(), "+2");
    const layout = await stack
      .locator(".shared-trip-avatar")
      .evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect();
          return [r.x, r.width, r.height];
        }),
      );
    assert.equal(layout.length, 4);
    for (const [i, [x, w, h]] of layout.entries()) {
      assert.equal(w, h);
      if (i) assert.ok(Math.abs(layout[i - 1][0] + w - x - 6) < 0.5);
    }
  };
  await p.route("**/api/reader?page=trip&*", async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    Object.assign(json.initialTrip, { members, companions: [] });
    json.initialTrip.cover_image_urls = [
      "/travel-postcard-fallback.jpg",
      "/travel-postcard-fallback.jpg?second",
    ];
    json.initialItineraries = Array.from({ length: 500 }, (_, i) => ({
      id: "stop-" + i,
      place_name: "Stop " + i,
      image_url: "/travel-postcard-fallback.jpg?stop=" + i,
      day_number: 2,
      address: "Kyoto",
      cost_items: [],
      documents: [],
    }));
    await route.fulfill({ response, json });
  });
  await p.route("**/api/trips?mode=list*", async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    for (const item of json.items)
      Object.assign(item, { members, companions: [], flight_summaries:[
        {journey_type:"outbound",segment_order:2,airline_code:"VN",flight_number:"537"},
        {journey_type:"return",segment_order:1,airline_code:"TG",flight_number:"623"},
        {journey_type:"outbound",segment_order:1,airline_code:"VN",flight_number:"616"},
      ] });
    for (const item of json.items)
      item.cover_image_urls = [
        "/travel-postcard-fallback.jpg",
        "/travel-postcard-fallback.jpg?second",
      ];
    await route.fulfill({ response, json });
  });
  await p.goto("/trips");
  await verifyMembers(".shared-trip-avatars-compact");
  const firstCard = p.locator(".compact-trip-card").first();
  assert.deepEqual(await firstCard.locator(".trip-card-flight").allTextContents(), ["ขาไป : VN616 → VN537", "ขากลับ : TG623"]);
  const portraits = await firstCard.locator("img.animal-avatar").evaluateAll(images => images.map(img => img.dataset.animal));
  assert.equal(new Set(portraits).size, 3);
  const open = async () => {
    await p.locator(".compact-trip-link").first().click();
    await p.waitForSelector(".timeline-heading");
    await p.waitForTimeout(400);
  };
  await open();
  await verifyMembers(".shared-trip-avatars-header");
  assert.ok(
    await p
      .locator(".trip-cover-slide img")
      .first()
      .evaluate(
        (img) =>
          !img.dispatchEvent(
            new MouseEvent("contextmenu", { bubbles: true, cancelable: true }),
          ),
      ),
  );
  const covers = p.locator(".trip-detail-image-frame .trip-cover-carousel");
  await covers.evaluate((el) => (el.scrollLeft = el.clientWidth));
  await p.waitForSelector(
    '.trip-cover-preview-trigger:nth-child(2)[tabindex="0"]',
  );
  const days = p.locator(".timeline-day-shortcut");
  const size = await days.first().boundingBox();
  assert.equal(size.width, 78);
  assert.equal(size.height, 88);
  assert.equal(
    await days.first().evaluate((el) => getComputedStyle(el).borderRadius),
    "14px",
  );
  await days.first().click();
  const card = await p.locator('[data-itinerary-id="stop-0"]').elementHandle();
  assert.ok(
    (await p
      .locator(".timeline-day-swipe-panel:not(.is-current) .timeline-stop")
      .count()) <= 12,
  );
  await days.nth(1).click();
  assert.ok(
    await card.evaluate((el) => el.isConnected && !!el.closest(".is-current")),
  );
  const count = await p.locator(".is-current .timeline-stop").count();
  assert.equal(count, 500);
  assert.equal(
    await p
      .locator(".is-current .long-day .event-card")
      .first()
      .evaluate((el) => getComputedStyle(el).contentVisibility),
    "auto",
  );
  await p.evaluate(() => scrollTo(0, 6500));
  await p.waitForTimeout(200);
  const offset = await p.evaluate(() => scrollY);
  assert.ok(offset > 6000);
  await p.locator(".trip-cover-back").evaluate((el) => el.click());
  await p.waitForSelector(".compact-trip-link");
  await open();
  assert.equal(await days.nth(1).getAttribute("aria-current"), "date");
  assert.ok(Math.abs((await p.evaluate(() => scrollY)) - offset) < 2);
  assert.ok(
    await covers.evaluate((el) => Math.abs(el.scrollLeft - el.clientWidth) < 2),
  );
  assert.deepEqual(errors, []);
  console.log(engine, "500 stops passed");
} finally {
  await browser.close();
}
