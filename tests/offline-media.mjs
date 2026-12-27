// Run against the isolated Docker dev stack with Playwright installed.
import { readFile } from "node:fs/promises";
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
  let page = await context.newPage();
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
  const media = async (path, method, title, pdf) =>
    page.evaluate(
      async ({ path, method, title, pdf }) => {
        const form = new FormData();
        form.set("title", title);
        if (pdf) {
          // A long document should only allocate bitmaps around the viewport.
          const pages = Array.from({ length: 200 }, (_, i) => i + 3);
          const objects = [
            "<< /Type /Catalog /Pages 2 0 R >>",
            "<< /Type /Pages /Kids [" +
              pages.map((i) => i + " 0 R").join(" ") +
              "] /Count 200 >>",
            ...pages.map(
              () =>
                "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << >> >>",
            ),
          ];
          let source =
            "%PDF-1.4\n" + ("%" + "x".repeat(1022) + "\n").repeat(3072);
          const offsets = objects.map((obj, i) => {
            const offset = source.length;
            source += i + 1 + " 0 obj\n" + obj + "\nendobj\n";
            return String(offset).padStart(10, "0") + " 00000 n \n";
          });
          const xref = source.length;
          source +=
            "xref\n0 35\n0000000000 65535 f \n" +
            offsets.join("") +
            "trailer\n<< /Root 1 0 R /Size 35 >>\nstartxref\n" +
            xref +
            "\n%%EOF";
          form.set(
            "file",
            new File([source], "ticket.pdf", { type: "application/pdf" }),
          );
        } else {
          const canvas = document.createElement("canvas");
          canvas.width = 130;
          canvas.height = 90;
          const draw = canvas.getContext("2d");
          draw.fillStyle = "#ed7310";
          draw.fillRect(0, 0, 130, 90);
          const blob = await new Promise((resolve) => canvas.toBlob(resolve));
          form.set("file", blob, "test.png");
        }
        const r = await fetch(path, { method, body: form });
        const data = await r.json();
        if (!r.ok) throw Error(JSON.stringify(data));
        return data;
      },
      { path, method, title, pdf },
    );
  await context.setOffline(true);
  const { url } = await media("/api/uploads", "POST", "cover", false);
  const { id } = await write("/api/trips", "POST", {
    ...trip,
    coverImageUrl: url,
    coverImageUrls: [url],
  });
  console.log("trip", id);
  const path = "/api/trips/" + id;
  const docs = path + "/documents";
  const file = await media(docs, "POST", "Boarding pass", true);
  const doc = docs + "/" + file.id;
  let viewer = "/trips/" + id + "/documents/" + file.id;
  const off = async () => {
    await page.close();
    page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on("pageerror", (e) => console.log("error", e.message.slice(0, 160)));
    page.on("response", async (r) => {
      if (r.url().endsWith("/api/sync"))
        console.log(r.status(), await r.text().catch(() => ""));
    });

    page.on("requestfailed", (r) =>
      console.log("FAILED", r.url().slice(20), r.failure()?.errorText),
    );
    await page.goto(viewer);
    await page.waitForSelector(".offline-status,.sync-notice", {
      state: "attached",
    });
  };
  const online = async () => {
    await context.setOffline(false);
    await page.waitForFunction(
      () => document.querySelector(".sync-notice")?.textContent === "ซิงก์แล้ว",
    );
  };
  try {
    await off();
    const pages = page.locator(".attachment-pdf-page");
    await page.waitForSelector(
      ".attachment-pdf-page:first-child canvas[width]",
    );
    assert.equal(await pages.count(), 200);
    assert.ok((await pages.locator("canvas").count()) < 10);
    await pages.last().scrollIntoViewIfNeeded();
    await page.waitForSelector(".attachment-pdf-page:last-child canvas[width]");
    await page.waitForSelector(".attachment-pdf-page:first-child canvas", {
      state: "detached",
    });
    console.log("active PDF canvases", await pages.locator("canvas").count());
    await pages.first().scrollIntoViewIfNeeded();
    await page.waitForSelector(
      ".attachment-pdf-page:first-child canvas[width]",
    );
    await page.waitForSelector(".attachment-pdf-pages canvas");
    assert.equal(
      await page.evaluate(
        async (u) => (await (await fetch(u)).blob()).type,
        url,
      ),
      "image/png",
    );
    console.log("Cold launch: image and PDF");
    await online();
    const server = await (await context.request.get(path)).json();
    assert.ok(
      server.cover_image_url.startsWith("/api/uploads/") &&
        !server.cover_image_url.includes("offline-"),
    );
    assert.ok((await context.request.get(server.cover_image_url)).ok());
    assert.ok((await context.request.get(doc + "/file")).ok());
    let downloads = 0;
    page.on("request", (request) => {
      if (request.url().includes(doc + "/file?offline-refresh")) downloads++;
    });
    await page.goto("/settings");
    await page.locator(".offline-media-option input").check();
    const saveAll = async () => {
      const stamp = () =>
        Object.entries(localStorage).find(([key]) =>
          key.startsWith("bn-trip-offline-prepared-"),
        )?.[1];
      const before = await page.evaluate(stamp);
      await page.getByText("เก็บทุกทริป", { exact: true }).click();
      await page.waitForFunction(
        (old) =>
          Object.entries(localStorage).some(
            ([key, value]) =>
              key.startsWith("bn-trip-offline-prepared-") && value !== old,
          ),
        before,
      );
      await page.getByText(/พร้อมอ่านออฟไลน์/).waitFor();
    };
    await saveAll();
    assert.equal(
      downloads,
      0,
      "a freshly synced attachment should already be cached",
    );
    // Change only the metadata on the other client. The URL stays identical.
    const rename = await context.request.patch(doc, {
      data: { title: "Revised ticket" },
    });
    assert.ok(rename.ok());
    await saveAll();
    assert.equal(
      downloads,
      1,
      "stale cached revision should be refreshed once",
    );
    await saveAll();
    assert.equal(downloads, 1, "unchanged document was downloaded again");
    await context.setOffline(true);
    await off();
    await page.waitForSelector(".attachment-pdf-pages canvas");
    assert.equal(
      await page.evaluate(
        async (u) => (await (await fetch(u)).blob()).type,
        server.cover_image_url,
      ),
      "image/webp",
    );
    await media(doc, "PATCH", "Local file", false);
    await off();
    await page.waitForFunction(
      () =>
        document.querySelector("img[alt='Local file']")?.naturalWidth === 130,
    );
    await page.mouse.move(180, 300);
    await page.mouse.down();
    await page.mouse.move(180, 460, { steps: 8 });
    await page.mouse.up();
    await page
      .locator(".attachment-preview-overlay")
      .waitFor({ state: "detached" });
    await page.waitForURL(
      (u) =>
        u.pathname === "/trips/" + id &&
        u.searchParams.get("workspace") === "documents",
    );
    const remote = await context.request.patch(doc, {
      data: { title: "Other device" },
    });
    assert.ok(remote.ok());
    await context.setOffline(false);
    await page.getByText(/ข้อมูลเปลี่ยนบนเซิร์ฟเวอร์แล้ว/).waitFor();
    assert.match(
      await page.locator(".sync-compare").innerText(),
      /Other device/,
    );
    page.once("dialog", (d) => d.accept());
    await page.getByText("ใช้ข้อมูลในเครื่อง", { exact: true }).click();
    await page
      .getByRole("button", { name: "ซิงก์แล้ว", exact: true })
      .locator("svg")
      .waitFor();
    const remoteFile = await context.request.get(doc + "/file");
    assert.equal(remoteFile.headers()["content-type"], "image/png");
    await context.setOffline(true);
    await write(doc, "DELETE");
    await online();
    assert.equal((await context.request.get(doc + "/file")).status(), 404);
    const fixture = await readFile(
      new URL("./fixtures/password.pdf", import.meta.url),
    );
    await context.setOffline(true);
    const locked = await page.evaluate(
      async ({ docs, bytes }) => {
        const form = new FormData();
        form.set("title", "Locked policy");
        form.set(
          "file",
          new Blob([new Uint8Array(bytes)], { type: "application/pdf" }),
          "policy.pdf",
        );
        const response = await fetch(docs, { method: "POST", body: form });
        if (!response.ok) throw Error(await response.text());
        return response.json();
      },
      { docs, bytes: [...fixture] },
    );
    viewer = "/trips/" + id + "/documents/" + locked.id;
    await off();
    const field = () => page.locator('.pdf-unlock input[type="password"]');
    await field().fill("wrong");
    await page.getByRole("button", { name: "เปิด PDF" }).click();
    await page.getByText("รหัสผ่านไม่ถูกต้อง กรุณาลองอีกครั้ง").waitFor();
    assert.equal(await field().inputValue(), "");
    await field().fill("trip-test");
    await field().press("Enter");
    await page.waitForSelector(".attachment-pdf-page canvas[width]");
    await off();
    await field().waitFor();
    assert.equal(await field().inputValue(), "");
    await online();
    await page.reload();
    await field().fill("trip-test");
    await page.getByRole("button", { name: "เปิด PDF" }).click();
    await page.waitForSelector(".attachment-pdf-page canvas[width]");
    console.log(engine, "media, password and conflict passed");
  } finally {
    console.log((await page.locator("body").innerText()).slice(-160));
    await context.setOffline(false);
    await context.request.delete(path);
  }
} finally {
  await browser.close();
}
