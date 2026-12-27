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
  await p.addInitScript(() => {
    window.buzz = [];
    Object.defineProperty(navigator, "vibrate", {
      value: (ms) => window.buzz.push(ms),
    });
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      if (options?.id === "trip-cover-transition") window.cover = true;
      return animate.call(this, frames, options);
    };
    window.touch = (selector, type, x, y) => {
      const e = new Event("touch" + type, { cancelable: true, bubbles: true });
      Object.defineProperty(e, "touches", {
        value: type === "end" ? [] : [{ clientX: x, clientY: y }],
      });
      document.querySelector(selector).dispatchEvent(e);
    };
  });
  await p.goto("/trips");
  await p.waitForSelector(".compact-trip-link");
  await p.waitForFunction(() => !!navigator.serviceWorker.controller);
  const pull = async (distance) =>
    p.evaluate((d) => {
      const target = document.querySelector(".trip-detail-head")
        ? ".trip-detail-head"
        : ".compact-trip-link";
      window.touch(target, "start", 150, 170);
      window.touch(target, "move", 150, 170 + d);
      const ready = document
        .querySelector(".pull-refresh-indicator")
        .classList.contains("is-ready");
      window.touch(target, "end", 150, 170 + d);
      return ready;
    }, distance);
  assert.equal(await pull(40), false);
  const refreshed = p.waitForResponse((r) =>
    r.url().includes("/api/trips?mode=list"),
  );
  assert.equal(await pull(130), true);
  await refreshed;
  await p.locator(".pull-refresh-indicator").waitFor({ state: "hidden" });
  // A pending route must keep the current screen's navigation and layout.
  const startY = await p.evaluate(() => {
    window.badFrames = [];
    window.sampleRoute = function sample() {
      const visible = [
        ...document.querySelectorAll(".ios-navigation-motion > [data-screen]"),
      ].filter((el) => el.getBoundingClientRect().height > 0);
      const nav = !!document.querySelector(
        ".app-glass-scene > .app-bottom-navigation",
      );
      if (
        visible.length !== 1 ||
        nav !== (visible[0].dataset.screen === "/trips")
      )
        window.badFrames.push(visible.map((el) => el.dataset.screen));
      window.sampling = requestAnimationFrame(sample);
    };
    window.sampleRoute();
    return scrollY;
  });
  for (let i = 0; i < 2; i++) {
    await p
      .locator(".compact-trip-link")
      .first()
      .evaluate((b) => b.click());
    await p.waitForSelector(".timeline-heading");
    await p.locator(".trip-cover-back").click();
    await p.waitForSelector(".compact-trip-link");
    await p.waitForTimeout(200);
    assert.ok(Math.abs((await p.evaluate(() => scrollY)) - startY) < 2);
  }
  assert.deepEqual(
    await p.evaluate(() => {
      cancelAnimationFrame(window.sampling);
      return window.badFrames;
    }),
    [],
  );
  await p
    .locator(".compact-trip-link")
    .first()
    .evaluate((b) => b.click());
  await p.waitForSelector(".trip-detail-head");
  await p.locator(".trip-menu-more").click();
  await p.waitForSelector(".bottom-sheet .trip-menu-sheet-grid");
  await context.setOffline(true);
  await p.waitForSelector(".trip-menu-export:disabled");
  assert.ok(
    await p.locator(".trip-menu-sheet-grid .trip-menu-plan").isEnabled(),
  );
  await context.setOffline(false);
  await p.waitForSelector(".trip-menu-export:enabled");
  await p.waitForTimeout(320);
  const header = await p.locator(".bottom-sheet .modal-head").boundingBox();
  await p.mouse.move(94, header.y + 14);
  await p.mouse.down();
  await p.mouse.move(94, header.y + 110, { steps: 6 });
  await p.mouse.up();
  await p.locator(".trip-menu-sheet-grid").waitFor({ state: "detached" });
  assert.ok(await p.evaluate(() => window.cover), "shared cover");
  await p.waitForTimeout(400);
  const updated = p.waitForResponse((r) =>
    r.url().includes("/api/reader?page=trip&"),
  );
  const original = await p.locator(".trip-detail-head").elementHandle();
  assert.ok(await pull(110));
  await updated;
  await p.locator(".pull-refresh-indicator").waitFor({ state: "hidden" });
  assert.ok(await original.evaluate((el) => el.isConnected));
  const swipe = async (cancel) =>
    p.evaluate((cancel) => {
      const guard = ".ios-native-back-guard";
      window.touch(guard, "start", 2, 205);
      window.touch(guard, "move", 150, 205);
      const result = [
        !!document.querySelector(".back-preview .compact-trip-card"),
        document.querySelector(".ios-navigation-motion").style.transform,
      ];
      window.touch(guard, cancel ? "cancel" : "end", 150, 205);
      return result;
    }, cancel);
  for (const cancel of [true, false]) {
    const [preview, transform] = await swipe(cancel);
    assert.ok(preview, "previous page missing");
    assert.match(transform, /148px/);
  }
  await p.waitForURL((u) => u.pathname === "/trips");
  await p.waitForSelector(".compact-trip-link");
  await p.locator(".back-preview").waitFor({ state: "detached" });
  assert.ok(await p.evaluate(() => window.buzz.length >= 3));
  await context.setOffline(true);
  await p.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  assert.equal(await pull(100), false);
  await p.waitForSelector(".offline-status");
  const status = await p.locator(".offline-status").boundingBox();
  assert.ok(status.y >= 10 && status.y + status.height < 85);
  const inset = await p.addStyleTag({
    content: ":root{--status-safe-top:54px}",
  });
  const notice = p.locator(".offline-status");
  await notice.evaluate((el) =>
    Promise.all(el.getAnimations().map((a) => a.finished)),
  );
  const noticeBox = await notice.boundingBox();
  assert.ok(Math.abs(noticeBox.y - 84) < 1);
  assert.equal(
    await notice.evaluate((el) => getComputedStyle(el).pointerEvents),
    "none",
  );
  await inset.evaluate((el) => el.remove());
  assert.ok(
    await p.locator('[data-tab="/trips"] .home-refresh-btn').isDisabled(),
  );
  await context.setOffline(false);
  await p.locator(".app-bottom-navigation-item").nth(4).tap();
  await p
    .locator("button.smart-action")
    .filter({ hasText: "จัดการทริปออฟไลน์" })
    .click();
  const grip = p.locator(".sheet-grip").last();
  await grip.waitFor();
  await p.waitForTimeout(450);
  const sheet = p.locator(".bottom-sheet").last();
  await grip.tap();
  await p.waitForTimeout(350);
  assert.equal(await grip.isVisible(), true);
  const box = await grip.boundingBox();
  await p.mouse.move(180, box.y + 12);
  await p.mouse.down();
  await p.mouse.move(180, box.y + 94, { steps: 8 });
  await p.mouse.up();
  await sheet.waitFor({ state: "detached" });
  const cycle = async (path, dx) => {
    await p.evaluate((dx) => {
      const selector = "[data-tab]:not([inert])";
      window.touch(selector, "start", 185, 260);
      window.touch(selector, "move", 185 + dx, 265);
      window.touch(selector, "end", 185 + dx, 265);
    }, dx);
    await p.waitForSelector('[data-tab="' + path + '"]:not([inert])');
    await p.waitForTimeout(230);
  };
  for (const path of [
    "/",
    "/trip-ideas",
    "/trips",
    "/analytics",
    "/settings",
    "/",
  ])
    await cycle(path, -125);
  await cycle("/settings", 125);
  await cycle("/analytics", 125);
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.goto("/trips");
  await p.waitForSelector(".compact-trip-link");
  await p
    .locator(".compact-trip-link")
    .first()
    .evaluate((el) => el.click());
  await p.waitForSelector(".trip-detail-head");
  assert.ok(await p.evaluate(() => !window.cover && !window.buzz.length));
  assert.deepEqual(errors, []);
  console.log(engine, "native passed");
} finally {
  await browser.close();
}
