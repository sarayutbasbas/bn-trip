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
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.locator(".local-login button").click();
  await page.waitForSelector(".app-bottom-navigation-item");
  await page.goto("/settings");
  await page.locator(".card-add-btn").first().click();
  const input = page.locator("input[name=nickname]");
  await input.focus();
  await page.evaluate(() => {
    Object.defineProperty(visualViewport, "height", {
      configurable: true,
      value: 420,
    });
    visualViewport.dispatchEvent(new Event("resize"));
  });
  await page.waitForSelector("html.native-keyboard .sheet-keyboard-open");
  await page.waitForTimeout(420);
  const rect = await input.boundingBox();
  assert.ok(rect.y >= 0 && rect.y + rect.height <= 420, JSON.stringify(rect));
  assert.equal(await page.locator(".app-bottom-navigation").isVisible(), false);
  await input.blur();
  await page.evaluate(() => {
    delete visualViewport.height;
    visualViewport.dispatchEvent(new Event("resize"));
  });
  await page.waitForSelector("html.native-keyboard", { state: "detached" });
  assert.deepEqual(errors, []);
  console.log(engine, "keyboard passed");
} finally {
  await browser.close();
}
