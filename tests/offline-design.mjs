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
  p.setDefaultTimeout(7000);
  await p.goto("/");
  const nav = p.locator(".app-bottom-navigation-item");
  const size = (selector, property) =>
    p
      .locator(selector)
      .first()
      .evaluate((el, prop) => parseFloat(getComputedStyle(el)[prop]), property);
  for (const width of [320, 390, 430]) {
    await p.setViewportSize({ width, height: 844 });
    for (const dark of [false, true]) {
      await p.evaluate(
        (d) => document.documentElement.classList.toggle("dark", d),
        dark,
      );
      for (const [i, path] of [
        "/",
        "/trip-ideas",
        "/trips",
        "/analytics",
        "/settings",
      ].entries()) {
        await nav.nth(i).tap();
        const tab = '[data-tab="' + path + '"]:not([inert]) ';
        await p
          .locator(tab + ".page-intro h1")
          .first()
          .waitFor();
        await p.evaluate(() => document.fonts.ready);
        const issues = await p.locator(tab.trim()).evaluate((root) => {
          const issues = [];
          const title = parseFloat(
            getComputedStyle(root.querySelector(".page-intro h1")).fontSize,
          );
          if (title < 24 || title > 26) issues.push("title " + title);
          for (const el of root.querySelectorAll(
            "button,a,h1,h2,h3,small,span,p",
          )) {
            if (!el.offsetWidth || !el.offsetHeight) continue;
            const style = getComputedStyle(el);
            if (
              el.matches("button,a") &&
              !el.matches(".profile-avatar-pencil") &&
              Math.min(el.offsetWidth, el.offsetHeight) < 44
            )
              issues.push(
                "tap " +
                  el.className +
                  " " +
                  el.offsetWidth +
                  "x" +
                  el.offsetHeight,
              );
            if (
              [...el.childNodes].some(
                (n) => n.nodeType === 3 && n.textContent.trim(),
              ) &&
              parseFloat(style.fontSize) < 11
            )
              issues.push("text " + el.className);
          }
          if (document.documentElement.scrollWidth > innerWidth)
            issues.push("overflow");
          return [...new Set(issues)];
        });
        assert.deepEqual(
          issues,
          [],
          engine + " " + width + " " + path + " " + issues.join(","),
        );
        if (i === 1)
          assert.equal(
            await size(tab + ".trip-idea-card", "borderTopLeftRadius"),
            20,
          );
        if (i === 4) {
          await p.locator(".card-add-btn").click();
          const sheet = "form.card-sheet ";
          await p.locator(sheet + "input[name=nickname]").waitFor();
          for (const [sel, prop, val] of [
            ["", "borderTopLeftRadius", 28],
            [".ui-close", "width", 52],
            [".bottom-sheet-head h2", "fontSize", 19],
            ["input[name=nickname]", "fontSize", 16],
            ["input[name=nickname]", "borderTopLeftRadius", 14],
            [".ui-primary", "fontSize", 16],
            [".ui-primary", "borderTopLeftRadius", 14],
          ]) {
            assert.equal(
              await size((sheet + sel).trim(), prop),
              val,
              sel + " " + prop,
            );
          }
          await p.locator(sheet + ".ui-close").click();
          await p.locator(sheet.trim()).waitFor({ state: "detached" });
        }
      }
      console.log(engine, width, dark ? "dark" : "light", "design passed");
    }
  }
} finally {
  await browser.close();
}
