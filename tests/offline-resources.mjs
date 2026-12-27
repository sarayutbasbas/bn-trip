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
  const get = (path) =>
    page.evaluate(async (path) => {
      const r = await fetch(path);
      if (!r.ok) throw Error(path);
      return r.json();
    }, path);
  const user = (await get("/api/me")).id;
  for (const path of ["/api/checklist-master", "/api/cards", "/api/trip-ideas"])
    await get(path);
  const reconnect = async () => {
    await context.setOffline(false);
    await page.waitForFunction(
      () => document.querySelector(".sync-notice")?.textContent === "ซิงก์แล้ว",
      null,
      { timeout: 24000 },
    );
  };
  await context.setOffline(true);
  const { id } = await write("/api/trips", "POST", trip);
  console.log("created", id);
  const prefix = "/api/trips/" + id;
  const travel = {
    journeyType: "outbound",
    segmentOrder: 0,
    flightIdent: "TG672",
    scheduledDepartureAt: "2027-01-04T01:00:00.000Z",
    scheduledArrivalAt: "2027-01-04T06:00:00.000Z",
    enteredDepartureLocal: "2027-01-04T08:00",
    enteredArrivalLocal: "2027-01-04T15:00",
    ticketCurrency: "THB",
    ticketRateDate: "2027-01-04",
    ticketExchangeRate: 1,
    passengers: [{ userId: user }],
    manualAirlineName: "Thai Airways",
    manualDepartureAirportCode: "BKK",
    manualDepartureAirportName: "Suvarnabhumi",
    manualArrivalAirportCode: "KIX",
    manualArrivalAirportName: "Kansai",
  };
  const f = await write(prefix + "/flights", "POST", travel);
  const stay = {
    name: "Stay " + id,
    checkInDay: 1,
    checkOutDay: 2,
    checkInTime: "15:00",
    checkOutTime: "11:00",
    foreignAmount: 0,
    paymentDate: "2027-01-04",
    currency: "THB",
    exchangeRate: 1,
    rateDate: "2027-01-04",
    paymentMethod: "เงินสด",
    splitMemberIds: [user],
  };
  const a = await write(prefix + "/accommodations", "POST", stay);
  const policy = {
    insuredName: "Demo User",
    providerName: "Travel",
    policyNumber: "DEMO123",
  };
  const ins = await write(prefix + "/insurance", "PATCH", {
    userId: user,
    policies: [policy],
  });
  const card = {
    nickname: "Test " + id.slice(0, 8),
    brand: "visa",
    lastFour: "1234",
  };
  const c = await write("/api/cards", "POST", card);
  const category = await write("/api/checklist-master", "POST", {
    kind: "category",
    name: "Test " + id,
  });
  const item = await write("/api/checklist-master", "POST", {
    kind: "item",
    categoryId: category.id,
    title: "Sample",
  });
  const idea = {
    name: "Idea " + id,
    countryCode: "JP",
    locationIds: ["JP:kyoto"],
    kind: "someday",
    targetYear: null,
    targetMonth: null,
  };
  const i = await write("/api/trip-ideas", "POST", idea);
  console.log("personal", c.id, category.id, i.id);
  await page.reload();
  await page.waitForSelector(".app-bottom-navigation-item");
  assert.equal((await get(prefix + "/flights")).segments[0].id, f.id);
  assert.equal((await get(prefix + "/accommodations"))[0].id, a.id);
  assert.equal(
    (await get(prefix + "/insurance")).insurance.policies[0].id,
    ins.policies[0].id,
  );
  assert.ok((await get("/api/cards")).some((x) => x.id === c.id));
  assert.ok((await get("/api/trip-ideas")).some((x) => x.id === i.id));
  assert.ok(
    (await get("/api/checklist-master")).items.some((x) => x.id === item.id),
  );
  await write(prefix + "/flights/" + f.id, "PATCH", {
    ...travel,
    bookingReference: "CHECK",
  });
  await write(prefix + "/accommodations/" + a.id, "PATCH", {
    ...stay,
    name: "Updated",
    creditCardId: c.id,
    paymentMethod: card.nickname,
  });
  await write(prefix + "/insurance", "PATCH", {
    userId: user,
    policies: [{ ...policy, id: ins.policies[0].id, providerName: "Updated" }],
  });
  await write("/api/cards/" + c.id, "PATCH", { ...card, nickname: "Updated" });
  await write("/api/trip-ideas/" + i.id, "PATCH", { ...idea, name: "Updated" });
  await write("/api/checklist-master/items/" + item.id, "PATCH", {
    categoryId: category.id,
    title: "Updated",
  });
  const added = await write(prefix + "/checklist", "POST", {
    masterItemIds: [item.id],
  });
  assert.equal(added.items[0].title, "Updated");
  assert.ok(
    (await get(prefix + "/workspace?tab=checklist")).checklist.some(
      (x) => x.master_item_id === item.id,
    ),
  );
  await reconnect();
  assert.ok(
    (await get(prefix + "/workspace?tab=checklist")).checklist.some(
      (x) => x.id === added.items[0].id,
    ),
  );
  assert.equal((await get(prefix + "/accommodations"))[0].credit_card_id, c.id);
  assert.equal(
    (await get(prefix + "/flights")).segments[0].booking_reference,
    "CHECK",
  );
  assert.equal((await get(prefix + "/accommodations"))[0].name, "Updated");
  assert.equal(
    (await get(prefix + "/insurance")).insurance.policies[0].provider_name,
    "Updated",
  );
  assert.equal(
    (await get("/api/cards")).find((x) => x.id === c.id).nickname,
    "Updated",
  );
  assert.equal(
    (await get("/api/trip-ideas")).find((x) => x.id === i.id).name,
    "Updated",
  );
  assert.equal(
    (await get("/api/checklist-master")).items.find((x) => x.id === item.id)
      .title,
    "Updated",
  );
  const cardPath = "/api/cards/" + c.id;
  await context.setOffline(true);
  await write(cardPath, "PATCH", { ...card, nickname: "Local edit" });
  const external = await context.request.patch(cardPath, {
    data: { ...card, nickname: "Remote edit" },
  });
  assert.ok(external.ok());
  await context.setOffline(false);
  await page.getByText(/ข้อมูลเปลี่ยนบนเซิร์ฟเวอร์แล้ว/).waitFor();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByText("ใช้ข้อมูลในเครื่อง", { exact: true }).click();
  await page.getByRole("button", { name: "ซิงก์แล้ว", exact: true }).locator("svg").waitFor();
  const cards = await get("/api/cards");
  assert.equal(cards.find((row) => row.id === c.id).nickname, "Local edit");
  await context.setOffline(true);
  await write("/api/cards", "PATCH", {
    orderedIds: cards.map((row) => row.id),
  });
  for (const path of [
    prefix + "/checklist/" + added.items[0].id,
    prefix + "/flights/" + f.id,
    prefix + "/accommodations/" + a.id,
    prefix + "/insurance?userId=" + user,
    "/api/cards/" + c.id,
    "/api/trip-ideas/" + i.id,
    "/api/checklist-master/items/" + item.id,
    "/api/checklist-master/categories/" + category.id,
  ])
    await write(path, "DELETE");
  await reconnect();
  assert.equal((await get(prefix + "/flights")).segments.length, 0);
  assert.equal((await get(prefix + "/accommodations")).length, 0);
  assert.ok(!(await get(prefix + "/insurance")).insurance?.policies?.length);
  assert.ok(!(await get("/api/cards")).some((x) => x.id === c.id));
  assert.ok(!(await get("/api/trip-ideas")).some((x) => x.id === i.id));
  assert.ok(
    !(await get("/api/checklist-master")).categories.some(
      (x) => x.id === category.id,
    ),
  );
  await context.request.delete(prefix);
  console.log(engine, "resources passed");
} finally {
  await browser.close();
}
