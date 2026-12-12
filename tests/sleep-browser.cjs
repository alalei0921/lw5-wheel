const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const root=path.resolve(__dirname,'..')
const bridge=fs.readFileSync(path.join(root,'shared/local-control-v1.js'),'utf-8')
const connection=fs.readFileSync(path.join(root,'felt/connection.js'),'utf-8')
const allowed=['192.168.1.105','192.168.1.136','5damidemac-mini.local'].map(host=>'http://'+host+':8788')
const sleep=fs.readFileSync(path.join(root,'felt/sleep.js'),'utf-8')
const moon=fs.readFileSync(path.join(root,'felt/moon.webp'))
const pings=[],cmd=[],reads=[],errors=[]
const lightSet=()=>Array.from({length:9},(_,i)=>({loop:i+1,name:i===8?'主卧射灯':'其他灯',on:i===8}))
let mode='ok'
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
;(async()=>{
 const browser=await chromium.launch()
 try{
 const ctx=await browser.newContext({hasTouch:true,viewport:{width:345,height:640},serviceWorkers:'block'})
 const p=await ctx.newPage()
 p.setDefaultTimeout(4000)
 p.on('pageerror',e=>errors.push(e.message))
 await ctx.route('**/*',async r=>{
   const url=new URL(r.request().url())
   // This harness never lets a browser request reach any physical device.
   if(url.host!=='demo.invalid') {errors.push(url.href);return r.abort()}
   if(url.pathname==='/')return r.fulfill({contentType:'text/html',body:`<!doctype html><html lang="zh"><meta charset="utf-8"><body class="felt-home"><button id="homeConnection">连接</button><button id="sleepLaunch">一键睡觉</button><script>${bridge}</script><script>${connection}</script><script>${sleep}</script></body></html>`})
   if(url.pathname==='/felt/moon.webp')return r.fulfill({contentType:'image/webp',body:moon})
   return r.abort()
 })
 await ctx.exposeBinding('fake',async(_,raw,method,redir,credentials)=>{
   const url=new URL(raw)
   assert(allowed.includes(url.origin))
   assert.equal(redir,'error');assert.equal(credentials,'omit')
   if(url.pathname==='/api/ping'&&method==='GET'){
     pings.push(raw)
     if(mode==='slow')await delay(540)
     return {ok:mode!=='blocked',service:'lw5-local-control'}
   }
   if(url.pathname==='/api/status'&&method==='GET'){
      reads.push(raw);return {lights:lightSet()}
   }
   assert.equal(url.pathname,'/api/sleep');assert.equal(method,'POST')
   cmd.push(raw)
   if(mode==='delay')await delay(520)
   const lights=lightSet()
   if(mode==='wrong')lights[7].on=true
   if(mode==='missing')lights.pop()
   if(mode==='duplicate')lights[0]=lights[2]
   if(mode==='fail')return {ok:false,lights}
   return {ok:true,lights}
 })
 await ctx.addInitScript(()=>{window.fetch=async(url,o)=>new Response(JSON.stringify(await window.fake(url,o.method,o.redirect,o.credentials)),{status:200,headers:{'Content-Type':'application/json'}})})
 await p.goto('https://demo.invalid/')
 const start=()=>p.tap('#sleepLaunch')
 const close=()=>p.tap('#sleepClose')
 const state=s=>p.waitForSelector('#sleepDialog[open][data-state="'+s+'"]')
 await p.locator('#homeConnection[data-state="online"]').waitFor()
 assert.deepEqual(pings.map(raw=>new URL(raw).origin).sort(),allowed)
 await p.evaluate(()=>document.querySelector('#sleepLaunch').click())
 assert.equal(cmd.length,0);assert.equal(reads.length,0)
 await start();await state('ready');assert.equal(cmd.length,1);assert.equal(pings.length,3)
 assert.match(await p.locator('#sleepDetail').textContent(),/主卧射灯亮着/)
 await close()
 for(const test of ['wrong','duplicate','missing','fail']){
  mode=test
  await start();await state('unknown')
  let count=cmd.length
  await p.tap('#sleepCheck');await state('ready');assert.equal(cmd.length,count)
  await close()
 }
 assert.equal(cmd.length,5);assert.equal(reads.length,4)
 mode='blocked'
 const count=pings.length
 await p.goto('https://demo.invalid/?visual-test=1')
 assert.equal(pings.length,count)
 await start();await state('unavailable');assert.equal(cmd.length,5)
 assert((await p.getAttribute('#sleepPanel','href')).endsWith('/#sleepMode'))
 await close()
 mode='slow';await start();await close();await delay(700);assert.equal(cmd.length,5)
 mode='delay';await start();await delay(100);await close();assert(await p.isDisabled('#sleepLaunch'))
 await delay(600);assert.equal(cmd.length,6);assert(await p.isEnabled('#sleepLaunch'))
 await ctx.setOffline(true);await start();await state('unavailable');assert.equal(cmd.length,6)
 assert.deepEqual(errors,[])
 console.log('OK sleep: simulated only. Trusted gestures, nine circuits, no replay, stale discovery cancellation, response mismatch, read-only check, offline and manual fallback.')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
