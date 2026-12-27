// Run against the isolated Docker dev stack with Playwright installed.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const engine = process.argv[2] || "chromium";
const browser = await require("playwright")[engine].launch({
  executablePath: process.env.BROWSER_PATH || undefined,
});
const options = {
  baseURL: "http://localhost:8011",
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
};
async function device() {
  const device = await browser.newContext(options);
  device.setDefaultTimeout(16000);
  await device.addInitScript(() => {
    Object.defineProperty(navigator, "standalone", { value: true });
    const send = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const url = new URL(input.url || input, location.href);
      if (url.pathname === "/api/sync" && window.flaky) {
        window.attempts = (window.attempts || 0) + 1;
        if (window.attempts === 1) throw TypeError("Wi-Fi drop");
        await new Promise((resolve) =>
          setTimeout(resolve, window.attempts % 2 ? 15 : 120),
        );
        const response = await send(input, init);
        if (window.attempts === 2 && response.ok)
          throw TypeError("5G lost ACK");
        return response;
      }
      return send(input, init);
    };
  });
  const page = await device.newPage();
  await page.goto("/");
  await page.locator(".local-login button").click();
  await page.waitForSelector(".app-bottom-navigation-item");
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  return { device, page };
}
const edit = (page, operations) =>
  page.evaluate(
    (ops) =>
      Promise.all(
        ops.map(async ([url, method, body]) => {
          const response = await fetch(url, {
            method,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          });
          if (!response.ok || !response.headers.has("X-Queued"))
            throw Error(await response.text());
          return response.json();
        }),
      ),
    operations,
  );
const settled = (page) =>
  page.waitForFunction(
    () => document.querySelector(".sync-notice")?.textContent === "ซิงก์แล้ว",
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
const place = {
  dayNumber: 1,
  timeSlot: "morning",
  startTime: "09:00",
  placeName: "Morning walk",
  costItems: [],
};
let cleanup;
try {
  const a = await device();
  await a.device.setOffline(true);
  const [{ id }] = await edit(a.page, [["/api/trips", "POST", trip]]);
  const path = "/api/trips/" + id;
  cleanup = () => a.device.request.delete(path);
  const items = path + "/itineraries";
  const batch = Array.from({ length: 8 }, (_, i) => [
    items,
    "POST",
    {
      ...place,
      startTime: "09:" + String(i * 5).padStart(2, "0"),
      placeName: "Walk " + i,
    },
  ]);
  await edit(a.page, batch);
  await a.page.close();
  const start = Date.now();
  for (const hours of [8, 16, 24]) {
    await a.device.clock.setFixedTime(new Date(start + hours * 3600000));
    const cold = await a.device.newPage();
    await cold.goto("/trips/" + id);
    await cold.getByText("Walk 7", { exact: true }).first().waitFor();
    assert.equal(
      await cold.evaluate(
        async (url) => (await (await fetch(url)).json()).length,
        items,
      ),
      8,
    );
    if (hours < 24) await cold.close();
    else a.page = cold;
  }
  console.log(
    engine,
    "24 simulated hours offline, 8 parallel edits and 3 cold starts",
  );
  await a.page.evaluate(() => (window.flaky = true));
  for (let i = 1; i <= 2; i++) {
    await a.device.setOffline(false);
    await a.page.waitForFunction((i) => window.attempts >= i, i);
    await a.page.getByText(/การเชื่อมต่อขัดข้อง/).waitFor();
    await a.device.setOffline(true);
  }
  await a.device.setOffline(false);
  await settled(a.page);
  const saved = await (await a.device.request.get(items)).json();
  assert.equal(saved.length, 8);
  assert.equal(new Set(saved.map((row) => row.place_name)).size, 8);
  console.log(engine, "reconnected without duplicate writes");
  const b = await device();
  await b.page.goto("/trips/" + id);
  await b.page.getByText("Walk 7", { exact: true }).first().waitFor();
  await a.device.setOffline(true);
  await edit(a.page, [[path, "PATCH", { ...trip, name: "Local " + id }]]);
  await edit(b.page, [[path, "PATCH", { ...trip, name: "Remote " + id }]]);
  await settled(b.page);
  await a.device.setOffline(false);
  await a.page.getByText(/ข้อมูลเปลี่ยนบนเซิร์ฟเวอร์แล้ว/).waitFor();
  a.page.once("dialog", (d) => d.accept());
  await a.page.getByText("ใช้ข้อมูลจากเซิร์ฟเวอร์", { exact: true }).click();
  await a.page
    .getByText("Remote " + id)
    .first()
    .waitFor();
  assert.equal(
    (await (await b.device.request.get(path)).json()).name,
    "Remote " + id,
  );
  console.log(engine, "two-device journey passed");
} finally {
  try {
    await cleanup?.();
  } finally {
    await browser.close();
  }
}
