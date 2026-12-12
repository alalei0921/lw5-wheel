// Fictional data only. All calendar requests are intercepted; device traffic is forbidden.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'..'),{chromium}=require('playwright');
const RPC='https://lrtglriomkxjxmxpzivj.supabase.co/functions/v1/lw5-dog-calendar/';
const KEY='synthetic-auto-dog-test-only',REMEMBER='lw5.calendar.private-access.v1',SLOT='lw5.calendar.today-icon.v1';
const state=(mood)=>({version:2,personal:true,configured:true,customSpans:false,anchor:'',starts:[],spans:[5,7,3,13],moods:mood?{'2026-11-21':mood}:{}});
let browser,server,base;
test.before(async()=>{
 server=http.createServer(async(req,res)=>{let n=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(n.endsWith('/'))n+='index.html';if(n.includes('..'))return res.end();try{const f=path.join(root,n);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp'})[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'});res.end(await fs.readFile(f));}catch{res.writeHead(404);res.end();}});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));base='http://127.0.0.1:'+server.address().port+'/';browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
});
test.after(async()=>{await browser?.close();await new Promise(ok=>server?.close(ok));});
async function scenario(run,{remember=true,initial=state('good'),hold=false,controlled=false,failure=0}={}){
 const cloud={revision:1,state:initial},calls=[],errors=[],blocked=[],pending=[];
 const c=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Asia/Shanghai',serviceWorkers:'block',reducedMotion:'reduce'});
 const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));await p.clock.setFixedTime(new Date('2026-11-21T04:00:00Z'));
 await p.addInitScript(({remember,KEY,REMEMBER,controlled,RPC,SLOT})=>{
  if(remember&&!sessionStorage.getItem('qa-initialized'))localStorage.setItem(REMEMBER,KEY);
  sessionStorage.setItem('qa-initialized','1');sessionStorage.setItem(SLOT,'old-fictional-summary');
  if(controlled){const original=window.fetch;window.__reads=[];window.fetch=(url,opts)=>{if(!String(url).startsWith(RPC))return original(url,opts);return new Promise(resolve=>window.__reads.push({resolve,opts}));};}
 },{remember,KEY,REMEMBER,controlled,RPC,SLOT});
 async function answer(r){if(failure)return r.fulfill({status:failure,contentType:'application/json',body:JSON.stringify({code:failure===401?'42501':'error'})});return r.fulfill({contentType:'application/json',body:JSON.stringify(cloud)});}
 await c.route('**/*',r=>{const q=r.request();if(q.url().startsWith(RPC)){assert(q.url().endsWith('lw5_dog_read'),'home never writes');assert.equal(q.postDataJSON().p_key,KEY);calls.push(q);if(hold){pending.push(r);return;}return answer(r);}if(!q.url().startsWith(base)||q.method()!=='GET'||q.url().includes('/api/')){blocked.push(q.url());return r.abort();}return r.continue();});
 // The homepage checks only the three local identities. Never forward the checks.
 await c.route(/^http:\/\/(?:192\.168\.1\.(?:105|136)|5damidemac-mini\.local):8788\/api\/ping\?ts=\d+$/,r=>{
  const request=r.request();
  if(request.method()!=='GET'||new URL(request.frame().url()).pathname!=='/')return r.fallback();
  assert.equal(request.postData(),null);
  assert(!JSON.stringify(request.headers()).includes(KEY));
  return r.abort();
 });
 async function go(){await p.goto(base);await p.waitForLoadState('load');}
 async function release(){await Promise.all(pending.splice(0).map(r=>answer(r).catch(()=>{})));}
 async function foreground(hidden){await p.evaluate(v=>{Object.defineProperty(document,'hidden',{configurable:true,value:v});document.dispatchEvent(new Event('visibilitychange'));},hidden);}
 async function resolveRead(i,mood){await p.evaluate(({i,mood})=>window.__reads[i].resolve(new Response(JSON.stringify({revision:i+1,state:{version:2,personal:true,configured:true,customSpans:false,anchor:'',starts:[],spans:[5,7,3,13],moods:{'2026-11-21':mood,'2026-11-22':mood}}}),{status:200,headers:{'Content-Type':'application/json'}})),{i,mood});}
 try{await go();await run({p,c,cloud,calls,pending,go,release,foreground,resolveRead});assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);}finally{await c.close();}
}
async function icon(p,mood){await p.waitForFunction(m=>{const e=document.querySelector('#dogCalendarLaunch img');return m?!e.hidden&&e.complete&&e.naturalWidth>0&&e.getAttribute('src').endsWith('/'+m+'.webp'):e.hidden&&!document.querySelector('#dogCalendarLaunch > span').hidden;},mood);}
async function idle(p){await p.waitForFunction(()=>document.querySelector('#dogCalendarLaunch').getAttribute('aria-busy')==='false');}
async function reads(p,n){await p.waitForFunction(n=>window.__reads.length===n,n);}

