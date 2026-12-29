// Route even the loopback URL to static fixtures. Never start a device service.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');

const root = path.resolve(__dirname, '..');
const base = 'http://127.0.0.1:4175/lw5-wheel/';
const layout = 'lw5.home.layout.v1';
const mime = {
  '.js': 'text/javascript', '.html':'text/html', '.css':'text/css', '.txt':'text/plain',
  '.webp':'image/webp', '.jpg':'image/jpeg', '.png':'image/png', '.svg':'image/svg+xml',
  '.woff2':'font/woff2', '.m4a':'audio/mp4', '.mp3':'audio/mpeg'
};
let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

async function scenario(run, {deviceTime, serverTime, age=0} = {}) {
  const context = await browser.newContext({
    viewport:{width:390, height:844}, hasTouch:true, isMobile:true, timezoneId:'Asia/Shanghai',
    reducedMotion:'reduce', serviceWorkers:'block'
  });
  context.setDefaultTimeout(6000);
  const forbidden = [], errors = [];
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (request.method() === 'GET' && /^http:\/\/(?:192\.168\.1\.(?:105|136)|5damidemac-mini\.local):8788\/api\/ping\?ts=\d+$/.test(url.href)) return route.abort();
    if (request.method() !== 'GET' || !url.href.startsWith(base) || url.pathname.includes('/api/')) {
      forbidden.push(request.method() + ' ' + url.pathname);
      return route.abort();
    }
    const rel = url.pathname.slice(new URL(base).pathname.length);
    const file = path.resolve(root, rel || '.', !rel || rel.endsWith('/') ? 'index.html' : '');
    if (!file.startsWith(root + path.sep)) return route.abort();
    try {
      let body = await fs.readFile(file);
      // Resolve GitHub Pages' checked-in Jekyll include for the direct-entry URL.
      if (['felt.html','duo.html'].includes(rel) && body.toString().includes('{% include_relative index.html %}')) {
        body = await fs.readFile(path.join(root,'index.html'));
      }
      const headers = rel==='felt/time.txt' && serverTime ? {date:new Date(serverTime).toUTCString(),age:String(age)} : {};
      return route.fulfill({status:200,headers,contentType:mime[path.extname(file)] || 'application/octet-stream',body});
    } catch {
      return route.fulfill({status:404,body:'Missing local fixture'});
    }
  });
  const p = await context.newPage();
  if (deviceTime) await p.clock.setFixedTime(new Date(deviceTime));
  p.on('pageerror', e => errors.push(e.message));
  try {
    await p.goto(base);
    await run(p);
    assert.deepEqual(forbidden, []);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

test('five actions, status, house, tools and update stay on screen when folded or rotated',()=>scenario(async p=>{
  assert.equal((await p.locator('h1').textContent()).trim(), 'Lw&5之家');
  assert.equal(await p.locator('#shortcuts,#shortcutSheet').count(),0);
  assert.equal(await p.locator('header #updateBtn').count(),1);
  assert.deepEqual(await p.locator('.quick .quick-btn').allTextContents().then(all=>all.map(t=>t.trim())),['全屋开灯','睡觉','遮阳帘升起','遮阳帘降下','工作台']);
  const studio = p.locator('main .quick a#studioLaunch.quick-btn[target="_top"]');
  assert.equal(await studio.count(), 1);
  assert.equal(await studio.locator('img').getAttribute('src'), './felt/studio.svg');
  assert(await studio.evaluate(a => ['http:', 'https:'].includes(a.protocol) && a.origin !== location.origin));
  for(const [width,height] of [[320,568],[360,740],[390,844],[430,932],[650,850],[716,784],[805,715],[700,700],[1024,768],[568,320],[844,390],[932,430],[1440,900]]){
    await p.setViewportSize({width,height});
    const problems=await p.evaluate(async()=>{
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
      const missing=[];
      if(document.documentElement.scrollWidth>innerWidth||document.documentElement.scrollHeight>innerHeight)missing.push(['overflow',innerWidth,innerHeight,document.documentElement.scrollWidth,document.documentElement.scrollHeight]);
      for(const id of ['lightsOnLaunch','sleepLaunch','shadeUp','shadeDown','studioLaunch','homeConnection','updateBtn','dogCalendarLaunch','toolboxLaunch','drawdownOpen','houseLaunch','sunPress','sceneTime']){
        const el=document.getElementById(id),r=el.getBoundingClientRect();
        if(r.width<22||r.height<16||r.right>innerWidth+1||r.bottom>innerHeight+1||r.x<0||r.y<0||!el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))missing.push(id);
      }
      return missing;
    });
    assert.deepEqual(problems,[],width+'x'+height);
  }
}));

