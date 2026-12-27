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
  await p.goto("/");
  await p.locator(".local-login button").click();
  await p.waitForSelector(".app-bottom-navigation-item");
  await p.route("**/api/trips/*/collaborators", route=>route.fulfill({json:[1,2,3].map(id=>({id:String(id),display_name:"สมาชิก "+id,email:"test"+id+"@example.com",access_level:"view"}))}));
  await p.route("**/api/collaborators/recent", route=>route.fulfill({json:[]}));
  let release;
  const ready = new Promise(resolve=>{release=resolve});
  await p.route("**/api/trips/*/expense-guests",async route=>{
    await ready;
    await route.fulfill({json:Array.from({length:30},(_,i)=>({id:String(i),name:"ทดสอบชื่อยาวมาก "+i,participant_type:i%2?"guest":"member"}))});
  });
  await p.goto("/trips");
  await p.locator(".compact-trip-link").first().tap();
  await p.locator(".shared-trip-avatars-header").first().tap();
  const sheet = p.locator(".collaborators-sheet");
  await sheet.waitFor();
  await p.waitForTimeout(450);
  const initial = await sheet.boundingBox();
  release();
  const chips = sheet.locator(".named-participant");
  await chips.first().waitFor();
  const loaded = await sheet.boundingBox();
  assert.ok(initial.height < 844 * .85 - 10, JSON.stringify(initial));
  assert.ok(loaded.height > initial.height && loaded.height <= Math.ceil(844 * .85));
  assert.ok(Math.abs(loaded.y + loaded.height - initial.y - initial.height) < 1);
  const body = sheet.locator(".bottom-sheet-body");
  assert.ok(await body.evaluate(el => {
    el.scrollTop = el.scrollHeight;
    return el.scrollTop > 0;
  }));
  for (const width of [320,390,430]){
    await p.setViewportSize({width,height:844});
    const cards = sheet.locator(".collaborator-list > .collaborator-row");
    assert.equal(await cards.count(),33);
    assert.equal(await chips.locator(".participant-access-buttons").count(),0);
    assert.equal(await cards.locator(".participant-access-buttons").count(),3);
    assert.ok(await cards.evaluateAll(nodes => {
      const [a,b,c] = nodes.map(el => el.getBoundingClientRect());
      const first = nodes[0].querySelector(":scope > button").getBoundingClientRect();
      return a.top === b.top && a.right < b.left && c.top > a.bottom && nodes.every(el => {
        const box = el.getBoundingClientRect();
        const button = el.querySelector(":scope > button").getBoundingClientRect();
        return el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight &&
          box.height === a.height && Math.abs(box.right-button.right-(a.right-first.right)) < 1 &&
          Math.abs(box.bottom-button.bottom-(a.bottom-first.bottom)) < 1;
      });
    }));
    const modes = sheet.locator(".participant-modes button");
    assert.ok(await modes.evaluateAll(nodes => nodes.length === 3 && nodes.every(n => n.offsetWidth === nodes[0].offsetWidth && n.offsetTop === nodes[0].offsetTop && n.scrollWidth <= n.clientWidth)));
    for (const i of [0,1,2]) {
      await modes.nth(i).tap();
      const input = sheet.locator(i === 0 ? ".collaborator-form input" : ".companion-form input");
      const field = await input.boundingBox();
      const list = await sheet.locator(".collaborator-list").boundingBox();
      assert.ok(field.y + field.height < list.y);
      assert.equal(await cards.count(),33);
    }
  }
  for (const email of [false,true]) {
    await p.route("**/api/trips/*/collaborators", r => r.fulfill({json:email ? [{id:"1",email:"test@example.com",access_level:"view"}] : []}));
    await p.route("**/api/trips/*/expense-guests", r => r.fulfill({json:email ? [] : [{id:"2",name:"ทดสอบชื่อยาวมาก",participant_type:"member"}]}));
    await p.reload();
    await p.locator(".shared-trip-avatars-header").first().tap();
    await sheet.getByText("1 คน",{exact:true}).waitFor();
    const only = sheet.locator(".collaborator-row:only-child");
    for (const width of [320,390,430]) {
      await p.setViewportSize({width,height:844});
      assert.ok(await only.evaluate(el => el.offsetWidth === el.parentElement.clientWidth && el.scrollWidth <= el.clientWidth));
    }
  }
  console.log(engine,"members passed");
} finally {await browser.close()}
