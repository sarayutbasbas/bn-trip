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
    serviceWorkers: "block",
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await context.addInitScript(() =>
    Object.defineProperty(navigator, "standalone", { value: true }),
  );
  const p = await context.newPage();
  await context.request.get("/api/auth/demo", { maxRedirects: 0 });
  p.setDefaultTimeout(7000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route("**/api/reader?page=system*", (route) =>
    route.fulfill({ json: {} }),
  );
  const rows = ["Nina", "ภูผา"].map((displayName, i) => ({
    id: String(i),
    displayName,
    email: "long-email-for-test-only" + i + "@example.org",
    tripCount: 21,
    ideaCount: 4,
    dataBytes: 530000,
    fileBytes: 3500000,
    fileCount: 50,
    missingFileCount: i,
  }));
  let calls = 0;
  await p.route("**/api/admin/accounts-usage", (route) =>
    route.fulfill({
      json: {
        updatedAt: new Date().toISOString(),
        inventory: {
          available: true,
          complete: ++calls === 1,
          backend: "blob",
        },
        totals: {
          accounts: 2,
          trips: 42,
          ideas: 8,
          fileBytes: 7000000,
          fileCount: 100,
          unmatchedCount: 0,
          unmatchedBytes: 0,
          sharedFileCount: 0,
        },
        accounts: rows,
      },
    }),
  );
  await p.route("**/api/admin/storage-usage", (route) =>
    route.fulfill({
      json: {
        updatedAt: new Date().toISOString(),
        metrics: ["Vercel Static Assets", "Neon Postgres", "Vercel Blob"].map(
          (label, i) => ({
            id: ["vercel", "neon", "blob"][i],
            label,
            status: ["estimated", "ok", "unavailable"][i],
            percent: [36, 97, null][i],
            detail: "รายละเอียดบริการ",
            usedBytes: [36000000, 97000000, null][i],
            limitBytes: 100000000,
          }),
        ),
      },
    }),
  );
  await p.goto("/settings/system");
  await p.locator(".system-account").first().waitFor();
  assert.equal(await p.locator(".provider-track").count(), 2);
  for (const width of [390, 320, 1024]) {
    await p.setViewportSize({ width, height: 844 });
    await p.evaluate(
      (dark) => document.documentElement.classList.toggle("dark", dark),
      width === 320,
    );
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    if (process.env.SCREENSHOTS)
      await p.screenshot({ path: "/tmp/admin26-" + width + ".png" });
  }
  await p.locator(".system-services summary").first().click();
  await p.locator(".system-services details[open] p").waitFor();
  await p.getByRole("searchbox").fill("Nina");
  assert.equal(await p.locator(".system-account").count(), 1);
  await p.locator(".system-refresh").click();
  await p.locator(".system-warning").waitFor();
  assert.equal(await p.getByRole("searchbox").inputValue(), "Nina");
  assert.deepEqual(errors, []);
  console.log(engine, "system overview passed");
} finally {
  await browser.close();
}
