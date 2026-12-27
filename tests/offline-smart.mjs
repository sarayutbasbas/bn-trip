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
  page.setDefaultTimeout(15000);
  const login = await context.request.get("/api/auth/demo", {
    maxRedirects: 0,
  });
  assert.equal(login.status(), 307);
  await page.goto("/settings");
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  page.on("pageerror", (err) => console.log(err));
  page.on("dialog", (d) => d.accept());
  const open = () =>
    page
      .locator("button.smart-action")
      .filter({ hasText: "จัดการทริปออฟไลน์" })
      .click();
  // Opening a sheet intentionally hides global notifications.
  await page.locator(".ready-notice").waitFor();
  await open();
  const row = (name) =>
    page.locator("[data-smart-trip]").filter({ hasText: name });
  const kyoto = row("Kyoto"),
    other = row("Fukuoka");
  await kyoto.waitFor();
  const auto = page.locator(".smart-panel>label input").first();
  assert.ok(await auto.isChecked());
  const request = page.getByText("ขอเก็บข้อมูลถาวรในเครื่อง", { exact: true });
  if (await request.isVisible()) {
    await request.click();
    await page
      .getByText(/อนุญาตให้เก็บข้อมูลถาวรแล้ว|ยังไม่ได้รับอนุญาต|เบราว์เซอร์นี้ไม่รองรับ/)
      .waitFor();
  }
  try {
    await kyoto.getByText(/พร้อมอ่าน/).waitFor();
    assert.match(
      await kyoto.locator(".offline-breakdown").innerText(),
      /ข้อมูล 8\/8/,
    );
    assert.match(await other.innerText(), /ยังไม่เก็บ/);
    await other.locator("input").check();
    await page.locator(".smart-panel .primary-btn").click();
    await other.getByText(/พร้อมอ่าน/).waitFor();
    const chosen = await other.getAttribute("data-smart-trip");
    const cleared = await kyoto.getAttribute("data-smart-trip");
    // Seed one shared image, one unique image and two private files in this isolated browser.
    const files = await page.evaluate(
      async ([a, b]) => {
        const shared = "/api/uploads/abab.webp",
          unique = "/api/uploads/cdcd.webp";
        const files = [
          shared,
          unique,
          ...[a, b].map((id) => "/api/trips/" + id + "/documents/example/file"),
        ];
        const cache = await caches.open("bn-trip-private-documents-v1");
        for (const path of files)
          await cache.put(path, new Response("content"));
        await new Promise((resolve, reject) => {
          const db = indexedDB.open("routerao-reader");
          db.onsuccess = () => {
            const tx = db.result.transaction("reads", "readwrite");
            const req = tx.objectStore("reads").openCursor();
            req.onsuccess = () => {
              const row = req.result;
              if (!row) return;
              for (const id of [a, b])
                if (row.key.endsWith("/api/reader?id=" + id + "&page=trip")) {
                  const data = JSON.parse(row.value.body);
                  data.initialTrip.cover_image_urls =
                    id === a ? [shared, unique] : [shared];
                  row.update({ ...row.value, body: JSON.stringify(data) });
                }
              row.continue();
            };
            tx.oncomplete = () => {
              db.result.close();
              resolve();
            };
            tx.onabort = () => reject(tx.error);
          };
        });
        return files;
      },
      [cleared, chosen],
    );
    // Drop a single image from the browser cache. The trip data must stay ready.
    await page.evaluate(async (key) => {
      const cache = await caches.open("bn-trip-private-documents-v1");
      await cache.delete(key);
    }, files[1]);
    await page.reload();
    await open();
    await kyoto.getByText(/พร้อมอ่าน/).waitFor();
    assert.match(
      await kyoto.locator(".offline-breakdown").innerText(),
      /รูป 1\/2/,
    );
    await page.getByText(/ก่อนเดินทาง · ยังเก็บไม่ครบ/).waitFor();
    await page.evaluate(async (key) => {
      const cache = await caches.open("bn-trip-private-documents-v1");
      await cache.put(key, new Response("content"));
    }, files[1]);
    await context.setOffline(true);
    await kyoto.getByText("ล้าง").click();
    await kyoto.getByText(/ปิดอัตโนมัติ/).waitFor();
    assert.deepEqual(
      await page.evaluate(async (paths) => {
        const cache = await caches.open("bn-trip-private-documents-v1");
        return Promise.all(
          paths.map(async (path) => !!(await cache.match(path))),
        );
      }, files),
      [true, false, false, true],
    );
    await page.reload();
    await open();
    await other.getByText(/พร้อมอ่าน/).waitFor();
    await kyoto.getByText(/ปิดอัตโนมัติ/).waitFor();
    assert.deepEqual(
      await page.evaluate(
        async (ids) =>
          Promise.all(
            ids.map((id) =>
              fetch("/api/reader?page=trip&id=" + id)
                .then((r) => r.ok)
                .catch(() => false),
            ),
          ),
        [chosen, cleared],
      ),
      [true, false],
    );
    console.log("Smart sync passed", engine);
  } catch (e) {
    console.log((await page.locator("body").innerText()).slice(-750));
    throw e;
  }
} finally {
  await browser.close();
}
