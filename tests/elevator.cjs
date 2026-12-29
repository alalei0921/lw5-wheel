'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const origin = 'http://127.0.0.1:4186';
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.jpg':'image/jpeg', '.png':'image/png', '.webp':'image/webp', '.m4a':'audio/mp4', '.mp3':'audio/mpeg' };
const ready = { protocol:1, mode:'simulation', canCall:true, supportsIdempotency:true, supportsResultLookup:true };
let browser;
test.before(async () => { browser = await chromium.launch({ headless:true, args:['--use-angle=swiftshader','--enable-unsafe-swiftshader'] }); });
test.after(async () => { await browser.close(); });

async function setup(options = {}) {
  const context = await browser.newContext({ viewport:options.viewport || {width:390,height:844}, isMobile:true, hasTouch:true, serviceWorkers:'block', reducedMotion:options.reducedMotion || 'reduce' });
  const requests = [], errors = [], handoffs = [], pings = [];
  const appOrigin = options.appOrigin || origin;
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    if (options.shipping && ['5damidemac-mini.local','192.168.1.136','192.168.1.105'].includes(url.hostname)) {
      assert.equal(req.method(), 'GET');
      assert.equal(url.port, '8788');
      assert.equal(url.protocol, 'http:');
      if (url.pathname === '/api/ping') {
        pings.push(url.origin);
        if (options.ping) return options.ping(route, url);
        return route.abort();
      }
      assert.equal(url.pathname, '/elevator');
      assert(req.isNavigationRequest());
      handoffs.push({ origin: url.origin, referer: await req.headerValue('referer') });
      return route.fulfill({contentType:'text/html',body:'<title>Mock home</title>'});
    }
    if (url.origin !== appOrigin) {
      assert.equal(url.hostname, 'cdn.jsdelivr.net', 'All real device/network access is forbidden in this test');
      return route.fulfill({ contentType:'text/javascript', body:'' });
    }
    if (url.pathname.startsWith('/api/')) {
      assert(url.pathname.startsWith('/api/elevator/'), 'No existing device API may be called');
      const input = req.postDataJSON();
      requests.push({method:req.method(), path:url.pathname, input});
      if (options.api) return options.api(route, url, input);
      if (url.pathname.endsWith('/capabilities')) return route.fulfill({json:ready});
      return route.fulfill({status:202,json:{protocol:1,mode:'simulation',requestId:input?.requestId || url.pathname.split('/').at(-1),status:'accepted',receipt:{id:'SIM-RECEIPT',acceptedAt:new Date().toISOString()}}});
    }
    if (!options.shipping && url.pathname === '/shared/elevator-config-v1.js') return route.fulfill({ contentType:'text/javascript', body:'window.LW5_ELEVATOR_CONFIG = ' + JSON.stringify(options.disabled ? {mode:'real', apiBase:null} : {apiBase:options.apiBase || '/api/elevator/', mode: options.mode || 'simulation'}) });
    if (options.noDepthScene && url.pathname === '/shared/scene-depth-v1.js') return route.fulfill({status:503,body:''});
    if (options.noLightAtlas && url.pathname === '/shared/particle-light-v1.js') return route.fulfill({status:503,body:''});
    const file = path.join(root, url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname);
    assert(file.startsWith(root + path.sep));
    try { return await route.fulfill({contentType:types[path.extname(file)] || 'application/octet-stream',body:await fs.readFile(file)}); }
    catch(error) { if(error.code !== 'ENOENT') throw error; return route.fulfill({status:404,body:''}); }
  });
  if (options.init) await context.addInitScript(options.init);
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(appOrigin + (options.classic ? '/classic.html' : '/') + (options.warm ? '' : '?visual-test=1'), {waitUntil:'domcontentloaded'});
  await page.waitForFunction(() => !!window.LW5_ELEVATOR_CONFIG);
  return {context,page,requests,errors,handoffs,pings};
}
async function open(page) {
  const inToolbox = await page.locator('#toolboxDialog #elevatorLaunch').count();
  if (inToolbox && await page.locator('#toolboxDialog').isHidden()) {
    await page.locator('#toolboxLaunch').click();
  }
  await page.locator('#elevatorLaunch').click();
}
async function state(page, value) {
  const reasons = {not_configured:'呼梯通道尚未连接', unavailable:'暂时无法连接', panel_disconnected:'中控暂未连接', panel_unverified:'已连上家里的中控', unsupported:'暂时无法呼叫'};
  if (reasons[value]) {
    await page.locator('.elevator-sheet[data-state="preview"]').waitFor();
    assert.match(await page.locator('#elevatorConnection').innerText(), new RegExp(reasons[value]));
    return;
  }
  await page.locator('.elevator-sheet[data-state="' + value + '"]').waitFor();
}
async function finish(s) { assert.deepEqual(s.errors, []); await s.context.close(); }
const posts = s => s.requests.filter(r => r.method === 'POST');
const reply = (status, extra = {}) => async (route, url, input) => {
  if (url.pathname.endsWith('/capabilities')) return route.fulfill({json:ready});
  return route.fulfill({status:extra.http || 200,json:{protocol:1,mode:'simulation',requestId:input?.requestId || url.pathname.split('/').at(-1),status,...extra}});
};

