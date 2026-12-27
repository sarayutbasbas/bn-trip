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
  p.setDefaultTimeout(6500);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("/");
  await p.locator(".local-login button").click();
  await p.waitForSelector(".app-bottom-navigation-item");
  await p.goto("/settings");
  const add = p.locator(".card-add-btn");
  await add.click();
  const form = p.locator("form.card-sheet");
  const nickname = form.locator("[name=nickname]");
  const save = form.locator("button[type=submit]");
  const close = form.locator(".ui-close");
  await save.click();
  await form.locator("#field-validation-message").waitFor();
  await nickname.fill("test");
  await nickname.press("Enter");
  assert.equal(await p.evaluate(() => document.activeElement.name), "lastFour");
  await close.tap();
  await p.getByText("กรอกต่อ", { exact: true }).click();
  await nickname.fill("");
  await close.tap();
  await form.waitFor({ state: "detached" });
  await add.click();
  await nickname.fill("new card");
  await form.locator("[name=lastFour]").fill("1234");
  const preview = form.locator(".wallet-preview");
  assert.equal(await preview.locator("strong").textContent(), "new card");
  assert.equal(await preview.locator("small").textContent(), "•••• 1234");
  await form.locator(".card-brand-picker .card-brand-mastercard").click();
  await preview.locator(".card-brand-mastercard").waitFor();
  await form.locator(".card-brand-picker .card-brand-visa").click();
  await preview.locator(".card-brand-visa").waitFor();
  // Count writes at the offline adapter boundary, before the sync queue.
  await p.evaluate(() => {
    const fetch = window.fetch;
    window.posts = 0;
    window.fetch = async (url, opts) => {
      if (!String(url).endsWith("/api/cards") || opts?.method !== "POST")
        return fetch(url, opts);
      window.posts++;
      await new Promise((resolve) => setTimeout(resolve, 600));
      return Response.json({
        id: crypto.randomUUID(),
        nickname: "new card",
        brand: "visa",
        last_four: "1234",
      });
    };
  });
  await form.evaluate((f) => {
    f.requestSubmit();
    f.requestSubmit();
  });
  await form.locator("[type=submit]:disabled").waitFor();
  await form.waitFor({ state: "hidden" });
  assert.equal(await p.evaluate(() => window.posts), 1);
  await p.waitForSelector(".toast-success");
  assert.equal(await p.locator(".toast:visible").count(), 1);
  await p.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await p.locator(".app-bottom-navigation-item").last().tap();
  await p.waitForFunction(() => scrollY === 0);
  await p.goto("/settings/checklists");
  const title = "Undo " + crypto.randomUUID().slice(0, 8);
  await p.locator("button[aria-label='เพิ่ม Checklist']").click();
  await p.locator("#master-item-title").fill(title);
  await p.locator("form.master-item-sheet button[type=submit]").click();
  const row = p.getByText(title, { exact: true });
  await row.waitFor();
  await p.getByRole("button", { name: "เมนู " + title, exact: true }).click();
  await p
    .locator(".checklist-action-popover")
    .getByText("ลบ", { exact: true })
    .click();
  await p.locator(".confirm-dialog .confirm-delete").click();
  await row.waitFor({ state: "hidden" });
  await p.locator(".toast button").click();
  await row.waitFor();
  assert.equal(await row.count(), 1);
  assert.deepEqual(errors, []);
  console.log(engine, "native forms passed");
} finally {
  await browser.close();
}
