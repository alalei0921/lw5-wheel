import * as T from './vendor/three.module.min.js';
import {makeTerrain,bedHeight,WATER,SIZE} from './terrain.js';
import {createWaterDynamics} from './dynamics.js';
import {bindIslandGestures} from './gestures.js';
import {makePalms} from './palms.js';
import {createCoconutEffects} from './coconut-effects.js';
import {makeCharacters} from './characters.js';
import {makeBreach} from './breach.js';
import {makeOffshore} from './offshore.js';
import {createSpray} from './spray.js';
import {makeWater} from './water.js';
import {makeCaustics} from './caustics.js';
import {BUILDING_LEVELS,createBuildingSeries} from './buildings.js';
import {createTableSeries} from './tables.js';
import {ISLAND_LAYOUT} from './scene-layout.js';
import {createMarineLife,MARINE_LEVELS} from './marine.js';
import {createStarRating} from './star-rating.js';
import {loadWhaleAsset} from './whale-asset.js';
import {loadMarineAsset} from './marine-assets.js';
import {createMarineAssetPreloader} from './marine-preload.js';
import {createRatingsState,RATING_DIMENSIONS} from './ratings-state.js';
import {createRadar} from './radar.js';
const canvas=document.querySelector('canvas');
const stage=document.querySelector('#scene-stage');
const ratingsScroll=document.querySelector('#ratings-scroll');
// Render policy is session-local. It never changes stored ratings or assets.
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const constrained=(navigator.deviceMemory||8)<=3||(navigator.hardwareConcurrency||8)<=4;
let economy=constrained,reduced=motion.matches,slowFrames=0,observations=0,lost=false;
let awakeUntil=0,replaySeconds=0,drawNeeded=true;
let fineResolution=false,detailDirty=true;
const pixelRatio=()=>Math.min(devicePixelRatio,economy?1.15:fineResolution?2.5:1.75);
function wake(seconds=0){
 drawNeeded=true;
 awakeUntil=Math.max(awakeUntil,performance.now()+seconds*1000);
}
const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(pixelRatio());renderer.setClearColor('#cfdee0');renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.03;
const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,1,.1,100);const world=new T.Group();scene.add(world);
// Warm low sun, skylight, and a narrow peach rim from the far side.
scene.add(new T.HemisphereLight('#e0f2ff','#ffdfbe',1.19));
const sun=new T.DirectionalLight('#ffedcf',3.42);
sun.position.set(-4.3,5.8,3.2);sun.castShadow=true;
const shadowSize=constrained?1024:2048;
sun.shadow.mapSize.set(shadowSize,shadowSize);
Object.assign(sun.shadow.camera,{left:-4.88,right:4.88,top:4.88,bottom:-4.88,near:.25,far:14});
sun.shadow.normalBias=.005;sun.shadow.bias=-.00015;sun.shadow.radius=3;scene.add(sun);
const fill=new T.DirectionalLight('#b9ebff',.62);fill.position.set(3,2,3);scene.add(fill);
const rim=new T.DirectionalLight('#ffd49e',1.38);rim.position.set(2.8,3,-4.5);scene.add(rim);
// A continuous matte cyclorama. Use the canvas coordinates for the backdrop
// only, so the sky never swims with the camera and remains legible behind type.
const backing=new T.ShaderMaterial({
 uniforms:{uBuffer:{value:new T.Vector2(1,1)}},toneMapped:false,depthWrite:false,depthTest:false,
 vertexShader:`void main(){gl_Position=vec4(position.xy,1.,1.);}`,
 fragmentShader:`uniform vec2 uBuffer;
 void main(){
  vec2 q=gl_FragCoord.xy/uBuffer;
  vec3 c=mix(vec3(.968,.932,.862),vec3(.747,.862,.883),smoothstep(.23,1.1,q.y));
  c+=vec3(.16,.115,.055)*exp(-3.7*dot(q-vec2(.72,.81),q-vec2(.72,.81)));
  c-=vec3(.085,.062,.041)*smoothstep(.15,.68,dot(q-.5,q-.5));
  gl_FragColor=vec4(c,1.);
 }`});
