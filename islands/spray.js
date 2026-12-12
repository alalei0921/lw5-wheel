import * as T from './vendor/three.module.min.js';
import {WATER,SIZE,bedHeight} from './terrain.js';
// Particle and foam emitters share the contact point used by the heightfield.
// A single bounded, reusable instanced draw handles near-camera spray.
export function createSpray(scene,surface){
 const limit=104;
 const beads=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),
  new T.MeshPhysicalMaterial({color:0xb1ecf5,emissive:0x24465d,roughness:.12,clearcoat:.48,
   transparent:true,opacity:.78,depthWrite:false}),limit);
 beads.name='splash-droplets';beads.renderOrder=6;beads.frustumCulled=false;
 beads.visible=false;beads.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(beads);
 const events=Array.from({length:6},()=>new T.Vector4(0,0,10,0));
 const pool=Array.from({length:limit},()=>({life:0}));
 let cursor=0,eventId=0,serial=0;
 const pose=new T.Object3D(),up=new T.Vector3(0,1,0),direction=new T.Vector3();
 const random=()=>{const v=Math.sin(++serial*17.713+27.14)*17818.23;return v-Math.floor(v);};
 function emit(x,z,energy,small=false,quiet=false){
  const magnitude=Math.min(1.13,Math.max(.17,energy*.81));
  events[eventId++%events.length].set(x,z,0,magnitude);
  if(quiet)return;
  const count=Math.floor((small?8:23)*magnitude)+3;
  const start=surface(x,z);
  for(let j=0;j<count;j++){
   const p=pool[cursor++%limit],a=Math.PI*2*(j+random()*.7)/count;
   const vx=Math.cos(a),vz=Math.sin(a),speed=(.26+random()*.54)*(.61+magnitude*.39);
   const r=.019+.058*random();
   Object.assign(p,{x:x+r*vx,z:z+r*vz,y:Math.max(WATER-.06,start)+.008,
    vx:speed*vx,vz:speed*vz,vy:(.43+random()*.98)*(.48+.52*magnitude),
    size:.0045+random()**2*.011,life:.85});
  }
 }
 function step(dt){
  let count=0;
  for(const e of events)if(e.w>0){e.z+=dt;if(e.z>1.36)e.w=0;}
  for(const p of pool){
   if(p.life<=0)continue;
   p.life-=dt;p.vy-=5.25*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;
   if(Math.max(Math.abs(p.x),Math.abs(p.z))>=SIZE/2-.012||p.y<bedHeight(p.x,p.z)||
     (p.vy<0&&p.y<surface(p.x,p.z))){p.life=0;continue;}
   pose.position.set(p.x,p.y,p.z);
   direction.set(p.vx,p.vy,p.vz);const stretch=1+.56*direction.length();
   pose.quaternion.setFromUnitVectors(up,direction.normalize());pose.scale.set(p.size,p.size*stretch,p.size);
   pose.updateMatrix();beads.setMatrixAt(count++,pose.matrix);
  }
  beads.count=count;beads.visible=count>0;if(count)beads.instanceMatrix.needsUpdate=true;
 }
 function clear(){for(const e of events)e.w=0;for(const p of pool)p.life=0;beads.visible=false;beads.count=0;}
 return {emit,step,clear,events,getState:()=>({droplets:beads.visible?beads.count:0,foam:events.filter(e=>e.w>0).length})};
}
