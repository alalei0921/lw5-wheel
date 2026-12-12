// No THREE helpers or invisible meshes: these colliders live in world metres
// only. A rectangular prism follows the animated animal's heading. The
// enclosing swept discs are a cheap broad phase, the five SAT axes give a
// signed separating distance. Y is independent so a breach can pass overhead.
import {ISLAND_LAYOUT} from './scene-layout.js';
import {PALM_PLACEMENTS} from './palms.js';

const clamp=(v,a,b)=>Math.max(a,Math.min(v,b)), halfPi=Math.PI/2;
export function prism(id,x,y,z,yaw,hx,hy,hz,box={}){
 box.id=id;box.x=x;box.y=y;box.z=z;box.c=Math.cos(yaw);box.s=-Math.sin(yaw);
 box.hx=hx;box.hy=hy;box.hz=hz;box.r=Math.sqrt(hx*hx+hz*hz);
 return box;
}
export function clearance(a,b,ground=false) {
 const x=b.x-a.x,z=b.z-a.z;
 const parallel=Math.abs(a.c*b.c+a.s*b.s),cross=Math.abs(a.c*b.s-a.s*b.c);
 return Math.max(ground?-Infinity:Math.abs(b.y-a.y)-a.hy-b.hy,
  Math.abs(a.c*x+a.s*z)-a.hx-parallel*b.hx-cross*b.hz,
  Math.abs(a.c*z-a.s*x)-a.hz-cross*b.hx-parallel*b.hz,
  Math.abs(b.c*x+b.s*z)-b.hx-parallel*a.hx-cross*a.hz,
  Math.abs(b.c*z-b.s*x)-b.hz-cross*a.hx-parallel*a.hz);
}
// A movement reservation, NOT a single fixed point. In each of nine shoals
// the two fish trade the lead in different depth bands. A larger resident
// owns a longer interval. Empty slots are kept open for asynchronous spawns:
// restoring a score and downloading the final rig cannot displace a neighbour.
const plan=[
 ['whaleShark-0',.37],['smallFish-0 smallFish-1',.155],
 ['manta-0',.235],['clownfish-0 clownfish-1',.155],
 ['turtle-0',.17],['boxfish-0 boxfish-1',.155],
 ['reefShark-0',.217],['tang-2 tang-3',.155],
 ['puffer-0 puffer-1',.155],['stingray-0',.157],
 ['smallFish-2 smallFish-3',.155],['manta-1',.235],
 ['tang-0 tang-1',.155],['turtle-1',.17],['smallFish-4 smallFish-5',.155],
 ['reefShark-1',.217],['clownfish-2 clownfish-3',.155]
];
const slots=new Map();
const factor=Math.PI/plan.reduce((n,p)=>n+p[1],0);
let cursor=.54-plan[0][1]*factor;
for(const [list,half] of plan){
 const ids=list.split(' '),w=half*factor;
 ids.forEach((id,i)=>slots.set(id,{phase:cursor+w,half:w,wing:ids.length===1?0:i?1:-1}));
 cursor+=2*w;
}
const giant=new Set(['whaleShark','reefShark','manta','turtle','stingray']);
export function makeTraffic(parent,actors,visitor,bedHeight,waterLevel,extent){
 const dynamic=[],solids=[],pals=[],forecasts=[];
 const metrics={checks:0,narrow:0,steers:0,yields:0,contacts:0,floorTrims:0,maxPenetration:0};
 const addStatic=(id,x,z,hx,hz)=>solids.push(prism(id,x,waterLevel+.6,z,0,hx,1.1,hz));
 const {building,table}=ISLAND_LAYOUT;
 addStatic('house',building.x,building.z,.644,.522);addStatic('table',table.x,table.z,.298,.249);
 PALM_PLACEMENTS.forEach(([x,z],i)=>addStatic('palm-'+i,x,z,.21,.21));
 addStatic('coastal-garden-0',-.48,-1.026,.19,.19);
 addStatic('coastal-garden-1',.265,-1.007,.185,.185);
 for(const item of parent.children)if(item.userData.role==='little-egg'){
  const box=item.userData.collider,l=box?.min,h=box?.max;
  const x=item.position.x,z=item.position.z,y=item.position.y;
  const pal=Array.isArray(l)&&Array.isArray(h)?
   prism('pal-'+pals.length,(l[0]+h[0])/2,(l[1]+h[1])/2,(l[2]+h[2])/2,0,(h[0]-l[0])/2,(h[1]-l[1])/2,(h[2]-l[2])/2):
   prism('pal-'+pals.length,x,y+.17,z,0,.163,.19,.16);
  pals.push(pal);solids.push(pal);
 }
 // Reserve the entire resting footprint plus both leg travel and the
 // gentle crawl. The model root is at the sole, not its centre of mass.
 function foothold(a,x,z){
  const {length,width,height}=a.bounds;
  const pad=a.kind==='shell'?.014:.041,offset=a.kind==='crab'?.022:0;
  return prism(a.id,x+offset*Math.cos(a.yaw),bedHeight(x,z)+height/2,z-offset*Math.sin(a.yaw),a.yaw,
   length/2+pad,height/2+.02,width/2+pad);
 }
 function drySpot(a,seed){
  let best,score=Infinity;
  for(let i=0;i<5300;i++){
   const r=.037*Math.sqrt(i),angle=i*2.39996323;
   const x=seed[0]+Math.cos(angle)*r,z=seed[1]+Math.sin(angle)*r,y=bedHeight(x,z);
   if(y<waterLevel+.09||y>.679)continue;
   const box=foothold(a,x,z);
   if(solids.some(b=>clearance(box,b,true)<.024))continue;
   let high=y,low=y;
   for(let k=0;k<12;k++){
    const t=k*Math.PI/6,dx=box.hx*Math.cos(t),dz=box.hz*Math.sin(t);
    const h=bedHeight(box.x+dx*box.c-dz*box.s,box.z+dx*box.s+dz*box.c);
    high=Math.max(high,h);low=Math.min(low,h);
   }
   if(low<waterLevel+.015)continue;
   const cost=r+(high-low)*3.4;
   if(cost<score){score=cost;best={x,y,z,box};}
   if(best&&r>score)break;
  }
  if(!best)throw new RangeError('No dry reservation for '+a.id);
  a.habitat=best.box;solids.push(best.box);return best;
 }
 function remove(a){
  if(!a.habitat)return;
  const i=solids.indexOf(a.habitat);if(i>=0)solids.splice(i,1);
 }
 function updateBox(a){
  const b=a.bounds;
  if(!a.collider){a.collider={};a.root.userData.creatureCollider=a.collider;}
  let x=a.x,y=a.y,z=a.z,hx=b.length*.5+.003,hy=b.halfHeight+.003,hz=b.width*.5+.003;
  if(a.isShore){
   // Transform a conservative local AABB into the slope-following root frame.
   const q=a.root.quaternion,c=Math.cos(a.yaw),s=Math.sin(a.yaw);
   const dx=a.kind==='crab'?.022:a.kind==='shell'?(a.variant%2?-.0047:.0028):.001;
   const size=a.kind==='shell'?0:.006;
   const rollY=b.halfHeight,stretch=Math.max(1,a.root.scale.x);
   hx=hx*stretch+size;hz=hz*stretch+size;hy+=size;
   const m00=1-2*(q.y*q.y+q.z*q.z),m01=2*(q.x*q.y-q.z*q.w),m02=2*(q.x*q.z+q.y*q.w);
   const m10=2*(q.x*q.y+q.z*q.w),m11=1-2*(q.x*q.x+q.z*q.z),m12=2*(q.y*q.z-q.x*q.w);
   const m20=2*(q.x*q.z-q.y*q.w),m21=2*(q.y*q.z+q.x*q.w),m22=1-2*(q.x*q.x+q.y*q.y);
   x+=m00*dx+m01*rollY;y+=m10*dx+m11*rollY;z+=m20*dx+m21*rollY;
   const X=hx,Y=hy,Z=hz;
   hx=Math.abs(c*m00-s*m20)*X+Math.abs(c*m01-s*m21)*Y+Math.abs(c*m02-s*m22)*Z;
   hy=Math.abs(m10)*X+Math.abs(m11)*Y+Math.abs(m12)*Z;
   hz=Math.abs(s*m00+c*m20)*X+Math.abs(s*m01+c*m21)*Y+Math.abs(s*m02+c*m22)*Z;
  }else{
   // Cover swimming roll, the diving tilt and all rig/model swap envelopes.
   const tilt=Math.abs(a.root.rotation.z),X=hx;
   hx+=hy*tilt;hy+=X*tilt;
  }
  prism(a.id,x,y,z,a.yaw,hx,hy,hz,a.collider);
 }
 function gather(){
  dynamic.length=0;forecasts.length=0;
  for(const a of actors.values())if(a.phase!=='queued'&&a.collider){
   const c=a.collider,rate=a.isShore?0:.078;
   dynamic.push(c);
   forecasts.push(prism(a.id,c.x-c.z*rate*.75,c.y,c.z+c.x*rate*.75,a.yaw-rate*.75,c.hx,c.hy,c.hz,a.forecast??={}));
  }
  const guest=visitor?.getCollider?.();
  if(guest){
   dynamic.push(guest);
   // Even when the whale changes pitch the expanded box guards its near pass.
   const predict=visitor.predict?.(.75);forecasts.push(predict||guest);
  }
 }
 function forecast(dt){
  gather();
  for(const a of actors.values())if(!a.isShore&&a.phase!=='queued'){
   let dodge=0,brake=0;
   const here=a.forecast;
   if(here)for(const there of forecasts){
    if(here.id===there.id)continue;
    const dx=there.x-here.x,dz=there.z-here.z,safe=here.r+there.r+.18;
    if(dx*dx+dz*dz>safe*safe)continue;
    const gap=clearance(here,there),risk=clamp((.104-gap)/.121,0,1);
    if(risk<=0)continue;
    const along=dx*here.c+dz*here.s,perp=dx*here.s-dz*here.c;
    if(along>0)brake=Math.max(brake,risk);
    if(there.id==='humpback')dodge=-risk;
    else dodge-=Math.sign(perp||1)*risk;
    metrics.steers++;
   }
   const ease=1-Math.exp(-dt*4);
   // Radial displacement is opposite the other swimmer's radial direction.
   a.steer+=(clamp(dodge,-1,1)*.078-a.steer)*ease;
   a.brake+=(brake*.024-a.brake)*ease;
  }
 }
 function audit(){
  gather();
  for(let i=0;i<dynamic.length;i++){
   const a=dynamic[i];
   for(let j=0;j<i;j++){
    const b=dynamic[j],dx=b.x-a.x,dz=b.z-a.z,r=b.r+a.r;
    metrics.checks++;
    if(dx*dx+dz*dz>r*r)continue;
    metrics.narrow++;const d=clearance(a,b);
    if(d<0){metrics.contacts++;metrics.maxPenetration=Math.max(metrics.maxPenetration,-d);}
   }
  }
 }
 function state(){
  gather();
  return {actors:dynamic.map(b=>({...b})),pals:pals.map(b=>({...b})),
   obstacles:solids.filter(b=>!actors.has(b.id)&&!pals.includes(b)).map(b=>({...b})),
   stats:{...metrics}};
 }
 function reset(a){a.steer=0;a.brake=0;}
 function route(a,clock){
  const slot=slots.get(a.id),big=giant.has(a.kind),wing=slot.wing;
  const u=clock*.078+.014*Math.sin(clock*.26),centre=slot.phase+u;
  const c=Math.cos(centre),s=Math.sin(centre),fx=a.offsetX||0,fz=a.offsetZ||0;
  const stream=fx*c+fz*s+((a.steer||0)),lead=(fz*c-fx*s)/2.2-(a.brake||0);
  // Derive lateral clearance from live water extent. Keep outer-reach corners
  // clear of the passing whale's pectorals, not just its much narrower torso.
  const sway=Math.sin(clock*.43+a.seed)+.5*Math.sin(clock*.21+a.seed*.37);
  const reach=extent/2-.81;
  let r,delta;
  if(big){
   const manta=a.kind==='manta',whale=a.kind==='whaleShark';
   const max=Math.sqrt(reach*reach-(whale?.67:manta?.34:.37)**2)-(whale?.272:manta?.352:.236);
   const min=whale?2.225:manta?2.168:2.132;
   const travel=Math.max(.002,(max-min)/2);
   r=min+travel+clamp(stream+(.009+.19*travel)*sway,-travel,travel);
   const limit=whale?.012:.024;
   delta=clamp(limit*.52*Math.sin(clock*.27+a.seed)+lead,-limit,limit);
  }else{
   const inward=wing<0;
   const base=inward?2.028:2.338,limit=inward?.083:.09;
   r=base+clamp(.072*sway+stream,-limit,limit);
   if(a.kind==="puffer"||a.kind==="boxfish")r=inward?Math.min(2.070,r):Math.max(2.294,r);
   const free=.065*Math.sin(clock*.38+a.seed)+lead;
   delta=clamp(free,-.065,.065);
  }
  // Include the current yaw, limb spread, next asset and fall tilt in this
  // angular gate. Clamp at its edge only if a current crowds a neighbour.
  const available=Math.max(0,slot.half-Math.atan2(
   Math.max(a.bounds.length/2,a.kind==='whaleShark'?.659:a.kind==='reefShark'?.35:a.kind==='manta'?.314:a.kind==='turtle'?.203:0)+.021,
   r-Math.max(a.bounds.width/2,a.kind==='turtle'?.225:a.kind==='manta'?.35:0)-.016));
  if(Math.abs(delta)>available)metrics.yields++;
  const phase=centre+clamp(delta,-available,available);
  const yaw=-phase-halfPi;
  return {x:Math.cos(phase)*r,z:Math.sin(phase)*r,yaw,phase,r};
 }
 return {forecast,route,reset,audit,state,updateBox,drySpot,remove,metrics};
}
