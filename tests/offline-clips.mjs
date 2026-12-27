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
  const trip = {
    name: "Sync " + Date.now(),
    countryCode: "JP",
    locationIds: ["JP:kyoto"],
    outboundDate: "2027-01-04",
    outboundTime: "08:00",
    returnDate: "2027-01-06",
    returnTime: "17:00",
    budgetThb: 9000,
    hasFlights: true,
  };
  const response = await context.request.post("/api/trips", { data: trip });
  const { id } = await response.json();
  assert.ok(id);
  const path = "/trips/" + id;
  try {
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(6500);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(path + "/contents");
    await page.waitForSelector(".trip-contents-add:enabled");
    const cards = page.locator(".clip-card");
    for (const [index, link] of [
      "https://www.instagram.com/reel/sunrise/",
      "https://fb.watch/kyoto/",
      "https://vt.tiktok.com/demo/",
    ].entries()) {
      await page.locator(".trip-contents-add").click();
      await page.locator(".clip-form").waitFor();
      if (!index) await page.waitForTimeout(500);
      assert.equal(await page.locator(".clip-form :is(input,textarea):focus").count(), 0);
      await page.locator(".clip-form input[inputmode=url]").fill(link);
      assert.ok(await page.locator(".clip-link-panel label span").isVisible());
      if (index)
        await page
          .locator(".clip-form input[maxlength='160']")
          .fill(["", "ถ่ายมุมกว้างที่วัด", "เดินผ่านประตูโทริอิ"][index]);
      await page.locator(".clip-form textarea").fill("ใช้แสงเช้า ถ่ายช่วงคนยังน้อย");
      if (index === 0)
        await page.screenshot({ path: "/tmp/" + engine + "editor.png" });
      await page.locator(".bottom-sheet-actions button[type=submit]").click();
      await cards.nth(index).waitFor();
      await page.waitForSelector(".clip-form", { state: "detached" });
      assert.equal(
        await cards.first().locator(".clip-open").getAttribute("href"),
        link,
      );
    }
    for (const flag of ["ดูแล้ว", "นำไปสร้างแผนแล้ว"])
      await cards
        .first()
        .getByRole("button", { name: flag, exact: true })
        .click();
    await cards.first().locator(".clip-check").click();
    await page.waitForSelector(".clip-check[aria-pressed=true]");
    await page.screenshot({ path: "/tmp/" + engine + "clips.png" });
    await page.locator(".clip-filters button").nth(1).click();
    assert.equal(await cards.count(), 2);
    await page.setViewportSize({ width: 320, height: 800 });
    await page.locator(".clip-filters button").nth(2).click();
    assert.equal(await cards.count(), 1);
    await page.screenshot({ path: "/tmp/" + engine + "clips320.png" });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await context.setOffline(true);
    await page.reload();
    await page.waitForSelector(".clip-check[aria-pressed=true]");
    assert.equal(await cards.count(), 3);
    assert.equal(await page.locator(".clip-open[href]").count(), 0);
    assert.equal(
      await page.locator(".clip-card .ux-row [aria-pressed=true]").count(),
      2,
    );
    await context.setOffline(false);
    await cards.first().locator(".ui-compact[aria-label=ลบคอนเทนต์]").click();
    await page.locator(".ui-confirm").waitFor();
    const actions = await page.locator(".confirm-actions button").evaluateAll(nodes=>nodes.map(el=>[el.offsetWidth,el.offsetHeight]));
    assert.equal(actions.length,2);
    assert.equal(actions[0][1],48);
    assert.deepEqual(actions[0],actions[1]);
    await page.locator(".ui-confirm").click();
    await page.waitForFunction(
      () => document.querySelectorAll(".clip-card").length === 2,
    );
    await page.locator(".trip-contents-add").click();
    await page.locator(".clip-form input[inputmode=url]").fill("https://fb.watch/travel/");
    await page.locator('.clip-form input[accept^="image/"]').setInputFiles("public/travel-postcard-background.jpg");
    await page.locator(".clip-form-preview .clip-art img").waitFor();
    for (const cover of [page.locator(".clip-form-preview .clip-art"), cards.first().locator(".clip-art")]) {
      const [width, height] = await cover.evaluate(el => [el.offsetWidth, el.offsetHeight]);
      assert.ok(width > 0 && Math.abs(width * 9 / 16 - height) < 1, `Expected 16:9, got ${width}x${height}`);
    }
    assert.deepEqual(errors, []);
    console.log(engine, "clips passed");
  } finally {
    await context.request.delete(path.replace("/trips", "/api/trips"));
  }
} finally {
  await browser.close();
}
