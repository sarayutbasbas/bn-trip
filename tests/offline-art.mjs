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
  p.setDefaultTimeout(12000);
  await p.route("**/api/reader?page=dashboard*", async route => {
    const response = await route.fetch();
    const json = await response.json();
    (json.initialDashboard || json).countryHighlights = [
      {countryCode:"TH", country:"ไทย", trips:99, reviewCount:0, averageRating:0},
      {countryCode:"JP", country:"Japan", trips:3, reviewCount:2, averageRating:4.8},
    ];
    await route.fulfill({response, json});
  });
  await p.goto("/");
  await p.locator(".local-login button").click();
  await p.waitForSelector(".app-bottom-navigation-item");
  const checkCover = ([w,h]) => assert.ok(w > 0 && Math.abs(w * 9/16 - h) < 1, "Expected 16:9, got "+w+"x"+h);
  const hero = p.locator(".dashboard-featured-trip .trip-cover");
  await hero.waitFor();
  const flag = p.locator(".country-highlight-item").first();
  await flag.waitFor();
  assert.equal(await p.locator(".dashboard-memory-stats").count(),0);
  assert.equal(await p.locator(".country-highlight-item").count(),1);
  assert.equal(await flag.locator("strong").innerText(),"ญี่ปุ่น");
  assert.equal(await p.locator(".country-highlights .section-trip-count").innerText(),"1 ประเทศ");
  assert.equal(await flag.locator(".country-highlight-flag b").count(),0);
  assert.ok(await flag.locator("small").isVisible());
  assert.equal(await p.locator(".dashboard-featured-trip").first().evaluate(el => getComputedStyle(el,"::after").pointerEvents), "none");
  for (const width of [320,430,390]) {
    await p.setViewportSize({width,height:844});
    checkCover(await hero.evaluate(el=>[el.offsetWidth,el.offsetHeight]));
    for (const cover of await p.locator(".home-upcoming-grid .trip-cover").all())
      assert.ok(await cover.evaluate(el=>Math.abs(el.offsetHeight - el.offsetWidth / 2) < 1));
  }
  const country = await flag.locator("strong").innerText();
  await p.locator(".nav-trips:visible").first().tap();
  const search = p.getByPlaceholder("ค้นหาทริป เมือง หรือประเทศ");
  await search.fill("old search");
  await p.goBack();
  await flag.tap();
  await p.waitForFunction(value => document.querySelector('.trip-directory-search input')?.value === value, country);
  await p.goBack();
  await p.locator(".dashboard-quick-actions button").first().click();
  await p.locator(".trip-cover-picker input[type=file]").first().setInputFiles("public/travel-postcard-background.jpg");
  const frame=p.locator(".fixed-crop-frame canvas");
  await frame.waitFor();
  assert.deepEqual(await frame.evaluate(el=>[el.width,el.height]),[1600,900]);
  const size=el=>[el.offsetWidth,el.offsetHeight];
  const crop=await frame.evaluate(size);
  checkCover(crop);
  await p.locator(".trip-crop-guide-controls button").click();
  assert.deepEqual(await frame.evaluate(size),crop);
  const covers = p.locator(".trip-cover-picker-image");
  for (let n = 1; n <= 4; n++) {
    if (n > 1) await p.locator(".trip-cover-picker input[type=file]").first().setInputFiles("public/travel-postcard-background.jpg");
    await p.locator(".crop-apply").click();
    await covers.nth(n - 1).waitFor();
    assert.equal(await p.locator(".trip-cover-picker-thumbnails > *").count(),4);
    assert.equal(await p.locator(".trip-cover-picker-add:enabled").count(),n < 4 ? 1 : 0);
  }
  await p.setViewportSize({width:320,height:844});
  await covers.last().tap();
  checkCover(await covers.last().locator(".cover-frame").evaluate(size));
  assert.ok(await covers.evaluateAll(nodes => nodes.length === 4 && nodes.every(el =>
    el.getBoundingClientRect().right <= innerWidth && el.offsetHeight >= 44)));
  assert.ok(await covers.evaluateAll(nodes => {
    const [a,b,c,d] = nodes.map(n => n.getBoundingClientRect());
    return a.top === b.top && c.top === d.top && c.top > a.bottom;
  }));
  await covers.last().locator(".cover-preview-eye").waitFor();
  await covers.last().tap();
  await p.locator('.attachment-preview-overlay [aria-label="ปิดรูป"]').tap();
  await p.locator(".trip-cover-picker-first").tap();
  assert.equal(await covers.first().getAttribute("aria-pressed"), "true");
  await p.locator(".trip-cover-picker-delete").nth(1).tap();
  assert.equal(await covers.count(), 3);
  await p.setViewportSize({width:390,height:844});
  await p.goto("/trips");
  await p.locator(".compact-trip-card > .compact-trip-cover .trip-favorite-button").first().waitFor();
  await p.locator(".compact-trip-link").first().click();
  await p.waitForSelector(".trip-menu-more");
  assert.deepEqual(await p.locator(".trip-detail-image-frame").first().evaluate(size),crop);
  await p.route("**/api/reader?page=analytics*",async route=>{
    const response=await route.fetch();
    const json=await response.json();
    for(const data of Object.values(json.initialAnalytics)){
      data.totals.trips=12;
      data.years=[2,6,4].map((trips,i)=>({...data.years[0],year:2023+i,trips,destinations:3,totalExpense:1200}));
      data.countries=Array.from({length:12},(_,i)=>({country:"Country "+i,countryCode:"",trips:12-i,totalExpense:0}));
      data.destinations=data.countries.map(({country,trips})=>({nameTh:country,nameEn:country,id:country,trips}));
      data.countries.unshift({country:"ไทย",countryCode:"TH",trips:500,totalExpense:0});
    }
    await route.fulfill({response,json});
  });
  await p.goto("/analytics");
  for(const i of [0,1,2]){
    await p.locator(".analytics-type-options button").nth(i).click();
    const rows=p.locator(".analytics-ranking-list > div");
    const toggle=p.locator(".ranking-toggle");
    await toggle.waitFor();
    assert.equal(await rows.count(),5);
    await toggle.tap();
    assert.equal(await rows.count(),12);
    assert.equal(await rows.getByText("ไทย",{exact:true}).count(),0);
    assert.equal(await rows.first().locator("u").evaluate(el=>el.style.width),"100%");
    await toggle.tap();
    assert.equal(await rows.count(),5);
    await p.locator(".analytics-ranking-card summary").tap();
    assert.ok(!await rows.first().isVisible());
    await p.locator(".analytics-ranking-card summary").tap();
  }
  const fills=p.locator(".analytics-year-bar-fill");
  await fills.nth(2).waitFor();
  const palettes=new Set();
  for(const theme of ["christmas","halloween","songkran","snow","beach","japan","china"]){
    await p.evaluate(theme=>{document.documentElement.dataset.art=theme},theme);
    const bars=await fills.evaluateAll(nodes=>nodes.map(el=>getComputedStyle(el).backgroundImage));
    assert.equal(new Set(bars).size,3);
    palettes.add(bars.join());
    await p.locator(".analytics-memory-kpis").evaluate(async el=>{
      const image=new Image();
      image.src=getComputedStyle(el,"::before").backgroundImage.slice(4,-1).replace(/^["']|["']$/g,"");
      await image.decode();
      if(getComputedStyle(el).overflow!=="visible") throw Error("Clipped mascot");
    });
  }
  assert.equal(palettes.size,7);
  await fills.first().tap();
  await p.locator(".analytics-year-popover:popover-open").waitFor();
  console.log(engine,"cover, rankings and themed chart passed");
}finally{await browser.close()}
