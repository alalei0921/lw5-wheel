import * as T from './vendor/three.module.min.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
import {bedHeight} from './terrain.js';

// LW & 5 · "Here, for you" / the needle-felt pair. Coordinates use the existing little-egg
// anchors. The canvas below contains repeatable yarn samples, never a face.
const V=(...a)=>new T.Vector3(...a), TAU=2*Math.PI;
function seeded(s){return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}}
function fibres(edge){
 if(typeof document==='undefined')return null;
 const canvas=document.createElement('canvas'),d=canvas.getContext('2d');
 const size=edge?128:512;canvas.width=canvas.height=size;
 const rnd=seeded(2842);
 d.lineCap='round';
 if(edge){
  // Bent tips of the tufts. Transparent texture with mipmaps, no alpha cutout.
  for(let j=0;j<20;j++){
   const x=19+rnd()*90,h=12+rnd()**1.4*110,k=(rnd()-.5)*48;
   d.lineWidth=1.12+rnd()*2.23;d.strokeStyle='rgba(255,255,255,'+(.48+.5*rnd())+')';
   d.beginPath();d.moveTo(x,130);
   d.bezierCurveTo(x+k,91,x-k,126-h*.79,x+k*.52,126-h);
   if(j%2===0)d.bezierCurveTo(x+k*.55+18,99-h,x+k*.55+20,142-h,x+k*.55+7,121-h);
   d.stroke();
  }
 }else{
  // Felted loops and flyaway strands on an endless tile. Lighting and
  // occlusion are sampled in object space so the weave sticks to the toy.
  d.fillStyle='#868686';d.fillRect(0,0,size,size);
  for(let i=0;i<8400;i++){
   const x=rnd()*size,y=rnd()*size,t=rnd()*TAU,l=5+22*rnd(),a=Math.cos(t),b=Math.sin(t);
   const k=(rnd()-.5)*l*1.96,dx=l*a,dy=l*b;
   const brightness=rnd()>.49;
   d.strokeStyle=brightness?'rgba(254,248,233,.51)':'rgba(19,13,11,.47)';
   d.lineWidth=.58+.79*rnd();
   d.beginPath();
   for(const u of x<45?[0,512]:x>467?[0,-512]:[0])for(const v of y<45?[0,512]:y>467?[0,-512]:[0]){
    const X=x+u,Y=y+v;
    d.moveTo(X,Y);
    if(i%2){
      d.bezierCurveTo(X-b*k*1.42,Y+a*k*1.42,X+dx*.87+b*k*.73,Y+dy*.87-a*k*.73,X+dx,Y+dy);
    }else{
      d.bezierCurveTo(X+dx*.95-b*k,Y+dy*.95+a*k,X+dx*.98+b*k,Y+dy*.98-a*k,X+dx*.20,Y+dy*.17);
      d.quadraticCurveTo(X-b*k*.11,Y+a*k*.11,X+dx*.7+b*k*.24,Y+dy*.69-a*k*.24);
    }
   }
   d.stroke();
  }
 }
 const tex=new T.CanvasTexture(canvas);
 if(!edge)tex.wrapS=tex.wrapT=T.RepeatWrapping;
 tex.anisotropy=2;
 return tex;
}
const clothGLSL=`
 varying vec3 localP,localN,col,nWorld,sight;
 uniform sampler2D wool;
 vec3 cloth(vec3 dye,vec3 n,vec3 view,float grain){
   vec3 sun=normalize(vec3(-4.3,5.8,3.2));
   float wrap=clamp((dot(n,sun)+.48)/1.48,0.,1.);
   float key=.51+.58*wrap+.059*n.y;
   vec3 light=mix(vec3(1.082,.754,.661),vec3(1.145,1.045,.923),wrap)*key;
   float back=max(dot(n,normalize(vec3(2.8,3.,-4.5))),0.);
   float edge=1.-clamp(abs(dot(n,view)),0.,1.);
   vec3 tint=sqrt(max(dye,vec3(.0)));
   vec3 c=dye*light+(.055*back+.018)*tint;
   // Deep bound selvedge seen through the counterlit tips, not a dark contour.
   c*=1.-.68*pow(edge,1.44);
   float ring=pow(edge,4.45);
   c+=ring*(.08+.82*back+.47*wrap)*tint*vec3(1.19,1.024,.95);
   return max(c*(1.+grain*.79),vec3(0.));
 }
`;
const baseVars=`
 attribute vec3 color;
 varying vec3 localP,localN,col,nWorld,sight;
 void sampleBase(){
   localP=position;localN=normal;col=color;
   nWorld=normalize(mat3(modelMatrix)*normal);
   sight=cameraPosition-(modelMatrix*vec4(position,1.)).xyz;
 }`;
