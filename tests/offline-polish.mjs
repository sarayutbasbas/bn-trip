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
  await context.request.get("/api/auth/demo", { maxRedirects: 0 });
  p.setDefaultTimeout(7000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route("**/api/me", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: {
        ...(await response.json()),
        avatar_url: "/travel-postcard-fallback.jpg",
      },
    });
  });
  await p.route("**/api/reader?page=trip&*", async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.initialItineraries = Array.from({ length: 3 }, (_, i) => ({
      id: "test" + i,
      day_number: 2,
      place_name: "Kyoto " + i,
      start_time: "10:0" + i,
      image_url: "/travel-postcard-fallback.jpg",
      address: "Kyoto",
      transport_note: i === 2 ? "รายละเอียดการเดินทาง ".repeat(12) : "",
      cost_items: i > 0 ? [{ key: "Coffee", value: 85 }] : [],
      documents:
        i === 2
          ? [{ id: "file", title: "Ticket", mime_type: "application/pdf" }]
          : [],
    }));
    await route.fulfill({ response, json });
  });
  await p.goto("/trips");
  await p.locator(".compact-trip-link").first().waitFor();
  const shot = async (name) => {
    if (process.env.SCREENSHOTS) {
      await p.waitForTimeout(400);
      await p.screenshot({ path: "/tmp/" + name + "27.png" });
    }
  };
  await shot("filter");
  for (const path of ["/trips", "/analytics", "/trip-ideas", "/settings"]) {
    await p
      .locator(".app-bottom-navigation-item")
      .nth(
        ["/", "/trip-ideas", "/trips", "/analytics", "/settings"].indexOf(path),
      )
      .tap();
    await p.waitForURL("**" + path);
    if (path === "/settings") {
      await p
        .locator(
          ".app-bottom-navigation-item.is-active .nav-profile-avatar img",
        )
        .waitFor();
      await shot("profile");
    } else {
      const nav = p.locator("nav.status-filter:visible").first();
      await nav.waitFor();
      assert.ok(
        await nav
          .locator("button")
          .evaluateAll((buttons) =>
            buttons.every(
              (el) =>
                getComputedStyle(el, "::before").backgroundImage === "none",
            ),
          ),
        "Unexpected menu artwork on " + path,
      );
    }
  }
  await p.goto("/trips");
  await p.locator(".compact-trip-link").first().click();
  // The fixture is on day two, regardless of the current local date.
  await p.locator(".timeline-day-shortcut").nth(1).tap();
  const rows = p.locator(".timeline-day-swipe-panel.is-current .editable-event-card");
  await rows.nth(1).waitFor();
  await rows.nth(1).evaluate((el) => el.scrollIntoView({ block: "center" }));
  const dots = p.locator(".timeline-day-swipe-panel.is-current .event-dot");
  assert.equal(await dots.count(),3);
  assert.ok(await dots.evaluateAll(nodes=>nodes.every(el=>{
    const style = getComputedStyle(el,"::after");
    return style.backgroundImage.includes("url(") && style.pointerEvents==="none";
  })));
  await shot("timeline");
  for (const width of [320, 390, 430]) {
    await p.setViewportSize({ width, height: 844 });
    await p.waitForFunction(() => {
      const tags = document.querySelectorAll(".timeline-card-badges button");
      return tags.length === 3 &&
        tags[1].getBoundingClientRect().top === tags[2].getBoundingClientRect().top;
    });
    const layout = await rows.evaluateAll((cards) =>
      cards.map((card) => {
        const img = card.querySelector(".event-image");
        const btn = card.querySelector(".navigate-point-btn:last-child");
        return [
          img.offsetHeight,
          parseFloat(getComputedStyle(img).borderBottomLeftRadius),
          Math.round(
            img.getBoundingClientRect().bottom -
              btn.getBoundingClientRect().bottom,
          ),
          card.querySelector(".event-card-main").offsetHeight,
        ];
      }),
    );
    assert.equal(layout.length, 3);
    assert.ok(layout[0][1] > 0);
    assert.deepEqual(
      layout.slice(1).map((row) => row[1]),
      [0, 0],
    );
    assert.equal(layout[0][0],108);
    assert.ok(layout[2][0]>108);
    assert.ok(layout.every(row=>row[0]===row[3]),JSON.stringify(layout));
    assert.ok(Math.abs(layout[1][2] - 8) <= 1);
    assert.deepEqual(
      await p
        .locator(".timeline-card-badges button")
        .evaluateAll((tags) => tags.map((tag) => tag.offsetHeight)),
      [32, 32, 32],
    );
  }
  for (const index of [0,1]) {
    const trigger=rows.nth(index).locator(".navigate-point-btn");
    assert.equal(await trigger.count(),1);
    if (index === 0) {
      const direct = new URL(await trigger.getAttribute("href"));
      assert.equal(direct.hostname, "www.google.com");
      assert.equal(direct.searchParams.get("destination"), "Kyoto");
      assert.ok(!direct.searchParams.has("origin"));
      await context.route("https://www.google.com/maps/**", route => route.fulfill({body:"Map"}));
      const opened = context.waitForEvent("page");
      await trigger.tap();
      const map = await opened;
      await map.waitForURL(direct.href);
      await map.close();
      assert.equal(await p.locator(".directions-sheet").count(), 0);
      continue;
    }
    await trigger.tap();
    const sheet=p.locator(".directions-sheet");
    await sheet.waitFor();
    const links=await sheet.locator("a").evaluateAll(nodes=>nodes.map(n=>new URL(n.href).searchParams.get("origin")));
    assert.deepEqual(links,[null,"Kyoto"]);
    if(index) await shot("directions");
    await sheet.locator(".ui-close").tap();
    await sheet.waitFor({state:"detached"});
  }
  assert.deepEqual(errors, []);
  console.log(engine, "timeline, filters and avatar passed");
} finally {
  await browser.close();
}
