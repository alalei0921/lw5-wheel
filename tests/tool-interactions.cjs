'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const { chromium } = require('playwright');
const root = path.resolve(__dirname,'..');
const origin = 'https://tools.test';
const mime = {'.html':'text/html','.css':'text/css','.js':'text/javascript','.png':'image/png','.jpg':'image/jpeg'};
let browser;
test.before(async()=>{browser=await chromium.launch({args:['--disable-webgl']});});
test.after(async()=>{await browser?.close();});

async function openPage(t) {
  const context=await browser.newContext({serviceWorkers:'block',reducedMotion:'reduce'});
  t.after(()=>context.close());
  const requests=[];
  await context.route('**/*',async route=>{
    const u=new URL(route.request().url());
    assert.equal(u.origin,origin);
    assert.equal(route.request().method(),'GET');
    requests.push(u.pathname);
    const file=path.join(root,u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname);
    try { await route.fulfill({body:await fs.readFile(file),contentType:mime[path.extname(file)]}); }
    catch { await route.abort(); }
  });
  return {page:await context.newPage(),requests};
}

test('conflict snapshot retains literal answers and waits for required cool-off details',async t=>{
  const {page:p}=await openPage(t);
  await p.goto(origin+'/conflict/');
  await p.locator('#page0 .btn-primary').click();
  await p.locator('#page1 .btn-primary').click();
  await p.locator('#myDemand1').fill('讨论 <project> 与 A&B');
  await p.locator('#page2 .btn-primary, #page2 .btn-secondary').last().click();
  await p.locator('#page3 .btn-secondary').click();
  assert.equal(await p.locator('#displayMyDemand').textContent(),'1. 讨论 <project> 与 A&B');
  await p.locator('#page4 .btn-primary').click();
  await p.locator('#myAction').fill('讨论 <steps>');
  await p.locator('#page5 .btn-secondary').click();
  await p.locator('#myFeedback').fill('谢谢 <you>');
  await p.locator('.btn-cooloff').click();
  await p.locator('#cooloffYesBtn').click();
  await p.locator('#cooloffEndTime').fill('2026-10-10T12:00');
  await p.locator('#page6 .btn-primary').click();
  assert.equal(await p.locator('#snapshot-modal').count(),0);
  assert.match(await p.locator('#cooloffError').innerText(),/终止人/);
  assert.equal(await p.locator('#cooloffEndTime').inputValue(),'2026-10-10T12:00');
  await p.locator('#cooloffTerminateLW').click();
  await p.locator('#page6 .btn-primary').click();
  const snapshot=p.locator('#snapshot-modal');
  assert.equal(await snapshot.locator('[data-snapshot=myDemand]').innerText(),'1. 讨论 <project> 与 A&B');
  assert.equal(await snapshot.locator('[data-snapshot=myFeedback]').innerText(),'谢谢 <you>');
  assert.match(await snapshot.locator('[data-snapshot=cooloff]').innerText(),/由 LW 终止/);
});

test('light wheel bypasses a missing 3D module, opens the menu and completes a throw',async t=>{
  const {page:p,requests}=await openPage(t);
  await p.addInitScript(()=>Object.defineProperty(crypto,'getRandomValues',{value:array=>array.fill(0x80000000)}));
  await p.route('**/wheel/scene.js',r=>r.abort());
  await p.goto(origin+'/wheel/');
  await p.locator('#loadingRetry').waitFor({state:'visible'});
  requests.length=0;
  await p.locator('#loadingMark [data-light]').click();
  await p.locator('#menuBtn').click();
  assert.equal(await p.locator('#menuDialog[open] .menu-item').count(),19);
  assert.equal(await p.locator('#fallbackWheel').isVisible(),true);
  await p.locator('#menuClose').click();
  await p.locator('#spinBtn').click();
  await p.locator('#resultDialog[open]').waitFor({timeout:35000});
  assert.match(await p.locator('#resultTitle').innerText(),/\S/);
  assert.ok(!requests.some(u=>u.includes('three')||u.includes('/assets/salon/')));
});