function materials(){
 const wool=fibres(false),brush=fibres(true);
 const uni={wool:{value:wool},brush:{value:brush}};
 const basic=baseVars+`void main(){sampleBase();gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
 // All materials share the island sunlight direction, peach rim and sky fill.
 // Linear diffuse dyes, wrapped light and a velvet lobe keep the dark side soft.
 const fabric=new T.ShaderMaterial({uniforms:uni,toneMapped:false,vertexShader:basic,fragmentShader:clothGLSL+`
 void main(){
   vec3 k=abs(normalize(localN));
   k*=k;k*=k;k/=max(.00001,k.x+k.y+k.z);
   vec3 p=localP*.815;
   float g=dot(k,vec3(texture2D(wool,p.zy).r,texture2D(wool,p.xz+.41).r,texture2D(wool,p.xy+.17).r))-.524;
   float fine=texture2D(wool,(p.xy+p.z*vec2(.63,-.43))*2.98).r-.524;
   vec3 c=cloth(col,normalize(nWorld),normalize(sight),g*1.35+fine*.51);
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
 }`});
 // Reflections on convex glass beads track the eye normal and viewing angle.
 const glass=new T.ShaderMaterial({toneMapped:false,vertexShader:basic,fragmentShader:`
 varying vec3 nWorld,sight;
 void main(){
   vec3 n=normalize(nWorld),v=normalize(sight),r=reflect(-v,n);
   float edge=pow(1.-max(0.,dot(n,v)),3.);
   float sky=smoothstep(-.01,.83,r.y);
   float lens=clamp(1.-dot(n,v),0.,1.);
   vec3 c=vec3(.009,.0035,.002)+vec3(.024,.026,.039)*sky;
   c+=vec3(.039,.013,.003)*smoothstep(.3,.7,lens)*(1.-smoothstep(.68,1.,lens));
   c+=vec3(.047,.020,.005)*smoothstep(.38,1.,-r.y);
   vec3 a=normalize(vec3(-.46,.91,.64));
   float light=max(dot(r,a),.0);
   c+=vec3(.10,.112,.129)*pow(light,7.);
   c+=vec3(1.19,1.04,.94)*smoothstep(.95,.999,light);
   c+=vec3(.43,.49,.56)*smoothstep(.974,.999,dot(r,normalize(vec3(.38,.46,.88))));
   c+=edge*vec3(.063,.038,.021);
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
 }`});
 const nap=new T.ShaderMaterial({uniforms:uni,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,toneMapped:false,
 vertexShader:baseVars+`
 attribute vec2 size;
 varying vec2 tip;varying float alpha;
 void main(){
  sampleBase();tip=uv;
  vec3 v=normalize(sight),n=nWorld;
  float f=dot(n,v);
  alpha=(1.-smoothstep(.07,.62,abs(f)))*.79;
  vec3 tangent=normalize(cross(n,v)+vec3(1.e-6));
  vec3 at=(modelMatrix*vec4(position,1.)).xyz;
  float scale=length(modelMatrix[0].xyz);
  at+=scale*(tangent*(uv.x-.5)*size.x+n*(uv.y-.16)*size.y);
  gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
 }`,fragmentShader:clothGLSL+`
 uniform sampler2D brush;varying vec2 tip;varying float alpha;
 void main(){
  float a=texture2D(brush,tip).a*alpha;
  vec3 n=normalize(nWorld);
  vec3 c=cloth(col,n,normalize(sight),.25+.79*tip.y);
  // Fine loops pick up both warm sky and side light.
  c+=tip.y*tip.y*(.18+max(0.,n.y)*.35)*sqrt(col)*vec3(1.09,1.07,1.0);
  gl_FragColor=vec4(c,a);
  #include <colorspace_fragment>
 }`});
 return {fabric,glass,nap};
}
// Width, depth and the front/back shift of each sewn panel section.
// Continuous pear silhouette: narrow at the neck and full at the haunches.
const meridian=[
 [-.068,.004,.003,-.01],[-.055,.212,.165,-.014],[.008,.36,.251,-.017],
 [.101,.439,.328,-.020],[.217,.479,.371,-.024],[.337,.475,.378,-.023],
 [.435,.446,.348,-.013],[.528,.414,.328,.003],[.565,.397,.321,.012],
 [.617,.41,.339,.018],[.675,.426,.349,.023],[.75,.425,.351,.023],
 [.844,.399,.348,.016],[.941,.354,.313,.011],[1.025,.278,.254,.005],
 [1.083,.188,.176,.003],[1.113,.088,.087,.001],[1.123,.003,.003,0]
];
function part(y){
 let i=1;while(i<meridian.length-1&&meridian[i][0]<y)i++;
 const a=meridian[Math.max(0,i-2)],b=meridian[i-1],c=meridian[i],d=meridian[Math.min(meridian.length-1,i+1)];
 const t=Math.max(0,Math.min(1,(y-b[0])/(c[0]-b[0])));
 return [1,2,3].map(j=>b[j]+.5*t*(c[j]-a[j]+t*(2*a[j]-5*b[j]+4*c[j]-d[j]+t*(3*(b[j]-c[j])+d[j]-a[j]))));
}
const soft=(x,y,w,h)=>Math.exp(-((x/w)**2+(y/h)**2));
function newToy(parent,materials,bow){
 const group=new T.Group(),x=bow?.17:-.17,z=.49,scale=.24;
 group.position.set(x,bedHeight(x,z+scale*.17)+.013,z);group.scale.setScalar(scale);group.rotation.y=-.12;
 Object.assign(group.userData,{role:'little-egg',scale});parent.add(group);
 // The outer group remains the journal's stable anchor. Pose the plush pair
 // within it, after draping each foot over this island's current beach.
 const side=bow?1:-1,centerX=side*.132,centerZ=.49,angle=.038-side*.066;
 const ca=Math.cos(angle),sa=Math.sin(angle);
 const sampleBed=(u,w)=>bedHeight(centerX+scale*(u*ca+w*sa),centerZ+scale*(-u*sa+w*ca));
 const floor=sampleBed(0,0)-.002;
 const pose=new T.Matrix4().makeRotationY(angle-group.rotation.y);
 const origin=V(centerX-x,floor-group.position.y,centerZ-z).applyAxisAngle(V(0,1,0),-group.rotation.y).divideScalar(scale);
 pose.setPosition(origin);
 const rng=seeded(bow?58233:2921),batch={fabric:[],glass:[],trim:[]};
 const solid=new T.Box3(),proxyPoint=V();
 const itemBox=new T.Box3();
 let ornament=false;
 group.updateWorldMatrix(true,false);
 const worldPose=new T.Matrix4().multiplyMatrices(group.matrixWorld,pose);
 const nap={position:[],normal:[],color:[],size:[],uv:[],index:[]};
 const coat=bow?'#ffdfa9':'#fa992d',dark='#462111',gold=bow?'#cb8754':'#964413';
 const blush=bow?'#ff485e':'#fe4c58',toe=bow?'#ff998f':'#bc6022',milk='#ffe9bd',nose='#3a190e';
 const tilt=bow?-.244:.089;
 const head=(x,y)=>[x*Math.cos(tilt)-(y-.831)*Math.sin(tilt),.831+x*Math.sin(tilt)+(y-.831)*Math.cos(tilt)];
 // A forward huddle gives each little friend a gentle asymmetric head tilt.
 const lean=y=>-side*(.004+.067/(1+Math.exp(-10*(y-.603))));
 const posePoint=(u,v,w)=>[u+lean(v),v,
   w+.018*Math.max(0,v-.52)-.006*u*u];
 function swell(x,y){
   return .034*soft(x,y-.826,.15,.092)+.031*soft(Math.abs(x)-.224,y-.738,.129,.117)
          -.016*soft(Math.abs(x)-.154,y-.854,.052,.060)
          +.010*soft(x,y-.879,.11,.086);
 }
 function front(x,y){
   const [r,d,c]=part(y);
   return c+d*Math.sqrt(Math.max(.01,1-(x/r)**2))+swell(x,y);
 }
 const face=(x,y,offset=0)=>{const [u,v]=head(x,y);return [u,v,front(u,v)+offset]};
 function add(g,dye,fuzz=0,kind='fabric',shade=null){
   g.deleteAttribute('uv');
   if(!g.index)g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i));
   const p=g.attributes.position,n=g.attributes.normal,c=new T.Color(dye),rgb=[];
   for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const k=shade?shade(x,y,z):1;
    p.setXYZ(i,...posePoint(x,y,z));
    (ornament?itemBox:solid).expandByPoint(proxyPoint.fromBufferAttribute(p,i).applyMatrix4(worldPose));
    rgb.push(c.r*k,c.g*k,c.b*k);
   }
   // Apply inverse-transpose of the head-lean deformation to the normals.
   for(let i=0;i<p.count;i++){
    const t=Math.exp(-10*(p.getY(i)-.603));
    const deriv=-side*.67*t/((1+t)*(1+t));
    const ax=n.getX(i),ay=n.getY(i),az=n.getZ(i),nx=ax+.012*(p.getX(i)-lean(p.getY(i)))*az;
    proxyPoint.set(nx,ay-deriv*nx-(p.getY(i)>.52?.018*az:0),az).normalize();
    n.setXYZ(i,proxyPoint.x,proxyPoint.y,proxyPoint.z);
   }
   g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
   batch[kind].push(g);
   if(!fuzz)return;
   // Area-weighted strand roots; the same geometry stays anchored at every
   // view angle. Only this optional silhouette layer uses extra triangles.
   const A=V(),B=V(),C=V(),N=V(),u=V(),v=V(),pt=V(),I=g.index;
   const roots=fuzz*1380;
   for(let i=0;i<I.count;i+=3){
    const a=I.getX(i),b=I.getX(i+1),c=I.getX(i+2);
    A.fromBufferAttribute(p,a);B.fromBufferAttribute(p,b);C.fromBufferAttribute(p,c);
    const area=.5*u.subVectors(B,A).cross(v.subVectors(C,A)).length();
    let count=Math.floor(area*roots+rng());
    while(count-->0){
     const r=Math.sqrt(rng()),s=rng(),w=[1-r,r*(1-s),r*s];
     pt.copy(A).multiplyScalar(w[0]).addScaledVector(B,w[1]).addScaledVector(C,w[2]);
     N.fromBufferAttribute(n,a).multiplyScalar(w[0]).addScaledVector(u.fromBufferAttribute(n,b),w[1]).addScaledVector(v.fromBufferAttribute(n,c),w[2]).normalize();
     const id=nap.position.length/3,h=(.013+.033*rng())*Math.min(1,fuzz+.15),width=.038+.042*rng();
     const strength=.70+.43*rng();
     for(let j=0;j<4;j++){
      nap.position.push(pt.x,pt.y,pt.z);nap.normal.push(N.x,N.y,N.z);
      nap.color.push(rgb[a*3]*strength,rgb[a*3+1]*strength,rgb[a*3+2]*strength);
      nap.size.push(width,h);nap.uv.push(j===1||j===2?1:0,j>1?1:0);
     }
     nap.index.push(id,id+1,id+2,id,id+2,id+3);
    }
   }
 }
 function form(dye,xyz,radii,opts={}){
   const {spin=0,yaw=0,pitch=0,fuzz=0,kind='fabric',shape,shade,steps=14}=opts;
   const g=new T.SphereGeometry(1,steps,Math.ceil(steps*.72)),p=g.attributes.position;
   if(shape){
    for(let i=0;i<p.count;i++)p.setXYZ(i,...shape(p.getX(i),p.getY(i),p.getZ(i)));
    g.computeVertexNormals();
   }
   g.scale(...radii);g.rotateZ(spin);g.rotateX(pitch);g.rotateY(yaw);g.translate(...xyz);
   add(g,dye,fuzz,kind,shade);
 }
 function cord(path,dye,r,kind='fabric',steps=12,caps=true){
   const curve=new T.CatmullRomCurve3(path.map(pt=>V(...pt)));
   add(new T.TubeGeometry(curve,steps,r,7,false),dye,0,kind);
   if(caps)for(const p of [path[0],path.at(-1)])form(dye,p,[r,r,r],{kind,steps:8});
 }
 const positions=[],indices=[],U=56,H=48;
 for(let j=0;j<=H;j++){
  const t=j/H,y=.5275-.5955*Math.cos(Math.PI*t),[r,d,center]=part(y);
  for(let i=0;i<U;i++){
   const a=i*TAU/U,x=r*Math.sin(a),z=center+d*Math.cos(a);
   const side=Math.max(0,Math.cos(a));
   const lump=.0034*Math.sin(a*6+y*16)*Math.cos(y*18)*Math.sin(t*Math.PI);
   // Soft quilting on the rear and hand pinching on the cheek panels.
   const groove=.008*soft(x,y-.55,.013,.62)*Math.max(0,-Math.cos(a));
   positions.push(x+lump*Math.sin(a),y,z+side**2*swell(x,y)+lump*Math.cos(a)+groove);
   if(j<H){
    const p=j*U+i,q=j*U+(i+1)%U;
    indices.push(p,q,p+U,q,q+U,p+U);
   }
  }
 }
 const base=new T.BufferGeometry();base.setAttribute('position',new T.Float32BufferAttribute(positions,3));base.setIndex(indices);base.computeVertexNormals();
 add(base,coat,1,'fabric',(x,y,z)=>{
   const a=Math.abs(x),faceZ=z>.052?1:0;
   const [u,v]=[x*Math.cos(tilt)+(y-.845)*Math.sin(tilt),.845-x*Math.sin(tilt)+(y-.845)*Math.cos(tilt)];
   const hollow=.44*soft(Math.abs(u)-.161,v-.873,.064,.058)+.31*soft(Math.abs(u)-.251,v-.765,.079,.065)+.28*soft(u,v-.844,.085,.061);
   const seams=.21*soft(a-.15,y-.61,.29,.039)+.49*soft(a-.231,y-.454,.147,.099)+.34*soft(a-.239,y-.069,.116,.117)+.23*soft(x,y-.237,.31,.193);
   const tuck=.24*soft(a-.26,y-.49,.155,.112)+.27*soft(a-.24,y-.092,.116,.11)+.29*soft(u,v-.82,.11,.039);
   const shade=(.57+.43*Math.min(1,Math.max(0,y)*3.42))*(1-faceZ*Math.min(.79,hollow+seams+tuck+.38*soft(u-.33*(-side),v-.50,.133,.061)));
   const vignette=(1-.35*soft(x,y-.55,.015,.6)*(z<-.08?1:0));
   return shade*vignette*(1-.39*soft(a-.274,y-1.041,.109,.12))
      *(1-.17*soft(a-.383,y-.536,.088,.038))*(1-.2*soft(u,v-.808,.11,.056)*faceZ);
 });
 // A continuous dark felt cord follows the centre seam up the rear panel.
 // Only the soft edge peeks around the silhouette looking straight on.
 for(const s of [-1,1]){
  const path=[];
  for(let j=0;j<=28;j++){
   const y=-.022+1.087*j/28;
   const [rx,d,c]=part(y);
   path.push([s*(rx-.010),y,c-.024]);
  }
  cord(path,'#844728',.014,'fabric',42,false);
  // Fine, peach-coloured running stitch in the darker side piping.
  for(let j=2;j<24;j++){
   const [x,y,z]=path[j], [a,b,c]=path[j+1];
   cord([[x+s*.014,y,z],[.6*x+.4*a+s*.016,.6*y+.4*b,.6*z+.4*c],[.35*x+.65*a+s*.014,.35*y+.65*b,.35*z+.65*c]],
     bow?'#ffc477':'#e68c3c',.0036,'trim',3,false);
  }
 }
 // Gusseted round ears with a dark bound edge and hand-rolled inner ridge.
 for(const s of [-1,1]){
  const [ex,ey]=head(.263*s,1.05);
  form(dark,[ex,ey,.00],[.165,.171,.093],{spin:-s*.39,fuzz:1.0,steps:22});
  form('#804221',[ex,ey,.033],[.137,.141,.065],{spin:-s*.39,fuzz:.34,steps:18});
  form(bow?'#ffdda2':'#f39a29',[ex,ey,.045],[.128,.133,.076],{spin:-s*.39,fuzz:.35,steps:20,
    shape:(x,y,z)=>[x,y,z-.231*Math.max(0,z)**3], shade:(x,y,z)=>.76+.24*Math.min(1,Math.max(0,z)*9)});
  const ridge=[[.062,.031],[.041,.046],[.015,.044],[-.018,.025],[-.038,-.011],[.003,-.010],[.023,-.04],[.044,-.047]];
  cord(ridge.map(([x,y])=>[ex+s*x,ey+y,.104]),gold,.011,'fabric',18);
 }
 // Tapered tail curves behind the haunch with its own warm inner panel.
 for(const inner of [false,true]){
  const path=[[.16,.20,-.16],[.31,.12,-.242],[.46,.106,-.319],[.547,.16,-.338],[.573,.228,-.371]];
  const curve=new T.CatmullRomCurve3(path.map(([x,y,z])=>V(side*x,y,z+(inner?.048:0))));
  const g=new T.TubeGeometry(curve,24,.091,12,false),p=g.attributes.position;
  for(let i=0;i<p.count;i++){
   const t=Math.floor(i/13)/24,c=curve.getPointAt(t),r=(inner?.72:1)*(.14+.91*Math.pow(Math.max(0,1-t*t),.49));
   p.setXYZ(i,c.x+(p.getX(i)-c.x)*r,c.y+(p.getY(i)-c.y)*r,c.z+(p.getZ(i)-c.z)*r);
  }
  g.computeVertexNormals();add(g,inner?coat:dark,.52);
  form(inner?coat:dark,curve.getPointAt(1).toArray(),[.013,.013,.013],{steps:9});
 }
 // The belly patch follows the pear curve, including its scalloped selvedge.
 function patch(fn,colour,segments=48,rings=8,fuzz=.0,shade=null){
   const pos=[],ix=[];
   for(let j=0;j<=rings;j++)for(let i=0;i<segments;i++){
    const a=i*TAU/segments;
    pos.push(...fn(a,j/rings));
    const p=j*segments+i,q=j*segments+(i+1)%segments;
    if(j<rings)ix.push(p,p+segments,q,q,p+segments,q+segments);
   }
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(ix);g.computeVertexNormals();
   add(g,colour,fuzz,'fabric',shade);
 }
 patch((a,r)=>{
  const petals=.032*Math.cos(a*19+.1);
  const b=r*(1+petals),x=.304*Math.cos(a)*b,y=.24+.222*Math.sin(a)*b;
  return [x,y,front(x,y)+.007+.023*(1-r**7)+.36*petals*r**4];
 },milk,95,9,.52,(x,y)=>.95-.52*soft(x,y-.265,.23,.152));
 // Scalloped edge rolls stitched into the bib. These stay rounded even at low LOD.
 for(let j=0;j<19;j++){
  const a=(j*TAU-.1)/19,x=.289*Math.cos(a),y=.24+.209*Math.sin(a);
  form(milk,[x,y,front(x,y)+.008],[.030,.049,.014],{spin:a,yaw:x*1.67,pitch:-(y-.24)*1.62,
   steps:9,fuzz:.41,shade:(x,y,z)=>.81+.19*Math.min(1,z*3)});
 }
 function pouch(x,y,d=0){
   return [x,y,front(x,y)+.036+.052*Math.max(0,1-(x/.238)**2-((y-.264)/.162)**2)+d];
 }
 function pouchXY(a,r){
   const x=r*Math.cos(a)*.225,k=Math.sin(a);
   return [x,.305+.034*(x/.225)**2+r*k*(k<0?.157:.023)];
 }
 patch((a,r)=>pouch(...pouchXY(a,r)), '#ffe6b2',64,8,.43,
   (x,y)=>1-.149*soft(x,y-.309,.17,.022));
 const rim=[];
 for(let i=0;i<=64;i++)rim.push(pouch(...pouchXY(TAU*i/64,1),.002));
 cord(rim,'#ffd397',.014,'fabric',64,false);
 // Rounded hand stitches dip into the pocket. Slight irregularity, no flat dashes.
 const stitch=(calc,a,b,col,r,kind='trim')=>{
    cord([0,.22,.52,.8,1].map(t=>calc(a+t*(b-a),Math.sin(t*Math.PI)*r*.89)),col,r,kind,5,false);
 };
 for(let i=0;i<14;i++){
  const a=Math.PI+(i+.134)*Math.PI/14;
  stitch((t,r)=>pouch(...pouchXY(t,.86),r),a,a+.149+rng()*.012,'#cb7232',.0059);
 }
 for(let i=0;i<8;i++){
  const a=-.196+.05*i;
  stitch((x,r)=>pouch(x,.302+.027*(x/.205)**2,r),a,a+.033,'#cb7232',.006);
 }
 for(const s of [-1,1]){
  // Seat each paw on its actual local slope without changing either anchor.
  const sx=s*.224,sz=.253;
  const ground=(sampleBed(sx+lean(.095),sz)-floor)/scale;
  const up=ground+.105;
  // Round seated paws with little needle-felt pads.
  form(dark,[s*.224,up,.245],[.115,.114,.128],{fuzz:.84,steps:19,spin:-s*.23});
  form(bow?'#ffe4b0':'#e99838',[s*.224,up+.004,.305],[.092,.091,.09],{fuzz:.63,steps:16});
  form(toe,[s*.224,up-.008,.388],[.045,.039,.017],{fuzz:.44,pitch:.05,steps:16,shape:(u,v,w)=>[u*(1-.10*v),v-.27*Math.abs(u)*Math.max(0,v),w]});
  for(const j of [-1,0,1])form(toe,[s*.224+j*.032,up+.045-.011*Math.abs(j),.382],[.013,.014,.012],{kind:'trim',steps:10});
  // Outside paws rest on the belly; the inside mittens meet a tiny felt heart.
  const inside=s!==side;
  if(!inside){
   form(coat,[s*.248,.505,.273],[.164,.088,.102],{spin:s*(bow?.404:.268),yaw:s*.606,pitch:-.14,fuzz:.86,steps:20,
     shape:(x,y,z)=>[x,y*(1-.13*s*x),z],shade:(x,y,z)=>1-.25*soft(x-s*.133,y-.451,.067,.073)});
   form(dark,[s*.13,.464,.355],[.048,.062,.047],{spin:s*.29,fuzz:.65});
   form(bow?'#ffdda6':'#eb8925',[s*.143,.471,.38],[.052,.060,.032],{spin:s*.25,fuzz:.56});
   if(bow)form('#ffa597',[s*.134,.469,.407],[.021,.026,.009],{steps:13});
  }else{
   form(coat,[s*.273,.526,.311],[.14,.083,.096],{spin:s*.205,yaw:s*.25,pitch:-.10,steps:20,fuzz:.77,
      shape:(x,y,z)=>[x,y*(1-.145*s*x),z],shade:(x,y,z)=>1-.23*soft(x-s*.416,y-.523,.072,.08)});
   form(dark,[s*.391,.545,.350],[.063,.062,.064],{fuzz:.69,steps:18});
   form(bow?'#ffe0ac':'#eb9028',[s*.364,.549,.350],[.043,.045,.047],{spin:s*.15,fuzz:.62,steps:14});

  }
 }
 // The cheek appliqués are convex hearts. Each radial ring is projected
 // onto the rounded face and raised gently to meet the edges.
 for(const s of [-1,1]){
  patch((a,r)=>{
    const x=.261*s+.067*(.85*Math.sin(-a)**3+.15*Math.sin(-a))*r;
    const y=.752+.0039*(13*Math.cos(a)-4*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a))*r;
    return face(x,y,-.003+.032*Math.sqrt(1-r*r));
  },blush,40,7,.75,(x,y,z)=>.76+.39*Math.min(1,Math.max(0,(y-.69)*8)));
  const x=s*(bow?.158:.157),y=bow?.859:.863;
  const eye=face(x,y,.010);
  form('#6b391e',face(x,y,.002),[.046,.048,.032],{yaw:s*.32,pitch:-.27,fuzz:.24});
  form('#210f0d',eye,[.040,.041,.037],{kind:'glass',steps:22});
  if(bow){
   for(let i=0;i<2;i++){
    const p=.184+i*.011;
    cord([[p,.878],[p+.015,.884-i*.012],[p+.028,.906-i*.022]].map(([u,v])=>face(s*u,v,.009)),nose,.0075,'fabric',7);
   }
  }
 }
 // Felt nose with a flattened bridge, double U embroidery and turned-up ends.
 form(nose,face(0,.871,.010),[.049,.038,.040],{steps:20,fuzz:.88,spin:tilt,
  shape:(x,y,z)=>[x*(1+.21*y),y-.12*x*x,z]});
 cord([face(0,.86,.012),face(0,.841,.015),face(0,.826,.009)],nose,.011);
 for(const s of [-1,1]){
   const last=bow?.842:s>0?.848:.838;
   cord([[0,.833],[.016,.809],[.047,.800],[.078,.807],[.098,last]].map(([x,y])=>face(s*x,y,.012)),nose,.0098,'fabric',16);
 }
 // Two little flecks on the outside of each cheek, as on the home illustration.
 for(const [x,y,r] of [[.353,.717,.022],[.336,.678,.016]])form(bow?'#ffedba':'#ffdc94',face(x*side,y,.005),[r,r,r],{fuzz:.25});
 if(bow){
  // Pinched double bow anchored over the original right ear. A much smaller
  // matching knot decorates the front pocket.
  function ribbon(center,size,angle,kind){
   const [x,y,z]=center;
   for(const s of [-1,1]){
    const d=.092*s*size,col=kind==='trim'?'#fb5867':'#ff8294';
    form(col,[x+d*Math.cos(angle),y+d*Math.sin(angle),z],[.106*size,.089*size,.055*size],{
     spin:angle,fuzz:kind==='trim'?0:.92,kind,steps:kind==='trim'?13:22,
     shape:(u,v,w)=>{
      const r=u*s,fold=Math.exp(-((v-.09*r)**2)*15)*Math.max(0,.77-r);
      return [u,v*(.86+.49*r),w*(1-.91*fold)+.155*v*v];
     },shade:(u,v,w)=>1-.58*soft(u-x,v-y,.083*size,.031*size)
    });
   }
   form(kind==='trim'?'#fb7a8e':'#ff96a4',center.map((v,i)=>i===2?v+.032*size:v),[.049*size,.058*size,.054*size],{spin:angle,fuzz:kind==='trim'?0:.68,kind,steps:17});
  }
  // Compressed felt backing fixes the ribbon to the ear even in profile.
  form('#db6871',[.304,1.031,.128],[.105,.044,.064],{spin:-.454,steps:18});
  ribbon([.294,1.038,.174],1.035,-.492,'fabric');
  ribbon(pouch(0,.312,.021),.366,-.06,'trim');
 }
 // A shared three-dimensional, hand-stitched felt keepsake. It has its own
 // proxy rather than expanding the volume of either body across the midpoint.
 if(!bow){
   ornament=true;
   const heart=(a,r,back=1)=>{
    const x=(.89*Math.sin(a)**3+.11*Math.sin(a))*.127,y=.0077*(13*Math.cos(a)-4*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a));
    const u=.55+x*r, v=.561+y*r;
    // Counter the body lean and pose yaw: the gift sits on the pair's midline.
    const w=.359+.078*back*Math.sqrt(Math.max(0,1-r*r));
    const point=[u*ca-w*sa-lean(v),v,u*sa+w*ca-.018*Math.max(0,v-.52)];
    return point;
   };

   for(const s of [-1,1])patch((a,r)=>heart(-a*s,r,s),'#fa4352',44,9,.92,(x,y,z)=>.76+.30*Math.min(1,Math.max(0,y-.46)*7));
   for(let j=0;j<22;j++){
    const a=j*TAU/22;
    stitch((t,r)=>{const p=heart(t,.868);p[2]+=r;return p},a,a+.164,'#ffadad',.0038);
   }
   group.userData.keepsake={type:'box',min:itemBox.min.toArray(),max:itemBox.max.toArray()};
 }
 group.userData.collider={type:'box',min:solid.min.toArray(),max:solid.max.toArray()};
 for(const [name,list] of Object.entries(batch)){
   const mesh=new T.Mesh(mergeGeometries(list,false).applyMatrix4(pose),materials[name]||materials.fabric);
   mesh.name='little-egg-'+name;
   mesh.castShadow=name==='fabric';
   if(name==='trim'){mesh.visible=false;mesh.userData.nearDetail=true;}
   group.add(mesh);for(const item of list)item.dispose();
 }
 const tips=new T.BufferGeometry();tips.setIndex(nap.index);
 for(const label of ['position','normal','color','size','uv'])tips.setAttribute(label,new T.Float32BufferAttribute(nap[label],label==='uv'||label==='size'?2:3));
 tips.applyMatrix4(pose);const tuft=new T.Mesh(tips,materials.nap);tuft.name='little-egg-fleece';
 tuft.userData.nearDetail=true;tuft.visible=false;tuft.renderOrder=4;group.add(tuft);
 return group;
}
export function makeCharacters(parent){
 const common=materials();
 return [newToy(parent,common,false),newToy(parent,common,true)];
}
