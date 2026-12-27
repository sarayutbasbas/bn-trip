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
  await p.goto("/?launch=1");
  await p.waitForSelector(".app-bottom-navigation-item");
  await p.waitForFunction(
    () =>
      !!navigator.serviceWorker.controller &&
      !document.querySelector("#launch"),
  );
  await p.evaluate(() => {
    window.samePage = true;
    new MutationObserver(() => {
      if (document.querySelector("[data-app-loading],#launch"))
        window.samePage = false;
    }).observe(document.body, { subtree: true, childList: true });
  });
  const homeY = await p.evaluate(() => {
    window.scrollTo({ top: 310, behavior: "instant" });
    return scrollY;
  });
  assert.ok(homeY > 100);
  for (const [i, url] of [
    [2, "/trips"],
    [1, "/trip-ideas"],
    [3, "/analytics"],
    [0, "/"],
    [4, "/settings"],
  ]) {
    await p.locator(".app-bottom-navigation-item").nth(i).tap();
    await p.waitForURL((u) => u.pathname === url);
    await p.waitForSelector("[data-app-loading]", { state: "hidden" });

    assert.ok(await p.evaluate(() => window.samePage));
    await p.waitForSelector(".route-progress", { state: "hidden" });
    await p.waitForTimeout(400);
    if (i === 2) {
      const search = p
        .locator('[data-tab="/trips"]')
        .getByPlaceholder("ค้นหาทริป เมือง หรือประเทศ");
      await search.fill("Kyoto");
      await search.blur();
      await p.waitForTimeout(500);
    }
    if (i === 0) {
      const y = await p.evaluate(() => scrollY);
      assert.ok(Math.abs(y - homeY) < 3, "scroll " + y + " expected " + homeY);
    }
  }
  await p.locator(".app-bottom-navigation-item").nth(2).tap();
  const restored = p
    .locator('[data-tab="/trips"]')
    .getByPlaceholder("ค้นหาทริป เมือง หรือประเทศ");
  await restored.waitFor();
  assert.equal(await restored.inputValue(), "Kyoto");
  await p.goto("/?launch=1");
  await p.waitForURL((u) => u.pathname === "/trips");
  await p.locator('[data-tab="/trips"] .compact-trip-grid').waitFor();
  assert.equal(
    await restored.inputValue(),
    "Kyoto",
    "restore search on launch",
  );
  // A single search result may fit entirely on screen. Test scroll on the full list.
  await restored.fill("");
  await restored.blur();
  await p.waitForURL((u) => !u.searchParams.has("q"));
  await p.waitForFunction(
    () =>
      document.documentElement.scrollHeight > innerHeight + 60 &&
      document.querySelector(".compact-trip-link"),
  );
  const tripsY = await p.evaluate(() => {
    window.scrollTo({ top: 140, behavior: "instant" });
    return scrollY;
  });
  assert.ok(tripsY > 0);
  for (const i of [4, 1, 0, 2])
    await p.locator(".app-bottom-navigation-item").nth(i).tap();
  await p.waitForURL((u) => u.pathname === "/trips");
  await p.waitForTimeout(500);
  assert.ok(
    Math.abs((await p.evaluate(() => scrollY)) - tripsY) < 3,
    "resume scroll",
  );
  await p.goto("/badges");
  await p.waitForSelector(".ios-native-back-guard");
  await context.setOffline(true);
  await p.goto("/?launch=1");
  await p.waitForURL("**/badges");
  await p.waitForSelector(".ios-native-back-guard");
  await p.evaluate(() => {
    const guard = document.querySelector(".ios-native-back-guard");
    function send(type, x) {
      const e = new Event(type, { cancelable: true });
      Object.defineProperty(e, "touches", {
        value: [{ clientX: x, clientY: 200 }],
      });
      guard.dispatchEvent(e);
    }
    send("touchstart", 1);
    send("touchmove", 170);
    send("touchcancel", 170);
    if (document.querySelector(".ios-navigation-motion").style.transform)
      throw Error("cancel");
    send("touchstart", 1);
    send("touchmove", 180);
    send("touchend", 180);
  });
  await p.waitForURL("**/analytics#travel-badges");
  console.log("swipe OK");

  await p.close();
  await context.setOffline(false);
  await context.clearCookies();
  await context.addInitScript(() => {
    const original = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      if (
        new URL(input.url || input, location.href).pathname === "/api/sync" &&
        !window.resumeSync
      )
        await new Promise(
          (resolve) =>
            (window.release = () => {
              window.resumeSync = true;
              resolve();
            }),
        );
      return original(input, init);
    };
  });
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
  const write = async (path, method, body) =>
    page.evaluate(
      async ({ path, method, body }) => {
        const r = await fetch(path, {
          method,
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        });
        const result = await r.json();
        if (!r.ok || !r.headers.get("X-Queued"))
          throw Error(JSON.stringify(result).slice(0, 130));
        return result;
      },
      { path, method, body },
    );
  const trip = {
    name: "Sync " + Date.now(),
    countryCode: "JP",
    locationIds: ["JP:kyoto"],
    outboundDate: "2027-01-04",
    outboundTime: "08:00",
    returnDate: "2027-01-06",
    returnTime: "17:00",
    budgetThb: 9000,
    hasFlights: false,
  };

  const { id } = await write("/api/trips", "POST", trip);
  try {
    await page.waitForFunction(() => !!window.release);
    await page.locator(".sync-pill").tap();
    await page.getByText("สถานะการซิงก์", { exact: true }).waitFor();
    const panel = page.getByRole("dialog").filter({ hasText: "สถานะการซิงก์" });
    await panel.evaluate((el) =>
      Promise.all(el.getAnimations().map((a) => a.finished)),
    );
    await panel.getByText("พักการซิงก์", { exact: true }).click();
    await panel.getByText("พักซิงก์ 1 รายการในเครื่อง", { exact: true }).waitFor();
    assert.ok(
      (await panel.locator(".smart-list").innerText()).includes(trip.name),
    );
    await panel.getByText("ซิงก์ต่อ", { exact: true }).click();
    const grip = await panel.locator(".sheet-grip").boundingBox();
    assert.ok(grip);
    const x = grip.x + grip.width / 2,
      y = grip.y + 10;
    for (const d of [18, 115]) {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x, y + d, { steps: 5 });
      await page.mouse.up();
      if (d === 18) {
        await page.waitForTimeout(300);
        assert.ok(await panel.isVisible());
      }
    }
    await panel.waitFor({ state: "hidden" });
    await page.evaluate(() => {
      window.beforeUpdate = true;
      navigator.serviceWorker.dispatchEvent(new Event("controllerchange"));
    });
    await page.waitForTimeout(6700);
    assert.ok(await page.evaluate(() => window.beforeUpdate));
    await page.evaluate(() => window.release());
    await page
      .getByRole("button", { name: "ซิงก์แล้ว", exact: true })
      .locator("svg")
      .waitFor();
    await page.waitForFunction(
      () =>
        !window.beforeUpdate &&
        !!document.querySelector(".app-bottom-navigation-item"),
    );
    assert.equal((await context.request.get("/api/trips/" + id)).status(), 200);
    console.log(engine, "UX passed");
  } finally {
    await context.request.delete("/api/trips/" + id);
  }
} finally {
  await browser.close();
}
