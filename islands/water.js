import * as T from './vendor/three.module.min.js';
import {noiseGLSL,waveGLSL} from './shaders.js';
import {WATER,SIZE} from './terrain.js';
export function makeWater(scene,camera,renderer,time,causticTexture,interactionTexture,events=Array.from({length:6},()=>new T.Vector4())){
 // Older WebKit GPUs can sample half floats without rendering to them.
 const type=(renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float'))?T.HalfFloatType:T.UnsignedByteType;
 const refraction=new T.WebGLRenderTarget(1,1,{type,minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:true});refraction.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType);
 const reflection=new T.WebGLRenderTarget(1,1,{type,minFilter:T.LinearFilter,magFilter:T.LinearFilter});
 const mirrorCamera=camera.clone(),mirrorMatrix=new T.Matrix4(),clip=new T.Plane(new T.Vector3(0,1,0),-WATER+.01),underClip=new T.Plane(new T.Vector3(0,-1,0),WATER+.235);
 const uniforms={uFoam:{value:events},uEconomy:{value:false},uInteraction:{value:interactionTexture},uInteractionTexel:{value:new T.Vector2(1/interactionTexture.image.width,1/interactionTexture.image.height)},uTime:time,uCaustic:{value:causticTexture},uScene:{value:refraction.texture},uDepth:{value:refraction.depthTexture},uReflection:{value:reflection.texture},uSize:{value:new T.Vector2()},uNear:{value:camera.near},uFar:{value:camera.far},uMirror:{value:mirrorMatrix},uCameraVP:{value:new T.Matrix4()},uCameraInvVP:{value:new T.Matrix4()},uMarineActive:{value:false}};
 const vertex=`uniform float uTime;uniform mat4 uMirror;varying vec3 vWorld;varying float vEyeDepth;varying vec4 vReflect;varying vec3 vN;${waveGLSL}
 void main(){vec3 p=position;if(normal.y>.5){p.y+=waveHeight(p.xz,uTime);}else {float k=smoothstep(-.32,.38,p.y);p.y+=waveHeight(p.xz,uTime)*k;}vWorld=(modelMatrix*vec4(p,1.)).xyz;vN=normal;vec4 eye=modelViewMatrix*vec4(p,1.);vEyeDepth=-eye.z;vReflect=uMirror*vec4(vWorld,1.);gl_Position=projectionMatrix*eye;}`;
 const fragment=`const float uEdge=${(SIZE*.5).toFixed(5)};uniform vec4 uFoam[6];uniform bool uEconomy;uniform float uTime;uniform sampler2D uScene,uDepth,uReflection;uniform vec2 uSize;uniform float uNear,uFar;uniform mat4 uCameraVP,uCameraInvVP;uniform bool uMarineActive;varying vec3 vWorld;varying float vEyeDepth;varying vec4 vReflect;varying vec3 vN;${noiseGLSL}${waveGLSL}
 float linearDepth(float z){return uNear*uFar/(uFar-z*(uFar-uNear));}
 vec3 sky(vec3 r){
  vec3 cloud=mix(vec3(1.12,.89,.66),vec3(.22,.54,.87),smoothstep(-.09,.75,r.y));
  float disk=max(0.,dot(r,normalize(vec3(.38,.59,-1.))));
  return cloud+vec3(1.,.77,.47)*pow(disk,41.)*.84;
 }
 // Capillary normals only affect the reflected sky and sun, so they never
 // magnify an unrelated colour/depth sample into a moving white fleck.
 vec2 smallWaves(vec2 p,float t){
  float footprint=max(length(dFdx(p)),length(dFdy(p)));
  float distanceFade=1.-smoothstep(.012,.036,footprint);
  if(uEconomy)return vec2(0.);
  vec2 dir=vec2(.83,.56);
  vec2 q=p+.036*vec2(sin(p.y*11.+t),sin(p.x*7.-t*.57));
  vec2 f=dir*cos(dot(q,vec2(55.,37.))-t*1.12)*.033+
         vec2(-.55,.84)*cos(dot(q,vec2(-48.,72.))+t*.89)*.027+
         vec2(.24,-.97)*cos(dot(q,vec2(31.,-117.))-t*1.42)*.019;
  return f*distanceFade;
 }
 float foamFront(vec2 p,float grain){
  float cover=0.;
  for(int j=0;j<6;j++){
   vec4 eventData=uFoam[j];if(eventData.w<=0.)continue;
   float age=eventData.z,d=distance(p,eventData.xy);
   float r=d-.041-age*(.58+.15*eventData.w)+.046*(grain-.5);
   float crest=1.-smoothstep(.001,.022+.041*age,abs(r));
   float wake=(1.-smoothstep(.008,.047,abs(r+.095)))*.33;
   cover=max(cover,(crest+wake)*eventData.w*(1.-smoothstep(.01,1.32,age)));
  }
  return cover;
 }
 // Reuse the existing color/depth capture: no animal-only pass or random samples.
 // A candidate must be real geometry between the moving surface and the bed.
 // Empty water retains the original procedural/bed path exactly.
 vec3 scenePoint(vec2 uv,float depth){vec4 p=uCameraInvVP*vec4(uv*2.-1.,depth*2.-1.,1.);return p.xyz/p.w;}
 float submergedGeometry(vec3 p){float bounds=1.-smoothstep(uEdge-.025,uEdge,max(abs(p.x),abs(p.z)));if(bounds<=0.)return 0.;float aboveBed=smoothstep(.03,.065,p.y-bedHeight(p.xz));if(aboveBed<=0.)return 0.;float surface=.38+waveHeight(p.xz,uTime);return aboveBed*(1.-smoothstep(-.006,.018,p.y-surface))*bounds;}
 // Color/depth captures contain an animal instead of the hidden bed beneath it.
 // Reconstruct only that occluded bed from nearby verified bed samples, so the
 // original bright emergency fallback cannot produce a detached cyan silhouette.
 vec3 exposedBed(vec3 source,vec3 fallback){vec3 sum=vec3(0.);float total=0.;
 for(int j=0;j<2;j++){float radius=j==0?.30:.58;for(int i=0;i<8;i++){float a=float(i)*.7853981634;vec3 p=source;p.xz+=vec2(cos(a),sin(a))*radius;p.y=bedHeight(p.xz);vec4 clipP=uCameraVP*vec4(p,1.);vec2 uv=clipP.xy/clipP.w*.5+.5;
 if(max(abs(p.x),abs(p.z))<uEdge-.03&&p.y<.32&&uv.x>.002&&uv.x<.998&&uv.y>.002&&uv.y<.998){vec3 actual=scenePoint(uv,texture2D(uDepth,uv).x);float valid=1.-smoothstep(.008,.027,abs(actual.y-bedHeight(actual.xz)));valid*=1.-smoothstep(.15,.45,length(actual.xz-p.xz));valid*=j==0?1.:.38;sum+=texture2D(uScene,uv).rgb*valid;total+=valid;}}}
 return total>.02?sum/total:fallback;
 }
 vec4 marineRay(vec3 origin,vec3 direction,float maxDistance,out float waterPath){
 waterPath=maxDistance;if(!uMarineActive)return vec4(0.);
 float stride=maxDistance/10.;float hitLo=0.,hitHi=0.;bool found=false;
 // Ten deterministic coarse steps, then four bracket refinements. Depth from
 // foreground land cannot reveal an animal behind it, preserving real occlusion.
 for(int i=0;i<10;i++){float t=(float(i)+.5)*stride;vec3 p=origin+direction*t;vec4 clipP=uCameraVP*vec4(p,1.);vec2 uv=clipP.xy/clipP.w*.5+.5;
 if(clipP.w>0.&&uv.x>.001&&uv.x<.999&&uv.y>.001&&uv.y<.999&&max(abs(p.x),abs(p.z))<uEdge){float depth=texture2D(uDepth,uv).x;vec3 actual=scenePoint(uv,depth);float gap=-(viewMatrix*vec4(p,1.)).z-linearDepth(depth);
 if(submergedGeometry(actual)>.01&&gap>=0.&&gap<stride*1.25+.12){hitLo=max(0.,t-stride);hitHi=t;found=true;break;}}}
 if(!found)return vec4(0.);
 for(int i=0;i<4;i++){float mid=(hitLo+hitHi)*.5;vec3 p=origin+direction*mid;vec4 clipP=uCameraVP*vec4(p,1.);vec2 uv=clamp(clipP.xy/clipP.w*.5+.5,vec2(.001),vec2(.999));float gap=-(viewMatrix*vec4(p,1.)).z-linearDepth(texture2D(uDepth,uv).x);if(gap>=0.)hitHi=mid;else hitLo=mid;}
 vec3 p=origin+direction*hitHi;vec4 clipP=uCameraVP*vec4(p,1.);vec2 uv=clamp(clipP.xy/clipP.w*.5+.5,vec2(.001),vec2(.999));vec3 actual=scenePoint(uv,texture2D(uDepth,uv).x);
 float along=dot(actual-origin,direction);float miss=length(actual-origin-direction*along);float confidence=submergedGeometry(actual)*(1.-smoothstep(.015,.045,miss));
 confidence*=smoothstep(-.015,.015,along)*(1.-smoothstep(maxDistance-.015,maxDistance+.035,along));waterPath=clamp(along,0.,maxDistance);return vec4(texture2D(uScene,uv).rgb,confidence);
 }
 void main(){vec2 uv=gl_FragCoord.xy/uSize;vec2 slope=waveSlope(vWorld.xz,uTime);vec3 n=normalize(vec3(-slope.x,1.,-slope.y));vec3 V=normalize(cameraPosition-vWorld);bool top=vN.y>.5;vec3 color;
 if(top){float depth=max(linearDepth(texture2D(uDepth,uv).x)-vEyeDepth,0.);
 vec3 ray=refract(-V,n,1./1.333);float lo=0.,hi=3.;for(int k=0;k<8;k++){float mid=(lo+hi)*.5;vec3 q=vWorld+ray*mid;if(q.y>bedHeight(q.xz))lo=mid;else hi=mid;}float distanceToBed=(lo+hi)*.5;vec3 hit=vWorld+ray*distanceToBed;
 float inside=1.-smoothstep(uEdge-.13,uEdge-.005,max(abs(hit.x),abs(hit.z)));vec3 source=hit;source.xz=clamp(source.xz,vec2(.01-uEdge),vec2(uEdge-.01));source.y=bedHeight(source.xz);vec4 projected=uCameraVP*vec4(source,1.);vec2 refrUV=clamp(projected.xy/projected.w*.5+.5,vec2(.002),vec2(.998));
 float rd=linearDepth(texture2D(uDepth,refrUV).x);float expectedDepth=-(viewMatrix*vec4(source,1.)).z;float validSample=1.-smoothstep(.035,.18,abs(rd-expectedDepth));if(rd<vEyeDepth+.015)validSample=0.;
 vec3 refr=texture2D(uScene,refrUV).rgb;vec3 fallback=vec3(.73,.68,.51)+vec3(.20,.26,.19)*caustics(hit.xz,uTime);if(uMarineActive){float occluded=submergedGeometry(scenePoint(refrUV,texture2D(uDepth,refrUV).x));if(occluded>.001){fallback=exposedBed(source,fallback);validSample*=1.-occluded;}}refr=mix(fallback,refr,inside*validSample);float marinePath;vec2 opticalSlope=slope*.28+interactionField(vWorld.xz).yz*.72;vec3 opticalRay=refract(-V,normalize(vec3(-opticalSlope.x,1.,-opticalSlope.y)),1./1.333);vec4 marine=marineRay(vWorld,opticalRay,distanceToBed,marinePath);refr=mix(refr,marine.rgb,marine.a);
 float path=clamp(mix(distanceToBed,marinePath,marine.a),0.,2.2);
 float deep=smoothstep(.29,.96,distanceToBed);
 // Light teal lagoon over warm sand, a darker channel toward the drop.
 float channel=fbm(vWorld.xz*1.8+vec2(.3,1.3))-.48;
 float shelf=smoothstep(1.54,3.45,length(vWorld.xz)+.42*channel);
 
 vec3 waterColour=mix(vec3(.008,.54,.50),vec3(.003,.104,.297),shelf*.81+.13*deep);
 vec3 transmission=exp(-vec3(3.48,1.58,.62)*path);
 vec3 attenuated=refr*vec3(.76,.966,1.08)*transmission+waterColour*(1.-transmission);
 float gleam=caustics(hit.xz,uTime);
 attenuated+=vec3(.105,.266,.232)*gleam*(1.-marine.a)*deep;
 // Retain the markings on the actual refracted swimmer under the wave train.
 vec3 swimmer=marine.rgb*vec3(.76,.92,1.04)*exp(-vec3(1.1,.58,.33)*marinePath);
 swimmer+=vec3(.002,.087,.115)*marinePath;
 attenuated=mix(attenuated,swimmer,.86*marine.a);
 vec2 micro=smallWaves(vWorld.xz,uTime);
 vec3 specNormal=normalize(n-vec3(micro.x,0.,micro.y));
 vec2 ruv=vReflect.xy/vReflect.w*.5+.5+(slope+micro)*.027;
 vec3 refl=texture2D(uReflection,clamp(ruv,.002,.998)).rgb;
 vec3 lightDir=normalize(vec3(.38,.59,-1.));
 refl=mix(refl,sky(reflect(-V,specNormal)),.32);
 float fresnel=.044+.69*pow(1.-clamp(dot(V,specNormal),0.,1.),4.);
 color=mix(attenuated,refl,fresnel);
 float glint=max(0.,dot(specNormal,normalize(V+lightDir)));
 float broad=pow(glint,69.)*.19,sharp=pow(glint,520.)*1.22;
 color+=vec3(1.,.886,.62)*(broad+sharp)*(1.-.58*marine.a);
 float waterDepth=.38+waveHeight(vWorld.xz,uTime)-bedHeight(vWorld.xz);
 float grain=noise2(vWorld.xz*41.+uTime*.28)*.64+noise2(vWorld.xz*89.-uTime*.39)*.36;
 // Split, braided wavelets instead of a single painted line on the beach.
 float ribbon=.5+.5*sin(vWorld.x*16.+vWorld.z*8.+4.*channel-uTime*.76);
 float shoreDistance=(waterDepth-.030-.022*(grain-.5)-.014*ribbon)/.031;
 float shore=exp(-shoreDistance*shoreDistance);
 float lace=(waterDepth-.083-.044*ribbon-.039*channel-.021*grain)/.025;
 float fringe=exp(-lace*lace)*smoothstep(.37,.75,grain)*(.20+.36*ribbon);
 float foam=fringe+shore*smoothstep(.14,.73,grain)*.86+foamFront(vWorld.xz,grain)*smoothstep(.19,.64,grain);
 color=mix(color,vec3(.973,1.11,1.09),min(.89,foam));
 float rim=1.-smoothstep(.001,.010,uEdge-max(abs(vWorld.x),abs(vWorld.z)));color+=rim*vec3(.135,.199,.22);
 }else{vec3 sideN=normalize(vN+vec3(slope.x*.06,0.,slope.y*.06));vec3 ray=refract(-V,sideN,1./1.333);float lo=0.,hi=5.;for(int k=0;k<9;k++){float mid=(lo+hi)*.5;vec3 q=vWorld+ray*mid;if(q.y>bedHeight(q.xz))lo=mid;else hi=mid;}float distanceToBed=(lo+hi)*.5;vec3 hit=vWorld+ray*distanceToBed;
 float sandRipple=.02*sin(hit.x*27.+sin(hit.z*6.));vec3 sand=vec3(.33,.38,.28)*(1.+(noise2(hit.xz*90.)-.5)*.05+sandRipple);float ca=caustics(hit.xz,uTime);sand+=vec3(.32,.41,.29)*ca*.22;// The same swimmer can refract through both surfaces of the
 // cutaway. At high angles prefer the top image; transition to side-on
 // visibility as the line of sight approaches the horizon.
 float sideVisibility=1.-smoothstep(.11,.39,V.y);
 float marinePath=distanceToBed;vec4 marine=vec4(0.);
 if(sideVisibility>.001)marine=marineRay(vWorld,ray,distanceToBed,marinePath);
 float amount=marine.a*sideVisibility;
 sand=mix(sand,marine.rgb*vec3(.8,.96,1.),amount);
 float path=clamp(mix(distanceToBed,marinePath,amount),.15,3.5);
 vec3 tr=exp(-vec3(3.5,1.28,.53)*path);
 color=sand*tr+vec3(.008,.174,.305)*(1.-tr);
 color+=vec3(.012,.049,.064)*smoothstep(.02,.37,vWorld.y);
 // Waterline and corners catch a narrow Fresnel highlight.
 float yWave=.38+waveHeight(vWorld.xz,uTime);float rim=exp(-abs(vWorld.y-yWave)*150.);float edge=pow(1.-abs(dot(V,sideN)),4.);color=mix(color,vec3(.70,.87,.86),.045+edge*.18);color+=rim*vec3(.35,.55,.53)*.55;
 }
 gl_FragColor=vec4(color,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`;
 const material=new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:fragment,side:T.FrontSide});
 const group=new T.Group();scene.add(group);const topGeo=new T.PlaneGeometry(SIZE,SIZE,160,160);topGeo.rotateX(-Math.PI/2);topGeo.translate(0,WATER,0);const top=new T.Mesh(topGeo,material);top.renderOrder=3;group.add(top);
 const positions=[],normals=[],indices=[];const edge=SIZE/2,corners=[[-edge,-edge],[-edge,edge],[edge,edge],[edge,-edge]];for(let k=0;k<4;k++){const a=corners[k],b=corners[(k+1)%4];const nx=-(b[1]-a[1])/SIZE,nz=(b[0]-a[0])/SIZE;for(let j=0;j<=160;j++){const t=j/160;positions.push(a[0]+(b[0]-a[0])*t,-.322,a[1]+(b[1]-a[1])*t,a[0]+(b[0]-a[0])*t,WATER,a[1]+(b[1]-a[1])*t);normals.push(nx,0,nz,nx,0,nz);if(j<160){const o=k*322+j*2;indices.push(o,o+2,o+1,o+1,o+2,o+3)}}}
 const sg=new T.BufferGeometry();sg.setAttribute('position',new T.Float32BufferAttribute(positions,3));sg.setAttribute('normal',new T.Float32BufferAttribute(normals,3));sg.setIndex(indices);const sides=new T.Mesh(sg,material);sides.renderOrder=2;group.add(sides);
 const oldClear=new T.Color();let frame=0;function render(lookAt,moving,mirrorInterval=2,economy=false){
 uniforms.uEconomy.value=economy;
 // Synchronize the post-input camera pose before deriving the refraction matrix.
 // The depth/color passes below must use this exact same pose.
 camera.updateMatrixWorld(true);uniforms.uCameraVP.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);uniforms.uCameraInvVP.value.copy(uniforms.uCameraVP.value).invert();group.visible=false;renderer.getClearColor(oldClear);const prevTone=renderer.toneMapping;renderer.toneMapping=T.NoToneMapping;renderer.clippingPlanes=[underClip];renderer.setRenderTarget(refraction);renderer.render(scene,camera);renderer.clippingPlanes=[];
 if(frame++%mirrorInterval===0||moving){mirrorCamera.position.copy(camera.position);mirrorCamera.position.y=2*WATER-camera.position.y;mirrorCamera.up.set(0,-1,0);const target=lookAt.clone();target.y=2*WATER-lookAt.y;mirrorCamera.lookAt(target);mirrorCamera.projectionMatrix.copy(camera.projectionMatrix);mirrorCamera.projectionMatrixInverse.copy(camera.projectionMatrixInverse);mirrorCamera.updateMatrixWorld();mirrorMatrix.multiplyMatrices(mirrorCamera.projectionMatrix,mirrorCamera.matrixWorldInverse);renderer.clippingPlanes=[clip];renderer.setRenderTarget(reflection);renderer.render(scene,mirrorCamera);renderer.clippingPlanes=[];}
 renderer.toneMapping=prevTone;group.visible=true;renderer.setRenderTarget(null);renderer.render(scene,camera);}
 function resize(w,h){refraction.setSize(w,h);reflection.setSize(Math.max(1,Math.round(w*.55)),Math.max(1,Math.round(h*.55)));uniforms.uSize.value.set(w,h);}
 function setMarineActive(active){uniforms.uMarineActive.value=!!active;}
 return {group,render,resize,setMarineActive,releaseTargets(){refraction.dispose();reflection.dispose();frame=0;}};
}
