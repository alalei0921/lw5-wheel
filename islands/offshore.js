// One free-ranging humpback. It neither registers as a rated resident nor reads
// a journal entry. The route is integrated in scene time, never in wall time.
const lapLength=48;
import {SIZE} from './terrain.js';
import {prism} from './reef-traffic.js';
// Dedicated outer track in the enlarged basin. The corners are rounded;
// matching endpoint speeds keep both position and tangent continuous when
// a regular lap becomes a breach. All impacts live in this coordinate frame.
export const outer=SIZE*.5-.444;
export function inBreachFrame(x,z){
 const a=.171,c=Math.cos(a),s=Math.sin(a);
 return {x:(x-.3925)*c+(z-2.00455)*s,z:outer-(x-.3925)*s+(z-2.00455)*c};
}
export function track(sec){
 const t=((sec%48)+48)%48,q=Math.floor(t/12),u=t-12*q;
 const half=1.125,r=outer-half;
 const a=q*Math.PI/2,c=Math.cos(a),s=Math.sin(a);
 let x,z,b=0;
 if(u<=6){x=.375*u-half;z=outer;}
 else{
  const f=(u-6)/6,m=.375*6/r;
  b=m*f+(Math.PI/2-m)*f*f*(3-2*f);
  x=half+r*Math.sin(b);z=half+r*Math.cos(b);
 }
 const depth=.245+(t>6?.028*Math.sin((t-6)*Math.PI/7)**2:0);
 return {x:x*c+z*s,z:-x*s+z*c,heading:-(a+b),depth};
}
const wakes=[
 [.54,-.20,1.86,1.02,.166],
 [3.36,.93,2.06,1.7,.246],
 [3.96,.06,1.97,.99,.155]
];
export function makeOffshore(body,disturb){
 // First swim in from the far flank. Then two or three complete circuits
 // between breaches. Camera controls, replay and score changes never seek it.
 let t=lapLength-9,lap=-1,next=0,breaches=0,airborne=false,contacts=0;
 let previous=-1,oldTier=null;
 const intervals=[2,3,2,2,3];
 function step(dt,economy,reduce){
  if(!reduce){
   t+=dt;
   if(t>=lapLength){
    t-=lapLength;lap++;
    if(lap===next){airborne=true;next+=intervals[breaches%intervals.length];breaches++}
   }
  }else if(airborne){
   // A live change to reduced motion settles the animal below the surface.
   airborne=false;
  }
  if(t>=6)airborne=false;
  if(t===previous&&oldTier===economy)return;
  if(airborne){
    for(const [when,x,z,strength,radius] of wakes){
     if(t>=when&&(previous<when||previous>t)){
      const p=inBreachFrame(x,z);disturb(p.x,p.z,strength,radius);contacts++;
     }
    }
    body.setTime(t,economy,false);
  }else{
    const p=track(t);
    body.swim(p.x,p.z,p.heading,p.depth,t,economy);
  }
  previous=t;oldTier=economy;
 }
 return {
  step,getCollider:()=>body.getCollider?.(),
  predict(dt){
   const p=track(t+dt);
   return prism('humpback',p.x,.135,p.z,-p.heading,.816,.24,.36);
  },
  get breaking(){return airborne},
  getState:()=>({...body.getState(),routeTime:t,lap,breaches,contacts,breaking:airborne})
 };
}
