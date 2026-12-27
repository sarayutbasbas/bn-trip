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
    let count = 0;
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      for (const [route, selector] of [
        ["/trips", ".trip-directory-filter-toggle"],
        ["/trip-ideas", ".trip-ideas-add-button"],
        ["/settings/checklists", ".ui-section"],
        ["/settings", ".card-add-btn"],
        [path, ".trip-menu-more"],
        [path, ".trip-cover-actions [aria-label='แก้ไข']"],
        [path + "/contents", ".trip-contents-add"],
        ...["flights", "stays", "insurance"].map((v) => [
          path + "?view=" + v,
          ".ui-section",
        ]),
        [path + "?workspace=documents", ".ui-section"],
        [
          path + "?workspace=checklist",
          ".ui-section[aria-label='เพิ่ม Checklist']",
        ],
        [path + "?workspace=checklist", ".ui-section"],
      ]) {
        console.log(engine, width, route, selector);
        await page.goto(route);
        const trigger = page.locator(selector + ":visible").first();
        await trigger.waitFor();
        await page.locator("#launch").waitFor({ state: "hidden" });
        // Allow the cached page to reconcile with the fresh trip response.
        await page.waitForTimeout(200);
        const measure = async () => {
          const controls = await page
            .locator(".ui-button:visible,.ui-search:visible")
            .evaluateAll((els) =>
              els.map((el) => [
                el.className,
                el.offsetWidth,
                el.offsetHeight,
                el.querySelector("svg")?.getBoundingClientRect().width,
              ]),
            );
          for (const [cls, w, h, icon] of controls) {
            if (
              /ui-(back|close|section|filter|media|toolbar)\b/.test(cls) &&
              !/flight-sync|nearby-flight/.test(cls)
            ) {
              const size = /ui-(back|close)\b/.test(cls) ? 52 : 44;
              assert.deepEqual([w, h], [size, size], cls);
              if (cls.includes("ui-back")) assert.equal(icon, 24);
              if (cls.includes("ui-close")) assert.equal(icon, 21);
              count++;
            }
            if (cls.includes("ui-search")) assert.equal(h, 44, cls);
          }
          assert.ok(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth + 1,
            ),
            "horizontal overflow",
          );
        };
        await measure();
        if (route === path) {
          const back = page.locator(".trip-cover-back").first();
          assert.ok(
            await back.evaluate((button) => {
              const r = button.getBoundingClientRect();
              return button.contains(
                document.elementFromPoint(r.left + 1, r.top + 1),
              );
            }),
            "back hit target",
          );
        }
        await trigger.click();
        const sheet = page
          .locator(".modal-backdrop:not(.sheet-exiting) .bottom-sheet")
          .last();
        await sheet.waitFor();
        const close = sheet.locator(".bottom-sheet-head .ui-close");
        assert.equal(await close.count(), 1);
        const layout = await sheet.evaluate((panel) => {
          const head = panel.querySelector(".bottom-sheet-head");
          const body = head.nextElementSibling;
          const center = (el) =>
            el.getBoundingClientRect().top +
            el.getBoundingClientRect().height / 2;
          return {
            offset: Math.abs(
              center(head.firstElementChild) -
                center(head.querySelector(".ui-close")),
            ),
            colors: [head, body, panel].map(
              (el) => getComputedStyle(el).backgroundColor,
            ),
            height: panel.offsetHeight,
            overflow: body.scrollHeight - body.clientHeight,
            scroll: getComputedStyle(body).overflowY,
          };
        });
        assert.ok(layout.offset < 2, JSON.stringify(layout));
        assert.equal(new Set(layout.colors).size, 1, JSON.stringify(layout));
        if (selector.includes("Checklist"))
          assert.ok(layout.height < 550, JSON.stringify(layout));
        if (layout.overflow > 1) assert.match(layout.scroll, /auto|scroll/);
        await measure();
        const footer = sheet.locator(":scope > .bottom-sheet-actions");
        if (await footer.count()) {
          const geometry = await footer.evaluate((bar) => {
            const submit = bar
              .querySelector(".ui-primary")
              .getBoundingClientRect();
            const rect = bar.parentElement.getBoundingClientRect();
            const last = bar.lastElementChild.getBoundingClientRect();
            return [
              submit.left - rect.left,
              rect.right - last.right,
              rect.bottom - submit.bottom,
              last.left - submit.right,
            ];
          });
          assert.ok(
            Math.abs(geometry[0] - 16) <= 2 &&
              Math.abs(geometry[1] - 16) <= 2 &&
              Math.abs(geometry[2] - 12) <= 1,
            JSON.stringify(geometry),
          );
          if (await footer.locator(".ui-remove").count())
            assert.ok(Math.abs(geometry[3] - 12) < 1);
        }
        for (const action of await sheet
          .locator(":scope > .bottom-sheet-actions button")
          .all())
          assert.equal(
            await action.evaluate((el) => el.offsetHeight),
            48,
            "footer",
          );
        if (route === path && selector.includes("แก้ไข")) {
          const remove = sheet.locator(".ui-remove");
          if (await remove.isVisible()) {
            await remove.click();
            await page.waitForSelector(".confirm-dialog");
            await page.keyboard.press("Escape");
            await page.waitForSelector(".confirm-dialog", { state: "hidden" });
            assert.ok(await close.isVisible());
          }
        }
        if (width === 320) await close.click();
        else await page.keyboard.press("Escape");
        await sheet.waitFor({ state: "hidden" });
        assert.equal(
          await page.evaluate(() =>
            document.documentElement.matches(".sheet-open,.confirm-open"),
          ),
          false,
        );
      }
    }
    assert.deepEqual(errors, []);
    console.log(engine, count, "control measurements passed");
  } finally {
    await context.request.delete(path.replace("/trips", "/api/trips"));
  }
} finally {
  await browser.close();
}