test('house and toolbox preserve the original controls, tools and scenes', () => scenario(async p => {
  const house=p.locator('#houseLaunch'), room=p.locator('#houseDialog');
  assert(await room.isHidden());
  await house.click();
  assert(await room.isVisible());
  assert.deepEqual(await room.locator('a').evaluateAll(items=>items.map(a=>a.getAttribute('href'))),['hyperion','aurora','chione','panel-mute'].map(x=>'./smart-home/'+x+'.html'));
  await p.keyboard.press('Escape');
  await room.waitFor({state:'hidden'});
  assert(await house.evaluate(el=>el===document.activeElement));
  const opener = p.locator('#toolboxLaunch'), sheet = p.locator('#toolboxDialog');
  assert(await sheet.isHidden());
  await opener.click();
  assert(await sheet.isVisible());
  assert.equal(await sheet.locator('a[href="./smart-home/lights-demo.html"]').count(),1);
  for(const selector of ['#supplementLaunch','.toolbox-grid > #elevatorLaunch:last-child','[data-tool=travel]','[data-tool=wheel]','[data-tool=stock]','[data-tool=conflict]','[data-tool=islands]','#theme','#musicBtn','#startOrbit']) {
    assert(await sheet.locator(selector).isVisible(),selector);
  }
  await p.keyboard.press('Escape');
  await sheet.waitFor({state:'hidden'});
  assert(await opener.evaluate(el => el===document.activeElement));
  await opener.click();
  await sheet.locator('#supplementLaunch').click();
  await sheet.waitFor({state:'hidden'});
  assert(await p.locator('#supplementDialog').isVisible());
  await p.locator('#supplementClose').click();
  await opener.click();
  await sheet.locator('[data-tool=conflict]').click();
  await p.waitForURL(base+'#conflict');
  assert(await sheet.isHidden());
  assert(await p.locator('#toolOverlay.show').isVisible());
  await p.locator('#toolClose').click();
  await p.waitForURL(base);
  await p.goto(base+'?visual-test=1');
  await opener.click();
  await sheet.locator('#startOrbit').click();
  await sheet.waitFor({state:'hidden'});
  await p.locator('#nebulaOverlay.expanded').waitFor();
  await p.locator('#nebulaBack').click();
  await p.locator('#nebulaOverlay[aria-hidden="true"]').waitFor({ state:'attached' });
}));

test('classic selection persists across visits and both routes return to the felt home without resetting data',()=>scenario(async p=>{
  await p.evaluate(()=>localStorage.setItem('test.unrelated', 'unchanged'));
  await p.locator('.classic-link').click();
  await p.waitForURL(base+'classic.html');
  const preference = () => p.evaluate(k => localStorage.getItem(k), layout);
  assert.equal(await preference(),'classic');
  await p.goto(base);
  await p.waitForURL(base+'classic.html');
  assert(await p.locator('#returnToFelt').isVisible());
  assert.equal(await p.locator('main a[href*="dog-calendar"]').count(), 0);
  assert.equal(await p.locator('a[href*="dog-calendar"]').count(), 1);
  for (const [width,height] of [[320,568],[360,640],[390,844],[430,932],[844,390],[1440,900]]) {
    await p.setViewportSize({width,height});
    const [dog,bulb,pill,box,card] = await p.evaluate(() => ['#dogCalendarLaunch','#lightsOnLaunch',
      '#supplementLaunch','#toolboxLaunch','main'].map(s=>document.querySelector(s).getBoundingClientRect().toJSON()));
    assert.equal(dog.width,56); assert.equal(dog.height,56);
    assert.equal(dog.left,bulb.left);
    assert.equal(bulb.top-dog.bottom,12);
    assert.equal(pill.top-bulb.bottom,12);
    assert(box.right<=card.left||box.top>=card.bottom||box.bottom<=card.top);
  }
  await p.setViewportSize({width:390,height:844});
  await p.locator('#returnToFelt').click();
  await p.locator('body.felt-home').waitFor();
  assert.equal(await preference(),null);
  await p.reload();
  assert(await p.locator('#toolboxLaunch').isVisible());
  await p.goto(base+'classic.html');
  assert.equal(await preference(),'classic');
  await p.goto(base+'duo.html');
  assert(await p.locator('#shadeDown').isVisible());
  assert.equal(await preference(),null);
  await p.goto(base+'classic.html');
  await p.goto(base+'felt.html');
  assert(await p.locator('#toolboxLaunch').isVisible());
  assert.equal(await preference(),null);
  assert.equal(await p.evaluate(()=>localStorage.getItem('test.unrelated')), 'unchanged');
}));

