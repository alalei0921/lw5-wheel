// Exercise the actual inline controller with simulated sensor events, no hardware.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname,'../felt/limen.js'),'utf8');
const block = source.match(/^  function steering\(s\) \{[\s\S]*?^  \}$/m)[0];

function fixture({secure=true, permit=async()=>'granted', angle=0, turn=false}={}) {
  let now=0;
  const window=new EventTarget(), document=new EventTarget(), film=new EventTarget();
  const screen={orientation:Object.assign(new EventTarget(),{angle})};
  const s={events:new AbortController()};
  window.isSecureContext=secure;
  window.DeviceOrientationEvent={requestPermission:permit};
  const control=vm.runInNewContext('('+block+')',{screen,window,document,film,performance:{now:()=>now}})(s);
  control.layout(turn,844);
  const send=(alpha,beta,gamma)=>window.dispatchEvent(Object.assign(new Event('deviceorientation'),{alpha,beta,gamma}));
  function step(n=40) {
    let result;
    for(let i=0;i<n;i++) result=control.sample(now+=16);
    return Array.from(result);
  }
  return {s,control,send,step};
}

test('relative device aim filters jitter, wraps heading and follows the rotated canvas',async()=>{
  for(const flags of [{},{turn:true},{angle:90},{angle:270}]){
    const a=fixture(flags);
    await a.control.allow();
    a.send(359.9,90,0);
    a.send(.1,90,0);
    assert.deepEqual(a.step(),[0,0]);
    a.send(345,90,0);
    const early=Math.hypot(...a.step(1));
    const [x,y]=a.step();
    assert(early>0 && early<.15);
    if(flags.angle===270) assert(y<-.6 && Math.abs(x)<.01);
    else if(flags.turn || flags.angle===90) assert(y>.6 && Math.abs(x)<.01);
    else assert(x>.6 && Math.abs(y)<.01);
    a.s.events.abort();
  }
});

test('untrusted transport, denial and a grant arriving after exit leave motion off',async()=>{
  for(const mode of ['insecure','denied','late']){
    let count=0,finish;
    const a=fixture({secure:mode!=='insecure',permit:()=>{count++;return new Promise(r=>{finish=r;});}});
    const pending=a.control.allow();
    assert.equal(count,mode==='insecure'?0:1);
    if(mode==='late')a.s.events.abort();
    finish?.(mode==='denied'?'denied':'granted');
    await pending;
    a.send(0,0,0);
    a.send(0,24,12);
    assert.deepEqual(a.step(),[0,0]);
    a.s.events.abort();
  }
});
