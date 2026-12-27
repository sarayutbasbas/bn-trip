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
    serviceWorkers: "block",
    hasTouch: true,
  });
  await context.addInitScript(() =>
    Object.defineProperty(navigator, "standalone", { value: true }),
  );
  const p = await context.newPage();
  await context.request.get("/api/auth/demo", { maxRedirects: 0 });
  p.setDefaultTimeout(8000);
  await p.route(
    /\/api\/(trips\?mode=list|reader\?page=ideas)/,
    async (route) => {
      const response = await route.fetch();
      const data = await response.json();
      for (const row of data.items ?? data.initialIdeas) {
        row.cover_image_urls = [
          "/travel-postcard-fallback.jpg",
          "/travel-postcard-background.jpg",
        ];
      }
      await route.fulfill({ response, json: data });
    },
  );
  for (const path of ["/trip-ideas", "/trips"]) {
    await p.goto(path);
    const track = p.locator(".compact-trip-cover .trip-cover-carousel").first();
    await track.waitFor();
    await track.scrollIntoViewIfNeeded();
    await p.waitForTimeout(350);
    assert.equal(await track.locator(".trip-cover-slide").count(), 2);
    const cover = p.locator(".compact-trip-card > .compact-trip-cover").first();
    await cover.locator(".trip-favorite-button").waitFor();
    assert.ok(await cover.evaluate(el => Math.abs(el.offsetHeight - el.parentElement.clientHeight) <= 1));
    const b = await track.boundingBox();
    const y = b.y + b.height * 0.55;
    for (const dir of [1, -1]) {
      const x = b.x + b.width * (dir === 1 ? 0.78 : 0.22);
      await p.mouse.move(x, y);
      await p.mouse.down();
      await p.mouse.move(x - dir * b.width * 0.56, y, { steps: 8 });
      await p.mouse.up();
      await p.waitForTimeout(450);
      assert.equal(
        await track.evaluate((n) => Math.round(n.scrollLeft / n.clientWidth)),
        dir === 1 ? 1 : 0,
      );
      assert.equal(new URL(p.url()).pathname, path);
      assert.equal(await p.locator(".modal-backdrop").count(), 0);
    }
    if (engine === "chromium") {
      const client = await context.newCDPSession(p);
      const touch = (type, x) =>
        client.send("Input.dispatchTouchEvent", {
          type,
          touchPoints: type === "touchEnd" ? [] : [{ x, y }],
        });
      await touch("touchStart", b.x + b.width * 0.85);
      for (let i = 1; i <= 8; i++)
        await touch("touchMove", b.x + b.width * (0.85 - i * 0.06));
      await p.waitForTimeout(60);
      const progress = await track.evaluate(
        (el) => el.scrollLeft / el.clientWidth,
      );
      assert.ok(progress > 0.1 && progress < 0.7, "mid-drag " + progress);
      await touch("touchEnd");
      await client.detach();
    }
    if (path === "/trips") {
      await p.mouse.move(b.x + b.width * 0.8, y);
      await p.mouse.down();
      await p.mouse.move(b.x + b.width * 0.2, y, { steps: 6 });
      await p.mouse.up();
      await p.locator(".compact-trip-link").first().tap();
      await p.locator(".timeline-heading").waitFor();
    }
    console.log(engine, path, "card swipe passed");
  }
} finally {
  await browser.close();
}
