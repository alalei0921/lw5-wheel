'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),origin='http://127.0.0.1:18860',PREFIX='lw5.supplements.v1.';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.png':'image/png','.m4a':'audio/mp4','.mp3':'audio/mpeg','.json':'application/json'};
const out=process.env.SUPPLEMENT_SCREENSHOTS;let browser;
test.before(async()=>{browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});if(out)await fs.mkdir(out,{recursive:true});});
test.after(async()=>{await browser?.close();});
async function setup(viewport={width:390,height:844}){
 const context=await browser.newContext({viewport,serviceWorkers:'block',timezoneId:'America/Los_Angeles',reducedMotion:'reduce'}),unexpected=[],errors=[];
 await context.route('**/*',async route=>{const u=new URL(route.request().url());if(u.hostname==='cdn.jsdelivr.net')return route.fulfill({contentType:'text/javascript',body:''});if(u.origin!==origin||u.pathname.includes('/api/')){unexpected.push(u.origin+u.pathname);return route.abort();}const file=path.resolve(root,'.'+(u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname));if(!file.startsWith(root+path.sep))return route.abort();try{await route.fulfill({body:await fs.readFile(file),contentType:types[path.extname(file)]||'application/octet-stream'});}catch{await route.fulfill({status:404,body:''});}});
 context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));const page=await context.newPage();await page.goto(origin+'/?visual-test=1');await page.waitForFunction(()=>window.LW5Supplements);await page.evaluate(()=>localStorage.setItem('qa-unrelated','preserve'));return {page,context,unexpected,errors};
}
async function open(p){
 await p.locator('#toolboxLaunch').click();
 await p.locator('#supplementLaunch').click();
 await p.locator('#supplementDialog[open]').waitFor();
}
const switches=p=>p.locator('#supplementRows [role=switch]');
async function check(p,i,v){assert.equal(await switches(p).nth(i).getAttribute('aria-checked'),String(v));}
async function clean(s){assert.deepEqual(s.unexpected,[]);assert.deepEqual(s.errors,[]);assert.equal(await s.page.evaluate(()=>localStorage.getItem('qa-unrelated')),'preserve');await s.context.close();}
test('switches survive close, reload and new tab; rapid corrections persist',async()=>{
 const s=await setup(),p=s.page;await open(p);await switches(p).nth(0).click();await check(p,0,true);await p.locator('#supplementClose').click();await open(p);await check(p,0,true);await p.reload();await open(p);await check(p,0,true);await p.evaluate(()=>{for(let i=0;i<20;i++)document.querySelector('[role=switch]').click()});await check(p,0,true);await switches(p).nth(0).click();await check(p,0,false);await switches(p).nth(1).click();const q=await s.context.newPage();await q.goto(origin+'/?visual-test=1');await open(q);await check(q,1,true);await q.close();await clean(s);
});
test('editing saves text safely; cancel/Escape discard drafts and retain marks',async()=>{
 const s=await setup(),p=s.page;await open(p);await switches(p).nth(2).click();await p.locator('#supplementEdit').click();await p.locator('[name=name0]').fill('<测试 & 名称>');await p.locator('[name=description0]').fill('测试说明\n第二行');await p.locator('#supplementForm [type=submit]').click();assert.equal(await p.locator('#supplementName0').textContent(),'<测试 & 名称>');await check(p,2,true);await p.locator('#supplementEdit').click();await p.locator('[name=name0]').fill('未保存');await p.locator('#supplementCancel').click();assert.equal(await p.locator('#supplementName0').textContent(),'<测试 & 名称>');await p.locator('#supplementEdit').click();await p.locator('[name=name0]').fill('另一个草稿');await p.keyboard.press('Escape');assert.equal(await p.locator('#supplementForm').isHidden(),true);await p.keyboard.press('Escape');assert.equal(await p.locator('#supplementDialog').isVisible(),false);await p.waitForFunction(()=>document.activeElement.id==='toolboxLaunch',null,{timeout:4000});await clean(s);
});
test('local import previews four fields; writes only after Save; invalid import keeps draft',async()=>{
 const s=await setup(),p=s.page;await open(p);await p.locator('#supplementEdit').click();const payload={format:'lw5-supplements',version:1,items:Array.from({length:4},(_,i)=>({name:'演示 '+i,description:'自定义说明'}))};await p.locator('#supplementFile').setInputFiles({name:'demo.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(payload))});await p.waitForFunction(()=>document.querySelector('[name=name0]').value==='演示 0');assert.equal(await p.evaluate(key=>localStorage.getItem(key),PREFIX+'config'),null);await p.locator('#supplementForm [type=submit]').click();assert.equal(await p.locator('#supplementName0').textContent(),'演示 0');await p.locator('#supplementEdit').click();await p.locator('#supplementFile').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{}')});await p.waitForFunction(()=>document.getElementById('supplementNotice').textContent.includes('请选择'));assert.equal(await p.locator('[name=name0]').inputValue(),'演示 0');await clean(s);
});
test('open panel resets at simulated Shanghai midnight despite Los Angeles browser timezone',async()=>{
 const s=await setup(),p=s.page;await p.clock.install({time:new Date('2026-10-27T15:59:30Z')});await p.clock.pauseAt(new Date('2026-10-27T15:59:31Z'));await p.reload();await open(p);await switches(p).nth(0).click();await check(p,0,true);await p.clock.fastForward(31000);await check(p,0,false);assert.match(await p.locator('#supplementDate').textContent(),/2026.10.28/);await clean(s);
});
test('visibilitychange, pageshow and focus recheck dates without waiting for timers',async()=>{
 const s=await setup(),p=s.page;await p.clock.setFixedTime(new Date('2026-10-27T12:00:00Z'));await open(p);for(const [i,event] of ['visibilitychange','pageshow','focus'].entries()){await switches(p).nth(0).click();await check(p,0,true);await p.clock.setFixedTime(new Date(Date.parse('2026-10-28T12:00:00Z')+i*86400000));await p.evaluate(name=>(name==='visibilitychange'?document:window).dispatchEvent(new Event(name)),event);await check(p,0,false);}await clean(s);
});
test('tabs share row states and stale editing conflicts preserve draft',async()=>{
 const s=await setup(),p=s.page;await open(p);await p.locator('#supplementEdit').click();await p.locator('[name=name0]').fill('我的草稿');const q=await s.context.newPage();await q.goto(origin+'/?visual-test=1');await open(q);await switches(q).nth(1).click();await q.locator('#supplementEdit').click();await q.locator('[name=name0]').fill('另一个窗口');await q.locator('#supplementForm [type=submit]').click();await p.locator('#supplementForm [type=submit]').click();assert.match(await p.locator('#supplementNotice').textContent(),/另一个窗口/);assert.equal(await p.locator('[name=name0]').inputValue(),'我的草稿');await p.locator('#supplementCancel').click();assert.equal(await p.locator('#supplementName0').textContent(),'另一个窗口');await check(p,1,true);await q.close();await clean(s);
});
test('storage write failure leaves switch unchanged and reports failure',async()=>{
 const s=await setup(),p=s.page;await open(p);await p.evaluate(prefix=>{const set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k.startsWith(prefix))throw Error('test quota');return set.call(this,k,v)}},PREFIX);await switches(p).nth(0).click();await check(p,0,false);assert.match(await p.locator('#supplementNotice').textContent(),/无法保存/);await clean(s);
});
test('small screens and landscape scroll without horizontal overflow; launcher avoids existing controls',async()=>{
 for(const viewport of [{width:320,height:568},{width:390,height:844},{width:844,height:390},{width:1440,height:900}]){const s=await setup(viewport),p=s.page;
  async function checkTarget(selector,others) {
   const target=p.locator(selector);
   await target.scrollIntoViewIfNeeded();
   const geometry=await target.evaluate((button,others)=>{
    const a=button.getBoundingClientRect();
    const overlap=[...document.querySelectorAll(others)].some(e=>{
     const b=e.getBoundingClientRect();
     return e!==button&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
    });
    return {overlap,inside:a.left>=0&&a.right<=innerWidth+1,touch:a.width>=44&&a.height>=44};
   },others);
   assert.deepEqual(geometry,{overlap:false,inside:true,touch:true},selector+' at '+viewport.width);
  }
  await checkTarget('#toolboxLaunch','#living .entry,.quick-btn');
  if(out&&viewport.width===390)await p.screenshot({path:path.join(out,'home-390.png')});
  await p.locator('#toolboxLaunch').click();
  await checkTarget('#supplementLaunch','#toolboxDialog button,#toolboxDialog a');
  await p.locator('#supplementLaunch').click();
  await p.locator('#supplementDialog[open]').waitFor();
  assert.equal(await p.locator('[role=switch]').count(),4);const layout=await p.locator('#supplementDialog').evaluate(d=>{const r=d.getBoundingClientRect();return {inside:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,overflow:d.scrollWidth>d.clientWidth}});assert.equal(layout.inside,true);assert.equal(layout.overflow,false);assert.equal(await p.locator('.supplement-description').count(),4);assert(await p.locator('.supplement-description').evaluateAll(es=>es.every(e=>e.textContent.length>0&&e.scrollWidth<=e.clientWidth+1&&e.scrollHeight<=e.clientHeight+1&&getComputedStyle(e).textOverflow!=='ellipsis')));if(out)await p.screenshot({path:path.join(out,`panel-${viewport.width}.png`)});await p.locator('#supplementEdit').click();await p.locator('[name=description3]').fill('说明');await p.locator('#supplementForm [type=submit]').click();await p.locator('#supplementClose').click();await p.locator('#toolboxLaunch').click();await p.locator('[data-tool=stock]').click();assert.equal(await p.locator('#supplementLaunch').isVisible(),false);await p.locator('#toolClose').click();
  await p.locator('#toolboxLaunch').click();
  assert(await p.locator('#supplementLaunch').isVisible());
  await clean(s);
 }
});

test('approved notes stay editable; explicitly clearing one survives reload and keeps marks',async()=>{const s=await setup(),p=s.page;await open(p);const original=await p.locator('.supplement-description').allTextContents();assert.equal(original.length,4);await switches(p).nth(0).click();await p.locator('#supplementEdit').click();await p.locator('[name=description0]').fill('');await p.locator('#supplementForm [type=submit]').click();await p.reload();await open(p);assert.equal(await p.locator('.supplement-description').first().textContent(),'');assert.equal(await p.locator('.supplement-description').nth(1).textContent(),original[1]);assert.equal(await p.locator('#supplementName0').textContent(),'镁片');assert.equal(await p.locator('.supplement-description').count(),4);await check(p,0,true);await clean(s);});