test('the scene selector displays all four local panoramas and returns to Beijing time',()=>scenario(async p=>{
  const scene = async name => p.waitForFunction(name => {
    const image=document.querySelector('#skyImage');
    return image.complete && image.naturalWidth>0 && new URL(image.src).pathname.endsWith('/felt/'+name+'.webp');
  },name);
  await scene('noon');
  for (const name of ['evening','night','noon','spring','auto']) {
    await p.locator('#sceneTime').click();
    await p.locator('#timeSheet [data-scene="'+name+'"]').click();
    await p.locator('#timeSheet').waitFor({state:'hidden'});
    await scene(name==='auto'?'noon':name);
  }
}, {deviceTime:'2026-12-12T04:00:00Z'}));

test('server clock corrects a wrong phone clock and changes scenes on resume; stale samples are ignored', async()=>{
  const offset = {deviceTime:'2026-12-12T00:00:00Z',serverTime:'2026-12-12T08:59:00Z'};
  await scenario(async p=>{
    const verify = async (stamp, name) => {
      await p.waitForFunction(([stamp, name]) => {
        const image = document.querySelector('#skyImage');
        return document.querySelector('#today').textContent.includes(stamp) &&
          image.complete && image.naturalWidth > 0 && image.src.endsWith('/felt/'+name+'.webp');
      }, [stamp,name]);
    };
    await verify('16:59','noon');
    await p.clock.setFixedTime(new Date('2026-12-12T00:02:00Z'));
    await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
    await verify('17:01','evening');
  },offset);
  await scenario(async p=>{
    assert.match(await p.locator('#today').textContent(),/08:00/);
    assert.match(await p.locator('#skyImage').getAttribute('src'),/spring\.webp$/);
  },{...offset,age:300});
});

test('the balloon covers the entire visible display and insets only the close control',()=>scenario(async p=>{
  // Exercise the viewport fallback without relying on a system fullscreen grant.
  await p.evaluate(()=>{
    Object.defineProperty(document,'fullscreenEnabled',{value:false,configurable:true});
    document.documentElement.style.setProperty('--right','113px');
    document.documentElement.style.setProperty('--inset','84px');
  });
  await p.setViewportSize({width:1280,height:900});
  await p.locator('#limenLaunch').tap();
  await p.locator('#limenFilm:not(.loading) canvas').waitFor({timeout:12000});
  for(const [width,height] of [[1280,900],[900,1280],[390,844],[844,390],[1280,900]]){
    await p.setViewportSize({width,height});
    await p.waitForFunction(()=>{
      const c=document.querySelector('#limenFilm canvas');
      if(!c)return false;
      const r=c.getBoundingClientRect(),v=window.visualViewport;
      return Math.abs(r.width-v.width)<1 && Math.abs(r.height-v.height)<1 &&
        Math.abs(r.x-v.offsetLeft)<1 && Math.abs(r.y-v.offsetTop)<1;
    });
    const close=await p.locator('#limenFilm button').boundingBox();
    assert(close.y>=84 && close.x+close.width<=width-113);
  }
  await p.locator('#limenFilm button').tap();
  await p.locator('#limenFilm').waitFor({state:'hidden'});
  assert.equal(await p.locator('#limenFilm canvas').count(),0);
}));
