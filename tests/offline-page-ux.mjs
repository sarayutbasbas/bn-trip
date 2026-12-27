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
  await p.route("**/api/reader?page=ideas*", (route) =>
    route.fulfill({
      json: {
        initialIdeas: ["JP", "TH", "JP"].map((country_code, i) => ({
          id: "idea-" + i,
          name: "Idea " + i,
          kind: "planned",
          destination: "Test",
          country_code,
          members: [],
          target_month: i + 1,
          target_year: 2030,
        })),
      },
    }),
  );
  await p.route("**/workspace?tab=*", (route) =>
    route.fulfill({
      json: {
        role: "owner",
        masterCategories: [{id:"pack", name:"Packing"}],
        masterItems: [{id:"passport",category_id:"pack",title:"Passport"}],
        checklist: [
          { id: "a", title: "Pending" },
          { id: "b", title: "Completed", completed_at: "2026-12-01" },
        ],
        documents: [
          {
            id: "sample",
            title: "Ticket",
            original_filename: "ticket.pdf",
            file_size: 120,
            updated_at: "2026-12-01T10:00:00.000Z",
            mime_type: "application/pdf",
            created_at: "2026-12-01",
          },
        ],
      },
    }),
  );
  await p.route("**/api/trips/*/accommodations", (route) =>
    route.fulfill({
      json: [
        {
          id: "stay",
          name: "Hotel",
          location: "Kyoto",
          night_descriptions: { 1: "โทร: +81 123 456 789" },
          check_in_day: 1,
          check_out_day: 2,
          nights: 1,
          currency: "THB",
          foreign_amount: 1500,
        },
      ],
    }),
  );
  await p.route("**/api/trips/*/flights", (route) =>
    route.fulfill({
      json: {
        segments: [
          {
            id: "flight",
            journey_type: "outbound",
            airline_code: "TG",
            flight_number: "101",
            airline_name: "Thai",
            departure_airport_code: "BKK",
            arrival_airport_code: "KIX",
            departure_gate: "B4",
            departure_terminal: "1",
            scheduled_departure_at: new Date(
              Date.now() + 7200000,
            ).toISOString(),
            scheduled_arrival_at: new Date(Date.now() + 28800000).toISOString(),
            status: "scheduled",
            passengers: [],
          },
        ],
      },
    }),
  );
  await p.goto("/trip-ideas");
  await p.getByLabel("ตั้งค่าตัวกรอง").first().click();
  const place = p.locator(".place-filter select");
  await place.selectOption("JP");
  await p.locator(".trip-type-options .status-domestic").tap();
  assert.equal(await place.inputValue(),"");
  assert.equal(await place.locator("option").count(),78);
  assert.equal(await p.locator(".trip-member-filter").count(),0);
  await p.locator(".trip-type-options .status-all").tap();
  await place.selectOption("JP");
  await p.locator(".trip-directory-filter-sheet button[type=submit]").click();
  await p.waitForFunction(()=>document.querySelectorAll(".trip-idea-card").length===2);
  await p.goto("/trip-ideas");
  const group = p.getByRole("group", { name: "จัดกลุ่ม", exact: true });
  await group.getByText("ประเทศ", { exact: true }).click();
  await p.locator(".trip-ideas-group").first().waitFor();
  assert.equal(await p.locator(".trip-ideas-group").count(), 2);
  await group.getByText("ช่วงเวลา").click();
  assert.equal(await p.locator(".trip-ideas-group").count(), 3);
  assert.deepEqual(await p.locator(".trip-ideas-group .trip-directory-divider h2").allTextContents(),
    ["มกราคม 2573", "กุมภาพันธ์ 2573", "มีนาคม 2573"]);
  await p.goto("/trips");
  const tripGroup = p.locator(".trip-grouping:visible");
  for (const name of ["ประเทศ","ช่วงเวลา","ประเภท"]) {
    const mode = tripGroup.getByText(name,{exact:true});
    await mode.tap();
    if(name!=="ประเภท") await p.locator(".trip-directory-divider").first().waitFor();
  }
  await p.locator(".compact-trip-link").first().click();
  await p.waitForURL(/\/trips\/[a-f0-9-]+/);
  await p.waitForSelector(".trip-menu-more");
  const path = new URL(p.url()).pathname;
  await p.locator(".event-image").first().waitFor();
  assert.ok(await p.locator(".event-image").evaluateAll(els=>els.every(el=>el.offsetHeight>=108 && el.offsetHeight===el.parentElement.offsetHeight)));
  await p.route("**/api/trips/*/expense-guests", route => route.fulfill({
    json: [{id:"guest-1",name:"Test guest",participant_type:"member"}],
  }));
  await p.goto(path + "/expenses");
  const header = p.locator(".expense-day-head").first();
  await header.waitFor();
  const shopping = p.locator(".personal-shopping-summary");
  await shopping.waitFor();
  assert.equal(await shopping.evaluate(el=>el.open),false);
  await shopping.locator("summary").tap();
  await shopping.locator(".personal-shopping-stats").waitFor();
  await shopping.locator("summary").tap();
  assert.equal(await shopping.evaluate(el=>el.open),false);
  assert.ok(await p.locator(".expense-overview-stats article").evaluateAll(els=>els.length===3 && els.every(el=>getComputedStyle(el,"::after").backgroundImage==="none")));
  const summary = p.locator(".expense-member-disclosure > summary");
  await summary.waitFor();
  assert.ok(await summary.evaluate(el => getComputedStyle(el).backgroundImage.includes("url(")));
  assert.equal(await p.getByText(/เพิ่มด่วน/).count(),0);
  const expanded = () => header.locator(".expense-day-toggle").getAttribute("aria-expanded");
  const before = await expanded();
  assert.match(await header.locator(".expense-day-actions").textContent(), /^฿[\d,.]+\s*$/);
  assert.equal(await p.locator(".trip-section-nav button").evaluateAll(buttons=>buttons.some(el=>getComputedStyle(el,"::before").backgroundImage!=="none")),false);
  await header.locator(".day-split-total").tap();
  assert.notEqual(await expanded(),before);
  assert.equal(await header.locator(".expense-day-actions button").count(),1);
  await p.goto(path + "?workspace=checklist");
  await p.locator('progress.ux-meter[value="1"][max="2"]').waitFor();
  assert.equal(await p.locator(".packing-progress b").textContent(), "50%");
  assert.notEqual(await p.locator(".packing-progress").evaluate(el => getComputedStyle(el).backgroundImage), "none");
  assert.equal(await p.getByText("ยังไม่เสร็จ 1").count(), 0);
  await p.getByRole("button",{name:"เลือกจาก Master Checklist"}).click();
  await p.locator(".master-picker-toggle").click();
  const row = p.locator(".master-picker label").filter({hasText:"Passport"});
  assert.equal(await row.evaluate(el=>getComputedStyle(el).display),"flex");
  await row.click();
  assert.ok(await row.locator("input").isChecked());
  // A valid one-page PDF with a solid red page, served from the authenticated file route.
  let source="%PDF-1.4\n";
  const stream="1 0 0 rg 0 0 200 200 re f\n";
  const objects=["<< /Type /Catalog /Pages 2 0 R >>","<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << >> /Contents 4 0 R >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}endstream`];
  const offsets=objects.map((obj,i)=>{
    const at=source.length;
    source+=(i+1)+" 0 obj\n"+obj+"\nendobj\n";
    return String(at).padStart(10,"0")+" 00000 n \n";
  });
  const xref=source.length;
  source+="xref\n0 5\n0000000000 65535 f \n"+offsets.join("")+"trailer\n<< /Root 1 0 R /Size 5 >>\nstartxref\n"+xref+"\n%%EOF";
  await p.route("**/documents/sample/file",route=>route.fulfill({contentType:"application/pdf",body:source}));
  await p.goto(path + "?workspace=documents");
  const storage = p.locator(".document-quota");
  await storage.waitFor();
  assert.equal(await storage.locator("strong").innerText(), "120 B");
  const background = () => storage.locator(".document-storage-hero").evaluate(el => getComputedStyle(el).backgroundImage);
  const previousTheme = await p.evaluate(() => document.documentElement.getAttribute("data-art"));
  await p.evaluate(() => document.documentElement.dataset.art = "japan");
  const japan = await background();
  await p.evaluate(() => document.documentElement.dataset.art = "beach");
  assert.notEqual(await background(), japan);
  await p.evaluate(theme => {
    if (theme === null) document.documentElement.removeAttribute("data-art");
    else document.documentElement.dataset.art = theme;
  }, previousTheme);
  const thumbnail=p.locator(".pdf-preview canvas");
  await thumbnail.scrollIntoViewIfNeeded();
  await thumbnail.waitFor({state:"visible"});
  assert.deepEqual(await thumbnail.evaluate(c=>Array.from(c.getContext("2d").getImageData(20,20,1,1).data)),[255,0,0,255]);
  await p.locator(".ux-document").filter({ hasText: "ยังไม่ได้เก็บ" }).waitFor();
  const docButtons = p.locator(".document-list article > button:not(.document-thumbnail)");
  assert.deepEqual(await docButtons.evaluateAll(nodes=>nodes.map(b=>[b.offsetWidth,b.offsetHeight])), [[44,44],[44,44]]);
  await p.evaluate(async (path) => {
    const cache = await caches.open("bn-trip-private-documents-v1");
    await cache.put(
      "/api" + path + "/documents/sample/file",
      new Response("fixture"),
    );
    window.dispatchEvent(new Event("focus"));
  }, path);
  await p.locator(".ux-document").filter({ hasText: "รุ่นเก่า" }).waitFor();
  await p.route("**/documents/sample/file?offline-refresh=1", (route) =>
    route.fulfill({ contentType: "application/pdf", body: "new".repeat(40) }),
  );
  await p.locator('[title="ดาวน์โหลดไฟล์ล่าสุด"]').click();
  await p.locator(".ux-document").filter({ hasText: "พร้อมออฟไลน์" }).waitFor();
  await p.goto(path + "?view=stays");
  await p.locator(".accommodation-card").first().waitFor();
  assert.equal(await p.locator(".ux-stay").count(),0);
  await p.goto(path + "?view=flights");
  await p.locator(".ux-boarding").waitFor();
  const terminal = p.locator(".flight-terminal-grid > span");
  assert.deepEqual(await terminal.evaluateAll(cols => cols.map(el => getComputedStyle(el).fontSize)), ["12px","12px"]);
  const airportSize = await p.locator(".flight-airport-block strong").first().evaluate(el=>parseFloat(getComputedStyle(el).fontSize));
  assert.ok(airportSize >= 20 && airportSize <= 25);
  assert.match(await p.locator(".flight-terminal-grid").innerText(), /B4/);
  await p.goto("/settings");
  await p.locator(".ux-heading").first().waitFor();
  assert.equal(await p.locator(".ux-heading").count(), 4);
  assert.deepEqual(errors, []);
  console.log(engine, "page UX passed");
} finally {
  await browser.close();
}
