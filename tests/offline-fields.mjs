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
  await page.goto("/");
  await page.locator(".local-login button").click();
  await page.waitForSelector(".app-bottom-navigation-item");
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.waitForTimeout(750);
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/settings");
    await page.waitForSelector(".profile-avatar-pencil");
    const box = (s) => page.locator(s).first().boundingBox();
    const avatar = await box(".profile-avatar-upload");
    const pencil = await box(".profile-avatar-pencil");
    assert.equal(pencil.width, 26);
    assert.equal(pencil.y, avatar.y - 4);
    assert.equal(pencil.x + pencil.width, avatar.x + avatar.width + 4);
    const actions = page.locator(
      ".account-name-row button,.theme-segmented button,.trip-import-actions button,.card-add-btn",
    );
    assert.ok((await actions.count()) >= 6);
    assert.ok(
      await actions.evaluateAll((bs) =>
        bs.every(
          (b) =>
            b.offsetWidth === 44 &&
            b.offsetHeight === 44 &&
            getComputedStyle(b).borderRadius === "50%",
        ),
      ),
    );
    await page
      .locator(".theme-segmented button")
      .nth(width === 390 ? 1 : 0)
      .click();
    await page.goto("/");
    await page.locator(".dashboard-quick-actions button").first().click();
    if (width === 390) {
      const outbound = page.locator("input[name=outboundDate]");
      const inbound = page.locator("input[name=returnDate]");
      await outbound.fill("2027-04-01");
      await inbound.fill("2027-04-05");
      await outbound.fill("2027-04-03");
      assert.equal(await inbound.inputValue(), "2027-04-05");
      await outbound.fill("2027-04-06");
      assert.equal(await inbound.inputValue(), "2027-04-06");
      const budget = page.locator("input[name=budgetThb]");
      await budget.fill("12345.67");
      assert.equal(await budget.inputValue(), "12,345.67");
      const time = page.locator(
        ".native-picker-control:has(input[name=outboundTime])",
      );
      await time.locator("input").fill("");
      assert.equal(
        await time.locator(".native-picker-value").innerText(),
        "เลือกเวลา",
      );
    }
    assert.equal(
      await page
        .locator("html")
        .evaluate((el) => el.classList.contains("dark")),
      width === 390,
    );
    await page.locator(".trip-destination-search input").first().focus();
    const second = page
      .locator(".trip-destination-options > button + button")
      .first();
    await second.waitFor();
    assert.equal(
      await second.evaluate((b) => getComputedStyle(b).borderTopWidth),
      "1px",
    );
    assert.match(
      await page
        .locator(".trip-destination-control")
        .first()
        .evaluate((b) => getComputedStyle(b).boxShadow),
      /inset/,
    );
    if (width === 390) {
      const country = page.locator(".trip-country-multi");
      const city = page.locator(".trip-destination-picker:not(.trip-country-multi)").filter({has:page.locator("input[placeholder='ค้นหาเมืองหรือจังหวัด']")});
      await country.locator("input[type=search]").fill("Korea");
      await country.getByRole("option").filter({hasText:"เกาหลีใต้"}).first().tap();
      await country.locator('input[name=countryCodes][value=KR]').waitFor({state:"attached"});
      await city.locator("input[type=search]").fill("Seoul");
      await city.getByRole("option").filter({hasText:"โซล"}).first().tap();
      await city.locator(".trip-destination-chips").filter({hasText:"โซล"}).waitFor();
    }
    await page.goto("/trips");
    await page.locator(".trip-directory-filter-toggle").first().click();
    const picker = page.locator(
      ".native-picker-control:has(input[name=filterFrom])",
    );
    const label = picker.locator(".native-picker-value");
    await label.waitFor();
    const color = () => label.evaluate((b) => getComputedStyle(b).color);
    const empty = await color();
    assert.equal(await label.innerText(), "เลือกวันที่");
    assert.ok(
      await label.evaluate(
        (b) =>
          b.scrollWidth <= b.clientWidth &&
          b.offsetHeight <= b.parentElement.clientHeight,
      ),
    );
    await picker.locator("input").fill("2027-01-02");
    assert.notEqual(await color(), empty);
  }
  console.log(engine, "passed");
} finally {
  await browser.close();
}
