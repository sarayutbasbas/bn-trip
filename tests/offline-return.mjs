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

  const p = await context.newPage();
  p.setDefaultTimeout(12000);
  await context.request.get("/api/auth/demo", { maxRedirects: 0 });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("/plan-book");
  await p.waitForURL((url) => url.pathname === "/");
  const trip = p
    .locator(".dashboard-home [data-trip-card] .trip-card-link")
    .first();
  await trip.waitFor();
  assert.equal(await p.locator(".dashboard-quick-actions button").count(), 3);
  await p.addStyleTag({ content: ":root{--status-safe-top:54px}" });
  await p.waitForTimeout(500);
  const home = await trip.elementHandle();
  await p.evaluate(() => {
    window.framesWithoutScreen = 0;
    window.sampleCount = 0;
    function sample() {
      const elements = [
        ...document.querySelectorAll(".ios-navigation-motion > [data-screen]"),
      ].filter((el) => el.offsetHeight);
      if (
        elements.length !== 1 ||
        !elements[0].querySelector(".dashboard-home,.trip-detail-head")
      )
        window.framesWithoutScreen++;
      window.sampleCount++;
      window.frameId = requestAnimationFrame(sample);
    }
    sample();
  });
  for (let i = 0; i < 50; i++) {
    await p
      .locator(".dashboard-home [data-trip-card] .trip-cover img")
      .first()
      .tap();
    await p.locator(".timeline-heading").waitFor();
    const back = p.locator(".trip-cover-back");
    await back.waitFor();
    await p.waitForTimeout(380);
    assert.ok((await back.boundingBox()).y >= 82);
    if (i === 1) await context.setOffline(true);
    await back.click();
    await trip.waitFor();
    assert.ok(
      await home.evaluate((el) => el.isConnected && el.offsetWidth > 0),
    );
    await p.waitForTimeout(180);
  }
  const result = await p.evaluate(() => {
    cancelAnimationFrame(window.frameId);
    return [window.framesWithoutScreen, window.sampleCount];
  });
  assert.equal(result[0], 0);
  assert.ok(result[1] > 10);
  assert.deepEqual(errors, []);
  console.log(engine, "home return passed", result);
} finally {
  await browser.close();
}
