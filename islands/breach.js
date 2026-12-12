// Humpback for the outer reef. Local +X is rostrum, +Y dorsal, +Z port.
// Profiles and flight are adapted from the original Metal short in ../breach.
import * as T from './vendor/three.module.min.js';
import {outer,inBreachFrame} from './offshore.js';
import {prism} from './reef-traffic.js';
import {SIZE,WATER} from './terrain.js';
import {noiseGLSL, waveGLSL} from './shaders.js';

const {sin,cos,sqrt,exp,PI}=Math, TAU=2*PI, SEA=WATER, SCALE=.118;
const sat=x=>Math.max(0,Math.min(1,x));
const step=(a,b,x)=>{const t=sat((x-a)/(b-a));return t*t*(3-2*t)};
const mix=(a,b,t)=>a+(b-a)*t;
const gaussian=x=>exp(-x*x);
const hash=x=>{let h=Math.imul(x^0xa49e39b,0x45d9f3b);h=Math.imul(h^(h>>>16),0x45d9f3b);return ((h^(h>>>16))>>>0)/4294967296};
const radii=[.072,.218,.432,.704,.98,1.177,1.326,1.32,1.164,.942,.772,.619,0];
const girth=[.18,.175,.30,.51,.768,.969,1.165,1.265,1.285,1.24,1.109,.84,0];
function profile(x,v){
 const p=sat(x)*12,i=Math.min(11,Math.floor(p)),f=p-i;
 const a=v[Math.max(0,i-1)],b=v[i],c=v[i+1],d=v[Math.min(12,i+2)];
 return Math.max(0,b+.5*f*(c-a+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a))));
}
function tube(f,a){
 const x=-5.95+11.8*f+.196*step(.74,.945,f)-.121*step(.945,1,f),b=cos(a);
 const F=f-.018*step(.85,.969,f)*step(1,.966,f),jaw=step(.695,.792,f)*step(1,.96,f);
 const y=profile(F,radii)*b*(1-.14*jaw*b)+.065*sin(6*f)+.139*jaw-.11*step(.36,.05,f);
 const grooves=.017*step(.41,.62,f)*step(.975,.77,f)*step(-.12,-.7,b)*cos(a*16+.23*sin(9*f));
 const z=profile(F,girth)*(1+grooves)*sin(a)*(1-.059*gaussian((b-.175-.24*step(.72,.97,f))/.072)*jaw);
 return [x,y+grooves*b,z];
}
// Tube, two scalloped pectorals, notched flukes, dorsal, eyes and rostral tubercles.
function point(id,f,a){
 if(!id)return tube(f,a);
 const side=id%2?1:-1,b=sin(a),c=cos(a);
 if(id<=2){
  const L=3.85*f,w=(.39+.205*sin(3.9*f)-.09*f)*sqrt(1-f**5)+.054*Math.max(0,cos(50*f))**3*step(.15,.5,f)*step(1,.92,f);
  return [1.78-L*.54-.34*f*f+w*c,-.22+L*(-.35-.22*f)+.13*b*(1-f)+.39*c*w,side*(.87+L*(.868-.15*f)+.5*w*c)];
 }
 if(id<=4){
  const w=(.53+.16*sin(PI*f))*sqrt(1-f*f);
  return [-5.74-.26*f-.675*f**3+w*c+.22*gaussian(f/.13)-.065*sin(36*f)*step(.4,-.2,c),
    -.11+.22*f*f+.133*b*(1-f)+w*c*.135,side*(2.29*f)];
 }
 if(id===5){const w=.76*(1-f)**2+.026;return [-2.09-.48*f+.19*sin(4*f)+c*w,.73+.59*f-.20*w*c,.17*(1-f)*b]}
 const eye=id<8, F=eye?.724:id<40?.746+.239*Math.floor((id-8)/2)/16:.788+.191*(id-40)/10;
 const A=eye?1.478:id<40?1.15-.58*step(.744,.993,F)+.112*sin(124*F):.02;
 const p=tube(F,side*A),r=eye?.075:.048+.051*hash(id+44);
 return [p[0]+c*sin(PI*f)*r*1.28,p[1]+cos(PI*f)*r,p[2]+b*sin(PI*f)*r];
}
function skinMesh(tier){
 const low=tier<2,small=tier===0;
 const positions=[],coord=[],indices=[];
 for(let id=0;id<(low?8:51);id++){
  const [rows,cols]=id===0?(small?[38,20]:low?[60,28]:[106,48]):id<=4?(small?[16,6]:low?[22,8]:[44,14]):id===5?[12,8]:id<8?[8,8]:[5,7];
  const start=positions.length/3;
  for(let i=0;i<=rows;i++)for(let j=0;j<cols;j++){
   const f=i/rows,a=TAU*j/cols;
   positions.push(...point(id,f,a));coord.push(f,cos(a),sin(a),id);
   if(i<rows){
    const v=start+i*cols+j,w=start+i*cols+(j+1)%cols;
    indices.push(v,v+cols,w,w,v+cols,w+cols);
   }
  }
 }
 const geo=new T.BufferGeometry(),rest=new Float32Array(positions);
 geo.setIndex(indices);
 geo.setAttribute('skinCoord',new T.Float32BufferAttribute(coord,4));
 geo.setAttribute('position',new T.BufferAttribute(rest.slice(),3).setUsage(T.DynamicDrawUsage));
 geo.setAttribute('normal',new T.BufferAttribute(new Float32Array(rest.length),3).setUsage(T.DynamicDrawUsage));
 return {geo,rest};
}
// The swimming cycle and the six-second ballistic arc share one spine. Sample
// absolute times so a backgrounded page can seek directly to any pose.
function pose(t,x,z,heading,depth,flight){
 const k=flight?step(0,.61,t)*step(5.32,4.16,t):0;
 const pitch=mix(.022*sin(t*PI+.48),1.18-.366*(t-.83)-.555*step(2,3.72,t),k);
 const roll=mix(-.075*sin(t*TAU/6),-.18-.59*step(1.32,2.79,t)-.64*step(2.71,3.79,t),k);
 let y=SEA-depth;
 if(flight){
  // Keep the snout moving forward as the animal pitches up in shallow water.
  x+=.15*step(.03,.79,t)*step(1.84,.79,t);
  const arc=SEA+SCALE*(3.22-2.34*(t-2.45)**2);
  const gather=SEA-depth-.66*(sin(pitch)-sin(.022*sin(t*PI+.48)))+.24*step(.15,.53,t);
  y=t<.7?mix(gather,arc,step(.38,.6,t)):mix(y,arc,k);
 }
 const reach=step(1.52,2.26,t)*step(3.11,2.54,t);
 const fin=side=>({
  back:3.85*mix(.37+.04*sin(t*TAU/3+side),.24*step(1.75,3.45,t)+.082*sin(t*4+side)-.094*reach,k),
  lift:3.85*mix(.355+.09*sin(t*TAU/3+.48*side),(.64*step(1.95,3.63,t)+.34*reach)*side,k)
 });
 return {x,y,z,heading,t,k,ca:cos(pitch),sa:sin(pitch),cr:cos(roll),sr:sin(roll),
  ch:cos(heading),sh:sin(heading),L:fin(1),R:fin(-1),
  stroke:1.04*sin((t-1.52)*4.2)-.92,yaw:mix(.096*sin(TAU*t/3),.32*sin(4*t),k)};
}
function flightPose(t){
 return pose(t,-1.125+.375*t,outer,0,.245,true);
}
function deform(q,x,y,z,id,f,out,i){
 if(id===1||id===2){
  const fin=id===1?q.L:q.R;
  x-=f*fin.back;y+=f*fin.lift;z*=1-.20*f*(1-q.k);
 }
 const ped=sat((-x-1)/4.94);
 y+=ped*ped*mix(.95*sin(q.t*PI-2.2*ped),q.stroke,q.k)+.063*x*q.k;
 z+=ped*q.yaw;
 const b=y*q.cr-z*q.sr,w=y*q.sr+z*q.cr;
 let d=SCALE*(x*q.ca-b*q.sa),h=q.y+SCALE*(x*q.sa+b*q.ca);
 // When coiling into the leap the submerged spine curves along the bed.
 // Suppress the vertical component below the deep-water envelope.
 if(h<-.03){
  const before=h;
  h=-.03-.206*(1-exp((h+.03)/.206));
  d-=(h-before)*q.sa*.55;
 }
 // The long flippers fold aft on the power stroke, rather than
 // reaching into the glass on the outside of a turn.
 const blade=(id===1||id===2)&&Math.abs(w)>1.9?
  Math.sign(w)*(1.9+1.37*(1-exp((1.9-Math.abs(w))/1.37))):w;
 d-=(Math.abs(w)-Math.abs(blade))*SCALE*.59;
 out[i]=q.x+d*q.ch-SCALE*blade*q.sh;
 out[i+1]=h;
 out[i+2]=q.z+d*q.sh+SCALE*blade*q.ch;
}
function animate(mesh,q,collider){
 let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
 const {rest,geo}=mesh,{position,skinCoord}=geo.attributes,c=skinCoord.array;
 const p=position.array;
 // Refit the oriented hull every pose, including curled flukes, breaching
 // flight and the launch pitch. No draw helpers enter the raycast scene.
 for(let i=0,j=0;i<rest.length;i+=3,j+=4){
  deform(q,rest[i],rest[i+1],rest[i+2],c[j+3],c[j],p,i);
  const u=p[i]*q.ch+p[i+2]*q.sh,v=p[i+2]*q.ch-p[i]*q.sh,y=p[i+1];
  x0=Math.min(x0,u);x1=Math.max(x1,u);y0=Math.min(y0,y);y1=Math.max(y1,y);z0=Math.min(z0,v);z1=Math.max(z1,v);
 }
 const u=(x0+x1)/2,v=(z0+z1)/2;
 prism('humpback',u*q.ch-v*q.sh,(y0+y1)/2,u*q.sh+v*q.ch,-q.heading,(x1-x0)/2+.002,(y1-y0)/2+.002,(z1-z0)/2+.002,collider);
 position.needsUpdate=true;geo.computeVertexNormals();
}

