'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const { chromium, webkit, expect } = require('@playwright/test');
const { createFixture, keys } = require('./fixtures/dog-edge-fixture.cjs');

const root = path.resolve(__dirname, '..');
const engine = process.env.LW5_UI_ENGINE === 'webkit' ? webkit : chromium;
const capture = process.env.LW5_FLOW_CAPTURE;
const entry = '/lw5-wheel/';
const publicApi = 'https://lrtglriomkxjxmxpzivj.supabase.co/functions/v1/lw5-dog-calendar/';
const day = '2025-09-19', prior = '2025-09-18', future = '2025-09-20';
const fixtureState = {
  version: 2, personal: true, configured: true, customSpans: false, anchor: '2025-09-16',
  startSelectionVersion: 1, starts: ['2025-09-16'], spans: [5,7,3,13],
  periodEnds: {'2025-08-17':'2025-08-21'},
  periodEpisodes: [{id:'fixture-Aug',start:'2025-08-17',end:'2025-08-21'}, {id:'fixture-Sep',start:'2025-09-16',end:null}],
  moods: {[day]:'best',[prior]:'good'}
};
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
let server, browser, base;
test.before(async () => {
  server = http.createServer(async (req,res) => {
    const route = new URL(req.url,'http://localhost').pathname;
    const file = path.resolve(root, '.' + route.slice(entry.length-1), route.endsWith('/') ? 'index.html' : '');
    if(req.method!=='GET' || !route.startsWith(entry) || !file.startsWith(root+path.sep)) {
      res.writeHead(404);res.end();return;
    }
    try {
      const bytes=await fs.readFile(file);
      const headers={'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'};
      // This fixture omits the unrelated home soundtrack. WPE WebKit on Linux cannot
      // decode its AAC metadata. The rest of the home and all calendar assets run normally.
      if(route===entry)headers['Content-Security-Policy']="media-src 'none'";
      res.writeHead(200,headers);
      res.end(bytes);
    } catch {res.writeHead(404);res.end();}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  base='http://127.0.0.1:'+server.address().port;
  browser=await engine.launch({headless:true});
  if(capture) await fs.mkdir(capture,{recursive:true});
  console.log('Rendered with '+engine.name()+' '+browser.version()+', fictional dates only.');
});
test.after(async()=>{await browser?.close();if(server)await new Promise(done=>server.close(done));});

async function fixture(state=fixtureState) {
  const f=createFixture();
  const result=await f.rpc('lw5_dog_save',{p_key:keys[0],p_revision:0,p_state:state});
  assert.equal(result.data.ok,true);
  return f;
}
async function client(f, width, height, member=0) {
  const c=await browser.newContext({viewport:{width,height},isMobile:width<800,hasTouch:width<800,
    deviceScaleFactor:1,locale:'zh-CN',timezoneId:'Asia/Shanghai',serviceWorkers:'block'});
  const rpcCalls=[],errors=[],fault={};
  await c.route(url=>['http:','https:'].includes(url.protocol) && url.origin!==base, async route=>{
    const req=route.request(),url=req.url();
    // The browser never forwards any external URL. Only the in-memory handler can see fixture values.
    if(!url.startsWith(publicApi) || req.method()!=='POST')return route.abort();
    const op=url.slice(publicApi.length), payload=req.postDataJSON();
    rpcCalls.push({op,date:payload.p_date});
    assert.ok(keys.includes(payload.p_key));
    if(fault.next && op===fault.next.op){
      const intercept=fault.next; delete fault.next;
      return intercept.handle(route,payload);
    }
    const r=await f.rpc(op,payload);
    await route.fulfill({status:r.status,json:r.data,headers:{'Access-Control-Allow-Origin':base,'Cache-Control':'no-store'}});
  });
  const p=await c.newPage();
  p.on('pageerror',err=>errors.push(String(err)));
  await p.clock.setFixedTime(new Date(day+'T04:00:00Z'));
  await p.goto(base+entry,{waitUntil:'domcontentloaded'});
  const homeDog=p.locator('#dogCalendarLaunch');
  await expect(homeDog).toBeVisible();
  await homeDog.click();
  await expect(p.locator('#login-form')).toBeVisible();
  await p.locator('#login-key').fill(keys[member]);await p.locator('#login-submit').click();
  await expect(p.locator('#calendar-app')).toBeVisible();
  await p.evaluate(()=>document.fonts.ready);
  return {p,c,errors,rpcCalls,fault};
}
const flow=(p,id)=>p.locator('#flow-options [data-flow="'+id+'"]');
const dateButton=(p,val)=>p.locator('#calendar-grid [data-date="'+val+'"]');
const selectDate=async(p,val)=>{await dateButton(p,val).click();await expect(p.locator('#flow-date')).toHaveText(val);};
const expectSaved=async(p,id)=>{await expect(flow(p,id)).toHaveAttribute('aria-pressed','true');await expect(p.locator('#flow-status')).toContainText('已保存');};
async function screenshot(p,name,full=false){
  if(!capture)return;
  await p.screenshot({path:path.join(capture,engine.name()+'-'+name+'.png'),fullPage:full,animations:'disabled'});
}

test('calendar legend matches date markers and preserves manual status across navigation and reload',async()=>{
  const original={...fixtureState,moods:{...fixtureState.moods,[day]:'good'}};
  const f=await fixture(original);
  const {p,c,rpcCalls,errors}=await client(f,320,568);
  try {
    const recorded=dateButton(p,day), forecast=dateButton(p,future);
    await expect(recorded).toHaveAttribute('data-kind','logged');
    await expect(recorded).toHaveAttribute('data-tone','good');
    await expect(forecast).toHaveAttribute('data-tone','tired');
    await expect(p.locator('#selected-status')).toContainText('手动记录 · 好');
    const colors=new Map();
    for(const [tone,label] of Object.entries({tired:'疲劳',good:'好',best:'最好',grumpy:'暴躁'})){
      const legend=p.locator('.mood-legend [data-tone="'+tone+'"]');
      await expect(legend).toBeVisible();
      await expect(legend).toContainText(label);
      const color=await legend.locator('.mood-swatch').evaluate(el=>getComputedStyle(el).backgroundColor);
      assert.notEqual(color,'rgba(0, 0, 0, 0)');
      colors.set(tone,color);
      await expect(p.locator('.mood-option[data-mood="'+tone+'"] i')).toHaveCSS('background-color',color);
      const ring=p.locator('.day.is-forecast[data-tone="'+tone+'"] .day-marker').first();
      await expect(ring).toHaveCSS('border-top-color',color);
      await expect(ring).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
      if(tone==='good') await expect(recorded.locator('.day-marker')).toHaveCSS('background-color',color);
    }
    assert.equal(new Set(colors.values()).size,4);
    const greenFills=await p.locator('.day.good:not(.is-outside)').evaluateAll(days=>days.map(el=>getComputedStyle(el).backgroundColor));
    const greenLegend=await p.locator('.mood-legend [data-tone="good"]').evaluate(el=>getComputedStyle(el).backgroundColor);
    await expect(recorded).toHaveCSS('background-color',greenLegend);
    assert.ok(new Set(greenFills).size > 2, 'Forecast gradually blends across several dates');
    await expect(p.locator('.mood-legend img')).toHaveCount(4);
    await expect(p.locator('.mood-option.good')).toHaveCSS('background-color',greenLegend);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await p.locator('#settings-btn').click();
    for(const [tone,color] of colors){
      await expect(p.locator('.dg-bar [data-tone="'+tone+'"]')).toHaveCSS('background-color',color);
    }
    await p.locator('dialog .dg-x').click();

    await selectDate(p,future);
    await expect(p.locator('#selected-status')).toContainText('系统推算 · 疲劳');
    await p.locator('#next-month').click();
    await p.locator('#prev-month').click();
    await p.clock.setFixedTime(new Date(future+'T04:00:00Z'));
    await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
    await expect(forecast).toHaveAttribute('aria-current','date');
    await p.reload();
    await p.locator('#login-key').fill(keys[0]);
    await p.locator('#login-submit').click();
    await selectDate(p,day);
    await expect(p.locator('#selected-status')).toContainText('手动记录 · 好');
    await expect(recorded).toHaveAttribute('data-kind','logged');
    assert.ok(rpcCalls.every(({op})=>['lw5_dog_read','lw5_dog_flow_read'].includes(op)));
    assert.deepEqual((await f.rpc('lw5_dog_read',{p_key:keys[0]})).data.state,original);
    assert.deepEqual(errors,[]);
  }finally{await c.close();}
});

test('past months project the cycle backwards, keep gradual colors and reserve solid dots for manual moods',async()=>{
  const logged='2025-08-21', flagged='2025-08-20';
  const original={...fixtureState,moods:{[logged]:'grumpy'},disputeDays:{[flagged]:true}};
  const f=await fixture(original);
  const {p,c,rpcCalls,errors}=await client(f,320,568);
  try {
    await expect(dateButton(p,prior)).toHaveAttribute('data-kind','forecast');
    await p.locator('#prev-month').click();
    const month=p.locator('#calendar-grid .day[data-date^="2025-08-"]');
    await expect(month).toHaveCount(31);
    await expect(p.locator('#calendar-grid .day[data-date^="2025-08-"][data-kind=forecast]')).toHaveCount(30);
    // August 2 predates both known starts. Its tone follows the earliest (Aug 17),
    // whereas dates after Aug 17 use that actual cycle until the Sep 16 start.
    await expect(dateButton(p,'2025-08-02')).toHaveAttribute('data-tone','best');
    await expect(dateButton(p,'2025-08-17')).toHaveAttribute('data-tone','tired');
    await expect(dateButton(p,'2025-08-22')).toHaveAttribute('data-tone','good');
    await expect(dateButton(p,flagged)).toHaveAccessibleName(/已标记纷争/);
    await expect(dateButton(p,flagged).locator('.day-marker')).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    await selectDate(p,flagged);
    await expect(p.locator('#selected-status')).toContainText('系统推算');
    await expect(p.locator('#selected-status')).toContainText('已记经期');
    const shades=await month.evaluateAll(cells=>cells.filter(cell=>cell.dataset.kind==='forecast' && cell.dataset.tone==='good')
      .map(cell=>getComputedStyle(cell).backgroundColor));
    assert.ok(new Set(shades).size>2,'Historical phase transitions retain their gradient');
    await selectDate(p,logged);
    await expect(dateButton(p,logged)).toHaveAttribute('data-kind','logged');
    await expect(p.locator('#selected-status')).toContainText('手动记录 · 暴躁');
    const grumpy=await p.locator('.mood-option.grumpy i').evaluate(el=>getComputedStyle(el).backgroundColor);
    await expect(dateButton(p,logged).locator('.day-marker')).toHaveCSS('background-color',grumpy);
    await expect(p.locator('.has-period-start')).toHaveCount(0);
    await p.locator('#today-btn').click();
    await p.locator('#next-month').click();
    await expect(dateButton(p,'2025-10-19')).toHaveAttribute('data-kind','forecast');
    assert.equal(await dateButton(p,'2025-10-20').getAttribute('data-kind'),null);
    assert.ok(rpcCalls.every(({op})=>['lw5_dog_read','lw5_dog_flow_read'].includes(op)));
    assert.deepEqual((await f.rpc('lw5_dog_read',{p_key:keys[0]})).data.state,original);
    assert.deepEqual(errors,[]);
  }finally{await c.close();}
});

for(const personal of [true,false]) test('history without a known start labels its estimates as examples (personal='+personal+')',async()=>{
  const original={...fixtureState,personal,configured:personal,anchor:'',starts:[],periodEpisodes:[],periodEnds:{},
    moods:{[prior]:'good'},disputeDays:{'2025-09-17':true}};
  const f=await fixture(original), {p,c,rpcCalls}=await client(f,390,844);
  try {
    await expect(dateButton(p,prior)).toHaveAttribute('data-kind','logged');
    const flagged=dateButton(p,'2025-09-17');
    await expect(flagged).toHaveAccessibleName(/已标记纷争/);
    await expect(flagged).toHaveAccessibleName(/示例推算/);
    await expect(flagged.locator('.day-marker')).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    if(personal) assert.equal(await dateButton(p,day).getAttribute('data-tone'),null);
    if(!personal) await p.locator('dialog[open] .dg-minor').click();
    await p.locator('#prev-month').click();
    const august=p.locator('.day.is-forecast[data-date^="2025-08-"]');
    await expect(august).toHaveCount(31);
    await expect(dateButton(p,'2025-08-01')).toHaveAccessibleName(/示例推算/);
    const tones=()=>august.evaluateAll(days=>days.map(el=>[el.dataset.tone,getComputedStyle(el).backgroundColor]));
    const before=await tones();
    await p.clock.setFixedTime(new Date(future+'T04:00:00Z'));
    await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
    assert.deepEqual(await tones(),before,'A new day must not recolor old example dates');
    assert.ok(rpcCalls.every(({op})=>op==='lw5_dog_read'));
  }finally{await c.close();}
});

test('a dispute can be marked and removed without rewriting any old calendar field',async()=>{
  const old=structuredClone(fixtureState);
  delete old.periodEpisodes;
  old.notes={[day]:'fixture note'};
  const f=await fixture(old);
  await f.save(day,0,'medium');
  const a=await client(f,390,844), b=await client(f,320,568,1);
  try {
    const toggle=a.p.locator('#dispute-toggle');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed','true');
    await expect(dateButton(a.p,day)).toHaveAccessibleName(/已标记纷争/);
    assert.deepEqual((await f.rpc('lw5_dog_read',{p_key:keys[0]})).data.state,{...old,disputeDays:{[day]:true}});
    await b.p.locator('#sync-btn').click();
    await expect(b.p.locator('#dispute-toggle')).toHaveAttribute('aria-pressed','true');
    await selectDate(a.p,future);
    await expect(toggle).toBeDisabled();
    await b.p.locator('#dispute-toggle').click();
    await expect(b.p.locator('#dispute-toggle')).toHaveAttribute('aria-pressed','false');
    await expect(dateButton(b.p,day)).not.toHaveAccessibleName(/已标记纷争/);
    assert.deepEqual((await f.rpc('lw5_dog_read',{p_key:keys[0]})).data.state,old);
    assert.equal((await f.read(day)).data.flow,'medium');
  } finally {await a.c.close();await b.c.close();}
});

for(const [width,height] of [[320,568],[375,812],[390,844],[430,932],[1280,900]]){
  test('home → chosen day → confirmed amount at '+width+'px', async()=>{
    const f=await fixture(), {p,c,rpcCalls,errors}=await client(f,width,height);
    try {
      assert.equal(rpcCalls.filter(v=>v.op.includes('flow')).length,0);
      const actions=p.locator('#flow-options button');
      assert.equal(await actions.count(),3);await expect(actions.nth(0)).toBeDisabled();
      assert.equal(await p.locator('#weekdays span').count(),7);
      await selectDate(p,day);
      await expect(p.locator('#flow-status')).toHaveText('未记录经量');
      assert.equal(await p.locator('#flow-options [aria-pressed=true]').count(),0);
      for(const action of await actions.all()){
        const box=await action.boundingBox();assert.ok(box.width>=44 && box.height>=44,'comfortable amount hit target (>=44px): '+JSON.stringify(box));
      }
      await flow(p,'medium').click();await expectSaved(p,'medium');
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      if(width===390 || width===1280 || width===320 || width===430){
        await p.evaluate(()=>window.scrollTo(0,0));await screenshot(p,width+'-calendar',width===390);
        if(width===390){
          await p.locator('#flow-panel').evaluate(el=>el.scrollIntoView({block:'center'}));await screenshot(p,'390-selected-day');
        }
      }
      await selectDate(p,future);await expect(actions.first()).toBeDisabled();
      assert.equal(rpcCalls.filter(v=>v.date===future).length,0);
      assert.deepEqual(errors,[]);
    }finally{await c.close();}
  });
}
test('two independent devices, corrections, old snapshot, parallel dates, clear, ambiguous ack, manual status and lock',async()=>{
  const f=await fixture();const a=await client(f,390,844,0),b=await client(f,375,812,1);
  try {
    await selectDate(a.p,day);await selectDate(b.p,day);
    await expect(flow(a.p,'medium')).toBeEnabled();await expect(flow(b.p,'medium')).toBeEnabled();
    await flow(a.p,'light').click();await expectSaved(a.p,'light');
    await flow(b.p,'heavy').click();
    await expect(b.p.locator('#flow-status')).toContainText('未保存');
    await expect(flow(b.p,'light')).toHaveAttribute('aria-pressed','true');
    await flow(b.p,'medium').click();await expectSaved(b.p,'medium');
    await a.p.locator('#sync-btn').click();await expectSaved(a.p,'medium');
    const read=await f.rpc('lw5_dog_read',{p_key:keys[0]});
    assert.deepEqual(read.data.state,fixtureState);
    const legacy=structuredClone(read.data.state);legacy.moods[prior]='grumpy';
    assert.equal((await f.rpc('lw5_dog_save',{p_key:keys[1],p_revision:read.data.revision,p_state:legacy})).data.ok,true);
    await a.p.locator('#sync-btn').click();await expectSaved(a.p,'medium');
    await selectDate(a.p,prior);
    await Promise.all([flow(a.p,'heavy').click(),flow(b.p,'light').click()]);
    await expectSaved(a.p,'heavy');await expectSaved(b.p,'light');
    await selectDate(b.p,prior);await expectSaved(b.p,'heavy');
    await b.p.locator('#flow-clear').click();await expect(b.p.locator('#flow-status')).toContainText('已清除');
    await selectDate(a.p,day);await expectSaved(a.p,'light');
    f.controls.failReadbackAfterInsert=true;
    await flow(a.p,'heavy').click();
    await expect(a.p.locator('#flow-status')).toContainText('未能确认保存');
    await expect(a.p.locator('#flow-options [aria-pressed=true]')).toHaveCount(0);
    f.controls.failReadbackAfterInsert=false;
    await a.p.locator('#flow-retry').click();await expectSaved(a.p,'heavy');
    a.fault.next={op:'lw5_dog_flow_save',handle:r=>r.abort('internetdisconnected')};
    await flow(a.p,'medium').click();await expect(a.p.locator('#flow-status')).toContainText('未能确认保存');
    await a.p.locator('#flow-retry').click();await expectSaved(a.p,'heavy');
    const beforeNetwork=a.rpcCalls.filter(row=>row.op.includes('flow')).length;
    await a.p.locator('#mood-options [data-mood=best]').click();
    assert.equal(a.rpcCalls.filter(row=>row.op.includes('flow')).length,beforeNetwork);
    await a.p.locator('#logout-btn').click();await expect(a.p.locator('#calendar-lock')).toBeVisible();
    await expect(a.p.locator('#flow-panel')).toBeHidden();
    assert.ok(!(await a.p.locator('#flow-status').textContent()).includes('已保存'));
    assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
  } finally {await Promise.all([a.c.close(),b.c.close()]);}
});
test('delayed and misaddressed sign-offs cannot change the selected day or leave records visible after locking',async()=>{
  const f=await fixture(),a=await client(f,390,844);
  let release;
  function delayNext() {
    let signal;
    const seen=new Promise(resolve=>signal=resolve);
    const barrier=new Promise(resolve=>release=resolve);
    a.fault.next={op:'lw5_dog_flow_save',handle:async(route,payload)=>{
      const result=await f.rpc('lw5_dog_flow_save',payload);
      signal();await barrier;
      await route.fulfill({status:result.status,json:result.data,headers:{'Access-Control-Allow-Origin':base}}).catch(()=>{});
    }};
    return seen;
  }
  try {
    await selectDate(a.p,day);await expect(flow(a.p,'medium')).toBeEnabled();
    const seen=delayNext();await flow(a.p,'medium').click();await seen;
    await expect(a.p.locator('#flow-status')).toHaveText('正在保存…');
    await expect(a.p.locator('#flow-options [aria-pressed=true]')).toHaveCount(0);
    await selectDate(a.p,prior);await expect(a.p.locator('#flow-status')).toHaveText('未记录经量');release();
    await expect(a.p.locator('#flow-date')).toHaveText(prior);
    a.fault.next={op:'lw5_dog_flow_save',handle:route=>route.fulfill({
      json:{ok:true,date:day,revision:1,flow:'light'},headers:{'Access-Control-Allow-Origin':base}})};
    await flow(a.p,'light').click();await expect(a.p.locator('#flow-status')).toContainText('未能确认保存');
    await a.p.locator('#flow-retry').click();await expect(a.p.locator('#flow-status')).toHaveText('未记录经量');
    const seen2=delayNext();await flow(a.p,'heavy').click();await seen2;
    await a.p.locator('#logout-btn').click();release();
    await expect(a.p.locator('#login-form')).toBeVisible();await expect(a.p.locator('#flow-panel')).toBeHidden();
    assert.equal(await a.p.locator('#flow-options [aria-pressed=true]').count(),0);
    assert.deepEqual(a.errors,[]);
  }finally{release?.();await a.c.close();}
});
