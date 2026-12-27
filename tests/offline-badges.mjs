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
  const requests = [];
  await p.route("**/api/badges/*", async (route) => {
    requests.push(route.request().method());
    if (requests.length === 3)
      return route.fulfill({ status: 400, json: { error: "บันทึกไม่สำเร็จ" } });
    await route.fulfill({ json: { ok: true } });
  });
  await p.goto("/badges");
  await p.locator(".badge-progress-grid button").nth(1).click();
  const province = p
    .locator('path[data-map-badge][aria-label*="เชียงใหม่"]')
    .first();
  await province.waitFor();
  const y = await p.evaluate(() => scrollY);
  await province.dispatchEvent("click");
  const panel = p.locator(".region-selection");
  await panel.getByText("เชียงใหม่").waitFor();
  await p.waitForTimeout(400);
  assert.equal(await p.evaluate(() => scrollY), y);
  await p.addStyleTag({ content: ":root{--status-safe-top:54px}" });
  await panel.getByRole("button").tap();
  await panel.getByText("ไปมาแล้ว").waitFor();
  await p.locator(".toast").waitFor();
  await p.waitForTimeout(350);
  const box = await p.locator(".toast").boundingBox();
  assert.ok(Math.abs(box.y - 146) < 1);
  await panel.getByRole("button").tap();
  await p.getByText("ยกเลิกเคยไปแล้ว", { exact: true }).tap();
  await p.getByText("ยืนยันยกเลิก", { exact: true }).tap();
  await panel.getByText("เคยไปแล้ว").waitFor();
  await p.locator(".badge-search input").fill("Krabi");
  const cards = p.locator(".travel-badge-card");
  assert.equal(await cards.count(), 1);
  await cards.locator(".visit-action").tap();
  await p.locator(".toast-error").waitFor();
  assert.ok(await cards.evaluate((el) => el.classList.contains("is-locked")));
  assert.deepEqual(requests, ["POST", "DELETE", "POST"]);
  await context.setOffline(true);
  await p.waitForSelector(".visit-action:disabled");
  assert.deepEqual(errors, []);
  console.log(engine, "badges passed");
} finally {
  await browser.close();
}
