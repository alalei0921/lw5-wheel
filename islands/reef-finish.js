// Runtime reef study. The source GLBs, weights, texture charts, keyframes
// and original author metadata remain byte-identical. See legal/ATTRIBUTION.md.
import * as T from './vendor/three.module.min.js';

const sat=(x,a,b)=>T.MathUtils.smoothstep(x,a,b);
const bump=(d,width)=>Math.exp(-d*d/(width*width));
// Add a few millimetres of continuous relief to the existing skinned mesh in
// its common pose. UV seams get the same offset; no new seams or extra draws.
// All modifications are smaller than the model's measured safety margin.
function shape(kind,x,y,z){
 const f=Math.abs(z);
 if(kind==='whaleShark'){
  const back=sat(y,-.28,.07)*sat(x,-.77,-.26)*(1-sat(x,.61,.90));
  return .0028*back*(bump(f-.216,.067)+.68*bump(f-.419,.053)+.64*bump(f,.061));
 }
 if(kind==='manta'){
  const fin=sat(f,.29,.57);
  return .0027*(fin*Math.sin(x*13+f*5.4)*(.35+.65*f)+.84*bump(f-.19,.084)*sat(y,-.31,.21));
 }
 if(kind==='turtle'){
  const r=Math.hypot((x+.25)*1.39,f*1.94);
  return .0027*sat(y,.05,.37)*(1-sat(r,.75,.99))*(.79+.19*Math.cos(18*x)*Math.cos(20*z));
 }
 return .0025*sat(y,.27,.62)*bump(x,.31)-.0018*sat(f,.44,.67)*bump(x,.47);
}
const paint={
 manta:`
  float chevron=abs(R.x-.52+.39*abs(R.z)+.105*sin(7.*abs(R.z)));
  float band=(1.-smoothstep(.015,.12,chevron))*smoothstep(.12,.305,abs(R.z))*(1.-smoothstep(.67,.91,abs(R.z)));
  coat=mix(coat*vec3(.70,.98,1.18),vec3(.66,.85,.89),.51*band);
  coat*=1.-smoothstep(.74,.966,abs(R.z))*.34;
 `,
 reefShark:`
  float top=smoothstep(.45,.75,R.y)*(1.-smoothstep(.25,.46,abs(R.x)));
  float tips=max(top,smoothstep(.65,.89,abs(R.z)));
  coat=mix(coat,vec3(.016,.048,.079),.76*tips);
  float pearl=(1.-smoothstep(.02,.16,abs(R.y+.22+.05*sin(7.*R.x))))*(1.-smoothstep(.42,.70,abs(R.x)));
  coat+=vec3(.07,.105,.115)*pearl;
 `,
 whaleShark:`
  // Inherit the original star field. Three supple ridges pick up a narrow,
  // cooler reflected line across both shoulders, not a second spot texture.
  float beam=abs(abs(R.z)-.21+.041*sin(R.x*7.));
  float shoulder=(1.-smoothstep(.0,.075,beam))*(1.-smoothstep(.47,.82,abs(R.x)));
  coat*=vec3(.81,.95,1.08);
  coat+=vec3(.02,.057,.082)*shoulder;
 `,
 turtle:`
  // Thin amber lip and the old shell's warm growth lines.
  float r=length((R.xz+vec2(.25,0.))*vec2(1.39,1.94));
  float plate=1.-smoothstep(.77,.969,r);
  float lip=1.-smoothstep(.0,.043,abs(r-.886));
  coat=mix(coat,coat*vec3(1.3,1.17,.81),.79*plate);
  coat+=vec3(.203,.138,.054)*lip;
 `
};
export function finishRig(kind,meshes,bounds){
 if(!paint[kind])return;
 const mesh=meshes.reduce((a,b)=>a.geometry.attributes.position.count>b.geometry.attributes.position.count?a:b);
 const g=mesh.geometry,{position,skinIndex,skinWeight}=g.attributes;
 const p=new T.Vector3(),r=new T.Vector3(),dy=new T.Vector3(),coords=new Float32Array(position.count*3);
 const joint=new T.Matrix4(),blend=new T.Matrix4(),inverse=new T.Matrix3(),normal=new T.Matrix3();
 const {bones,boneInverses}=mesh.skeleton;
 // Pull the common-pose vertical displacement back through each vertex's
 // weighted bone basis. This preserves time-varying strikes of wings or tail.
 for(let i=0;i<position.count;i++){
  mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld);
  r.set(2*p.x/bounds.length,p.y/bounds.halfHeight,2*p.z/bounds.width).toArray(coords,3*i);
  blend.elements.fill(0);
  for(let j=0;j<4;j++){
   const w=skinWeight.getComponent(i,j);if(!w)continue;
   const k=skinIndex.getComponent(i,j);
   joint.multiplyMatrices(bones[k].matrixWorld,boneInverses[k]);
   for(let n=0;n<16;n++)blend.elements[n]+=joint.elements[n]*w;
  }
  blend.multiply(mesh.bindMatrix).premultiply(mesh.bindMatrixInverse).premultiply(mesh.matrixWorld);
  normal.setFromMatrix4(blend);
  inverse.copy(normal).invert();
  dy.set(0,shape(kind,r.x,r.y,r.z),0).applyMatrix3(inverse);
  if(Number.isFinite(dy.lengthSq()))position.setXYZ(i,position.getX(i)+dy.x,position.getY(i)+dy.y,position.getZ(i)+dy.z);
 }
 position.needsUpdate=true;
 g.setAttribute('reefMark',new T.BufferAttribute(coords,3));
 g.computeBoundingBox();g.computeBoundingSphere();
 const mats=Array.isArray(mesh.material)?mesh.material:[mesh.material];
 for(const mat of mats){
  mat.roughness=T.MathUtils.clamp(mat.roughness??.55,.39,.75);
  mat.customProgramCacheKey=()=> 'reef-skin-2:'+kind;
  mat.onBeforeCompile=shader=>{
   shader.vertexShader=shader.vertexShader
    .replace('#include <common>','#include <common>\nattribute vec3 reefMark; varying vec3 vReefMark;')
    .replace('#include <begin_vertex>','#include <begin_vertex>\nvReefMark=reefMark;');
   shader.fragmentShader=shader.fragmentShader
    .replace('#include <common>','#include <common>\nvarying vec3 vReefMark;')
    .replace('#include <color_fragment>',`#include <color_fragment>
     {
      vec3 R=vReefMark;
      float dorsal=smoothstep(-.43,.13,R.y);
      vec3 coat=diffuseColor.rgb;
      ${paint[kind]}
      diffuseColor.rgb=mix(diffuseColor.rgb,coat,dorsal);
     }`);
  };
 }
}