test('without remembered access, home stays generic, never reads, and removes v83 summary',()=>scenario(async({p,calls})=>{await icon(p,null);await idle(p);assert.equal(calls.length,0);assert.equal(await p.evaluate(k=>sessionStorage.getItem(k),SLOT),null);assert.equal(await p.locator('main #living a[href*="dog-calendar"]').count(),1);assert.equal(await p.locator('.lights-demo-entry').count(),0);assert.equal(await p.locator('a[href*="dog-calendar"]').count(),1);},{remember:false}));
test('new home verifies all four today states without entering the calendar and stores no records',async()=>{for(const mood of ['tired','good','best','grumpy'])await scenario(async({p,calls})=>{await icon(p,mood);await idle(p);assert.equal(calls.length,1);assert.deepEqual(await p.evaluate(()=>Object.keys(localStorage)),[REMEMBER]);assert.equal(await p.evaluate(k=>sessionStorage.getItem(k),SLOT),null);assert.equal(calls[0].headers()['referer'],undefined);},{initial:state(mood)});});
test('manual today takes priority and the shared forecast matches the calendar',async()=>{for(const initial of [{...state('best'),anchor:'2026-11-20',starts:['2026-11-20']},{...state(null),anchor:'2026-11-20',starts:['2026-11-20']}])await scenario(async({p})=>{const mood=initial.moods['2026-11-21']||'tired';await icon(p,mood);await p.locator('#dogCalendarLaunch').click();await p.waitForLoadState('load');await p.locator('#calendar-app').waitFor({state:'visible'});assert((await p.locator('#selected-dog').getAttribute('src')).endsWith(mood+'.webp'));},{initial});});
test('no data and demonstration forecast show generic with no waiting badge left behind',async()=>{for(const initial of [state(null),null])await scenario(async({p})=>{await idle(p);await icon(p,null);},{initial});});
test('opening events coalesce; waiting badge preserves button geometry and remains clickable',()=>scenario(async({p,calls,release})=>{await p.waitForFunction(()=>document.querySelector('#dogCalendarLaunch').getAttribute('aria-busy')==='true');const before=await p.locator('#dogCalendarLaunch').boundingBox();assert(await p.locator('.dog-refresh-badge').isVisible());await p.evaluate(()=>{for(let i=0;i<8;i++){window.dispatchEvent(new Event('focus'));window.dispatchEvent(new Event('pageshow'));document.dispatchEvent(new Event('visibilitychange'));}});assert.equal(calls.length,1);await release();await icon(p,'good');await idle(p);assert.deepEqual(await p.locator('#dogCalendarLaunch').boundingBox(),before);assert(await p.locator('.dog-refresh-badge').isHidden());await p.locator('#dogCalendarLaunch').click();await p.waitForLoadState('load');assert(await p.locator('#calendar-lock').isVisible());await release();},{hold:true}));
test('background has no polling; returning reads other-client changes before showing a dog',()=>scenario(async({p,cloud,calls,foreground})=>{await icon(p,'good');await foreground(true);await icon(p,null);const n=calls.length;cloud.state.moods['2026-11-21']='grumpy';cloud.revision++;await p.clock.fastForward(60000);assert.equal(calls.length,n);await foreground(false);await icon(p,'grumpy');assert.equal(calls.length,n+1);await p.reload();await icon(p,'grumpy');assert.equal(calls.length,n+2);}));
test('midnight uses the new local date; old response cannot overwrite a newer request',()=>scenario(async({p,foreground,resolveRead})=>{await reads(p,1);await p.clock.setFixedTime(new Date('2026-11-21T16:00:03Z'));await foreground(false);await reads(p,2);await resolveRead(1,'best');await icon(p,'best');await resolveRead(0,'tired');await p.waitForTimeout(50);await icon(p,'best');await idle(p);},{controlled:true}));
test('a response overtaken by a date change starts a current-day read without flashing old status',()=>scenario(async({p,resolveRead})=>{await reads(p,1);await p.clock.setFixedTime(new Date('2026-11-21T16:00:03Z'));await resolveRead(0,'tired');await reads(p,2);await icon(p,null);await resolveRead(1,'good');await icon(p,'good');},{controlled:true}));
test('lock supersedes an abort-ignoring response and clears the waiting badge',()=>scenario(async({p,c,resolveRead})=>{await reads(p,1);const q=await c.newPage();await q.goto(base);await q.evaluate(k=>localStorage.removeItem(k),REMEMBER);await idle(p);await icon(p,null);await resolveRead(0,'best');await p.waitForTimeout(50);await icon(p,null);assert(await p.locator('.dog-refresh-badge').isHidden());await q.close();},{controlled:true}));
test('background cancellation rejects a late response and foreground creates a fresh read',()=>scenario(async({p,foreground,resolveRead})=>{await reads(p,1);await foreground(true);await resolveRead(0,'best');await icon(p,null);await idle(p);await foreground(false);await reads(p,2);await resolveRead(1,'grumpy');await icon(p,'grumpy');},{controlled:true}));
test('network failure and invalid credentials never show cached state or a stuck badge',async()=>{for(const failure of [500,401])await scenario(async({p})=>{await idle(p);await icon(p,null);assert.equal(await p.evaluate(k=>localStorage.getItem(k),REMEMBER),failure===401?null:KEY);},{failure});});
test('request timeout returns to generic and retry on next focus succeeds',()=>scenario(async({p,release})=>{await p.waitForFunction(()=>document.querySelector('#dogCalendarLaunch').getAttribute('aria-busy')==='true');await p.clock.fastForward(15000);await idle(p);await icon(p,null);await release();await p.evaluate(()=>window.dispatchEvent(new Event('focus')));await p.waitForFunction(()=>document.querySelector('#dogCalendarLaunch').getAttribute('aria-busy')==='true');await release();await icon(p,'good');},{hold:true}));
test('unremembered unlock and active calendar lock both leave home generic',async()=>{await scenario(async({p,calls})=>{await p.locator('#dogCalendarLaunch').click();await p.waitForLoadState('load');await p.locator('#login-key').fill(KEY);await p.locator('#login-submit').click();await p.locator('#calendar-app').waitFor({state:'visible'});await p.locator('a[aria-label="返回 LW 和 5 首页"]').last().click();await p.waitForLoadState('load');await icon(p,null);assert.equal(calls.length,1);},{remember:false});await scenario(async({p,calls})=>{await icon(p,'good');await p.locator('#dogCalendarLaunch').click();await p.waitForLoadState('load');await p.locator('#calendar-app').waitFor({state:'visible'});await p.locator('#logout-btn').click();const n=calls.length;await p.locator('a[aria-label="返回 LW 和 5 首页"]').first().click();await p.waitForLoadState('load');await icon(p,null);assert.equal(calls.length,n);});});
test('six sizes keep the dog and toolbox in the daily row below the lighting control; modal interactions stay intact',()=>scenario(async({p})=>{for(const v of [{width:320,height:568},{width:360,height:640},{width:390,height:844},{width:430,height:932},{width:844,height:390},{width:1440,height:900}]){await p.setViewportSize(v);const r=await p.evaluate(()=>['dogCalendarLaunch','lightsOnLaunch','toolboxLaunch'].map(id=>document.getElementById(id).getBoundingClientRect().toJSON()));
 const [dog,bulb,toolbox]=r;
 for(const button of r){
  assert(button.width>=44&&button.height>=44,'large enough for touch');
  assert(button.left>=0&&button.right<=v.width+1,'inside the horizontal viewport');
 }
 assert(Math.abs(dog.top-toolbox.top)<1&&Math.abs(dog.height-toolbox.height)<1,'daily items align in the same row');
 assert(dog.right<=toolbox.left+1&&bulb.bottom<=dog.top,'no overlapping targets');
 }
 await p.setViewportSize({width:390,height:844});
 const dog=p.locator('#dogCalendarLaunch');
 const canReachDog=()=>dog.evaluate(a=>{
  const r=a.getBoundingClientRect();
  a.focus({preventScroll:true});
  return {focus:document.activeElement===a,tap:a.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))};
 });
 assert.deepEqual(await canReachDog(),{focus:true,tap:true});
 await p.locator('#toolboxLaunch').click();
 await p.locator('#supplementLaunch').click();
 await p.locator('#supplementDialog:modal').waitFor();
 assert.deepEqual(await canReachDog(),{focus:false,tap:false});
 await p.locator('#supplementClose').click();
 assert.deepEqual(await canReachDog(),{focus:true,tap:true});
 await p.locator('#toolboxLaunch').click();
 await p.locator('#islandsOpen').click();
 await p.locator('main[inert] #dogCalendarLaunch').waitFor({state:'attached'});
 assert.deepEqual(await canReachDog(),{focus:false,tap:false});
},{hold:true}));
