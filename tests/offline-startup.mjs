import { createRequire } from "node:module";
const engine = process.argv[2];
const b = await createRequire(import.meta.url)("playwright")[engine].launch({
  executablePath: process.env.BROWSER_PATH,
});
try {
  const c = await b.newContext({
    baseURL: "http://localhost:8011",
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  await c.request.get("/api/auth/demo", { maxRedirects: 0 });
  let p = await c.newPage();
  await p.goto("/");
  await p.waitForSelector(".dashboard-home");
  await p.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await p.waitForTimeout(1000);
  await c.setOffline(true);
  let times = [];
  for (let i = 0; i < 7; i++) {
    await p.close();
    p = await c.newPage();
    await p.addInitScript(() =>
      new MutationObserver((_, obs) => {
        if (
          document.querySelector(".dashboard-home") &&
          !document.querySelector("#launch")
        ) {
          window.result = performance.now();
          obs.disconnect();
        }
      }).observe(document, { childList: true, subtree: true }),
    );
    await p.goto("/?launch=1");
    await p.waitForFunction(() => window.result);
    times.push(Math.round(await p.evaluate(() => window.result)));
  }
  console.log(
    engine,
    "offline startup passed, median (ms)",
    times.slice().sort((x, y) => x - y)[3],
    times.sort((a, b) => a - b).join(","),
  );
} finally {
  await b.close();
}
