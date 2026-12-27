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
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(8000);
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  await p.route("**/api/reader?page=analytics*", async (route) => {
    await gate;
    await route.continue();
  });
  await p.goto("/");
  const nav = p.locator(".app-bottom-navigation-item");
  await nav.first().waitFor();
  const target = await nav.nth(2).boundingBox();
  const x = target.x + target.width / 2;
  const y = target.y + target.height / 2;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x, y - 18);
  await p.mouse.up();
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.waitForTimeout(600);
  await p.mouse.up();
  assert.equal(new URL(p.url()).pathname, "/");
  await nav.nth(3).tap();
  await p
    .locator('[data-tab="/analytics"] .tab-loading')
    .waitFor({ timeout: 1500 });
  const circle = nav.nth(2).locator(".app-bottom-navigation-content");
  const color = () =>
    circle.evaluate((el) => getComputedStyle(el).backgroundImage);
  const initial = await color();
  await nav.nth(2).tap();
  await p.locator('[data-tab="/trips"]:not([inert])').waitFor();
  assert.notEqual(initial, await color());
  release();
  await p.waitForTimeout(400);
  assert.equal(await nav.nth(2).getAttribute("aria-current"), "page");
  for (const width of [320, 390, 430]) {
    await p.setViewportSize({ width, height: 844 });
    const rect = await circle.boundingBox();
    const bar = await p.locator(".app-bottom-navigation").boundingBox();
    assert.ok(
      Math.abs(rect.width - rect.height) < 1 &&
        rect.y < bar.y &&
        rect.height > bar.height,
    );
    assert.ok(
      await circle.evaluate((el) => {
        const b = el.getBoundingClientRect();
        return !!document
          .elementFromPoint(b.x + b.width / 2, b.y + 4)
          ?.closest(".nav-trips");
      }),
    );
  }
  await p.screenshot({
    path: "/tmp/nav-" + engine + ".png",
    clip: { x: 0, y: 700, width: 430, height: 144 },
  });
  const avatarSrc = await nav.nth(4).locator(".nav-profile-avatar img").getAttribute("src");
  assert.ok(avatarSrc);
  const white = "rgb(255, 255, 255)";
  for (let step = 0; step < 100; step++) {
    const index = step % 5;
    await nav.nth(index).tap();
    const selected = nav.nth(index);
    await p.waitForFunction(
      (i) =>
        document
          .querySelectorAll(".app-bottom-navigation-item")
          [i]?.getAttribute("aria-current") === "page",
      index,
    );
    const active = selected.locator(".app-bottom-navigation-content");
    assert.match(
      await active.evaluate((el) => getComputedStyle(el).backgroundImage),
      /linear-gradient/,
    );
    const whiteElements = [".app-bottom-navigation-label"];
    if (index === 4) {
      const avatar = active.locator(".nav-profile-avatar img");
      assert.ok(await avatar.isVisible());
      assert.equal(await avatar.getAttribute("src"), avatarSrc);
    } else {
      whiteElements.push(".ios-icon");
    }
    for (const selector of whiteElements) {
      assert.equal(
        await active
          .locator(selector)
          .evaluate((el) => getComputedStyle(el).color),
        white,
      );
    }
    assert.equal(
      await circle.evaluate((el) => getComputedStyle(el).borderTopWidth),
      "0px",
    );
    if (index !== 2) {
      assert.notEqual(
        await circle.evaluate((el) => getComputedStyle(el).boxShadow),
        "none",
      );
      assert.equal(await color(), "none");
      assert.match(
        await circle.evaluate((el) => getComputedStyle(el).backgroundColor),
        /^rgba\(/,
      );
    }
    if (step === 0 || step === 4) {
      await p.screenshot({
        path: "/tmp/nav-" + engine + index + ".png",
        clip: { x: 0, y: 700, width: 430, height: 144 },
      });
    }
  }
  await p.waitForURL((u) => u.pathname === "/settings");
  assert.deepEqual(errors, []);
  console.log(engine, "instant tabs passed");
} finally {
  await browser.close();
}