function wetSkin(uniforms){
 return new T.ShaderMaterial({uniforms,side:T.DoubleSide,clipping:true,
 vertexShader:`
 #include <clipping_planes_pars_vertex>
 attribute vec4 skinCoord;
 varying vec4 vSkin;
 varying vec3 vN,vP;
 void main(){
  vP=position;vN=normal;vSkin=skinCoord;
  vec4 mvPosition=modelViewMatrix*vec4(position,1.);
  gl_Position=projectionMatrix*mvPosition;
  #include <clipping_planes_vertex>
 }`,
 fragmentShader:noiseGLSL+`
 #include <clipping_planes_pars_fragment>
 varying vec4 vSkin;
 varying vec3 vN,vP;
 uniform float uTime;
 uniform bool uLow;
 void main(){
  #include <clipping_planes_fragment>
  vec3 V=normalize(cameraPosition-vP),N=normalize(vN+vec3(1.e-7));
  if(dot(N,V)<0.)N=-N;
  float f=vSkin.x,c=vSkin.y,b=vSkin.z,id=vSkin.w;
  vec2 st=vec2(f*11.8+c,b*1.55+c*.74);
  float macro=fbm(st*2.9),fleck=noise2(st*11.6+17.);
  float grain=uLow?fleck:noise2(st*34.);
  float pale=1.-smoothstep(-.74,-.16,c+.37*(macro-.5)+.16*(fleck-.5));
  vec3 base=mix(vec3(.008,.023,.043),vec3(.074,.125,.168),macro);
  if(id<.5){
   float a=atan(b,c);
   float phase=a*34.+.39*sin(f*8.+a*2.)+macro*.27;
   float pleat=pale*smoothstep(.435,.692,f)*(1.-smoothstep(1.25,3.6,fwidth(phase)));
   float line=pow(.5+.5*sin(phase),4.)*pleat;
   base+=.095*smoothstep(.68,.89,fleck)*smoothstep(.38,.78,grain);
   base=mix(base,vec3(.27,.325,.38)+.12*(grain-.5)+.19*(macro-.5),pale*smoothstep(.13,.56,f));
   base*=1.-.66*line;
   float lip=(c-(.175+.24*smoothstep(.72,.97,f)))/.063;
   base*=1.-.91*exp(-lip*lip)*smoothstep(.70,.74,f);
   N=normalize(N+.17*pleat*cos(phase)*vec3(0.,1.,.72));
   float scar=exp(-pow(abs(.012+sin(4.*f+.13)*.018+c-.765)*83.,2.))*smoothstep(.23,.3,f)*(1.-smoothstep(.39,.47,f));
   base+=vec3(.068,.064,.060)*scar;
  }else if(id<2.5){
   base=mix(vec3(.038,.065,.097),vec3(.73,.79,.78)+.23*(macro-.46),smoothstep(.27,.60,macro+.42*f+.16*c));
  }else if(id<4.5){
   base=mix(vec3(.02,.035,.058),vec3(.57,.62,.62),smoothstep(.32,.61,macro+.14*grain)*smoothstep(.12,.76,-b));
  }else if(id>5.5&&id<7.5)base=vec3(.0007,.001,.002);
  else base=vec3(.018,.033,.068)+.055*macro+.125*smoothstep(.65,.91,grain);
  N=normalize(N+vec3(.037*(grain-.5),.045*(fleck-.5),.024*(macro-.5)));
  vec3 L=normalize(vec3(-4.3,5.8,3.2)),R=reflect(-V,N),sun=vec3(1.,.875,.671);
  float nv=max(0.,dot(N,V)),nl=dot(N,L),rim=pow(max(0.,1.-nv),3.);
  float spec=max(dot(R,L),0.);
  vec3 light=mix(vec3(.25,.48,.60),vec3(.86,.95,1.),N.y*.5+.5)+sun*max(0.,nl+.18)*.81;
  vec3 col=base*light;
  col+=vec3(.41,.63,.89)*(.046+.29*rim)*smoothstep(-.21,.38,R.y);
  col+=sun*(.4*pow(spec,30.)+1.55*pow(spec,245.)+.77*rim*smoothstep(-.3,.36,nl));
  col+=vec3(.84,.91,1.)*smoothstep(.79,.975,grain)*(.026+.18*rim);
  float wet=1.-smoothstep(.29,.41,vP.y);
  if(wet>.0){
   float caustic=abs(noise2(vP.xz*10.+vec2(.25*uTime,.16*uTime)+vP.y*4.)-.5);
   col=mix(col,col*vec3(.59,.85,.96)+vec3(.008,.041,.052)+vec3(.08,.215,.26)*(1.-smoothstep(.0,.089,caustic))*max(0.,N.y),wet);
  }
  gl_FragColor=vec4(col,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`});
}
// Seed coherent fans with individual droplets. Some depart the actual moving
// body with a fraction of its velocity. The GPU integrates each ballistic path.
function spray(uniforms){
 const geo=new T.BufferGeometry(),starts=[],speeds=[];
 for(let i=0;i<4608;i++){
  const j=Math.floor(i/9),r=k=>hash(i+10000*k),g=k=>hash(j+43000*k);
  const kind=g(1),shed=kind<.21,tail=kind>.87,impact=kind>.51;
  const delay=g(2),a=TAU*g(3)+.27*(r(1)-.5),power=tail?.74:impact?1.09:.87;
  const mist=i%13===0;
  let x,y,z,vx,vy,vz,birth;
  let size=(.0025+.0082*r(2)**3)*power;
  if(shed){
   const f=.29+.70*g(4),p=tube(f,a),v=[],w=[];
   birth=.62+1.72*(1-f)+.69*delay+.071*r(4);
   deform(flightPose(birth),...p,0,f,v,0);
   deform(flightPose(birth+.014),...p,0,f,w,0);
   [x,y,z]=v;const carry=(.52+.22*r(3))/.014;
   vx=(w[0]-x)*carry+.082*(r(5)-.5);vy=(w[1]-y)*carry-.102*r(6);vz=(w[2]-z)*carry+.195*(r(4)-.5);
   size*=y>SEA?.56:0;
  }else{
   birth=(tail?3.82+.35*delay:impact?3.285+.445*delay:.535+1.02*delay)+.077*r(3);
   const radius=(impact?.111:.079)+.06*r(4);
   const dx=cos(a)*(impact?1.34:1),dz=sin(a);
   x=(tail?.015+.16*delay:impact?.93-.52*delay:-.195-.111*delay)+dx*radius;
   z=(impact?2.035:1.862)+dz*radius;
   y=SEA+.013*r(5);
   const speed=(.133+.24*g(4)+.073*r(5))*power;
   vx=dx*speed;vz=dz*speed;
   vy=(.255+.617*g(5)+.158*(r(6)-.5))*power*(impact?1:.90-.19*dz);
  }
  if(!shed){
   const p=inBreachFrame(x,z),c=cos(.171),s=sin(.171);
   x=p.x;z=p.z;const u=vx*c+vz*s;vz=vz*c-vx*s;vx=u;
  }
  starts.push(x,y,z,birth);speeds.push(vx,vy,vz,mist?-size*6.8:size);
 }
 geo.setAttribute('motion',new T.Float32BufferAttribute(speeds,4));
 const mat=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,
 vertexShader:`
 uniform float uT,uScreen;
 attribute vec4 motion;
 attribute float birth;
 varying float vFade,vFog,vAspect;
 void main(){
  float age=uT-birth;
  vec3 p=position+motion.xyz*age;
  p.y-=.58*age*age;
  if(age<0.||p.y<.35||p.z>${SIZE*.5-.015}||p.z<1.64||motion.w==0.||uScreen<.1){
   gl_Position=vec4(0.,0.,2.,1.);gl_PointSize=1.;return;
  }
  vec4 mv=modelViewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*mv;
  float mist=step(motion.w,0.);
  float trail=1.+abs(motion.y-age*1.16)*(1.-mist)*.97;
  float size=abs(motion.w)*uScreen*projectionMatrix[1][1]/(-mv.z)*trail;
  gl_PointSize=clamp(size,1.,60.);
  vAspect=trail;
  vFade=smoothstep(0.,.056,age)*(1.-smoothstep(.84,1.62,age))*smoothstep(.35,.415,p.y)*smoothstep(0.,.97,size);
  vFade*=smoothstep(1.64,1.8,p.z)*(1.-smoothstep(${SIZE*.5-.14},${SIZE*.5-.015},p.z));
  vFog=mist;
 }`,
 fragmentShader:`
 varying float vFade,vFog,vAspect;
 void main(){
  vec2 d=gl_PointCoord*2.-1.;
  d.x*=vAspect;
  float r=dot(d,d);
  float core=1.-smoothstep(.02,1.,r);
  gl_FragColor=vec4(mix(vec3(.42,.85,.99),vec3(2.5,2.68,2.75),core),vFade*core*mix(.78,.081*core,vFog));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`});
 const stream=new T.InterleavedBuffer(new Float32Array(starts),4);
 geo.setAttribute('position',new T.InterleavedBufferAttribute(stream,3,0));
 geo.setAttribute('birth',new T.InterleavedBufferAttribute(stream,1,3));
 const cloud=new T.Points(geo,mat);
 cloud.onBeforeRender=r=>{uniforms.uScreen.value=r.getRenderTarget()?0:r.domElement.height};
 cloud.frustumCulled=false;cloud.renderOrder=8;
 return cloud;
}