// Screen quad avoids the horizontal far-clip seam at a low grazing angle.
const floor=new T.Mesh(new T.PlaneGeometry(2,2),backing);
floor.frustumCulled=false;floor.renderOrder=-50;scene.add(floor);
const shadowFloor=new T.Mesh(new T.PlaneGeometry(16,16),new T.ShadowMaterial({color:'#30495a',opacity:.145}));
shadowFloor.rotation.x=-Math.PI/2;shadowFloor.position.y=-1.014;shadowFloor.receiveShadow=true;scene.add(shadowFloor);
// A soft ambient grounding shadow supplements the directional contact shadows.
const c=document.createElement('canvas');c.width=c.height=128;const cx=c.getContext('2d'),g=cx.createRadialGradient(64,64,9,64,64,64);g.addColorStop(0,'rgba(29,58,66,.53)');g.addColorStop(.65,'rgba(35,76,78,.26)');g.addColorStop(1,'rgba(57,68,57,0)');cx.fillStyle=g;cx.fillRect(0,0,128,128);const contact=new T.Mesh(new T.PlaneGeometry(11.95,11.95),new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false,toneMapped:false}));contact.rotation.x=-Math.PI/2;contact.position.y=-1.011;scene.add(contact);
const time={value:0},dynamics=createWaterDynamics({size:112,extent:SIZE,waterLevel:WATER,bedHeight});
const interactionTexture=new T.DataTexture(dynamics.data,dynamics.size,dynamics.size,T.RGBAFormat,T.FloatType);
interactionTexture.minFilter=interactionTexture.magFilter=renderer.extensions.has('OES_texture_float_linear')?T.LinearFilter:T.NearestFilter;
interactionTexture.generateMipmaps=false;interactionTexture.needsUpdate=true;
const caustics=makeCaustics(renderer,time,interactionTexture);const terrain=makeTerrain(world,time,caustics.texture);const palms=makePalms(world);makeCharacters(world);
const plot=ISLAND_LAYOUT.building,buildingSeries=createBuildingSeries(world,{position:[plot.x,plot.y,plot.z]}),tableSeries=createTableSeries(world,{...ISLAND_LAYOUT.table,level:0});
const panel=document.querySelector('#ratings-panel'),ratingStore=createRatingsState({persist:false}),ratings=Object.create(null),radar=createRadar(document.querySelector('#radar'),RATING_DIMENSIONS);
let selectedStars=0,controls=null,requestMarineAssets=()=>{},ratingsEnabled=false,ratingContext=null;
function buildingState(){return {stars:selectedStars,building:buildingSeries.getState(),table:tableSeries.getState()}}
const spray=createSpray(scene,(x,z)=>WATER+sampleHeight(x,z));
function waterContact(x,z,strength,radius){
 dynamics.disturb(x,z,strength,radius);
 spray.emit(x,z,strength,economy,reduced);
}
const humpback=makeOffshore(makeBreach(world,{time,interactionTexture}),waterContact);
const marine=createMarineLife(world,{visitor:humpback,bedHeight,waterLevel:WATER,extent:SIZE,sampleFlow:(x,z)=>dynamics.sampleFlow(x,z),waterState:()=>dynamics.getState(),disturb:waterContact,sampleSurface:(x,z)=>WATER+sampleHeight(x,z)});
const coconutSources=palms.flatMap(crown=>crown.children.filter(mesh=>mesh.userData.role==='coconut').map(mesh=>({id:mesh.userData.coconutId,treeIndex:mesh.userData.treeIndex,mesh})));
const coconuts=createCoconutEffects(world,{coconuts:coconutSources,bedHeight,waterLevel:WATER,extent:SIZE,sampleFlow:(x,z)=>dynamics.sampleFlow(x,z),sampleSurface:(x,z)=>WATER+sampleHeight(x,z),disturb:waterContact});
const replayButton=document.querySelector('#marine-replay');
function cancelRatings(){Object.values(ratings).forEach(rating=>rating.cancel());}
function showRating(key,value){const output=document.querySelector('#value-'+key);output.textContent=value===null?'未评':String(Number.isInteger(value)?value:value.toFixed(1));output.dataset.unrated=String(value===null);}
function applyModel(key,value){
 wake();
 const stars=value??0;
 if(key==='hotel'){detailDirty=true;terrain.setHouse(stars>0);const changed=stars!==selectedStars;buildingSeries.setLevel(stars);tableSeries.setLevel(stars);selectedStars=stars;if(changed)renderer.shadowMap.needsUpdate=true;}
 if(key==='marine'){marine.setLevel(stars);if(reduced){replaySeconds=0;marine.resetMotion();}replayButton.disabled=!ratingsEnabled||stars===0;requestMarineAssets(stars);}
}
function syncRating(key,live=false){
 const value=ratingStore.getState().values[key],host=document.querySelector('#rating-'+key),widget=ratings[key];
 widget.setValue(value??0,{preserveDrag:live});host.dataset.unrated=String(value===null);host.closest('.dimension-row')?.setAttribute('data-unrated',String(value===null));
 document.querySelector('#unset-'+key).setAttribute('aria-pressed',String(value===null));
 showRating(key,live?widget.getState().previewValue:value);
}
function setRating(key,value,{persist=false,live=false}={}){
 if(!ratingsEnabled){ratings[key]?.cancel();syncRating(key);return ratingStore.getState();}
 const state=ratingStore.setValue(key,value,{persist:false});applyModel(key,state.values[key]);syncRating(key,live);radar.update(state.values);
 window.dispatchEvent(new CustomEvent('lw5:rating-change',{detail:{key,value:state.values[key],context:ratingContext?{...ratingContext}:null}}));
 return state;
}
function setRatingsEnabled(enabled){
 ratingsEnabled=!!enabled;
 for(const {key} of RATING_DIMENSIONS){
  const host=document.querySelector('#rating-'+key),track=host.querySelector('[role=slider]'),clear=host.querySelector('button');
  host.inert=!ratingsEnabled;host.setAttribute('aria-disabled',String(!ratingsEnabled));
  if(track){track.tabIndex=ratingsEnabled?0:-1;track.setAttribute('aria-disabled',String(!ratingsEnabled));}
  if(clear)clear.disabled=!ratingsEnabled;document.querySelector('#unset-'+key).disabled=!ratingsEnabled;
 }
 replayButton.disabled=!ratingsEnabled||(ratingStore.getState().values.marine??0)===0;
 if(!ratingsEnabled)cancelRatings();
}
function restoreRatings(values={},options={}){
 awakeUntil=0;replaySeconds=0;cancelRatings();controls?.cancel();velocity=0;setRatingsEnabled(false);ratingContext=options.context?{...options.context}:null;
 for(const {key} of RATING_DIMENSIONS){ratingStore.setValue(key,values[key]??null,{persist:false});syncRating(key);}
 const state=ratingStore.getState();for(const key of ['hotel','marine'])applyModel(key,state.values[key]);radar.update(state.values);
 marine.resetMotion();coconuts.reset();dynamics.reset();spray.clear();interactionTexture.needsUpdate=true;renderer.shadowMap.needsUpdate=true;
 setRatingsEnabled(!!options.enabled);return state;
}
function setBuildingLevel(value,persist=true,live=false){const number=value===null?null:Number(value);if(number!==null&&!Number.isFinite(number))return;setRating('hotel',number,{persist,live});return buildingState();}
function setMarineLevel(value,persist=true,live=false){const number=value===null?null:Number(value);if(number!==null&&!Number.isFinite(number))return;setRating('marine',number,{persist,live});return marine.getState();}
const ratingStart=()=>{controls?.cancel();velocity=0;};
for(const {key,label} of RATING_DIMENSIONS){
 ratings[key]=createStarRating(document.querySelector('#rating-'+key),{
  value:ratingStore.getState().values[key]??0,label,
  onPreview:value=>showRating(key,ratings[key]?.getState().dragging?value:ratingStore.getState().values[key]),
  onCommit:(value,meta)=>setRating(key,value,{live:!!meta?.live}),
  onExplicitSelect:value=>{if(ratingStore.getState().values[key]===null)setRating(key,value);},
  onInteractionStart:ratingStart,
 });
 document.querySelector('#unset-'+key).onclick=()=>{ratingStart();ratings[key].cancel();setRating(key,null);};
 syncRating(key);
}
for(const key of ['hotel','marine'])applyModel(key,ratingStore.getState().values[key]);
radar.update(ratingStore.getState().values);marine.resetMotion();
function replay(){
 if(reduced)replaySeconds=8;
 marine.replay();wake();
}
replayButton.onclick=()=>{if(ratingsEnabled)replay();};
setRatingsEnabled(false);

