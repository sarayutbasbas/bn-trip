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
    serviceWorkers: "block",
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
  const response = await context.request.post("/api/trips", { data: trip });
  assert.ok(response.ok(), await response.text());
  const { id } = await response.json();
  const path = "/api/trips/" + id;
  try {
    const methods = [];
    let simulateFailure = true;
    let pathname, bytes, fixture;
    await page.route("**" + path + "/insurance", async (route) => {
      const r = await route.fetch();
      await route.fulfill({
        response: r,
        json: { ...(await r.json()), documentUploadMode: "client" },
      });
    });
    await page.route("**" + path + "/documents/client-upload", (route) => {
      pathname = route.request().postDataJSON().pathname;
      return route.fulfill({ json: { presignedUrl: "/mock-blob" } });
    });
    await page.route("**/mock-blob", (route) => {
      if (simulateFailure) {
        simulateFailure = false;
        return route.fulfill({
          status: 500,
          json: { error: { message: "Test upload failure" } },
        });
      }
      // WebKit does not expose File PUT bytes through Playwright.
      bytes =
        route.request().postDataBuffer() ??
        (engine === "webkit" ? fixture : null);
      return route.fulfill({
        json: { pathname, url: "https://example.invalid/" + pathname },
      });
    });
    // Bridge finalized Blob metadata to Docker's local disk backend.
    await page.route(
      new RegExp(path + "/documents(?:/[a-f0-9-]+)?$"),
      async (route) => {
        const req = route.request();
        if (!["POST", "PATCH"].includes(req.method())) return route.continue();
        const body = req.postDataJSON();
        assert.equal(body.pathname, pathname);
        assert.equal(body.size, bytes.length);
        methods.push(req.method());
        const r = await context.request.fetch(req.url(), {
          method: req.method(),
          multipart: {
            title: body.title,
            file: {
              name: body.originalFilename,
              mimeType: body.mimeType,
              buffer: bytes,
            },
          },
        });
        await route.fulfill({ response: r });
      },
    );
    for (const name of ["policy.pdf", "replacement.pdf"]) {
      await page.goto("/trips/" + id + "?view=insurance");
      await page
        .locator(
          methods.length
            ? ".insurance-person-card"
            : '[aria-label="เพิ่มประกัน"]',
        )
        .first()
        .click();
      const sheet = page.locator(".insurance-sheet");
      await sheet.getByPlaceholder("ชื่อ-นามสกุลตามกรมธรรม์").fill("Test User");
      await sheet.getByPlaceholder("เช่น AIG ประกันภัย").fill("Test insurance");
      await sheet.getByPlaceholder("เลขอ้างอิงกรมธรรม์").fill("TEST-123");
      fixture = Buffer.from("%PDF-1.4\n%" + name + "\n%%EOF");
      await sheet
        .locator('input[type="file"]')
        .setInputFiles({ name, mimeType: "application/pdf", buffer: fixture });
      await sheet.locator('[type="submit"]').click();
      if (name === "policy.pdf") {
        await sheet.getByText("Test upload failure").first().waitFor();
        const before = await (
          await context.request.get(path + "/insurance")
        ).json();
        assert.ok(!before.insurance?.policies?.length);
        await page.getByRole("button", { name: "ตกลง", exact: true }).click();
        await sheet.locator('[type="submit"]').click();
      }
      await sheet.waitFor({ state: "hidden" });
      for (let i = 0; i < 40; i++) {
        const data = await (
          await context.request.get(path + "/insurance")
        ).json();
        if (data.insurance?.policies[0]?.original_filename === name) break;
        if (i === 39) throw Error("Missing " + name);
        await page.waitForTimeout(250);
      }
    }
    assert.deepEqual(methods, ["POST", "PATCH"]);
    console.log("insurance passed");
  } catch (e) {
    console.log((await page.locator("body").innerText()).slice(-450));
    throw e;
  } finally {
    await context.request.delete(path);
  }
} finally {
  await browser.close();
}
