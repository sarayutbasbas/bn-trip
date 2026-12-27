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
  await context.request.get("/api/auth/demo", { maxRedirects: 0 });
  p.setDefaultTimeout(18000);
  await p.goto("/trips");
  await p.waitForSelector(".compact-trip-cover");
  await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await p.locator(".app-bottom-navigation-item").nth(1).tap();
  await p.waitForSelector(".trip-idea-card");
  await context.setOffline(true);
  await p.reload({waitUntil:"domcontentloaded"});
  await p.waitForSelector(".trip-idea-card");
  assert.equal(await p.locator(".trip-grouping:visible button:disabled").count(),3);
  await p.goto("/trips");
  await p.waitForSelector(".compact-trip-cover");
  console.log(engine,"offline directory reload passed");
}finally{await browser.close()}