const water=makeWater(scene,camera,renderer,time,caustics.texture,interactionTexture,spray.events);
let theta=.22,phi=1.03,zoom=1,drag=false,velocity=0,movingUntil=0,lastWake=0,lastWaterHit=null;
const target=new T.Vector3(0,.55,0),raycaster=new T.Raycaster(),pointer=new T.Vector2(),waterPlane=new T.Plane(new T.Vector3(0,1,0),-WATER),hit=new T.Vector3();
let frame=0,lastFrame=null,frameTimes=[],paused=false,stageWidth=0,stageHeight=0,stageRect=null;
function refreshStageBounds(){const r=canvas.getBoundingClientRect();stageRect={left:r.left,top:r.top,width:r.width,height:r.height};return r;}
// Camera stays on a safe orbit. Below 0.60× distance only the lens narrows.
// The orbit radius is larger than the entire water block at any allowed pitch.
const focus=new T.Vector3(0,.55,0),homeTarget=focus.clone(),orbit=new T.Vector3();
const expand=document.querySelector('#expand-stage'),shell=document.querySelector('.page-shell');
const nearButton=document.querySelector('#near-view'),seaButton=document.querySelector('#sea-view');
const clamp=T.MathUtils.clamp, smooth=T.MathUtils.smoothstep;
let flight=null,pinch=null,detailMode=false,lastDetail=false;
const alwaysAwake=()=>{velocity=0;flight=null;lastWaterHit=null;};
// Zoomed views keep the previous magnification. In overview, a portrait
// device needs space for the block diagonal; a wide one is height-limited.
// Keep frame width independent of yaw so a spin never pumps the zoom.
function frameHalf(){
 const wide=smooth(stageWidth/Math.max(1,stageHeight),1,1.36);
 return 4.37+(.99-wide*(.23+.50*smooth(phi,.75,1.25)))*smooth(zoom,.52,1);
}
function view(){
 wake();
 const aspect=stageWidth/Math.max(stageHeight,1);
 const wideTan=Math.tan(Math.PI/10);
 const radius=Math.max(.60,zoom),dist=frameHalf()*radius/(wideTan*Math.min(1,aspect));
 const close=1-smooth(zoom,.2,.82);
 camera.fov=T.MathUtils.radToDeg(2*Math.atan(wideTan*zoom/radius));
 camera.setViewOffset(stageWidth,stageHeight,0,stageHeight*(.059*smooth(aspect,.85,1.35)+.010)*(1-close),stageWidth,stageHeight);
 camera.updateProjectionMatrix();
 target.copy(focus);
 orbit.setFromSphericalCoords(dist,phi,theta);orbit.y-=.55*radius;
 camera.position.copy(target).add(orbit);camera.lookAt(target);camera.updateMatrixWorld(true);
 const header=stage.querySelector('header');if(header)header.style.opacity=String(smooth(zoom,.51,.86));
 stage.dataset.close=String(zoom<.62);
 nearButton.setAttribute('aria-pressed',String(zoom<.28&&focus.y>.62));
 seaButton.setAttribute('aria-pressed',String(zoom<.4&&focus.y<=.62));
 if(zoom<.48)detailMode=true;else if(zoom>.56)detailMode=false;
 movingUntil=performance.now()+240;
}
function beginFocus(x,y){
 alwaysAwake();
 const r=refreshStageBounds();
 const aim=new T.Vector3();
 pointer.set((x-r.left)*2/r.width-1,1-(y-r.top)*2/r.height);
 raycaster.setFromCamera(pointer,camera);
 const plane=new T.Plane(new T.Vector3(0,1,0),-WATER);
 if(!raycaster.ray.intersectPlane(plane,aim))aim.copy(focus);
 const onSand=new T.Vector3();plane.constant=-.70;
 if(raycaster.ray.intersectPlane(plane,onSand)&&(bedHeight(aim.x,aim.z)>WATER-.08||bedHeight(onSand.x,onSand.z)>WATER))
  aim.copy(onSand);
 // Keep the pinch midpoint in place on the focal plane, even when starting
 // from an oblique view. Pan can be combined with a two-finger zoom.
 pinch={x,y,original:focus.clone(),aim,zoom};
 return zoom;
}
function changeFocus(value,x,y){
 if(!pinch||!Number.isFinite(value))return;
 zoom=clamp(value,.115,1.35);
 const k=zoom/pinch.zoom;
 focus.copy(pinch.original).lerp(pinch.aim,1-k);
 focus.y=clamp(focus.y,.28,.92);
 if(zoom>=1){focus.copy(homeTarget);view();return;}
 if(zoom>pinch.zoom&&pinch.zoom<1)focus.y=T.MathUtils.lerp(pinch.original.y,.55,(zoom-pinch.zoom)/(1-pinch.zoom));
 // Project the new pinch/pointer ray onto the same plane. Compensate for
 // both the shifting view offset and the lens change at the orbit limit.
 view();
 const r=stageRect;
 pointer.set((x-r.left)*2/r.width-1,1-(y-r.top)*2/r.height);
 raycaster.setFromCamera(pointer,camera);
 const plane=new T.Plane(new T.Vector3(0,1,0),-pinch.aim.y);
 if(raycaster.ray.intersectPlane(plane,hit)){
  focus.x+=pinch.aim.x-hit.x;
  focus.z+=pinch.aim.z-hit.z;
 }
 const freedom=1-smooth(zoom,.54,1),limit=(SIZE*.5-.32)*freedom;
 focus.x=clamp(focus.x,-limit,limit);focus.z=clamp(focus.z,-limit,limit);
 target.copy(focus);camera.position.copy(target).add(orbit);camera.updateMatrixWorld(true);
}
function frameSubject(point,ratio,angle,pitchAngle){
 controls.cancel();cancelRatings();alwaysAwake();
 const delta=Math.atan2(Math.sin(angle-theta),Math.cos(angle-theta));
 flight={start:performance.now(),from:focus.clone(),point,ratio,initialZoom:zoom,initialPhi:phi,pitchAngle,initialTheta:theta,delta};
 animateFocus(flight.start);
}
function animateFocus(ms){
 if(!flight)return;
 const f=flight,t=reduced?1:smooth(ms-f.start,0,660);
 theta=f.initialTheta+f.delta*t;phi=T.MathUtils.lerp(f.initialPhi,f.pitchAngle,t);
 zoom=Math.exp(T.MathUtils.lerp(Math.log(f.initialZoom),Math.log(f.ratio),t));
 focus.lerpVectors(f.from,f.point,t);
 if(t>=1)flight=null;
 view();
}
function displayDetails(){
 const visible=detailMode&&!economy;
 if(lastDetail===visible&&!detailDirty)return;
 world.traverse(obj=>{if(obj.userData.nearDetail)obj.visible=visible;});
 lastDetail=visible;detailDirty=false;renderer.shadowMap.needsUpdate=true;
}
function setExpanded(show){
 controls.cancel();cancelRatings();alwaysAwake();
 shell.classList.toggle('is-expanded',show);
 ratingsScroll.inert=show;
 expand.setAttribute('aria-pressed',String(show));expand.setAttribute('aria-label',show?'收起大图':'展开大图');
 expand.title=expand.getAttribute('aria-label');resize();
}
function initViewer(){
 for(const element of [nearButton,seaButton,expand])element.hidden=false;
 nearButton.onclick=()=>frameSubject(new T.Vector3(0,.806,.475),.137,.135,1.245);
 seaButton.onclick=()=>{
  const a=marine.getState().actors.filter(a=>a.visible&&!a.isShore).sort((a,b)=>b.bounds.length-a.bounds.length)[0];
  if(!a){frameSubject(new T.Vector3(.18,.465,1.54),.345,.20,.875);return;}
  const {x,z}=a.position;
  frameSubject(new T.Vector3(x*.94,.24,z*.94),.235,Math.atan2(x,z)-.12,.61);
 };
 expand.onclick=()=>setExpanded(!shell.classList.contains('is-expanded'));
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&shell.classList.contains('is-expanded')&&!document.querySelector('dialog[open]'))setExpanded(false);
 });
 canvas.addEventListener('wheel',event=>{
  if(!event.deltaY||drag||!Number.isFinite(event.deltaY))return;
  event.preventDefault();
  beginFocus(event.clientX,event.clientY);
  const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?190:1);
  changeFocus(zoom*Math.exp(clamp(delta,-200,200)*(event.ctrlKey?.012:.0018)),event.clientX,event.clientY);
 },{passive:false});
}
function resize(){
 const width=Math.max(1,stage.clientWidth),height=Math.max(1,stage.clientHeight),dpr=pixelRatio();
 if(width!==stageWidth||height!==stageHeight||dpr!==renderer.getPixelRatio()){
  if(width!==stageWidth||height!==stageHeight){cancelRatings();controls?.cancel();velocity=0;}
  stageWidth=width;stageHeight=height;renderer.setPixelRatio(dpr);renderer.setSize(width,height,false);camera.aspect=width/height;
  view();
  const size=renderer.getDrawingBufferSize(new T.Vector2());backing.uniforms.uBuffer.value.copy(size);water.resize(size.x,size.y);
 }
 refreshStageBounds();
}
const stageObserver=new ResizeObserver(resize);stageObserver.observe(stage);addEventListener('resize',resize);globalThis.visualViewport?.addEventListener('resize',resize);resize();
// Marine volume checks only need height. Keep this hot path allocation-free.
function sampleHeight(x,z){
 const n=dynamics.size,data=dynamics.data;
 const fx=T.MathUtils.clamp((x/SIZE+.5)*(n-1),0,n-1),fz=T.MathUtils.clamp((z/SIZE+.5)*(n-1),0,n-1);
 const ix=Math.min(n-2,Math.floor(fx)),iz=Math.min(n-2,Math.floor(fz)),a=fx-ix,b=fz-iz;
 const j=(iz*n+ix)*4,k=j+n*4;
 return (data[j]*(1-a)+data[j+4]*a)*(1-b)+(data[k]*(1-a)+data[k+4]*a)*b;
}
function sampleWater(x,z){const n=dynamics.size,fx=T.MathUtils.clamp((x/SIZE+.5)*(n-1),0,n-1),fz=T.MathUtils.clamp((z/SIZE+.5)*(n-1),0,n-1),ix=Math.min(n-2,Math.floor(fx)),iz=Math.min(n-2,Math.floor(fz)),a=fx-ix,b=fz-iz;const result=[];for(let c=0;c<4;c++){const at=(xx,zz)=>dynamics.data[(zz*n+xx)*4+c];result.push((at(ix,iz)*(1-a)+at(ix+1,iz)*a)*(1-b)+(at(ix,iz+1)*(1-a)+at(ix+1,iz+1)*a)*b)}return {height:result[0],dx:result[1],dz:result[2],wet:result[3]}}
function waterHit(x,y,meanPlane=false){const rect=refreshStageBounds();if(rect.width<=0||rect.height<=0||x<rect.left||x>rect.right||y<rect.top||y>rect.bottom)return null;pointer.set((x-rect.left)/rect.width*2-1,1-(y-rect.top)/rect.height*2);camera.updateMatrixWorld(true);raycaster.setFromCamera(pointer,camera);waterPlane.constant=-WATER;if(!raycaster.ray.intersectPlane(waterPlane,hit))return null;for(let i=0;i<(meanPlane?0:2);i++){waterPlane.constant=-(WATER+sampleWater(hit.x,hit.z).height);if(!raycaster.ray.intersectPlane(waterPlane,hit))return null;}if(Math.max(Math.abs(hit.x),Math.abs(hit.z))>SIZE/2-.035||bedHeight(hit.x,hit.z)>WATER-.045)return null;const obstruction=raycaster.intersectObjects([buildingSeries.root,tableSeries.root],true)[0];if(obstruction&&obstruction.distance<raycaster.ray.origin.distanceTo(hit))return null;return {x:hit.x,z:hit.z};}
const coconutPoint=new T.Vector3(),coconutProjection=new T.Vector3(),coconutRay=new T.Raycaster();
function projectCoconuts(){
 const rect=refreshStageBounds();world.updateMatrixWorld(true);camera.updateMatrixWorld(true);
 return coconutSources.filter(source=>coconuts.isAttached(source.id)).map(source=>{
  source.mesh.getWorldPosition(coconutPoint);coconutProjection.copy(coconutPoint).project(camera);
  coconutRay.set(camera.position,coconutPoint.clone().sub(camera.position).normalize());
  const obstruction=coconutRay.intersectObjects([buildingSeries.root,tableSeries.root],true)[0];
  const x=rect.left+(coconutProjection.x+1)*rect.width/2,y=rect.top+(1-coconutProjection.y)*rect.height/2;
  return {id:source.id,treeIndex:source.treeIndex,x,y,depth:coconutProjection.z,ready:coconuts.canDrop(source.id),visible:coconutProjection.z>=-1&&coconutProjection.z<=1&&x>=rect.left&&x<=rect.right&&y>=rect.top&&y<=rect.bottom&&(!obstruction||obstruction.distance>=camera.position.distanceTo(coconutPoint)-.09)};
 });
}
function pickCoconut(x,y){
 const rect=refreshStageBounds();if(x<rect.left||x>rect.right||y<rect.top||y>rect.bottom)return null;
 // Expand only the tiny original nuts, not the whole palm crown. Nearby nuts
 // resolve to the closest screen centre and stay bounded by the same budget.
 return projectCoconuts().filter(p=>p.visible).map(p=>({...p,distance:Math.hypot(p.x-x,p.y-y)}))
  .filter(p=>p.distance<=19).sort((a,b)=>a.distance-b.distance||a.depth-b.depth)[0]?.id??null;
}
function touchWater(x,y,strength,force=false){const now=performance.now(),p=waterHit(x,y);if(!p){lastWaterHit=null;return false}if(!force&&((now-lastWake)<45||(lastWaterHit&&Math.hypot(p.x-lastWaterHit.x,p.z-lastWaterHit.z)<.10)))return false;wake(2.5);waterContact(p.x,p.z,strength,force?.24:.17);lastWaterHit=p;lastWake=now;return true;}
function rockScreen(dx,dy){const right=new T.Vector3().setFromMatrixColumn(camera.matrixWorld,0),forward=new T.Vector3(camera.position.x,0,camera.position.z).normalize();dynamics.rock(right.x*dx/145+forward.x*dy/190,right.z*dx/145+forward.z*dy/190);}
const halo=document.querySelector('#water-halo');let deepContact=false,lastStirTime=0;
function endStir(){if(deepContact){dynamics.endStir();wake(2.5);}deepContact=false;lastWaterHit=null;}
controls=bindIslandGestures(canvas,{
 getTapTarget:pickCoconut,
 onTargetTap:id=>{if(coconuts.drop(id)){renderer.shadowMap.needsUpdate=true;wake(11);}},
 isWater:(x,y)=>!!waterHit(x,y,true),
 onStart:alwaysAwake,
 onMode:mode=>{drag=mode!=='idle';if(mode!=='stir')endStir();},
 onOrbit:(dx,dy,elapsed)=>{if(!reduced)rockScreen(T.MathUtils.clamp(dx,-35,35),T.MathUtils.clamp(dy,-35,35));theta-=dx*.006;phi=T.MathUtils.clamp(phi+dy*.004,.6,1.30);velocity=T.MathUtils.clamp(-dx*.006/Math.max(12,elapsed),-.012,.012);view();},
 onOrbitEnd:({cancelled,idleMs})=>{if(reduced||cancelled||idleMs>100)velocity=0;else rockScreen(velocity*24,0);},
 onTap:(x,y)=>touchWater(x,y,1.75,true),
 onStirStart:(x,y)=>{velocity=0;lastWaterHit=null;const p=waterHit(x,y,true);if(p){deepContact=dynamics.beginStir(p.x,p.z);lastStirTime=performance.now();}},
 onStirMove:(x,y)=>{const p=waterHit(x,y,true),now=performance.now();if(!p){endStir();return}if(!deepContact){deepContact=dynamics.beginStir(p.x,p.z);}else dynamics.moveStir(p.x,p.z,Math.max(.008,(now-lastStirTime)/1000));lastStirTime=now;},
 onHalo:({visible,x,y})=>{halo.classList.toggle('active',visible);if(visible){halo.style.left=x+'px';halo.style.top=y+'px'}else endStir();},
 onPinchStart:beginFocus,onPinch:changeFocus
});
ratingsScroll.addEventListener('pointerdown',()=>{controls.cancel();velocity=0;},{capture:true});
for(const button of [replayButton,document.querySelector('#reset')])button.addEventListener('pointerdown',()=>{cancelRatings();controls.cancel();velocity=0;});
function reset(){flight=null;pinch=null;focus.copy(homeTarget);awakeUntil=0;replaySeconds=0;cancelRatings();controls.cancel();theta=.22;phi=1.03;zoom=1;velocity=0;marine.resetMotion();coconuts.reset();dynamics.reset();spray.clear();interactionTexture.needsUpdate=true;renderer.shadowMap.needsUpdate=true;view();}
document.querySelector('#reset').onclick=reset;
initViewer();
document.addEventListener('visibilitychange',()=>{paused=document.hidden;lastFrame=null;wake();if(paused){spray.clear();cancelRatings();controls.cancel();velocity=0;coconuts.reset();renderer.shadowMap.needsUpdate=true;}});
addEventListener('blur',()=>{wake();cancelRatings();controls.cancel();velocity=0;coconuts.reset();renderer.shadowMap.needsUpdate=true;});
function onPageScroll(event){
 cancelRatings();
 // The lower pane scrolls independently; its momentum cannot cancel a new
 // canvas gesture or move the camera. Pointer entry into that pane stops any
 // previous canvas gesture above. Viewport/document movement still cancels it.
 if(event?.target===ratingsScroll)return;
 controls.cancel();velocity=0;refreshStageBounds();
}
addEventListener('scroll',onPageScroll,{capture:true,passive:true});globalThis.visualViewport?.addEventListener('scroll',onPageScroll,{passive:true});
function refreshScene(){
 lastFrame=null;renderer.shadowMap.needsUpdate=true;interactionTexture.needsUpdate=true;
 movingUntil=performance.now()+250;wake();
}
motion.addEventListener('change',event=>{
 reduced=event.matches;velocity=0;awakeUntil=0;replaySeconds=0;
 controls.cancel();marine.resetMotion();coconuts.reset();dynamics.reset();spray.clear();refreshScene();
});
canvas.addEventListener('webglcontextlost',event=>{
 event.preventDefault();lost=true;cancelRatings();controls.cancel();velocity=0;
 // Detach framebuffer listeners while the original context is still lost.
 // Three will initialise fresh resources on the next draw.
 water.releaseTargets();caustics.releaseTargets();
 // Dispose only GPU allocations. Keep the loaded image data, geometry,
 // skeletons, scene hierarchy and in-memory journal for restoration.
 const stale=new Set([interactionTexture]);
 scene.traverse(node=>{
  if(node.geometry)stale.add(node.geometry);
  if(node.skeleton?.boneTexture)stale.add(node.skeleton.boneTexture);
  for(const m of [].concat(node.material||[])){
   stale.add(m);
   for(const item of Object.values(m))if(item?.isTexture)stale.add(item);
  }
 });
 stale.forEach(item=>item.dispose());
 if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null;}
});
canvas.addEventListener('webglcontextrestored',()=>{lost=false;refreshScene();});
addEventListener('pageshow',refreshScene);
function adapt(elapsed){
 // Measure a sustained slowdown, not model decode, a background gap or a
 // single missed frame. Switch once, outside an active drag or rating.
 if(economy||reduced||frame<60||!elapsed||elapsed>150)return;
 slowFrames+=Number(elapsed>26);observations++;
 if(observations<90||drag||document.querySelector('[data-dragging="true"]'))return;
 if(slowFrames>observations*.6){economy=true;resize();refreshScene();}
 observations=slowFrames=0;
}
function animate(ms){
 requestAnimationFrame(animate);
 if(paused||lost)return;
 if(flight)animateFocus(ms);
 if(!drag&&!flight&&fineResolution!==(detailMode&&!economy)){
  fineResolution=detailMode&&!economy;resize();
 }
 displayDetails();
 // Reduced motion is still while idle. Gestures, coconut taps and an explicit
 // replay may animate; opening a record and changing scores never force playback.
 if(reduced&&!drawNeeded&&!drag&&ms>awakeUntil&&replaySeconds<=0){lastFrame=null;return;}
 const elapsed=lastFrame===null?0:Math.max(0,ms-lastFrame);
 if(economy&&elapsed>0&&elapsed<31&&!drawNeeded&&!drag)return;
 adapt(elapsed);
 const dt=Math.min(elapsed/1000,.0667);
 if(lastFrame!==null&&frame>60){frameTimes.push(elapsed);if(frameTimes.length>600)frameTimes.shift();}
 lastFrame=ms;
 if(!reduced&&!drag&&Math.abs(velocity)>.000015){
  const delta=velocity*dt*1000;theta+=delta;dynamics.rock(Math.cos(theta)*delta*.26,-Math.sin(theta)*delta*.26);
  velocity*=Math.pow(.94,dt*1000/16.7);view();
 }
 if(!reduced)time.value+=dt;
 humpback.step(dt,economy,reduced);
 dynamics.step(dt);
 if(!reduced||replaySeconds>0){
  marine.step(dt,time.value);
  if(reduced){replaySeconds=Math.max(0,replaySeconds-dt);if(!replaySeconds)marine.resetMotion();}
 }
 coconuts.step(dt,time.value);spray.step(dt);// The offshore visitor uses the existing depth pass even on an unrated island.
 water.setMarineActive(true);
 interactionTexture.needsUpdate=true;
 if(!reduced)palms.forEach((p,i)=>{p.rotation.z=Math.sin(time.value*.42+i)*.008;p.rotation.x=Math.cos(time.value*.36+i)*.006;});
 if(frame%(economy?8:4)===0)renderer.shadowMap.needsUpdate=true;
 if(!economy||drawNeeded||drag||frame%2===0)caustics.render();
 water.render(target,drawNeeded||drag||ms<movingUntil||humpback.breaking,economy?4:2,economy);
 drawNeeded=false;frame++;
}
requestAnimationFrame(animate);
window.preview={renderer,scene,camera,version:16,
 coconuts:{getState:()=>coconuts.getState(),projectTargets:projectCoconuts,pick:pickCoconut},
 ratings:{getState:()=>ratingStore.getState(),setValue:(key,value)=>setRating(key,value),restore:restoreRatings,setEnabled:setRatingsEnabled,cancel:cancelRatings,dimensions:RATING_DIMENSIONS,storageKey:null},
 rating:{building:{getState:()=>ratings.hotel.getState()},marine:{getState:()=>ratings.marine.getState()},storageKey:ratingStore.storageKey},
 marine:{setLevel:setMarineLevel,getState:()=>marine.getState(),replay,resetMotion:()=>marine.resetMotion(),levels:MARINE_LEVELS},building:{setLevel:setBuildingLevel,getState:buildingState,levels:BUILDING_LEVELS},food:{getAnchors:()=>tableSeries.getFoodAnchors()},setView:(t,p)=>{flight=null;theta=t;phi=p;velocity=0;view()},reset,
 water:{getState:()=>dynamics.getState(),sampleFlow:(x,z)=>dynamics.sampleFlow(x,z),sample:sampleWater,project:(x,z)=>{const rect=refreshStageBounds(),p=new T.Vector3(x,WATER+sampleWater(x,z).height,z).project(camera);return {x:rect.left+(p.x+1)*rect.width/2,y:rect.top+(1-p.y)*rect.height/2}},texture:interactionTexture},
 getState:()=>{refreshStageBounds();return {theta,phi,zoom,focus:focus.toArray(),detailMode,fineResolution,flight:!!flight,drag,activePointer:controls.getState().activePointer,orbitGesture:controls.getState().mode==='orbit',gesture:controls.getState(),paused,frame,economy,reduced,lost,replaySeconds,time:time.value,cssWidth:stageWidth,cssHeight:stageHeight,stage:{...stageRect},dpr:renderer.getPixelRatio(),triangles:renderer.info.render.triangles,calls:renderer.info.render.calls}},
 getMetrics:()=>{const a=[...frameTimes].sort((a,b)=>a-b);return {samples:a.length,medianMs:a[Math.floor(a.length*.5)],p95Ms:a[Math.floor(a.length*.95)],meanMs:a.reduce((s,x)=>s+x,0)/a.length}},resetMetrics:()=>{frameTimes=[];frame=61}};