// Align with the water's 160 x 160 triangles and displace by exactly the same
// height texture. A fading sheet of aerated water and two receding rings.
function foam(uniforms){
 const geo=new T.PlaneGeometry(SIZE*100/160,SIZE*36/160,100,36).rotateX(-PI/2).translate(0,SEA,SIZE*62/160);
 const mat=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,
  polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
  vertexShader:waveGLSL+`
  uniform float uTime,uScreen;
  varying vec2 vXZ;
  void main(){
   if(uScreen<.1){gl_Position=vec4(0.,0.,2.,1.);return;}
   vec3 p=position;
   p.y+=waveHeight(p.xz,uTime)+.0009;
   vXZ=p.xz;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  }`,
  fragmentShader:noiseGLSL+`
  uniform float uT;
  varying vec2 vXZ;
  float impact(vec2 d,float age,float turb,float grain,float spread){
   if(age<0.||age>3.76)return 0.;
   float r=length(d);
   float crest=.104+age*spread;
   float rim=r-crest+.055*turb;
   float a=1.-smoothstep(.004,.029+.025*age,abs(rim));
   float b=1.-smoothstep(.001,.017+.020*age,abs(rim+.105));
   float wash=1.-smoothstep(.016,.128+age*.058,abs(r-.13-.132*age+.11*turb));
   float churning=(1.-smoothstep(.07,.27+age*.068,r+.086*turb))*smoothstep(.18,.75,grain+.24*turb);
   return (max(a*.52,b*.32)*smoothstep(.10,.69,grain)+.87*wash*smoothstep(.18,.72,grain)+.77*churning)
      *smoothstep(0.,.16,age)*(1.-smoothstep(.58,3.72,age));
  }
  void main(){
   vec2 p=vec2(.3925,2.00455)+mat2(cos(.171),sin(.171),-sin(.171),cos(.171))*(vXZ-vec2(0.,${outer}));
   float macro=fbm(p*12.+vec2(-.22,.32)*uT)-.48;
   float grain=noise2(p*46.+macro*2.6+uT*.47);
   float a=impact((p-vec2(-.226,1.862))*vec2(.89,1.),uT-.45,macro,grain,.37);
   float b=impact((p-vec2(.89,2.057))*vec2(.81,1.),uT-3.27,macro,grain,.46);
   float c=impact((p-vec2(.37,2.02))*vec2(.68,1.),uT-3.56,macro,grain,.34);
   float d=impact(p-vec2(.063,1.976),uT-3.88,macro,grain,.31);
   float cover=max(max(a,b),max(c,d));
   float fade=smoothstep(1.2,1.43,p.y)*(1.-smoothstep(${SIZE*.5-.11},${SIZE*.5-.01},vXZ.y))*(1.-smoothstep(5.26,6.,uT));
   vec3 tint=mix(vec3(.15,.65,.73),vec3(1.22,1.48,1.51),smoothstep(.1,.83,grain+cover*.25));
   gl_FragColor=vec4(tint,min(.89,cover)*fade);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`});
 const patch=new T.Mesh(geo,mat);
 patch.frustumCulled=false;patch.renderOrder=7;
 patch.onBeforeRender=r=>{uniforms.uScreen.value=r.getRenderTarget()?0:r.domElement.height};
 return patch;
}

