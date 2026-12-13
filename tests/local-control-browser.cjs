// All requests are fulfilled/aborted in memory. No web server or device access.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');
const root = path.resolve(__dirname, '..');
const origin = 'http://127.0.0.1:4175';
const knownOrigins = ['192.168.1.105','192.168.1.136','5damidemac-mini.local'].map(host=>'http://'+host+':8788');
let browser;
test.before(async () => { browser = await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}); });
test.after(async () => { await browser?.close(); });

async function setup({winner='192.168.1.136',width=390,https=false}={}) {
  const base = https ? 'https://app.example.test' : origin;
  const context = await browser.newContext({viewport:{width,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'});
  context.setDefaultTimeout(7000);
  context.setDefaultNavigationTimeout(10000);
  const calls=[],forbidden=[],errors=[],navigations=[];
  await context.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.origin!==base){
      if(url.pathname==='/api/ping' && request.method()==='GET' && knownOrigins.includes(url.origin)){
        calls.push(url.hostname);
        if(url.hostname!==winner)return route.abort('failed');
        return route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':base},body:JSON.stringify({ok:true,service:'lw5-local-control'})});
      }
      if(request.isNavigationRequest() && request.method()==='GET' && ['/sun-mode','/aurora','/wind','/panel-mute','/'].includes(url.pathname) && knownOrigins.includes(url.origin)){
        navigations.push(request.url());
        return route.fulfill({contentType:'text/html',body:'<p>MOCK CONTROLLER — no device code</p>'});
      }
      if(url.hostname==='cdn.jsdelivr.net')return route.fulfill({contentType:'text/javascript',body:''});
      forbidden.push(request.method()+' '+url.origin+url.pathname);return route.abort();
    }
    if(request.method()!=='GET'||url.pathname.includes('/api/')) {forbidden.push(request.method()+' '+url.pathname);return route.abort();}
    const file=path.join(root,url.pathname.endsWith('/')?url.pathname+'index.html':url.pathname);
    const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.png':'image/png','.json':'application/json'};
    try{return route.fulfill({contentType:types[path.extname(file)]||'application/octet-stream',body:await fs.readFile(file)});}
    catch{return route.fulfill({status:404,body:'Missing fixture'});}
  });
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  return {context,page,base,calls,forbidden,errors,navigations};
}

test('classic and visual fixtures never probe on open; normal home only checks the known bridge',async()=>{
  for (const route of ['/classic.html','/?visual-test=1','/']) {
    const s=await setup();
    try {
      await s.page.goto(s.base+route);
      if (route==='/') await s.page.locator('#homeConnection[data-state="online"]').waitFor();
      await s.page.waitForLoadState('networkidle');
      assert.deepEqual(s.calls.slice().sort(),route==='/'?knownOrigins.map(u=>new URL(u).hostname).sort():[],route);
      assert.deepEqual(s.navigations,[]);assert.deepEqual(s.errors,[]);assert.deepEqual(s.forbidden,[]);
    } finally {await s.context.close();}
  }
});

test('the home retries an unverified service with backoff and visibly responds to a tap without commanding devices',{timeout:15000},async()=>{
  const s=await setup({winner:null});
  try {
    const probes=[];
    await s.context.route('**/api/ping?**',route=>{
      const req=route.request(),url=new URL(req.url());
      assert.equal(req.method(),'GET');assert(knownOrigins.includes(url.origin));
      assert.equal(req.postData(),null);probes.push(url.origin);
      return route.fulfill({json:{ok:true,service:probes.length>6?'lw5-local-control':'not-the-bridge'},headers:{'access-control-allow-origin':s.base}});
    });
    const button=s.page.locator('#homeConnection'), message=s.page.locator('#connectionText');
    await s.page.goto(s.base+'/');
    await s.page.locator('#homeConnection[data-indicator="retrying"]').waitFor();
    assert.equal(await message.textContent(),'未能确认中控');
    assert(await s.page.locator('#homeConnection .uncertain').isVisible());
    assert(await s.page.locator('#homeConnection .disconnected').isHidden());
    assert(await s.page.locator('#connectionDirect').isVisible());
    // Wait through two automatic retries before making the controller available.
    await s.page.locator('#homeConnection[data-state="online"]').waitFor({timeout:10000});
    assert.equal(probes.length,9);
    for(let i=0;i<probes.length;i+=3)assert.deepEqual(probes.slice(i,i+3).sort(),knownOrigins.slice().sort());
    const afterSuccess=probes.length;
    await s.page.waitForTimeout(1200);
    assert.equal(probes.length,afterSuccess);
    await button.tap();
    await s.page.waitForTimeout(190);
    assert.equal(await message.innerText(),'正在连接…');
    assert(await message.isVisible());
    assert(!await s.page.locator('#connectionDirect').isVisible());
    await s.page.locator('#homeConnection[data-indicator=online]').waitFor();
    assert.equal(await message.innerText(),'已发现家庭中控');
    assert.equal(probes.length,afterSuccess+3);
    assert.deepEqual(s.navigations,[]);assert.deepEqual(s.errors,[]);assert.deepEqual(s.forbidden,[]);
  } finally {await s.context.close();}
});

