const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const origin='http://localhost:45067';
let browser;
test.before(async()=>{browser=await chromium.launch();});
test.after(async()=>{await browser?.close();});

async function pageFor(module,storage={}) {
  const c=await browser.newContext({serviceWorkers:'block',timezoneId:'Asia/Shanghai'});
  const p=await c.newPage();
  await c.route('**/*',async r=>{
    const u=new URL(r.request().url());
    if(u.origin!==origin) return r.abort();
    const file=path.join(root,u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname);
    const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg'};
    try{await r.fulfill({contentType:types[path.extname(file)],body:await fs.readFile(file)});}
    catch{await r.abort();}
  });
  await p.addInitScript(seed=>{
    for(const [key,value] of Object.entries(seed))localStorage.setItem(key,JSON.stringify(value));
    window.messages=[];
    window.alert=msg=>messages.push(msg);
    window.confirm=msg=>{messages.push(msg);return window.confirmChanges!==false;};
  },storage);
  await p.clock.setFixedTime(new Date('2026-12-01T04:00:00Z'));
  await p.goto(origin+'/'+module+'/');
  return {p,c};
}

test('inventory dates stay anchored, old rows ask for a count and restocking adds remaining supplies',async()=>{
  const {p,c}=await pageFor('stock',{inventory:[{name:'A',qty:1,unit:'包',daysPerUnit:7,lastUpdated:'2026-12-01T00:00:00Z'},{name:'B',qty:1,unit:'瓶',daysPerUnit:7}]});
  try {
    assert.equal(await p.locator('.item-stock').first().innerText(),'剩7天');
    assert.equal(await p.locator('.item-stock').nth(1).innerText(),'待盘点');
    await p.clock.setFixedTime(new Date('2026-12-09T04:00:00Z'));
    await p.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
    assert.equal(await p.locator('.item-stock').first().innerText(),'预计已用完');
    await p.locator('#restock-item').selectOption('0');
    await p.locator('#restock-qty').fill('2');await p.getByRole('button',{name:'补货加量'}).click();
    assert.match(await p.locator('.inventory-item').first().innerText(),/剩14天/);
    await p.clock.setFixedTime(new Date('2026-12-16T04:00:00Z'));
    await p.locator('#restock-item').selectOption('0');
    await p.locator('#restock-qty').fill('1');await p.getByRole('button',{name:'补货加量'}).click();
    assert.equal(await p.locator('#qty-0').inputValue(),'2');
  } finally {await c.close();}
});

test('inventory cloud rows restore complete items, preserve local-only data and honor deletion markers',async()=>{
  const {p,c}=await pageFor('stock',{inventory:[{name:'本地',unit:'包',qty:3,daysPerUnit:2,lastUpdated:'2026-12-01T01:00:00Z'}]});
  try {
    await p.evaluate(()=>{
      window.cloudRows=[{item_name:'云物品',qty:2,item_meta:{id:'from-cloud',unit:'盒',daysPerUnit:3,countedAt:'2026-11-30T01:00:00Z'}},{item_name:'旧行',qty:2}];
      window.supabase={createClient:()=>({from:()=>({
        select:()=>({eq:()=>({order:()=>({range:async (start,end)=>({data:window.cloudRows.slice(start,end+1),count:window.cloudRows.length})})})}),
        upsert:async rows=>{window.sent=rows;return {error:null};}
      })})};
    });
    await p.locator('.btn-cloud-mini').nth(1).click();
    await p.waitForFunction(()=>document.querySelectorAll('#inventory-list .inventory-item').length===3);
    const stored=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('inventory')));
    let rows=await stored();
    assert.equal(rows[0].qty,3);
    assert.deepEqual(rows[1],{id:'from-cloud',name:'云物品',qty:2,unit:'盒',daysPerUnit:3,lastUpdated:'2026-11-30T01:00:00Z'});
    assert.equal(await p.locator('.item-stock').nth(2).innerText(),'待设置消耗天数');
    await p.evaluate(()=>{window.confirmChanges=false;window.cloudRows=[{item_name:'本地',qty:0}];});
    await p.evaluate(()=>cloudDownloadStock());
    assert.equal((await stored())[0].qty,3);
    await p.evaluate(()=>{window.confirmChanges=true;deleteItem(1);});
    await p.evaluate(()=>cloudUploadStock());
    const sent=await p.evaluate(()=>window.sent);
    assert.equal(sent.find(r=>r.item_name==='本地').item_meta.unit,'包');
    assert.equal(sent.find(r=>r.item_name==='云物品').item_meta.removed,true);
  }finally{await c.close();}
});

test('travel atomically uploads deletions, confirms empty replacements and rejects stale revisions',async()=>{
  const {p,c}=await pageFor('travel',{lw5_travel_items_v1:{'其他类':['保留','已删除']},lw5_travel_checked_v1:{'其他类':{'保留':true}}});
  try {
    await p.evaluate(()=>{
      window.remote={revision:0,items:[]};window.saves=[];
      window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{user:{email:'test@example.test'}}}})},rpc:async(name,args)=>{
        if(name==='lw5_read_travel')return {data:structuredClone(remote)};
        window.saves.push(structuredClone(args));
        if(args.p_expected!==remote.revision)return {error:{code:'40001'}};
        remote={revision:remote.revision+1,items:structuredClone(args.p_items)};return {data:remote.revision};
      }})};
    });
    await p.locator('#cloudUploadBtn').click();await p.waitForFunction(()=>remote.revision===1);
    await p.locator('#tabSettings').click();
    await p.locator('.settings-item').filter({hasText:'已删除'}).getByRole('button').click();
    await p.locator('#cloudUploadBtn').click();await p.waitForFunction(()=>remote.revision===2);
    assert.deepEqual(await p.evaluate(()=>remote.items.map(r=>r.item_name)),['保留']);
    await p.evaluate(()=>{remote={revision:3,items:[]};});
    await p.locator('#cloudUploadBtn').click();
    assert.equal(await p.evaluate(()=>saves.length),2);
    await p.evaluate(()=>window.confirmChanges=false);
    await p.locator('#cloudDownloadBtn').click();
    assert.equal(await p.locator('.settings-item').count(),1);
    assert.match((await p.evaluate(()=>messages)).at(-1),/移除 1 项/);
    await p.evaluate(()=>window.confirmChanges=true);
    await p.locator('#cloudDownloadBtn').click();
    assert.equal(await p.locator('.settings-item').count(),0);
    assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('lw5_travel_list_v2')).items['其他类']),[]);
  }finally{await c.close();}
});