// A thin, perforated curtain bridges the water patch and free-flying spray.
// Its lips open outward and collapse under gravity, never tracking the camera.
function crown(uniforms){
 const points=[],index=[],cols=108,rows=9;
 for(let n=0;n<3;n++){
  const offset=points.length/3;
  for(let i=0;i<=rows;i++)for(let j=0;j<cols;j++){
   points.push(TAU*j/cols,i/rows,n);
   if(i<rows){
    const v=offset+i*cols+j,w=offset+i*cols+(j+1)%cols;
    index.push(v,v+cols,w,w,v+cols,w+cols);
   }
  }
 }
 const geo=new T.BufferGeometry();geo.setIndex(index);
 geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
 const mat=new T.ShaderMaterial({uniforms,side:T.DoubleSide,transparent:true,forceSinglePass:true,depthWrite:false,
 vertexShader:waveGLSL+`
 uniform float uT,uScreen,uTime;
 varying vec3 vSheet;
 varying float vAlpha;
 void main(){
  float a=position.x,h=position.y,n=position.z;
  bool launch=n<.5,tail=n>1.5;
  vec2 dir=vec2(cos(a),sin(a));
  float age=uT-(launch?.51:tail?3.85:3.275)-.056*sin(5.*a+2.*n);
  if(uScreen<.1){gl_Position=vec4(0.,0.,2.,1.);vSheet=vec3(0.);vAlpha=0.;return;}
  // Keep every sector on the same ring, including the sectors not yet born.
  age=clamp(age,0.,1.42);
  float pulse=smoothstep(.0,.19,age)*(1.-smoothstep(.43,1.34,age));
  float rise=max(.0,age*(1.05-age));
  float fold=.28*sin(8.*a+1.6*age)+.17*sin(21.*a-2.25*age)+.095*sin(37.*a+age);
  float speed=launch?.44:tail?.43:.64;
  float height=rise*speed*(1.+fold)*(1.-.24*dir.y);
  float r=(launch?.098:.121)+age*.164+h*h*(.064*rise*4.+.052*age)+.038*fold;
  vec2 source=launch?vec2(-.19-.087*age,1.86):tail?vec2(.073,1.98):vec2(.943-.22*smoothstep(.0,.86,age),2.04);
  vec2 xz=source+r*dir*vec2(launch?1.11:tail?1.12:1.61,1.);
  xz=vec2(0.,${outer})+mat2(cos(.171),-sin(.171),sin(.171),cos(.171))*(xz-vec2(.3925,2.00455));
  float y=.38+waveHeight(xz,uTime)-.011+h*height;
  vSheet=vec3(xz,h);
  vAlpha=pulse*(1.-smoothstep(${SIZE*.5-.085},${SIZE*.5-.01},xz.y));
  gl_Position=projectionMatrix*modelViewMatrix*vec4(xz.x,y,xz.y,1.);
 }`,
 fragmentShader:noiseGLSL+`
 uniform float uT;
 varying vec3 vSheet;
 varying float vAlpha;
 void main(){
  float h=vSheet.z;
  float folds=noise2(vSheet.xy*32.+vec2(1.3,-.82)*uT+h*.51);
  float bubble=noise2(vSheet.xy*72.+h*vec2(-3.,4.)+folds);
  float edge=smoothstep(.1,.81,h+.22*folds);
  float veil=1.-smoothstep(.57,1.,h-.24*folds+.25*bubble);
  vec3 tint=mix(vec3(.033,.56,.65),vec3(1.3,1.65,1.7),smoothstep(.13,.89,folds*.5+bubble*.35+.48*edge));
  gl_FragColor=vec4(tint,vAlpha*veil*(.17+.51*folds+.27*bubble));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`});
 const sheet=new T.Mesh(geo,mat);sheet.frustumCulled=false;sheet.renderOrder=7.5;
 sheet.onBeforeRender=r=>{uniforms.uScreen.value=r.getRenderTarget()?0:r.domElement.height};
 return sheet;
}

