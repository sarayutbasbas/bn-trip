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
  // Release the first card response only after scrolling to the bottom.
  let release;
  const hold = new Promise((resolve) => {
    release = resolve;
  });
  await p.route("**/api/cards", async (route) => {
    const response = await route.fetch();
    await hold;
    await route.fulfill({ response });
  });
  await p.goto("/settings");
  await p.waitForSelector(".logout-setting");
  await p.evaluate(async () => {
    await document.fonts.ready;
    scrollTo(0, document.documentElement.scrollHeight);
  });
  await p.waitForTimeout(150);
  release();
  await p.waitForSelector(".saved-card-row");
  await p.waitForTimeout(150);
  assert.ok(
    await p.evaluate(
      () =>
        document.querySelector(".logout-setting").getBoundingClientRect()
          .bottom <=
        document.querySelector(".app-bottom-navigation").getBoundingClientRect()
          .top,
    ),
    "late cards pushed the logout button under navigation",
  );
  await p.unroute("**/api/cards");
  for (const width of [320, 390]) {
    await p.setViewportSize({ width, height: 800 });
    for (const path of [
      "/settings",
      "/trips",
      "/trip-ideas",
      "/analytics",
      "/",
    ]) {
      await p.goto(path);
      await p.waitForSelector(
        path === "/settings"
          ? ".app-update-setting"
          : path === "/"
            ? ".dashboard-home"
            : "nav.status-filter",
      );
      await p.evaluate(async () => {
        await document.fonts.ready;
        scrollTo(0, document.documentElement.scrollHeight);
      });
      await p.waitForTimeout(200);
      const problems = await p.evaluate(() => {
        const failures = [];
        const nav = document.querySelector(".app-bottom-navigation");
        const logout = document.querySelector(".logout-setting");
        if (
          logout &&
          logout.getBoundingClientRect().bottom >
            nav.getBoundingClientRect().top + 1
        )
          failures.push("logout under nav");
        if (document.documentElement.scrollWidth > innerWidth)
          failures.push("horizontal overflow");
        for (const el of document.querySelectorAll(
          ".setting-row, .trip-import-heading, .account-name-row, .theme-segmented, .trip-idea-card-footer, .profile-avatar-editor > div:first-child, nav.status-filter",
        )) {
          const children = [...el.children].filter(
            (child) => child.offsetWidth > 0,
          );
          for (const [i, child] of children.entries()) {
            const a = child.getBoundingClientRect();
            if (a.left < -1 || a.right > innerWidth + 1)
              failures.push(el.className + " overflow");
            for (const other of children.slice(i + 1)) {
              // The avatar intentionally owns an overlapping edit badge.
              if (child.matches(".profile-avatar-upload") && other.matches(".profile-avatar-pencil")) continue;
              const b = other.getBoundingClientRect();
              if (
                Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
                Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
              )
                failures.push(el.className + " overlap");
            }
          }
        }
        for (const el of document.querySelectorAll(
          "nav.status-filter button",
        )) {
          const label = el.querySelector("strong");
          if (
            label.scrollWidth > el.clientWidth + 1 ||
            el.scrollHeight > el.clientHeight + 1
          )
            failures.push(el.innerText + " clipped");
        }
        return failures;
      });
      assert.deepEqual(
        problems,
        [],
        width + " " + path + " " + problems.join(", "),
      );
    }
  }
  assert.deepEqual(errors, []);
  console.log(engine, "layout passed");
} finally {
  await browser.close();
}
