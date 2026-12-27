// Run against the isolated Docker dev stack with Playwright installed.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const engine = process.argv[2] || "chromium";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
const profile = await mkdtemp(join(tmpdir(), "bn-restart-"));
const open = (offline) =>
  require("playwright")[engine].launchPersistentContext(profile, {
    executablePath: process.env.BROWSER_PATH || undefined,
    baseURL: "http://localhost:8011",
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    offline,
  });
let session;
try {
  session = await open(false);
  const initial = await session.newPage();
  await session.request.get("/api/auth/demo", { maxRedirects: 0 });
  await initial.goto("/settings");
  await initial.waitForFunction(() => !!navigator.serviceWorker.controller);
  await initial.getByText("เก็บทุกทริป", { exact: true }).click();
  await initial.getByText(/พร้อมอ่านออฟไลน์ [1-9]/).waitFor({ timeout: 18000 });
  await session.close();
  session = await open(true);
  const cold = await session.newPage();
  cold.setDefaultTimeout(12000);
  await cold.goto("/?launch=1");
  assert.equal(await cold.evaluate(() => navigator.onLine), false);
  await cold.getByText(/เก็บครบล่าสุด/).waitFor();
  await cold.locator(".app-bottom-navigation-item").nth(2).tap();
  await cold.getByText("Kyoto Slow Days").first().waitFor();
  await cold.locator(".app-bottom-navigation-item").nth(1).tap();
  await cold.waitForSelector('[data-tab="/trip-ideas"]');
  console.log(engine, "offline browser restart passed");
} finally {
  await session?.close();
  await rm(profile, { recursive: true, force: true });
}