// Load only species requested by the selected rating, with two bounded
// transfers at a time. Existing residents stay usable while originals arrive.
const marineAssetLoader=createMarineAssetPreloader({
 specs:[
  {kind:'turtle',minLevel:3},
  {kind:'manta',minLevel:4},
  {kind:'reefShark',minLevel:4.5},
  {kind:'whaleShark',minLevel:5},
 ],
 loadAsset:kind=>kind==='whaleShark'?loadWhaleAsset():loadMarineAsset(kind),
 registerAsset:(kind,asset,options)=>{
  const ok=kind==='whaleShark'?marine.setWhaleAsset(asset):marine.setMarineAsset(kind,asset,options);
  if(ok){if(reduced&&replaySeconds<=0)marine.resetMotion();wake();}
  return ok;
 },
});
requestMarineAssets=level=>marineAssetLoader.ensure(level);
window.preview.whaleAsset={getState(){
 const {status}=marineAssetLoader.getState().whaleShark;
 return {status,source:status==='ready'?'alenzo':'procedural-fallback'};
}};
window.preview.marineAssets={getState:()=>marineAssetLoader.getState()};
requestMarineAssets(marine.getState().level);

// The host owns records. This bridge only restores or displays a selected draft.
export const journalScene={restore:restoreRatings,setEnabled:setRatingsEnabled,cancel:cancelRatings,getState:()=>ratingStore.getState()};
window.dispatchEvent(new CustomEvent('lw5:scene-ready',{detail:{scene:journalScene}}));
