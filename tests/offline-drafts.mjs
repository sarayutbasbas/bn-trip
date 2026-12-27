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
  page.setDefaultTimeout(14000);
  page.on("pageerror", (e) => console.log(e.message.slice(0, 150)));
  page.on("response", async (r) => {
    if (r.url().endsWith("/api/sync"))
      console.log("sync", r.status(), await r.text().catch(() => ""));
  });
  await page.goto("/");
  await page.locator(".local-login button").click();
  await page.waitForSelector(".app-bottom-navigation-item");
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.waitForTimeout(750);
  for (const [url, button, field] of [
    ["/settings", ".card-add-btn", "input[name=nickname]"],
    [
      "/trip-ideas",
      ".trip-ideas-add-button",
      "form.idea-draft-sheet input[name=name]",
    ],
    [
      "/settings/checklists",
      "button[aria-label='เพิ่ม Checklist']",
      "#master-item-title",
    ],
    [
      "/",
      "button:has-text('สร้างทริป')",
      ".trip-modal-backdrop input[name=name]",
    ],
  ]) {
    await page.goto(url);
    await page.locator(button).first().click();
    const form = page.locator(field).locator("xpath=ancestor::form[1]");
    await form.locator(".sheet-grip").tap();
    assert.equal(await form.getAttribute("data-drafted"), null);
    await page.locator(field).fill("Draft 555");
    await page.waitForSelector("form[data-drafted]");
    assert.equal(
      await form
        .locator(".modal-head h2")
        .evaluate((el) => getComputedStyle(el, "::after").content),
      "none",
    );
    await context.setOffline(true);
    await page.goto("/?launch=1");
    await page.waitForSelector("form[data-resumed]");
    await page.locator(field).waitFor();
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    assert.equal(await page.locator(field).inputValue(), "Draft 555");
    console.log("resumed", url);
    await page.locator("form[data-resumed] .modal-head button").last().click();
    await page.locator(field).waitFor({ state: "hidden" });
    await page.reload();
    await page.waitForSelector("main");
    assert.equal(await page.locator(field).count(), 0);
    await context.setOffline(false);
  }
  console.log(engine, "drafts passed");
} finally {
  await browser.close();
}
