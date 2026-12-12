import * as T from './vendor/three.module.min.js';
import {noiseGLSL} from './shaders.js';
export const WATER=.38,SIZE=6.8;
// Extend the beach into a shallow shelf and a curved sandy spit before
// descending to the original deep basin outside the swimming channel.
// Keep this mapping in lockstep with islandRadius() in shaders.js.
export function islandRadius(x,z){
 const s=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
 const back=1-s((z+.12)/.60),a=Math.atan2(z,x);
 const r=Math.hypot(x/(1.45+.13*back),z/(1.16+.30*back))*(1+.042*Math.sin(a*3+.4)+.026*Math.sin(a*5-.8));
 const lobe=.145+.025*Math.sin(4*a+.87)+.014*Math.sin(7*a+.45);
 return r*(1-lobe*(1-s((r-.98)/.22)));
}
export function bedHeight(x,z){const r=islandRadius(x,z);let h=-.32+.98*Math.exp(-Math.pow(r,5))+.014*Math.sin(x*8+z*3)*Math.sin(z*9)*Math.exp(-r*r);const clear=(cx,cz,hw,hd,y,margin)=>{const d=Math.hypot(Math.max(0,Math.abs(x-cx)-hw),Math.max(0,Math.abs(z-cz)-hd)),t=Math.max(0,Math.min(1,d/margin)),blend=1-t*t*(3-2*t);h=Math.max(h,h+(y-h)*blend)};clear(-.16,-.40,.58,.46,.638,.28);clear(.84,.15,.255,.205,.615,.20);return h}
function seeded(n){let a=n;return ()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
export function makeTerrain(scene,time,causticTexture){
 const rng=seeded(194),cv=document.createElement('canvas');cv.width=cv.height=512;const cx=cv.getContext('2d'),im=cx.createImageData(512,512);for(let i=0;i<im.data.length;i+=4){const v=210+rng()*45;im.data[i]=v;im.data[i+1]=v*.94;im.data[i+2]=v*.81;im.data[i+3]=255}cx.putImageData(im,0,0);const tex=new T.CanvasTexture(cv);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(4,4);tex.anisotropy=4;tex.colorSpace=T.SRGBColorSpace;
 const house={value:0};
 const sand=new T.MeshStandardMaterial({color:'#f1d4a8',map:tex,bumpMap:tex,bumpScale:.009,roughness:.91});
 sand.onBeforeCompile=s=>{s.uniforms.uHouse=house;s.uniforms.uTime=time;s.uniforms.uCaustic={value:causticTexture};s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWorld;').replace('#include <begin_vertex>','#include <begin_vertex>\nvWorld=(modelMatrix*vec4(position,1.)).xyz;');s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform float uTime,uHouse;varying vec3 vWorld;\n'+noiseGLSL).replace('#include <color_fragment>',`#include <color_fragment>
 vec2 sandXZ=vWorld.xz;
 float wet=1.-smoothstep(.377,.51,vWorld.y+.018*(noise2(sandXZ*12.)-.5));
 float dune=fbm(sandXZ*7.5);
 float sandDust=noise2(sandXZ*96.)-.5;
 float bent=sandXZ.x*41.+sin(sandXZ.y*11.+dune*5.)+dune*12.;
 float waves=sin(bent)*.032+sin(2.*bent+1.25)*.013;
 diffuseColor.rgb*=vec3(1.025,1.,.982)*(.946+.126*dune+.116*sandDust+waves*(.3+wet));
 // Tidal line traps warm shell dust. Fine strata remain visible close-up.
 float tideline=1.-smoothstep(.0,.021,abs(vWorld.y-.486+.024*(dune-.5)));
 diffuseColor.rgb*=mix(vec3(1.),vec3(.60,.75,.74),wet*.90);
 diffuseColor.rgb+=vec3(.08,.048,.032)*tideline*(.63+sandDust);
 // Broad penumbrae underneath the footpads, the trunks and the sill.
 vec2 feet=vec2(abs(sandXZ.x)-.133,sandXZ.y-.490);
 vec2 shade=feet/vec2(.133,.082);
 float occlusion=.36*exp(-dot(shade,shade));
 vec2 toes=vec2(abs(feet.x)-.055,feet.y-.061)/vec2(.046,.038);
 occlusion+=.35*exp(-dot(toes,toes));
 vec2 palm1=sandXZ-vec2(-1.02,-.49),palm2=sandXZ-vec2(.70,-.88),palm3=sandXZ-vec2(1.14,-.10);
 occlusion+=.31*(exp(-dot(palm1,palm1)*41.)+exp(-dot(palm2,palm2)*41.)+exp(-dot(palm3,palm3)*41.));
 vec2 walls=max(abs(sandXZ-vec2(-.16,-.40))-vec2(.397,.342),0.);
 vec2 plinth=(sandXZ-vec2(.84,.15))/vec2(.22,.165);
 occlusion+=uHouse*(.28*exp(-dot(walls,walls)*93.)+.29*exp(-dot(plinth,plinth)));
 diffuseColor.rgb*=1.-vec3(1.0,.94,.85)*min(occlusion,.7);
 `).replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
 float under=1.-smoothstep(.29,.38,vWorld.y);float ca=caustics(vWorld.xz,uTime);totalEmissiveRadiance+=under*vec3(.57,.78,.64)*ca*.73;
 `);};
 const geo=new T.PlaneGeometry(SIZE,SIZE,160,160);geo.rotateX(-Math.PI/2);const pos=geo.attributes.position;for(let i=0;i<pos.count;i++)pos.setY(i,bedHeight(pos.getX(i),pos.getZ(i)));geo.computeVertexNormals();const ground=new T.Mesh(geo,sand);ground.receiveShadow=true;ground.castShadow=false;scene.add(ground);
 // Sediment cut-away uses continuous coordinates around all four faces.
 const strata=new T.ShaderMaterial({uniforms:{},vertexShader:`varying vec3 p;varying vec3 n;void main(){p=position;n=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:noiseGLSL+`
 varying vec3 p;varying vec3 n;
 void main(){float u=(abs(n.x)>.5?p.z:p.x);float y=p.y;
 float edge=.035*sin(u*3.2)+.018*sin(u*7.3)+.017*noise2(vec2(u*14.,1.));
 vec3 c=vec3(.40,.28,.20);c=mix(c,vec3(.66,.47,.33),smoothstep(-.84+edge,-.825+edge,y));c=mix(c,vec3(.80,.61,.43),smoothstep(-.66+edge,-.648+edge,y));c=mix(c,vec3(.89,.74,.54),smoothstep(-.55+edge*.7,-.54+edge*.7,y));c=mix(c,vec3(.68,.53,.39),smoothstep(-.445+edge*.6,-.44+edge*.6,y));c=mix(c,vec3(.87,.77,.60),smoothstep(-.415+edge*.6,-.398+edge*.6,y));
 float grain=hash12(floor(vec2(u,y)*760.));c*=.94+.13*grain;float bands=sin(y*480.+noise2(vec2(u*14.,y*8.))*4.);c*=1.+bands*.024;
 vec2 q=vec2(u*23.,y*32.);vec2 id=floor(q),f=fract(q)-.5;vec2 off=(hash22(id)-.5)*.45;float r=mix(.045,.23,hash12(id+9.));float peb=1.-smoothstep(r*.8,r,length((f-off)*vec2(1.,1.35)));float keep=step(.71,hash12(id+23.));c=mix(c,mix(vec3(.41,.32,.27),vec3(.97,.87,.68),hash12(id+8.)),peb*keep*.9);
 float light=.61+.30*max(dot(normalize(n),normalize(vec3(-.6,.6,1.))),0.);gl_FragColor=vec4(c*light*.68,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`});
 const box=new T.BoxGeometry(SIZE,.68,SIZE,1,1,1);box.translate(0,-.66,0);const sides=new T.Mesh(box,[strata,strata,new T.MeshBasicMaterial({visible:false}),strata,strata,strata]);sides.castShadow=true;sides.receiveShadow=true;scene.add(sides);
 // Tiny real stones on the beach; one instanced draw call, deterministic placement.
 const stones=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),new T.MeshStandardMaterial({color:'#debf98',roughness:.93}),75);const dummy=new T.Object3D();let n=0;for(let i=0;i<400&&n<75;i++){const a=rng()*Math.PI*2,r=1.02+rng()*.58,x=Math.cos(a)*r,z=Math.sin(a)*r*.77,y=bedHeight(x,z);if(y<.385||Math.abs(x)<.72&&z>.14)continue;const s=.012+rng()*.023;dummy.position.set(x,y+s*.25,z);dummy.scale.set(s,s*.42,s*.75);dummy.rotation.set(rng()*3,rng()*6,rng()*2);dummy.updateMatrix();stones.setMatrixAt(n,dummy.matrix);stones.setColorAt(n,new T.Color().setHSL(.095+rng()*.04,.22,.56+rng()*.26));n++}stones.count=n;stones.castShadow=true;stones.receiveShadow=true;scene.add(stones);
 // Tiny tide-polished grains clustered in wrack lines on the beach. A
 // single near-only instanced batch, no additional textures or physics.
 const flecks=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshStandardMaterial({roughness:.86}),1250);
 const palette=['#f4e4b9','#bb8760','#fff4df','#e3b588','#e49b72','#e1c6a4','#b28e6d'];
 let count=0;
 for(let j=0;j<4300&&count<1250;j++){
  const a=rng()*Math.PI*2,r=Math.sqrt(rng()),x=Math.cos(a)*r*1.83,z=Math.sin(a)*r*1.55,y=bedHeight(x,z);
  if(y<.37||Math.abs(x+.16)<.54&&Math.abs(z+.40)<.41)continue;
  const wet=y<.49;
  const scale=(.0016+rng()**3*.0055)*(wet?1.45:1);
  dummy.position.set(x,y+.00042,z);dummy.scale.set(scale,scale*.46,scale*.71);
  dummy.rotation.set(.2*rng(),rng()*6,.3*rng());dummy.updateMatrix();
  flecks.setMatrixAt(count,dummy.matrix);flecks.setColorAt(count++,new T.Color(palette[Math.floor(rng()*palette.length)]));
 }
 flecks.count=count;flecks.receiveShadow=true;flecks.userData.nearDetail=true;flecks.visible=false;scene.add(flecks);
 return {ground,sides,setHouse(visible){house.value=Number(visible);}};
}