test('unconfigured direct adapter makes zero API requests', async () => {
  const s = await setup({disabled:true});
  await open(s.page); await state(s.page, 'not_configured');
  assert(await s.page.locator('#toolboxDialog').isHidden());
  assert.equal(s.requests.length, 0);
  assert.match(await s.page.locator('#elevatorDetail').innerText(), /不会呼叫/);
  assert.match(await s.page.locator('#elevatorSimulation').innerText(), /动画预览/);
  await s.page.locator('#elevatorClose').click();
  await s.page.locator('#toolboxLaunch:focus').waitFor({timeout:3000});
  await finish(s);
});

test('one pocket click opens only the discovered bridge with a fresh intent and the app origin', async () => {
  const s = await setup({shipping:true, ping:(route, url) => url.hostname === '192.168.1.105'
    ? route.fulfill({json:{ok:true, service:'lw5-local-control'},headers:{'Access-Control-Allow-Origin':'*'}}) : route.abort()});
  assert.equal(s.pings.length, 0);
  await open(s.page);
  await s.page.waitForURL('http://192.168.1.105:8788/elevator#*');
  assert.match(new URL(s.page.url()).hash, /^#start=\d{13}-[0-9a-f-]{36}$/);
  assert.deepEqual(s.handoffs, [{origin:'http://192.168.1.105:8788', referer:origin + '/'}]);
  assert.equal(s.requests.length, 0);
  await finish(s);
});

test('a verified home connection cannot start the lift until a trusted tap and reuses the fresh address', async () => {
  const s = await setup({shipping:true, warm:true, ping:(route,url) => url.hostname==='192.168.1.105'
    ? route.fulfill({json:{ok:true,service:'lw5-local-control'},headers:{'Access-Control-Allow-Origin':'*'}}) : route.abort()});
  try {
    await s.page.locator('#homeConnection[data-state="online"]').waitFor({timeout:6000});
    assert.deepEqual(s.pings.slice().sort(),['http://192.168.1.105:8788','http://192.168.1.136:8788','http://5damidemac-mini.local:8788']);
    await s.page.locator('#elevatorLaunch').evaluate(node=>node.click());
    assert(await s.page.locator('#elevatorDialog').isHidden());
    assert.deepEqual(s.requests,[]);assert.deepEqual(s.handoffs,[]);
    await open(s.page);
    await s.page.waitForURL('http://192.168.1.105:8788/elevator#*',{timeout:6000});
    assert.match(new URL(s.page.url()).hash,/^#start=\d{13}-[0-9a-f-]{36}$/);
    assert.deepEqual(s.handoffs,[{origin:'http://192.168.1.105:8788',referer:origin+'/'}]);
    assert.equal(s.pings.length,3);assert.deepEqual(s.requests,[]);
  } finally {await finish(s);}
});

test('failed discovery stays in preview until a fresh manual click opens the known home bridge', async () => {
  const appOrigin = 'https://alalei0921.github.io';
  const s = await setup({shipping:true, appOrigin});
  await open(s.page); await state(s.page, 'preview');
  assert.equal(s.handoffs.length, 0);
  await s.page.evaluate(() => window.dispatchEvent(new Event('online')));
  await s.page.locator('#elevatorPreviewToggle').click(); await state(s.page,'preview_paused');
  assert.equal(s.handoffs.length, 0);
  const link = s.page.locator('#elevatorHomeLink');
  assert.equal(await link.getAttribute('referrerpolicy'), 'origin');
  await link.click();
  await s.page.waitForURL('http://192.168.1.136:8788/elevator#*');
  assert.match(new URL(s.page.url()).hash, /^#start=\d{13}-[0-9a-f-]{36}$/);
  assert.deepEqual(s.handoffs, [{origin:'http://192.168.1.136:8788', referer:appOrigin + '/'}]);
  assert.equal(s.requests.length, 0);
  await finish(s);
});

test('shipping offline click only plays the cached preview and coming online never replays it', async () => {
  const s = await setup({shipping:true, init:() => Object.defineProperty(navigator, 'onLine', {value:false, configurable:true})});
  await open(s.page); await state(s.page,'preview');
  assert(await s.page.locator('#elevatorHomeLink').isHidden());
  await s.page.evaluate(() => {
    Object.defineProperty(navigator,'onLine',{value:true, configurable:true});
    window.dispatchEvent(new Event('online'));
  });
  assert(await s.page.locator('#elevatorHomeLink').isVisible());
  assert.deepEqual(s.pings, []); assert.deepEqual(s.handoffs, []); assert.deepEqual(s.requests, []);
  await finish(s);
});

test('closing the pocket during discovery cancels even a late successful bridge response', async () => {
  let release, pingStarted;
  const gate = new Promise(resolve => { release = resolve; });
  const pending = new Promise(resolve => { pingStarted = resolve; });
  const s = await setup({shipping:true, ping:async route => {
    pingStarted();
    await gate;
    await route.fulfill({json:{ok:true,service:'lw5-local-control'},headers:{'Access-Control-Allow-Origin':'*'}});
  }});
  await open(s.page); await pending;
  await s.page.locator('#elevatorClose').click(); release();
  await s.page.waitForLoadState('networkidle');
  assert.equal(new URL(s.page.url()).origin, origin);
  assert.deepEqual(s.handoffs, []); assert.deepEqual(s.requests, []);
  await finish(s);
});

test('panel button submission is labelled sent without inventing an elevator receipt', async () => {
  const s=await setup({api:reply('submitted', {commandSent:true})});
  await open(s.page); await state(s.page,'submitted');
  assert.match(await s.page.locator('#elevatorTitle').innerText(), /已向中控发送/);
  assert.match(await s.page.locator('#elevatorDetail').innerText(), /11 楼/);
  assert(await s.page.locator('#elevatorAction').isDisabled());
  assert.match(posts(s)[0].input.requestId, /^\d{13}-[0-9a-f-]{36}$/);
  await finish(s);
});

test('unconfigured capability and unavailable/malformed preflight never POST', async () => {
  for (const data of [{protocol:1,mode:'unconfigured',canCall:false}, {ok:true}, {...ready,supportsIdempotency:false}, {...ready,mode:'real'}]) {
    const s = await setup({api:route => route.fulfill({json:data})});
    await open(s.page); await state(s.page, data.mode === 'unconfigured' ? 'not_configured' : 'unavailable');
    assert.equal(posts(s).length,0); await finish(s);
  }
});

test('known disconnected panel is distinct from an unverified call and never POSTs', async () => {
  const s=await setup({api:route=>route.fulfill({json:{protocol:1,mode:'unconfigured',canCall:false,code:'PANEL_NOT_CONNECTED'}})});
  await open(s.page);await state(s.page,'panel_disconnected');
  assert.match(await s.page.locator('#elevatorConnection').innerText(),/中控暂未连接/);
  await s.page.locator('#elevatorAction').click();
  await s.page.waitForFunction(()=>!document.querySelector('#elevatorAction').disabled);
  assert.equal(posts(s).length,0);await finish(s);
});

test('disabled resident-panel channel reads diagnostics without treating a visible entry as callable', async () => {
  for(const connected of [false,true]){
    const s=await setup({api:(route,url)=>route.fulfill({json:url.pathname.endsWith('/capabilities')?{protocol:1,mode:'unconfigured',canCall:false,candidateChannel:'resident_panel_ui'}:{protocol:1,mode:'unconfigured',canCall:false,code:connected?'PANEL_ENTRY_VISIBLE_UNVERIFIED':'PANEL_NOT_CONNECTED',panel:{connection:connected?'device':'disconnected'}}})});
    await open(s.page);await state(s.page,connected?'panel_unverified':'panel_disconnected');
    assert.equal(posts(s).length,0);assert(s.requests.some(r=>r.path.endsWith('/panel-status')));
    await finish(s);
  }
});

test('one hidden pocket badge tracks the unchanged artwork with a usable touch target', async () => {
  for(const viewport of [{width:320,height:568},{width:390,height:844},{width:844,height:390},{width:1365,height:900}]){
    const s=await setup({classic:true,disabled:true,viewport});
    await s.page.locator('#elevatorLaunch').scrollIntoViewIfNeeded();
    const g=await s.page.evaluate(()=>{
      const button=document.querySelector('#elevatorLaunch'),b=button.getBoundingClientRect(),body=document.body.getBoundingClientRect(),card=document.querySelector('main.card').getBoundingClientRect();
      return {count:document.querySelectorAll('#elevatorLaunch').length,x:b.x+scrollX,y:b.y+scrollY,w:b.width,h:b.height,sceneW:body.width,sceneH:body.height,cardBottom:card.bottom+scrollY,badge:getComputedStyle(button).backgroundColor,label:button.getAttribute('aria-label'),background:getComputedStyle(document.body,'::before').backgroundPosition};
    });
    assert.equal(g.count,1);assert(g.w>=48&&g.h>=48);assert.equal(g.badge,'rgba(0, 0, 0, 0)');assert.match(g.label,/口袋.*电梯/);
    assert(g.y>=g.cardBottom,JSON.stringify(g));
    const imageScale=Math.max(g.sceneW/853,g.sceneH/1280)*1.02;
    const expectedX=g.sceneW/2+(366-426.5)*imageScale;
    const expectedY=g.sceneH*1.01-164*imageScale;
    assert(Math.abs(g.x+g.w/2-expectedX)<2&&Math.abs(g.y+g.h/2-expectedY)<2,JSON.stringify(g));
    await open(s.page);await state(s.page,'not_configured');
    await finish(s);
  }
});

test('only matching receipt confirms acceptance; UI labels simulation and does not claim arrival', async () => {
  const s = await setup();
  await open(s.page); await state(s.page,'accepted');
  assert.match(await s.page.locator('#elevatorTitle').innerText(), /模拟.*已受理/);
  assert.match(await s.page.locator('#elevatorSimulation').innerText(), /不会呼叫真实电梯/);
  assert.match(await s.page.locator('#elevatorReceipt').innerText(), /SIM-RECEIPT/);
  assert(await s.page.locator('#elevatorAction').isDisabled());
  await s.page.locator('#elevatorClose').click(); await open(s.page);
  await state(s.page,'accepted'); assert.equal(posts(s).length,1);
  await s.page.reload(); await open(s.page); await state(s.page,'accepted');
  assert.equal(posts(s).length,1); await finish(s);
});

test('animation and repeated taps cannot complete or duplicate an in-flight request', async () => {
  let pending;
  const s = await setup({reducedMotion:'no-preference',api:async(route,url) => {
    if(url.pathname.endsWith('/capabilities')) return route.fulfill({json:ready});
    pending = route;
  }});
  await open(s.page); await state(s.page,'calling');
  await s.page.waitForTimeout(2200);
  assert.equal(await s.page.locator('.elevator-sheet').getAttribute('data-state'),'calling');
  assert.equal(await s.page.locator('[aria-valuenow]').count(),0);
  await s.page.locator('#elevatorClose').click();
  await s.page.locator('#elevatorLaunch').evaluate(button => {button.click();button.click();button.click();});
  assert.equal(posts(s).length,1);
  await pending.fulfill({status:202,json:{protocol:1,mode:'simulation',requestId:posts(s)[0].input.requestId,status:'accepted',receipt:{id:'SIM-ONCE',acceptedAt:new Date().toISOString()}}});
  await state(s.page,'accepted'); await finish(s);
});

test('false success, wrong request, wrong mode, bad JSON and HTTP failures stay unknown', async () => {
  const bad = [{ok:true}, {status:'accepted'}, {status:'accepted',requestId:'different-request-id',receipt:{id:'SIM',acceptedAt:new Date().toISOString()}}, {status:'accepted',mode:'real',receipt:{id:'SIM',acceptedAt:new Date().toISOString()}}, {status:'accepted',http:500,receipt:{id:'SIM',acceptedAt:new Date().toISOString()}}];
  for (const value of bad) {
    const s = await setup({api:reply('unknown',value)});
    await open(s.page); await state(s.page,'unknown');
    assert.equal(posts(s).length,1); await finish(s);
  }
  const s = await setup({api:(route,url) => route.fulfill(url.pathname.endsWith('/capabilities') ? {json:ready} : {status:200,contentType:'text/html',body:'OK'})});
  await open(s.page); await state(s.page,'unknown'); await finish(s);
});

test('explicit rejection is distinct from an unconfirmed network result', async () => {
  const s = await setup({api:reply('rejected',{http:409,code:'RESIDENT_NOT_AUTHORIZED'})});
  await open(s.page); await state(s.page,'rejected');
  assert.match(await s.page.locator('#elevatorTitle').innerText(), /未受理/);
  assert(await s.page.locator('#elevatorAction').isEnabled());
  await finish(s);
});

test('timeout is persisted; reopening and reloading cannot retry; result lookup only GETs', async () => {
  const s = await setup({api:async(route,url,input) => {
    if(url.pathname.endsWith('/capabilities')) return route.fulfill({json:ready});
    if(input) return; // Deliberately leave the command response unresolved.
    return route.fulfill({json:{protocol:1,mode:'simulation',requestId:url.pathname.split('/').at(-1),status:'unknown'}});
  }});
  await s.page.clock.install();
  await open(s.page); await state(s.page,'calling');
  await s.page.clock.fastForward(12500); await state(s.page,'unknown');
  await s.page.locator('#elevatorClose').click(); await open(s.page); await state(s.page,'unknown');
  await s.page.reload(); await open(s.page); await state(s.page,'unknown');
  await s.page.locator('#elevatorAction').click();
  await s.page.waitForFunction(() => document.querySelector('.elevator-sheet').dataset.state === 'unknown' && !document.querySelector('#elevatorAction').disabled);
  assert.equal(posts(s).length,1);
  assert(s.requests.some(r => r.method === 'GET' && /\/calls\//.test(r.path)));
  await finish(s);
});

test('refreshing during dispatch keeps the pending request and does not send a second command', async () => {
  const s = await setup({api:async(route,url) => { if(url.pathname.endsWith('/capabilities')) return route.fulfill({json:ready}); }});
  await open(s.page); await state(s.page,'calling');
  await s.page.reload(); await open(s.page); await state(s.page,'unknown');
  assert.equal(posts(s).length,1); await finish(s);
});

test('a later correlated receipt resolves unknown using only a status read', async () => {
  const s = await setup({api:async(route,url,input) => {
    if(url.pathname.endsWith('/capabilities')) return route.fulfill({json:ready});
    return route.fulfill({json:{protocol:1,mode:'simulation',requestId:input?.requestId || url.pathname.split('/').at(-1),status:input ? 'unknown' : 'accepted',...(!input ? {receipt:{id:'SIM-LATE',acceptedAt:new Date().toISOString()}} : {})}});
  }});
  await open(s.page); await state(s.page,'unknown');
  await s.page.locator('#elevatorAction').click(); await state(s.page,'accepted');
  assert.equal(posts(s).length,1); assert.equal(s.requests.filter(r=>r.method==='GET' && r.path.includes('/calls/')).length,1);
  await finish(s);
});

test('a second tab shares the pending guard; only one tab can dispatch', async () => {
  const s = await setup({api:async(route,url) => { if(url.pathname.endsWith('/capabilities')) return route.fulfill({json:ready}); }});
  await open(s.page); await state(s.page,'calling');
  const second = await s.context.newPage();
  await second.goto(origin + '/?visual-test=1'); await open(second); await state(second,'unknown');
  assert.equal(posts(s).length,1); await finish(s);
});

test('blocked storage prevents dispatch; failed storage after dispatch preserves uncertainty', async () => {
  const s = await setup({init:() => {Storage.prototype.setItem = () => {throw new Error('blocked');};}});
  await open(s.page); await state(s.page,'unsupported'); assert.equal(posts(s).length,0); await finish(s);
  const t = await setup({init:() => {const original = Storage.prototype.setItem;let n=0;Storage.prototype.setItem=function(key,value){if(key.startsWith('lw5-elevator-') && ++n>1)throw new Error('quota');return original.call(this,key,value);};}});
  await open(t.page); await state(t.page,'unknown');
  assert.equal(posts(t).length,1); await t.page.reload(); await open(t.page); await state(t.page,'unknown');
  assert.equal(posts(t).length,1); await finish(t);
});

test('cross-origin endpoint is rejected and simulation response cannot enter real mode', async () => {
  const s = await setup({apiBase:'https://untrusted.example.invalid/api/elevator/'});
  await open(s.page); await state(s.page,'not_configured'); assert.equal(s.requests.length,0); await finish(s);
  const t = await setup({mode:'real'});
  await open(t.page); await state(t.page,'unavailable'); assert.equal(posts(t).length,0); await finish(t);
});

test('dialog fits phone, landscape and desktop, traps focus and respects reduced motion', async () => {
  for(const viewport of [{width:320,height:568},{width:390,height:844},{width:844,height:390},{width:1365,height:900}]) {
    const s = await setup({disabled:true,viewport});
    await open(s.page); await state(s.page,'not_configured');
    const bounds = await s.page.locator('#elevatorDialog').boundingBox();
    assert(bounds.x>=0 && bounds.y>=0 && bounds.x+bounds.width<=viewport.width+1 && bounds.y+bounds.height<=viewport.height+1);
    const geometry = await s.page.locator('#elevatorDialog').evaluate(d => ({scroll:d.scrollWidth,width:d.clientWidth,animation:getComputedStyle(d).animationName}));
    assert(geometry.scroll<=geometry.width+1); assert.equal(geometry.animation,'none');
    await s.page.keyboard.press('Tab');
    assert(await s.page.evaluate(() => document.querySelector('#elevatorDialog').contains(document.activeElement)));
    if(process.env.SCREENSHOT_DIR){await fs.mkdir(process.env.SCREENSHOT_DIR,{recursive:true});await s.page.screenshot({path:path.join(process.env.SCREENSHOT_DIR,`elevator-unconfigured-${viewport.width}.png`)});}
    await s.page.keyboard.press('Escape'); assert(await s.page.locator('#elevatorDialog').isHidden());
    await finish(s);
  }
});

test('shipping preview is local, pausable and never invents a receipt or arrival', async () => {
  const s = await setup({classic:true,disabled:true,reducedMotion:'no-preference'});
  await s.page.clock.install();
  await open(s.page); await state(s.page,'preview');
  await s.page.clock.fastForward(90000);
  assert.equal(s.requests.length,0);
  assert(await s.page.locator('#elevatorReceipt').isHidden());
  assert.match(await s.page.locator('#elevatorSimulation').innerText(),/动画预览.*不会呼叫真实/);
  assert.doesNotMatch(await s.page.locator('#elevatorDialog').innerText(),/已受理|已到达|呼叫成功/);
  await s.page.locator('#elevatorPreviewToggle').click(); await state(s.page,'preview_paused');
  assert.equal(await s.page.locator('#elevatorAscent').getAttribute('data-render-mode'),'paused');
  await s.page.locator('#elevatorPreviewToggle').click(); await state(s.page,'preview');
  await s.page.locator('#elevatorReduceMotion').check();
  assert.equal(await s.page.locator('#elevatorAscent').getAttribute('data-render-mode'),'reduced');
  assert.equal(s.requests.length,0);
  await s.page.reload();await open(s.page);await state(s.page,'preview');
  assert(await s.page.locator('#elevatorReduceMotion').isChecked());
  assert.equal(s.requests.length,0);await finish(s);
});

test('network recovery cannot convert a preview into a call; verified capability still requires a new click', async () => {
  let connected=false;
  const s=await setup({mode:'real',api:(route,url,input)=>route.fulfill({json:url.pathname.endsWith('/capabilities') ? (connected?{...ready,mode:'real'}:{protocol:1,mode:'unconfigured',canCall:false}) : {protocol:1,mode:'real',requestId:input.requestId,status:'accepted',receipt:{id:'TEST-ONLY',acceptedAt:new Date().toISOString()}}})});
  await open(s.page);await state(s.page,'preview');
  const reads=s.requests.length;connected=true;
  await s.page.evaluate(()=>{window.dispatchEvent(new Event('online'));document.querySelector('#elevatorLaunch').click();document.querySelector('#elevatorLaunch').click();});
  assert.equal(s.requests.length,reads);assert.equal(posts(s).length,0);
  assert.match(await s.page.locator('#elevatorConnection').innerText(),/仍为预览/);
  await s.page.locator('#elevatorAction').click();await state(s.page,'ready');
  assert.equal(posts(s).length,0);
  assert.equal(await s.page.locator('#elevatorAction').innerText(),'真实呼叫电梯');
  await s.page.locator('#elevatorAction').click();await state(s.page,'accepted');
  assert.equal(posts(s).length,1);await finish(s);
});

test('a connected but unverified panel stays in preview after an explicit connection check',async()=>{
  const s=await setup({api:(route,url)=>route.fulfill({json:url.pathname.endsWith('/capabilities')?{protocol:1,mode:'unconfigured',canCall:false,candidateChannel:'resident_panel_ui'}:{protocol:1,mode:'unconfigured',canCall:false,code:'PANEL_ENTRY_VISIBLE_UNVERIFIED',panel:{connection:'device'}}})});
  await open(s.page);await state(s.page,'panel_unverified');
  await s.page.locator('#elevatorAction').click();await state(s.page,'panel_unverified');
  assert.equal(posts(s).length,0);await finish(s);
});

test('closing during preflight invalidates its call intent even if the service later becomes ready',async()=>{
  let pending;
  const s=await setup({api:route=>{pending=route;}});
  await open(s.page);await state(s.page,'checking');
  await s.page.locator('#elevatorClose').click();
  await pending.fulfill({json:ready});
  await s.page.waitForFunction(()=>document.querySelector('.elevator-sheet').dataset.state==='preview');
  assert.equal(posts(s).length,0);await finish(s);
});

test('offline preview makes no request; reconnect and storage events remain non-dispatching',async()=>{
  const s=await setup({init:()=>Object.defineProperty(navigator,'onLine',{get:()=>false,configurable:true})});
  await open(s.page);await state(s.page,'preview');assert.equal(s.requests.length,0);
  await s.page.evaluate(()=>{
    Object.defineProperty(navigator,'onLine',{get:()=>true,configurable:true});
    window.dispatchEvent(new Event('online'));
    window.dispatchEvent(new StorageEvent('storage',{key:'lw5-elevator-v1:simulation:/api/elevator/'}));
  });
  await s.page.locator('#elevatorPreviewToggle').click();await state(s.page,'preview_paused');
  assert.equal(s.requests.length,0);await finish(s);
});

test('a network switch during a sent call preserves unknown and never offers preview instead',async()=>{
  const s=await setup({api:(route,url)=>{if(url.pathname.endsWith('/capabilities'))return route.fulfill({json:ready});}});
  await s.page.clock.install();await open(s.page);await state(s.page,'calling');
  await s.page.evaluate(()=>{window.dispatchEvent(new Event('offline'));window.dispatchEvent(new Event('online'));});
  await s.page.clock.fastForward(12500);await state(s.page,'unknown');
  assert(await s.page.locator('#elevatorPreviewToggle').isHidden());
  assert.equal(posts(s).length,1);await finish(s);
});

test('capabilities are rechecked after leaving preview and cannot remain armed through offline',async()=>{
  let connected=false;
  const s=await setup({api:route=>route.fulfill({json:connected?ready:{protocol:1,mode:'unconfigured',canCall:false}})});
  await open(s.page);await state(s.page,'preview');connected=true;
  await s.page.locator('#elevatorAction').click();await state(s.page,'ready');
  await s.page.evaluate(()=>window.dispatchEvent(new Event('offline')));await state(s.page,'preview');
  connected=false;
  await s.page.locator('#elevatorAction').click();await state(s.page,'preview');
  assert.equal(posts(s).length,0);await finish(s);
});

test('disconnecting during preflight cancels the original call intent even after reconnect',async()=>{
  let pending;
  const s=await setup({api:route=>{pending=route;}});
  await open(s.page);await state(s.page,'checking');
  await s.page.evaluate(()=>{window.dispatchEvent(new Event('offline'));window.dispatchEvent(new Event('online'));});
  await state(s.page,'preview');
  await pending.fulfill({json:ready});
  await s.page.waitForFunction(()=>!document.querySelector('#elevatorAction').disabled);
  await state(s.page,'preview');assert.equal(posts(s).length,0);await finish(s);
});


test('ascent visibly animates, freezes when paused/reduced/closed and stays decorative',async()=>{
  const s=await setup({classic:true,disabled:true,reducedMotion:'no-preference'});
  await open(s.page);await state(s.page,'preview');
  const pixels=()=>s.page.locator('#elevatorAscent').evaluate(c=>c.toDataURL());
  await s.page.waitForFunction(()=>document.querySelector('#elevatorAscent').dataset.renderMode==='running');
  const first=await pixels();await s.page.waitForTimeout(1600);assert.notEqual(await pixels(),first);
  await s.page.locator('#elevatorPreviewToggle').click();
  await s.page.waitForFunction(()=>document.querySelector('#elevatorAscent').dataset.renderMode==='paused');
  const paused=await pixels();await s.page.waitForTimeout(300);assert.equal(await pixels(),paused);
  await s.page.locator('#elevatorPreviewToggle').click();
  await s.page.locator('#elevatorReduceMotion').check();
  await s.page.waitForFunction(()=>document.querySelector('#elevatorAscent').dataset.renderMode==='reduced');
  const reduced=await pixels();await s.page.waitForTimeout(300);assert.equal(await pixels(),reduced);
  await s.page.locator('#elevatorReduceMotion').uncheck();
  await s.page.locator('#elevatorClose').click();
  await s.page.waitForFunction(()=>document.querySelector('#elevatorAscent').dataset.renderMode==='hidden');
  const closed=await pixels();await s.page.waitForTimeout(300);assert.equal(await pixels(),closed);
  assert.equal(s.requests.length,0);await finish(s);
});

test('ascent honors OS reduced motion and caps the drawing resolution on dense screens',async()=>{
  const s=await setup({classic:true,disabled:true,reducedMotion:'reduce'});
  await open(s.page);await state(s.page,'preview');
  await s.page.waitForFunction(()=>document.querySelector('#elevatorAscent').dataset.renderMode==='reduced');
  const size=await s.page.locator('#elevatorAscent').evaluate(c=>({width:c.width,height:c.height,cssWidth:c.clientWidth,cssHeight:c.clientHeight}));
  assert(size.width<=Math.ceil(size.cssWidth*1.5));assert(size.height<=Math.ceil(size.cssHeight*1.5));
  assert.match(await s.page.locator('#elevatorPhase').innerText(),/静谧/);
  assert.equal(s.requests.length,0);await finish(s);
});

test('cultivator preview unfolds wings, dashes and fades without becoming a call result',async()=>{
  const s=await setup({classic:true,disabled:true,reducedMotion:'no-preference'});
  await s.page.clock.install();await open(s.page);await state(s.page,'preview');
  await s.page.clock.runFor(2200);assert.match(await s.page.locator('#elevatorPhase').innerText(),/风雷展翼/);
  const wings=await s.page.locator('#elevatorAscent').evaluate(c=>c.toDataURL());
  await s.page.clock.runFor(2400);assert.match(await s.page.locator('#elevatorPhase').innerText(),/一线凌空/);
  const dash=await s.page.locator('#elevatorAscent').evaluate(c=>c.toDataURL());assert.notEqual(wings,dash);
  // Pause while the rings are breaking apart: particles must freeze exactly and
  // resume the same flight without creating any device state or extra timer.
  await s.page.clock.runFor(500);
  await s.page.locator('#elevatorPreviewToggle').click();await state(s.page,'preview_paused');
  const impact=await s.page.locator('#elevatorAscent').evaluate(c=>c.toDataURL());
  await s.page.clock.runFor(400);assert.equal(await s.page.locator('#elevatorAscent').evaluate(c=>c.toDataURL()),impact);
  await s.page.locator('#elevatorPreviewToggle').click();await state(s.page,'preview');
  await s.page.clock.runFor(800);assert.match(await s.page.locator('#elevatorPhase').innerText(),/气浪回响/);
  await s.page.clock.runFor(2000);assert.match(await s.page.locator('#elevatorPhase').innerText(),/天际余辉/);
  await state(s.page,'preview');assert.equal(s.requests.length,0);
  assert(await s.page.locator('#elevatorReceipt').isHidden());
  assert.doesNotMatch(await s.page.locator('#elevatorTitle').innerText(),/成功|受理|到达/);
  await finish(s);
});


test('a missing light atlas falls back without breaking preview or calling a device',async()=>{
  const s=await setup({classic:true,disabled:true,noLightAtlas:true,reducedMotion:'no-preference'});
  await open(s.page);await state(s.page,'preview');
  await s.page.waitForFunction(()=>document.querySelector('#elevatorAscent').dataset.renderMode==='running');
  assert.equal(await s.page.evaluate(()=>typeof window.LW5ParticleLight),'undefined');
  const before=await s.page.locator('#elevatorAscent').evaluate(c=>c.toDataURL());
  await s.page.waitForTimeout(200);
  assert.notEqual(await s.page.locator('#elevatorAscent').evaluate(c=>c.toDataURL()),before);
  await s.page.locator('#elevatorPreviewToggle').click();await state(s.page,'preview_paused');
  assert.equal(s.requests.length,0);await finish(s);
});


test('scene depth preserves occlusion as a particle crosses behind and in front of a body',async()=>{
  const s=await setup({classic:true,disabled:true});
  const colors=await s.page.evaluate(()=>{
    const c=document.createElement('canvas');c.width=c.height=8;const ctx=c.getContext('2d');
    const queue=new window.LW5DepthScene(8),result=[];
    for(const depth of [-.3,.3,-.1]){
      ctx.clearRect(0,0,8,8);queue.reset();
      // Intentionally submit foreground first and leave the context additive.
      // The compositor must still use current depth and preserve opaque surfaces.
      const particle=queue.add('particle',depth);particle.color='#00aaff';
      const body=queue.add('body',0);body.color='#cc3300';
      const distant=queue.add('remote glow',-.8);distant.color='#ffffff';
      ctx.globalCompositeOperation='lighter';
      queue.render(ctx,item=>{ctx.fillStyle=item.color;ctx.fillRect(0,0,8,8);});
      result.push(Array.from(ctx.getImageData(4,4,1,1).data));
    }
    return result;
  });
  assert.deepEqual(colors,[[204,51,0,255],[0,170,255,255],[204,51,0,255]]);
  assert.equal(s.requests.length,0);await finish(s);
});

test('missing depth compositor keeps the static visual fallback and preview safe',async()=>{
  const s=await setup({classic:true,disabled:true,noDepthScene:true,reducedMotion:'no-preference'});
  await open(s.page);await state(s.page,'preview');
  assert.equal(await s.page.locator('#elevatorAscent').getAttribute('data-render-mode'),'fallback');
  assert.equal(await s.page.locator('.ascent-rendered').count(),0);
  await s.page.locator('#elevatorPreviewToggle').click();await state(s.page,'preview_paused');
  assert.equal(s.requests.length,0);await finish(s);
});

test('felt lift stays at its destination label and never sends a request after a scripted click or network return', async () => {
  const s = await setup({shipping:true,init:()=>Object.defineProperty(navigator,'onLine',{value:false,configurable:true})});
  await s.page.locator('#elevatorLaunch').evaluate(node => node.click());
  assert(await s.page.locator('#elevatorDialog').isHidden());
  await open(s.page); await state(s.page,'preview');
  assert(await s.page.locator('#elevatorDialog .felt-cabin').isVisible());
  assert.equal(await s.page.locator('#elevatorAscent').count(),0);
  assert.equal(await s.page.locator('#elevatorDialog .elevator-art strong').textContent(),'11 F');
  assert.match(await s.page.locator('#elevatorDetail').innerText(),/不会呼叫/);
  assert.equal(s.requests.length+s.handoffs.length+s.pings.length,0);
  await finish(s);
});
