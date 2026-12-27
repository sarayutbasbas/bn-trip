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
  await page.waitForSelector(".app-update-setting");
  await page.evaluate(async () => {
    const current = (await caches.keys()).find((key) =>
      key.startsWith("routerao-shell-"),
    );
    const active = await caches.open(current);
    const previous = await caches.open("routerao-shell-fixture");
    const html = await (await active.match("/index.html")).text();
    const documentResponse = (body) =>
      new Response(body, {
        headers: { "Content-Type": "text/html;charset=utf-8" },
      });
    await previous.put(
      "/index.html",
      documentResponse(html.replace("<body>", '<body data-recovered="yes">')),
    );
    await active.put(
      "/index.html",
      documentResponse(
        html.replace(/<script type="module"[^>]+><\/script>/g, ""),
      ),
    );
    await caches.open("routerao-static-fixture");
    const temp = await caches.open("bn-trip-private-staged-v1");
    await temp.put("/pending", new Response("unsynced"));
  });
  await page
    .locator("button.smart-action")
    .filter({ hasText: "จัดการทริปออฟไลน์" })
    .click();
  await page.getByText("ล้างแคชแอปที่ไม่ได้ใช้", { exact: true }).click();
  await page.getByText(/ล้างแคชเก่าแล้ว/).waitFor();
  assert.ok(
    await page.evaluate(
      async () =>
        !(await caches.has("routerao-static-fixture")) &&
        (await caches.has("routerao-shell-fixture")) &&
        !!(await (
          await caches.open("bn-trip-private-staged-v1")
        ).match("/pending")),
    ),
  );
  await context.setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page
    .getByText("เปิดเวอร์ชันก่อนหน้า", { exact: true })
    .click({ timeout: 20000 });
  await page.locator("body[data-recovered=yes] .app-update-setting").waitFor();
  console.log(engine, "offline shell recovery and cache cleanup passed");
} finally {
  await browser.close();
}