test('all preview pages automatically select the current address and fit a small phone',async()=>{
  const s=await setup({width:320});
  try {
    for(const [file,destination] of [['hyperion','/'],['aurora','/aurora'],['chione','/wind'],['panel-mute','/panel-mute']]){
      await s.page.goto(s.base+'/smart-home/'+file+'.html');
      await s.page.waitForFunction(()=>document.querySelector('#localControl').classList.contains('connected'));
      assert.equal(await s.page.locator('#localControl').getAttribute('href'),'http://192.168.1.136:8788'+destination);
      await s.page.locator('.local-connection-help summary').click();
      assert(await s.page.locator('.local-connection-help a').nth(1).isVisible());
      assert(await s.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    }
    assert.deepEqual(s.errors,[]);assert.deepEqual(s.forbidden,[]);
  } finally {await s.context.close();}
});
test('mute entry discovers only the bridge and leaves device state unknown until local navigation',async()=>{
  const s=await setup();
  try {
    await s.page.goto(s.base+'/?visual-test=1');
    await s.page.locator('#houseLaunch').click();
    await s.page.getByRole('link',{name:'打开中控静音设置'}).click();
    await s.page.waitForFunction(()=>document.querySelector('#localControl')?.classList.contains('connected'));
    assert.match(await s.page.locator('#deviceState').innerText(),/尚未读取中控状态/);
    assert.match(await s.page.locator('#status').innerText(),/中控状态请进入后查看/);
    assert.equal(await s.page.getByRole('switch').count(),0);
    assert.equal(new URL(s.page.url()).pathname,'/smart-home/panel-mute.html');
    await s.page.locator('#localControl').click();
    await s.page.waitForURL('http://192.168.1.136:8788/panel-mute');
    assert.match(await s.page.locator('body').innerText(),/MOCK CONTROLLER/);
    assert.deepEqual(s.errors,[]);assert.deepEqual(s.forbidden,[]);
  } finally {await s.context.close();}
});
test('mute entry keeps a direct local link when HTTPS discovery fails and offline never implies muted',async()=>{
  const s=await setup({winner:null,https:true,width:320});
  try {
    await s.page.goto(s.base+'/smart-home/panel-mute.html');
    await s.page.waitForFunction(()=>document.querySelector('#status').textContent.includes('暂未确认'),{},{timeout:6000});
    assert.match(await s.page.locator('#deviceState').innerText(),/尚未读取中控状态/);
    await s.context.setOffline(true);
    await s.page.waitForFunction(()=>document.querySelector('#status').textContent.includes('请先连接家庭 Wi-Fi'));
    assert.equal(await s.page.locator('#localControl').getAttribute('href'),'http://192.168.1.136:8788/panel-mute');
    assert.match(await s.page.locator('#deviceState').innerText(),/尚未读取中控状态/);
    assert(await s.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await s.context.setOffline(false);
    await s.page.locator('#localControl').click();
    await s.page.waitForURL('http://192.168.1.136:8788/panel-mute');
    assert.deepEqual(s.errors,[]);assert.deepEqual(s.forbidden,[]);
  } finally {await s.context.close();}
});
test('home with an old recent-handoff flag still discovers the new IP, then navigates only to a mocked page',async()=>{
  const s=await setup();
  try {
    await s.page.addInitScript(()=>localStorage.setItem('lw5_nebula_recent_local_v1',String(Date.now())));
    await s.page.goto(s.base+'/');await s.page.locator('#sunPress').click();
    await s.page.waitForURL('http://192.168.1.136:8788/sun-mode**');
    assert(s.calls.includes('192.168.1.136')); assert.match(await s.page.locator('body').innerText(),/MOCK CONTROLLER/);
    assert.deepEqual(s.errors,[]);assert.deepEqual(s.forbidden,[]);
  } finally {await s.context.close();}
});
test('blocked HTTPS probes show bounded failure and a direct current-IP link',async()=>{
  const s=await setup({winner:null,https:true});
  try {
    await s.page.goto(s.base+'/smart-home/aurora.html');
    await s.page.waitForFunction(()=>document.querySelector('#status').textContent.includes('暂未确认'),{},{timeout:6000});
    assert.equal(await s.page.locator('#localControl').getAttribute('href'),'http://192.168.1.136:8788/aurora');
    await s.page.locator('#localControl').click();
    await s.page.waitForURL('http://192.168.1.136:8788/aurora');
    assert.match(await s.page.locator('body').innerText(),/MOCK CONTROLLER/);
    assert.deepEqual(s.errors,[]);assert.deepEqual(s.forbidden,[]);
  } finally {await s.context.close();}
});
test('home failure offers usable help; repeated resume events do not navigate away',async()=>{
  const s=await setup({winner:null,width:320});
  try {
    await s.page.goto(s.base+'/');await s.page.locator('#sunPress').click();
    await s.page.waitForFunction(()=>document.querySelector('#nebulaHint').textContent.includes('自动连接未确认'),{},{timeout:7000});
    await s.page.locator('#nebulaOverlay .local-connection-help summary').click();
    assert(await s.page.locator('#nebulaOverlay .local-connection-help a').nth(1).isVisible());
    assert(await s.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await s.page.evaluate(()=>{dispatchEvent(new Event('pageshow'));dispatchEvent(new Event('online'));document.dispatchEvent(new Event('visibilitychange'));});
    assert.equal(await s.page.locator('#nebulaHint').getAttribute('aria-disabled'),'false');
    assert.match(await s.page.locator('#nebulaHint').innerText(),/重新查找/);
    assert(s.page.url().startsWith(s.base));
    if(process.env.SCREENSHOT_DIR){
      await fs.mkdir(process.env.SCREENSHOT_DIR,{recursive:true});
      await s.page.screenshot({path:path.join(process.env.SCREENSHOT_DIR,'home-connection-help-320.png')});
    }
    await s.page.locator('#nebulaOverlay .local-connection-help a').nth(1).click();
    await s.page.waitForURL('http://192.168.1.136:8788/sun-mode**');
    assert.deepEqual(s.errors,[]);assert.deepEqual(s.forbidden,[]);
  } finally {await s.context.close();}
});

test('a stalled verified handoff only changes the light count on a matching controller receipt',{timeout:22000},async()=>{
  const s=await setup();
  try {
    await s.page.emulateMedia({reducedMotion:'reduce'});
    const lights=Array.from({length:9},(_,index)=>({loop:index+1,on:index===2}));
    let requestArrived;
    const writes=[];
    const reply=(route,data)=>route.fulfill({json:data,headers:{'access-control-allow-origin':s.base}});
    await s.context.route('**/sun-mode?**',route=>route.fulfill({status:204}));
    await s.context.route('**/api/status',route=>reply(route,{lights}));
    await s.context.route('**/api/sun-lights/**',route=>{
      writes.push(route.request().method()+' '+new URL(route.request().url()).pathname);
      requestArrived(data=>reply(route,data));
    });
    const p=s.page, step=()=>p.evaluate(()=>window.lw5NebulaControl.step);
    await p.goto(s.base+'/');
    await p.locator('#sunPress').click();
    await p.waitForFunction(()=>document.querySelector('#nebulaStatus').textContent.includes('当前亮着 1'),null,{timeout:12000});
    const swipe = async () => {
      const request = new Promise(resolve=>{requestArrived=resolve;});
      await p.evaluate(()=>window.lw5NebulaControl.move(1));
      return request;
    };
    const first = await swipe();
    assert.deepEqual(writes,['POST /api/sun-lights/9/on']);
    assert.equal(await step(),1);
    lights[8].on=true;
    await first({ok:true,loop:9,on:true,lights});
    await p.waitForFunction(()=>window.lw5NebulaControl.step===2);
    const second = await swipe();
    await second({ok:true,loop:4,on:true,lights});
    await p.waitForFunction(()=>document.querySelector('#nebulaStatus').textContent==='灯光状态未确认');
    assert.equal(await step(),2);
    assert.deepEqual(s.forbidden,[]);
  } finally {await s.context.close();}
});

test('a recent LAN choice stays on the public home until a direct link is tapped',async()=>{
  const s=await setup({https:true,winner:null});
  try {
    const home='http://192.168.1.136:8788/home/',requests=[];
    await s.context.route(home,route=>{
      const req=route.request();
      requests.push([req.method(),req.url(),req.postData()]);
      return route.fulfill({contentType:'text/html',body:'<p>Local mock</p>'});
    });
    const open=()=>s.page.goto(s.base+'/');
    await open();
    const key='lw5.home.lastDirect.v1';
    const old=String(Date.now()-90000);
    await s.page.evaluate(([k,v])=>localStorage.setItem(k,v),[key,old]);
    await open();
    await s.page.locator('#connectionDirect').waitFor();
    await s.page.waitForTimeout(3200);
    assert.equal(s.page.url(),s.base+'/');
    assert.equal(await s.page.locator('#cancelDirect').count(),0);
    assert.deepEqual(requests,[]);
    assert.match(await s.page.locator('#connectionDirect').getAttribute('aria-label'),/跳转/);
    await s.page.locator('#connectionDirect').tap();
    await s.page.waitForURL(home);
    await s.page.goBack();
    await s.page.locator('#connectionDirect').waitFor();
    assert.equal(await s.page.evaluate(k=>localStorage.getItem(k),key),old);
    await s.page.locator('#toolboxLaunch').tap();
    await s.page.locator('.home-lan').tap();
    await s.page.waitForURL(home);
    assert.deepEqual(requests,[['GET',home,null],['GET',home,null]]);
    assert.deepEqual(s.navigations,[]);assert.deepEqual(s.errors,[]);assert.deepEqual(s.forbidden,[]);
  }finally{await s.context.close();}
});