export function makeBreach(parent,{time={value:0},interactionTexture=null}={}){
 const group=new T.Group();group.name='outer-reef-humpback';group.visible=false;parent.add(group);
 const width=interactionTexture?.image?.width||1;
 const uniforms={uTime:time,uT:{value:0},uLow:{value:false},uScreen:{value:1},
  uInteraction:{value:interactionTexture},uInteractionTexel:{value:new T.Vector2(1/width,1/width)}};
 const cache=[],collider={};group.userData.creatureCollider=collider;
 let body,splash,patch,sheet,phase='hidden',seconds=0,poseNow=null;
 function show(q,low,cruise=false){
  // Lower tessellation for the submerged silhouette. The full tubercles and
  // scalloped edges only need resolving above water and on close approaches.
  const tier=(low?0:1)+(cruise?0:1);
  const m=cache[tier]??=skinMesh(tier);
  if(!body){
   body=new T.Mesh(m.geo,wetSkin(uniforms));
   body.name='humpback';body.frustumCulled=false;group.add(body);
  }
  group.visible=true;seconds=q.t;poseNow=q;
  uniforms.uLow.value=low;uniforms.uT.value=seconds;
  body.geometry=m.geo;animate(m,q,collider);
 }
 function setTime(t,economy=false,reduced=false){
  t=Math.max(0,Math.min(6,t));
  const low=!!(economy||reduced);
  show(flightPose(t),low,t<.30||t>4.84);
  phase=t<.54?'gather':t<1.94?'launch':t<3.33?'air':t<4.28?'impact':'wake';
  if(!splash){splash=spray(uniforms);patch=foam(uniforms);group.add(splash,patch)}
  if(!low&&!sheet){sheet=crown(uniforms);group.add(sheet)}
  if(sheet)sheet.visible=!low&&((t>.46&&t<1.94)||(t>3.21&&t<5.31));
  splash.visible=t>.49&&t<5.84;patch.visible=t>.44&&t<6;
  splash.geometry.setDrawRange(0,reduced?340:low?1638:4608);
 }
 function swim(x,z,heading,depth,seconds,economy=false){
  show(pose(seconds,x,z,heading,depth,false),!!economy,true);
  phase='swim';if(splash)splash.visible=patch.visible=false;if(sheet)sheet.visible=false;
 }
 function hide(){group.visible=false;phase='hidden'}
 function getState(){
  const q=poseNow;
  return {active:group.visible,t:seconds,phase,x:q?.x,y:q?.y,z:q?.z,heading:q?.heading,
   depth:q?SEA-q.y:null,low:uniforms.uLow.value,triangles:body?body.geometry.index.count/3:0};
 }
 return {setTime,swim,hide,getState,getCollider:()=>group.visible?collider:null};
}
