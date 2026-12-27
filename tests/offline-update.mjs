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
  page.setDefaultTimeout(15000);
  const login = await context.request.get("/api/auth/demo", {
    maxRedirects: 0,
  });
  assert.equal(login.status(), 307);
  await page.goto("/settings");
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const card = page.locator(".app-update-setting");
  await card.waitFor();
  const release = await (await context.request.get("/version.json")).json();
  assert.equal(release.version, require("../package.json").version);
  assert.ok(
    (await card.innerText()).includes(
      `เวอร์ชัน ${release.version} · ${release.build}`,
    ),
  );
  assert.ok(
    await card.evaluate(
      (el) =>
        el.getBoundingClientRect().bottom <=
        document.querySelector(".logout-setting").getBoundingClientRect().top,
    ),
  );
  const button = card.locator("button");
  await button.click();
  await card.getByText("เป็นเวอร์ชันล่าสุดแล้ว").waitFor();
  await context.setOffline(true);
  await page.waitForSelector(".app-update-setting button:disabled");
  await context.setOffline(false);
  await button.click();
  await card.getByText("เป็นเวอร์ชันล่าสุดแล้ว").waitFor();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  console.log(engine, "update passed", await card.innerText());
} finally {
  await browser.close();
}
