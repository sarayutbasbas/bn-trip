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
  const place = {
    dayNumber: 1,
    timeSlot: "morning",
    startTime: "09:00",
    placeName: "Morning walk",
    costItems: [],
  };
  await context.setOffline(true);
  const { id } = await write("/api/trips", "POST", trip);
  console.log("created", id);
  const path = "/api/trips/" + id;
  await write(path, "PATCH", { ...trip, name: trip.name + " edited" });
  await page.goto("/trips/" + id);
  await page
    .getByText(trip.name + " edited")
    .first()
    .waitFor();
  const row = await write(path + "/itineraries", "POST", place);
  const item = "/api/itineraries/" + row.id;
  const cost = { key: "Tea", value: 150 };
  await write(item, "PATCH", { ...place, costItems: [cost] });
  const checklist = await write(path + "/checklist", "POST", {
    title: "Passport " + id,
    categoryName: "Documents",
  });
  const checkPath = path + "/checklist/" + checklist.id;
  await write(checkPath, "PATCH", { completed: true });
  // Fail after the server commits, before the client receives its first acknowledgement.
  await page.exposeFunction("loseConnection", () => context.setOffline(true));
  await page.addInitScript(() => {
    const send = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const result = await send(input, init);
      if (
        !sessionStorage.getItem("lostAck") &&
        result.ok &&
        new URL(result.url).pathname === "/api/sync"
      ) {
        sessionStorage.setItem("lostAck", "1");
        window.lostAck = true;
        await window.loseConnection();
        throw new TypeError("Simulated lost reply");
      }
      return result;
    };
  });
  await page.reload();
  await page.getByText("Morning walk").first().waitFor();
  const rows = async () =>
    page.evaluate(
      async (path) => (await fetch(path + "/itineraries")).json(),
      path,
    );
  assert.equal((await rows())[0].cost_items[0].value, 150);
  const workspace = path + "/workspace?tab=checklist";
  assert.ok(
    (await page.evaluate(async (path) => (await fetch(path)).json(), workspace))
      .checklist[0].completed_at,
  );
  await context.setOffline(false);
  await page.waitForFunction(() => window.lostAck && !navigator.onLine);
  await context.setOffline(false);
  await page
    .getByRole("button", { name: "ซิงก์แล้ว", exact: true })
    .locator("svg")
    .waitFor();
  assert.ok(await page.evaluate(() => window.lostAck));
  const savedCheck = await (await context.request.get(workspace)).json();
  assert.ok(savedCheck.checklist[0].completed_at);
  assert.equal(savedCheck.checklist.length, 1);
  const read = async () =>
    (await context.request.get(path + "/itineraries")).json();
  assert.equal((await read()).length, 1);
  assert.equal((await read())[0].cost_items[0].value, 150);
  assert.equal(
    (await (await context.request.get(path)).json()).name,
    trip.name + " edited",
  );
  await context.setOffline(true);
  await write(item, "PATCH", {
    ...place,
    costItems: [{ ...cost, value: 175 }],
  });
  await write(item, "PATCH", place);
  await write(item, "DELETE");
  await write(checkPath, "DELETE");
  assert.equal((await rows()).length, 0);
  await context.setOffline(false);
  await page.waitForFunction(
    () => document.querySelector(".sync-notice")?.textContent === "ซิงก์แล้ว",
  );
  assert.equal((await read()).length, 0);
  await context.setOffline(true);
  await write(path, "PATCH", { ...trip, name: trip.name + " local" });
  const changedBudget = await context.request.patch(path, {
    data: { ...trip, name: trip.name + " edited", budgetThb: 11500 },
  });
  assert.ok(changedBudget.ok());
  await context.setOffline(false);
  await page
    .getByRole("button", { name: "ซิงก์แล้ว", exact: true })
    .locator("svg")
    .waitFor();
  await context.setOffline(true);
  const combined = await (await context.request.get(path)).json();
  assert.equal(combined.name, trip.name + " local");
  assert.equal(Number(combined.budget_thb), 11500);
  // Resolve a name conflict locally. The following queued form must preserve
  // a remote budget update even though both local drafts used the old budget.
  const first = {
    ...trip,
    name: trip.name + " chosen",
    budgetThb: 11500,
    note: "",
  };
  await write(path, "PATCH", first);
  await write(path, "PATCH", { ...first, note: "Second draft" });
  assert.ok(
    (
      await context.request.patch(path, {
        data: { ...first, name: trip.name + " concurrent", budgetThb: 12700 },
      })
    ).ok(),
  );
  await context.setOffline(false);
  await page.getByText(/ข้อมูลเปลี่ยนบนเซิร์ฟเวอร์แล้ว/).waitFor();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByText("ใช้ข้อมูลในเครื่อง", { exact: true }).click();
  await page
    .getByRole("button", { name: "ซิงก์แล้ว", exact: true })
    .locator("svg")
    .waitFor();
  const preserved = await (await context.request.get(path)).json();
  assert.equal(preserved.name, first.name);
  assert.equal(Number(preserved.budget_thb), 12700);
  assert.equal(preserved.note, "Second draft");
  await context.setOffline(true);
  // A second device changes the same record before this device reconnects.
  await write(path, "PATCH", { ...trip, name: trip.name + " conflict" });
  const unrelated = await write(path + "/itineraries", "POST", {
    ...place,
    placeName: "Kept across conflict",
  });
  const remoteName = trip.name + " remote";
  const remote = await context.request.patch(path, {
    data: { ...trip, name: remoteName },
  });
  assert.ok(remote.ok());
  await context.setOffline(false);
  await page.getByText(/ข้อมูลเปลี่ยนบนเซิร์ฟเวอร์แล้ว/).waitFor();
  assert.equal(
    (await (await context.request.get(path)).json()).name,
    remoteName,
  );
  page.once("dialog", (d) => d.accept());
  await page.getByText("ใช้ข้อมูลจากเซิร์ฟเวอร์", { exact: true }).click();
  await page.getByText(remoteName).first().waitFor();
  await page.waitForFunction(
    () =>
      !document.querySelector(".sync-notice") ||
      document.querySelector(".sync-notice").textContent === "ซิงก์แล้ว",
  );
  assert.ok((await read()).some((item) => item.id === unrelated.id));
  await context.setOffline(true);
  await write(path, "DELETE");
  await context.setOffline(false);
  await page.waitForFunction(
    () => document.querySelector(".sync-notice")?.textContent === "ซิงก์แล้ว",
  );
  assert.equal((await context.request.get(path)).status(), 404);
  console.log(engine, "offline sync passed");
} finally {
  await browser.close();
}
