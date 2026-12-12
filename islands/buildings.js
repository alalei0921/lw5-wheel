import * as T from './vendor/three.module.min.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';

// Local coordinates: ground y=0, entrance +z. No score data or remote assets.
export const BUILDING_LEVELS = Object.freeze([
 {stars:0,title:'空地',description:'留一片沙地，等一座小屋。'},
 {stars:.5,title:'茅草小棚',description:'编织草墙、圆锥草顶和朴素的木门。'},
 {stars:1,title:'暖暖茅草屋',description:'整齐双坡草顶，带小门廊的完整草屋。'},
 {stars:1.5,title:'修补木屋',description:'斜顶旧木板，补丁与木撑也有可爱的秩序。'},
 {stars:2,title:'海风木屋',description:'整洁木板、瓦顶、百叶窗与小花箱。'},
 {stars:2.5,title:'旧石小屋',description:'圆润斑驳石墙，修补过的屋顶和拱门。'},
 {stars:3,title:'温暖石屋',description:'完整石墙与烟囱，陶瓦顶下的蓝色拱窗。'},
 {stars:3.5,title:'海边砖屋',description:'砖砌主屋配平屋顶门廊，简洁又明亮。'},
 {stars:4,title:'现代小屋',description:'错落白墙、宽窗与带木格栅的露台。'},
 {stars:4.5,title:'小院别墅',description:'双层小体量、朴素阳台和浅色庭院。'},
 {stars:5,title:'花庭小别墅',description:'精细拱廊、陶瓦、花园和金色小灯。'}
].map(Object.freeze));

const V=(x,y,z)=>new T.Vector3(x,y,z);
const mat4=new T.Matrix4(),quat=new T.Quaternion(),unit=V(1,1,1);
const UP=V(0,1,0);
function random(seed){return ()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};}

function surfaceTexture(kind){
 if(typeof document==='undefined')return null;
 const cv=document.createElement('canvas');cv.width=cv.height=256;
 const ctx=cv.getContext('2d'),rng=random(918+kind.length*117);
 ctx.fillStyle='#e6decf';ctx.fillRect(0,0,256,256);
 for(let i=0;i<1600;i++){
  ctx.fillStyle=rng()>.48?'rgba(255,255,255,.14)':'rgba(71,54,34,.065)';
  const x=rng()*256,y=rng()*256;
  if(kind==='wood')ctx.fillRect(x,y,.5+rng()*.8,5+rng()*29);
  else if(kind==='straw')ctx.fillRect(x,y,.5+rng()*.8,11+rng()*37);
  else ctx.fillRect(x,y,.4+rng()*1.7,.4+rng()*1.6);
 }
 if(kind==='wood'){
  for(let i=0;i<18;i++){
   const x=rng()*256,y=rng()*256;ctx.strokeStyle='rgba(91,63,38,.09)';ctx.lineWidth=.7;
   ctx.beginPath();ctx.ellipse(x,y,1.8+rng()*3,10+rng()*18,-.04,0,Math.PI*2);ctx.stroke();
  }
 }
 if(kind==='glass'){
  const sky=ctx.createLinearGradient(0,0,32,256);
  for(const [stop,tint] of [[0,'#275065'],[.2,'#679da6'],[.50,'#aadad3'],[.57,'#6ba697'],[.90,'#2b6866'],[1,'#17434b']])sky.addColorStop(stop,tint);
  ctx.fillStyle=sky;ctx.fillRect(0,0,256,256);
  ctx.fillStyle='rgba(245,250,238,.32)';
  for(const [x,w] of [[72,32],[110,8],[211,7]]){
   ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+w,0);ctx.lineTo(x+w-68,256);ctx.lineTo(x-68,256);ctx.fill();
  }
  // Muslin curtains seen through the wave-blue glass.
  for(let side=0;side<2;side++){
   ctx.save();if(side){ctx.translate(256,0);ctx.scale(-1,1);}
   for(let k=0;k<3;k++){
    const w=90-k*21;
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(w,0);
    ctx.bezierCurveTo(w,80,.33*w,128,.36*w,163);
    ctx.quadraticCurveTo(w*.48,225,w*.7,256);
    ctx.lineTo(0,256);ctx.closePath();ctx.fillStyle='rgba(255,236,188,.29)';ctx.fill();
   }
   ctx.restore();
  }
  ctx.strokeStyle='#1b474d80';ctx.lineWidth=18;ctx.strokeRect(0,0,256,256);
 }
 const texture=new T.CanvasTexture(cv);texture.colorSpace=T.SRGBColorSpace;
 texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.anisotropy=4;return texture;
}

function roundedGeometry(w,h,d,r=.012){
 r=Math.min(r,w*.23,h*.23,d*.23);
 const x=w/2-r,y=h/2-r,shape=new T.Shape();
 shape.moveTo(-x,-y);shape.lineTo(x,-y);shape.lineTo(x,y);shape.lineTo(-x,y);shape.closePath();
 const g=new T.ExtrudeGeometry(shape,{depth:d-r*2,bevelEnabled:true,bevelThickness:r,bevelSize:r,bevelSegments:2,steps:1,curveSegments:1});
 g.translate(0,0,-d/2+r);return g;
}

function builder(stars){
 const parts=new Map(),materials=new Map(),textures=new Map(),rng=random(711+stars*127);
 let pieceCount=0;
 const material=(name,color,kind='plaster',options={})=>{
  if(!materials.has(name)){
   if(!textures.has(kind))textures.set(kind,surfaceTexture(kind));
   const map=textures.get(kind);
   materials.set(name,new T.MeshStandardMaterial({color,map,roughness:.84,bumpMap:map,bumpScale:kind==='wood'?.0022:kind==='straw'?.003:.0011,...options}));
  }
  return name;
 };
 const M={
  wall:material('wall','#f3e3c7'),trim:material('trim','#fff9ee'),
  wood:material('wood','#ba8c5c','wood'),dark:material('dark','#755840','wood'),
  lightwood:material('lightwood','#d8b17c','wood'),
  roof:material('roof',stars>=3?'#c3644f':'#be7654','clay'),
  roofLight:material('roofLight',stars>=3?'#e58c6c':'#eab17c','clay'),
  straw:material('straw','#cbb078','straw'),strawLight:material('strawLight','#e5cd98','straw'),
  stone:material('stone','#b6aa94'),stoneLight:material('stoneLight','#d5c6aa'),
  glass:material('glass','#a1d2dc','glass',{roughness:.23,metalness:.12,bumpScale:0,emissive:'#0b3537',emissiveIntensity:.43}),
  glint:material('glint','#ffe8aa','plaster',{roughness:.38,bumpScale:0,emissive:'#ffba46',emissiveIntensity:.65}),
  foliage:material('foliage','#4f8556'),flower:material('flower','#ed6072'),
  sage:material('sage','#98b75b'),sea:material('sea','#369788','wood'),
  tide:material('tide','#1d6260','wood'),
  gold:material('gold','#b29a62','metal',{metalness:.5,roughness:.38}),
  shadow:material('shadow','#5b625a','wood')
 };
 function add(geo,key,x=0,y=0,z=0,rx=0,ry=0,rz=0){
  // Extruded windows originally used raw local coordinates, so their
  // texture only occupied a sliver of the pane. Map each pane before merging.
  if(key===M.glass){
   geo.computeBoundingBox();const size=geo.boundingBox.getSize(V(0,0,0)),min=geo.boundingBox.min;
   const pos=geo.attributes.position,uv=geo.attributes.uv;
   for(let i=0;i<pos.count;i++){
    const u=(pos.getX(i)-min.x)/size.x,v=(pos.getY(i)-min.y)/size.y;
    uv.setXY(i,.005+.99*u,.005+.99*v);
   }
  }
  quat.setFromEuler(new T.Euler(rx,ry,rz));mat4.compose(V(x,y,z),quat,unit);geo.applyMatrix4(mat4);
  if(geo.index){const flat=geo.toNonIndexed();geo.dispose();geo=flat;}
  // Every part has the same attributes, so one merged mesh per material is enough.
  for(const name of Object.keys(geo.attributes))if(!['position','normal','uv'].includes(name))geo.deleteAttribute(name);
  if(!geo.getAttribute('uv'))geo.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(geo.getAttribute('position').count*2),2));
  if(!parts.has(key))parts.set(key,[]);parts.get(key).push(geo);pieceCount++;return geo;
 }
 const box=(key,w,h,d,x,y,z,rz=0,ry=0,r=.009)=>add(roundedGeometry(w,h,d,r),key,x,y,z,0,ry,rz);
 const cylinder=(key,rt,rb,h,x,y,z,sides=12)=>add(new T.CylinderGeometry(rt,rb,h,sides,1),key,x,y,z);
 function beam(key,a,b,r=.012,sides=7){
  const av=V(...a),bv=V(...b),length=av.distanceTo(bv),g=new T.CylinderGeometry(r,r,length,sides,1);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(UP,bv.clone().sub(av).normalize()));g.translate(...av.add(bv).multiplyScalar(.5).toArray());add(g,key);
 }
 function ball(key,x,y,z,sx,sy=sx,sz=sx){const g=new T.SphereGeometry(1,10,7);g.scale(sx,sy,sz);add(g,key,x,y,z);}
 function arch(key,w,h,d,x,y,z,ry=0){
  const r=w/2,s=new T.Shape();s.moveTo(-r,0);s.lineTo(r,0);s.lineTo(r,h-r);s.absarc(0,h-r,r,0,Math.PI,false);s.lineTo(-r,0);
  const g=new T.ExtrudeGeometry(s,{depth:d,bevelEnabled:true,bevelSize:.004,bevelThickness:.004,bevelSegments:1,curveSegments:10,steps:1});
  g.translate(0,0,-d/2);add(g,key,x,y,z,0,ry,0);
 }
 function window(x,y,z,w=.18,h=.19,ry=0,arched=false){
  const point=(dx,dz)=>[x+Math.cos(ry)*dx+Math.sin(ry)*dz,y,z-Math.sin(ry)*dx+Math.cos(ry)*dz];
  if(arched){arch(M.trim,w+.042,h+.035,.036,x,y-h/2-.012,z,ry);arch(M.glass,w,h,.014,...point(0,.024).map((v,i)=>i===1?v-h/2:v),ry);}
  else{
   box(M.trim,w+.044,h+.044,.034,x,y,z,0,ry,.008);const p=point(0,.023);box(M.glass,w,h,.012,...p,0,ry,.004);
  }
  let p=point(0,.034);box(M.trim,.011,h-.012,.008,...p,0,ry,.002);
  p=point(0,.034);box(M.trim,w-.005,.009,.008,p[0],p[1]-.017,p[2],0,ry,.002);
  if(arched){
   const a=y+h*.5-w*.5,r=w*.47;
   for(const dir of [-1,1]){
    const start=point(0,.034),end=point(r*dir*.70,.034);
    start[1]=a; end[1]=a+r*.715;beam(M.trim,start,end,.004,5);
   }
   p=point(0,.034);box(M.trim,w,.008,.009,p[0],a,p[2],0,ry,.001);
  }
  // Recessed panel shutters with actually tilted louvres.
  if((stars===1.5||stars===2||stars===2.5||stars===3||stars>=4.5)&&
     ((Math.abs(ry)>.001&&w<=.26)||(stars===3&&ry===0))){
   const sw=Math.min(.072,w*.32),k=stars===1.5?M.dark:M.tide;
   for(const side of [-1,1]){
    const dx=side*(w*.5+sw*.5+.026);
    box(k,sw,h+.019,.014,...point(dx,.022),0,ry,.002);
    for(let j=0;j<6;j++){
     const g=new T.BoxGeometry(sw*.83,h*.14,.008);
     g.rotateX(-.43);const at=point(dx,.033);at[1]=y+h*(j-2.5)*.154;
     add(g,stars===1.5?M.wood:M.sea,...at,0,ry);
    }
   }
  }
  p=point(0,.026);
  box(M.trim,w+.042,.015,.053,p[0],p[1]-h/2-.008,p[2],0,ry,.003);
 }
 function door(x,z,w=.19,h=.35,arched=false,key=M.wood){
  if(stars>=2&&key===M.wood)key=M.sea;
  if(arched){arch(M.trim,w+.07,h+.035,.055,x,.063,z);arch(key,w,h,.028,x,.061,z+.036);}
  else{box(M.trim,w+.052,h+.032,.049,x,h/2+.065,z);box(key,w,h,.026,x,h/2+.064,z+.033);}
  if(key!==M.glass)for(let i=-1;i<=1;i++)
   box(key===M.sea?M.tide:M.dark,.003,h*.78,.004,x+i*w*.25,h*.46+.065,z+(arched?.054:.049),0,0,.001);
  if(stars>=1&&key!==M.glass){
   const py=.059+h*.744,r=w*.194;
   add(new T.TorusGeometry(r,.0058,5,20),M.gold,x,py,z+.058);
   add(new T.CircleGeometry(r,18),M.glass,x,py,z+.057);
   beam(M.trim,[x,py-r,z+.058],[x,py+r,z+.058],.0028,5);
   beam(M.trim,[x-r,py,z+.058],[x+r,py,z+.058],.0028,5);
   for(const i of [-1,1])box(key===M.sea?M.tide:M.wood,w*.35,h*.26,.009,x+i*w*.204,.066+h*.215,z+.052,0,0,.002);
  }
  // Recessed hinges, lock plate and a projecting brass handle.
  for(const k of [.25,.73]){
   box(M.dark,w*.19,.013,.008,x-w*.408,.06+h*k,z+.056,0,0,.002);
   ball(M.gold,x-w*.36,.06+h*k,z+.061,.0026,.0026,.0018);
  }
  box(M.dark,.025,.047,.006,x+w*.29,h*.44+.065,z+.056,0,0,.002);
  ball(M.gold,x+w*.29,h*.46+.065,z+.062,.011,.011,.008);
 }
 function steps(x,z,w=.28){
  box(M.stoneLight,w,.035,.14,x,.018,z+.085,0,0,.01);
  box(M.trim,w*.88,.032,.09,x,.046,z+.04,0,0,.008);
 }
 // A fold down the middle, then a second bend at the tip. All the
 // foliage and porcelain flower petals go through the house material batches.
 function folded(key,x,y,z,w,len,angle,tip){
  const g=new T.OctahedronGeometry(1,0),p=g.attributes.position;
  for(let i=0;i<p.count;i++){
   const t=p.getY(i),fold=p.getZ(i)*w*.29;
   p.setXYZ(i,p.getX(i)*w,(1+t)*len*.5,fold+tip*t*t);
  }
  g.computeVertexNormals();g.rotateZ(angle);add(g,key,x,y,z);
 }
 function bloom(x,y,z,index){
  for(let j=0;j<5;j++)folded(index%4===1?M.trim:M.flower,x,y,z,.010,.024,j*2*Math.PI/5+.5*index,.006);
  const heart=new T.IcosahedronGeometry(.006,0);
  add(heart,M.glint,x,y,z+.007);
 }
 function vine(x,z,start,h,reach){
  // Bougainvillea curls around a column, then trails across the lintel.
  const pt=t=>[x+.026*Math.cos(t*14)+reach*Math.pow(t,3),start+h*(1-Math.pow(1-t,2))+.019*Math.sin(t*12),z+.018*Math.sin(21*t)];
  const n=17;
  for(let j=0;j<n;j++){
   const p=pt(j/n);beam(M.foliage,p,pt((j+1)/n),.0044,4);
   for(const dir of [-1,1])folded((j+dir)%3?M.foliage:M.sage,...p,.017,.049,dir*(.58+rng()*1.42),.01);
   if(j>2&&j%3!==1)bloom(p[0]+.021*Math.cos(j*4),p[1]+.02,p[2]+.016,j);
  }
 }
 function canopy(x,y,z,w,depth,side=1){
  // Separate strips over a bowed awning with a scalloped valance.
  const n=7,sw=w/n;
  for(let k=0;k<n;k++){
   const tint=k%2?M.trim:M.sea,px=x+(k-3)*sw;
   for(let j=0;j<3;j++){
    const a=j/3,b=(j+1)/3;
    const yy=t=>y-.071*t*t,mid=(a+b)*.5;
    const g=new T.BoxGeometry(sw+.0008,.011,Math.hypot(depth/3,yy(b)-yy(a))+.002);
    g.rotateX(side*Math.atan2(yy(a)-yy(b),depth/3));add(g,tint,px,(yy(a)+yy(b))*.5,z+side*depth*mid);
   }
   const edge=new T.CylinderGeometry(sw*.5,sw*.5,.012,12);edge.rotateX(Math.PI/2);
   add(edge,tint,px,y-.078,z+side*depth);
  }
  for(const sign of [-1,1])beam(M.gold,[x+sign*w*.45,y-.12,z],[x+sign*w*.45,y-.077,z+side*depth*.94],.005,5);
 }
 function planter(x,z,w=.18,y=.02,flowers=false){
  box(M.roof,w,.07,.10,x,y+.035,z,0,0,.012);box(M.dark,w*.88,.009,.086,x,y+.072,z,0,0,.004);
  for(let i=0;i<3;i++){
   const px=x+(i-1)*w*.26;
   for(let j=0;j<6;j++){
    const angle=j*Math.PI/3+i*.72,leaf=new T.SphereGeometry(1,6,4);
    leaf.scale(.014,.034,.009);leaf.rotateZ(.70+j%2*.48);leaf.rotateY(angle);
    add(leaf,M.foliage,px-.018*Math.cos(angle),y+.102,z+.018*Math.sin(angle));
   }
   if(flowers)for(let j=0;j<2;j++)bloom(px+(j-.5)*.027,y+.14-.011*j,z+.014*j,i+j);
  }
 }
 function pot(x,z,y=.0,flower=false){
  cylinder(M.roof,.043,.033,.068,x,y+.034,z,12);cylinder(M.roofLight,.049,.049,.012,x,y+.069,z,12);
  for(let i=0;i<5;i++){const a=i*Math.PI*.4;ball(M.foliage,x+Math.cos(a)*.02,y+.102,z+Math.sin(a)*.02,.028,.047,.024);}
  if(flower)for(let i=0;i<4;i++){const a=i*Math.PI*.5;bloom(x+Math.cos(a)*.023,y+.149,z+Math.sin(a)*.023,i);}
 }
 function planks(w,h,d,cx=0,base=.055,cz=0,rough=false){
  box(M.dark,w-.015,h-.018,d-.015,cx,base+h/2,cz);
  const rows=Math.ceil(h/.067);
  for(let j=0;j<rows;j++){
   const yy=base+(j+.5)*h/rows,hh=h/rows-.007,key=j%4===1?M.lightwood:M.wood;
   const shift=rough?(rng()-.5)*.01:0;
   for(const side of [-1,1]){
    box(key,w+(rough?(rng()-.5)*.018:0),hh,.025,cx+shift,yy,cz+side*d/2,rough?(rng()-.5)*.028:0,0,.004);
    box(key,.025,hh,d,cx+side*w/2,yy,cz+shift,0,0,.004);
   }
  }
 }
 function gable(w,d,eave,rise,cx=0,cz=0,key=M.wall){
  const s=new T.Shape();s.moveTo(-w/2,0);s.lineTo(w/2,0);s.lineTo(0,rise);s.closePath();
  const geo=new T.ExtrudeGeometry(s,{depth:d,bevelEnabled:false,steps:1});geo.translate(0,0,-d/2);add(geo,key,cx,eave,cz);
 }
 function pitchedRoof(w,d,eave,rise,cx=0,cz=0,thatch=false){
  const slope=Math.atan2(rise,w/2),length=Math.hypot(w/2,rise);
  const pitches=thatch?24:Math.round(d/.057),rows=thatch?4:5;
  const tape=thatch?M.wood:M.trim,cap=thatch?M.strawLight:M.roofLight,main=thatch?M.straw:M.roof;
  for(const dir of [-1,1]){
   const x=cx+dir*w/4,y=eave+rise*.5;
   box(M.dark,length+.024,.039,d+.004,x,y,cz,-dir*slope,0,.007);
   for(const face of [-1,1]){
    const z=cz+face*(d/2+.008);
    box(tape,length+.05,.039,.027,x,y+.003,z,-dir*slope,0,.006);
    beam(cap,[cx,eave+rise+.026,z],[cx+dir*(w/2+.02),eave+.017,z],.011,7);
   }
   // Exposed rafter tails. Actual segment geometry provides the eave shadow.
   for(let j=0;j<=6;j++)
    box(tape,.079,.035,.023,cx+dir*(w/2-.04),eave-.022,cz+d*(j/6-.5),-dir*slope,0,.005);
   for(let k=0;k<rows;k++){
    for(let j=0;j<pitches;j++){
     const points=[],uv=[],faces=[],segments=thatch?3:6,wobble=rng()*.007;
     for(let band=0;band<4;band++)for(let i=0;i<=segments;i++){
      const a=i/segments,lobe=Math.sin(Math.PI*a),lip=band>1;
      const t=(k+[0,.72,1,1][band])/rows;
      const xx=t*w/2+(lip?(.009+.011*lobe+wobble):0);
      const rib=thatch?.004*lobe:.014*(1-lobe*lobe);
      const over=[.025,.032,.040,.024][band];
      const yy=eave+rise*(1-xx/(w/2))+rib+over+.009*Math.pow(t,4);
      points.push(cx+dir*xx,yy,cz+d*((j+a)/pitches-.5));
      uv.push(1.75*(j+a)/pitches,t*2);
      if(band<3&&i<segments){
       const n=band*(segments+1)+i,b=n+segments+1;
       if(dir>0)faces.push(n,n+1,b,b,n+1,b+1);else faces.push(n,b,n+1,b,b+1,n+1);
      }
     }
     const patch=new T.BufferGeometry();
     patch.setAttribute('position',new T.Float32BufferAttribute(points,3));
     patch.setAttribute('uv',new T.Float32BufferAttribute(uv,2));patch.setIndex(faces);patch.computeVertexNormals();
     add(patch,(thatch?j%3===0:(j*7+k*3+j*k)%13<3)?cap:main);
    }
   }
   if(thatch)for(let k=0;k<3;k++){
    const t=(k+.8)/3;
    beam(M.wood,[cx+dir*w*.5*t,eave+rise*(1-t)+.047,cz-.5*d],[cx+dir*w*.5*t,eave+rise*(1-t)+.047,cz+.5*d],.0048,6);
   }
  }
  for(let j=0;j<10;j++){
   const tile=new T.CylinderGeometry(.027,.034,d*.115,10);tile.rotateX(Math.PI/2);
   add(tile,j%3?cap:main,cx,eave+rise+.043,cz+d*(j/10-.45));
  }
 }
 function courses(w,h,d,x,y,z,n,m,p,b,quoin=false){
  // Running bond, including half-blocks at the quoins, on all four faces.
  for(let row=0;row<n;row++)for(const side of [-1,1])for(let front=0;front<2;front++){
   const span=front?w:d,count=front?m:p,offset=(row+front)%2*.5;
   for(let col=0;col<count+offset;col++){
    const a=Math.max(0,col-offset),e=Math.min(count,col+1-offset);
    const width=(e-a)*span/count-(quoin?.004:.005);
    const center=((a+e)*.5/count-.5)*span,yy=y+h*(row+.5)/n;
    const color=quoin?(rng()<.27?M.roofLight:M.roof):(rng()<.33?M.stoneLight:M.stone);
    box(color,width,h/n-.004,quoin?.016:.034,x+(front?center:w*.5*side),yy,z+(front?.5*d*side:center),
        b?(rng()-.5)*.073:0,front?0:Math.PI/2,quoin?.003:.009);
   }
  }
 }
 function stoneWalls(w,h,d,broken=false){
  box(M.wall,w-.022,h,d-.022,0,h/2+.045,0,0,0,.02);
  courses(w,h,d,0,.045,0,6,5,4,broken);
 }
 function rail(x,y,z,w,posts=7,ry=0,gold=false){
  const p=(xx,yy,zz)=>[x+Math.cos(ry)*xx+Math.sin(ry)*zz,y+yy,z-Math.sin(ry)*xx+Math.cos(ry)*zz];
  box(M.trim,w+.04,.025,.034,...p(0,.14,0),0,ry,.005);
  box(gold?M.gold:M.trim,w,.014,.019,...p(0,.025,0),0,ry,.003);
  for(let i=0;i<posts;i++){
   const xx=-w/2+i*w/(posts-1);box(M.trim,.023,.138,.027,...p(xx,.074,0),0,ry,.004);
   if(gold)ball(M.gold,...p(xx,.157,0),.017,.014,.017);
  }
 }
 function lantern(x,y,z){
  box(M.gold,.042,.01,.039,x,y+.033,z,0,0,.004);box(M.glint,.028,.046,.026,x,y,z,0,0,.006);
  for(const a of [-1,1])for(const b of [-1,1])beam(M.gold,[x+a*.014,y-.026,z+b*.012],[x+a*.015,y+.029,z+b*.013],.0025,5);
  box(M.gold,.039,.012,.035,x,y-.03,z,0,0,.004);
  cylinder(M.gold,.004,.026,.020,x,y+.046,z,8);ball(M.gold,x,y+.058,z,.005);
 }

 if(stars===.5){
  // Woven round hut; a softly irregular cone is distinct from every later roof.
  const wall=new T.CylinderGeometry(.285,.31,.39,36,1);wall.scale(1,1,.88);add(wall,M.straw,0,.235,0);
  for(let j=0;j<7;j++){
   const ring=new T.TorusGeometry(.30-j*.003,.005,4,40);ring.rotateX(Math.PI/2);ring.scale(1,1,.88);add(ring,M.wood,0,.07+j*.054,0);
  }
  for(let j=0;j<26;j++){
   const a=j*Math.PI*2/26;beam(M.strawLight,[Math.cos(a)*.3,.05,Math.sin(a)*.265],[Math.cos(a)*.284,.42,Math.sin(a)*.25],.0055,5);
  }
  // Five overlapping palm-leaf skirts. Serrated and notched overhangs.
  for(let row=0;row<5;row++){
   const r=.033+.093*row;
   const skirt=new T.CylinderGeometry(r-.006,r+.107,.104,56,3);
   const p=skirt.attributes.position;
   for(let i=0;i<p.count;i++){
    const u=skirt.attributes.uv.getX(i),t=1-skirt.attributes.uv.getY(i);
    const a=2*Math.PI*u,f=1+.028*Math.cos(a*19+row)+.017*Math.sin(a*5+row);
    p.setXYZ(i,p.getX(i)*f,p.getY(i)+.013*Math.sin(a*13+row)*t*t,.82*p.getZ(i)*f);
   }
   skirt.computeVertexNormals();add(skirt,row%3?M.straw:M.strawLight,0,.778-.077*row,-.012);
   for(let j=0;j<32;j++){
    const a=(j+row*.31)*Math.PI*2/32;
    beam(j%4?M.strawLight:M.wood,[Math.cos(a)*r,.832-.077*row,Math.sin(a)*r*.82-.012],
      [Math.cos(a+.02)*(r+.115),.728-.077*row+.008*Math.sin(13*a+row),Math.sin(a+.02)*(r+.115)*.82-.012],.0035,5);
   }
  }
  door(0,.268,.17,.30,true,M.dark);steps(0,.30,.24);
  cylinder(M.wood,.016,.021,.064,0,.847,-.012,8);pot(-.37,.17,.0);
 }else if(stars===1){
  box(M.wall,.63,.43,.51,0,.265,0,0,0,.024);
  for(let side of [-1,1])for(let i=0;i<6;i++)box(M.straw,.015,.39,.035,side*(.105+i*.042),.263,.268,0,0,.003);
  for(const x of [-.305,.305])for(const z of [-.245,.245])cylinder(M.wood,.017,.018,.45,x,.276,z,8);
  gable(.64,.52,.48,.286,0,0,M.straw);pitchedRoof(.85,.73,.47,.30,0,-.015,true);
  box(M.wood,.69,.032,.18,0,.051,.324,0,0,.007);door(-.075,.27,.18,.33);
  window(.19,.302,.274,.13,.15);window(-.325,.3,-.01,.15,.16,-Math.PI/2);
  steps(-.075,.403,.28);pot(-.40,.23,0,true);planter(.26,.361,.13,.06,true);
  for(const x of [-.29,.29])cylinder(M.wood,.014,.019,.24,x,.19,.38,8);
 }else if(stars===1.5){
  planks(.66,.45,.53,0,.066,0,true);
  const attic=new T.Shape();attic.moveTo(-.33,.50);attic.lineTo(.33,.50);attic.lineTo(.33,.639);attic.lineTo(-.33,.514);attic.closePath();
  const atticGeo=new T.ExtrudeGeometry(attic,{depth:.53,bevelEnabled:false,steps:1});atticGeo.translate(0,0,-.265);add(atticGeo,M.wood);
  // Low asymmetrical roof and a small visible repair, never a jagged ruin.
  box(M.shadow,.80,.036,.70,-.01,.592,-.015,.19,0,.010);
  for(let j=0;j<13;j++)box(j%3?M.wood:M.lightwood,.062,.023,.70,-.395+(j+.5)*.80/13,.621+(-.395+(j+.5)*.80/13)*.192,-.015,.19,0,.004);
  for(const z of [-.24,.24])beam(M.dark,[-.31,.05,z],[-.31,.56,z],.024,7);
  beam(M.dark,[.32,.04,-.25],[.32,.65,-.25],.024,7);beam(M.dark,[.32,.05,.24],[.32,.64,.24],.024,7);
  box(M.lightwood,.26,.046,.027,.145,.192,.302,.36,0,.005);
  box(M.wood,.28,.037,.029,.15,.272,.306,-.29,0,.005);
  for(const x of [.06,.23])ball(M.dark,x,.229,.326,.007,.007,.004);
  door(-.13,.286,.17,.31);window(.172,.388,.284,.13,.13);
  // Old shutter and boarded side window remain readable when rotated.
  window(-.354,.313,-.02,.17,.15,-Math.PI/2);
  box(M.lightwood,.025,.047,.25,-.374,.31,-.02,0,0,.004);
  box(M.roof,.23,.012,.25,.16,.682,-.18,.19,0,.004);
  steps(-.13,.31,.27);pot(-.41,.18);box(M.lightwood,.16,.021,.10,.27,.018,.38,.06,0,.003);
 }else if(stars===2){
  planks(.71,.47,.57);gable(.71,.58,.525,.263,0,0,M.lightwood);pitchedRoof(.88,.76,.52,.27);
  for(const x of [-.34,.34])for(const z of [-.275,.275])box(M.trim,.036,.475,.036,x,.298,z,0,0,.005);
  door(-.10,.312,.18,.355);window(.198,.325,.310,.15,.18);window(-.375,.32,-.025,.2,.18,-Math.PI/2);
  for(const x of [.073,.323]){box(M.tide,.07,.208,.024,x,.325,.338,0,0,.004);for(let j=0;j<5;j++)box(M.sea,.055,.011,.007,x,.254+j*.033,.355,0,0,.001);}
  box(M.wood,.38,.036,.17,-.10,.043,.386,0,0,.005);steps(-.10,.437,.29);planter(.202,.356,.19,.17,true);pot(-.44,.20,0,true);
  box(M.trim,.09,.09,.026,0,.655,.308,Math.PI/4,0,.006);box(M.glass,.059,.059,.017,0,.655,.329,Math.PI/4,0,.003);
 }else if(stars===2.5){
  stoneWalls(.72,.46,.56,true);gable(.72,.57,.505,.252,0,0,M.wall);pitchedRoof(.88,.74,.50,.255);
  // Lime patches soften the aged facade; the stone structure stays complete.
  box(M.wall,.19,.135,.014,-.228,.325,.307,-.06,0,.017);box(M.wall,.135,.087,.017,.241,.137,.31,.05,0,.014);
  box(M.lightwood,.22,.023,.19,-.20,.734,.16,-.525,0,.006);box(M.wood,.20,.014,.021,-.20,.751,.16,-.525,0,.003);
  door(-.09,.313,.19,.34,true);window(.21,.329,.319,.135,.163,0,true);window(-.383,.323,-.015,.16,.17,-Math.PI/2,true);
  box(M.stone,.105,.19,.116,.222,.717,-.14,.025,0,.014);box(M.stoneLight,.135,.035,.141,.224,.824,-.14,0,0,.009);
  steps(-.09,.35,.31);pot(-.45,.17,0,true);
  for(let i=0;i<3;i++)ball(M.foliage,-.28-i*.035,.038,.32+i*.018,.035,.021,.030);
 }else if(stars===3){
  stoneWalls(.75,.49,.59,false);gable(.76,.59,.535,.272,0,0,M.stoneLight);pitchedRoof(.94,.80,.53,.28);
  for(const x of [-.38,.38])for(let j=0;j<5;j++)box(M.trim,.052,.074,.052,x,.10+j*.092,.294,0,0,.008);
  door(-.11,.326,.19,.372,true);window(.223,.357,.333,.15,.19,0,true);window(-.40,.34,-.025,.19,.2,-Math.PI/2,true);
  box(M.stone,.125,.265,.139,-.237,.747,-.16,0,0,.014);box(M.trim,.166,.033,.174,-.237,.888,-.16,0,0,.008);box(M.dark,.097,.005,.105,-.237,.906,-.16,0,0,.003);
  box(M.trim,.73,.031,.125,0,.05,.359,0,0,.012);steps(-.11,.42,.32);planter(.235,.399,.20,.0,true);pot(-.46,.17,0,true);lantern(-.271,.395,.37);
  ball(M.glass,0,.668,.319,.045,.047,.008);ball(M.trim,0,.671,.308,.055,.057,.006);
 }else if(stars===3.5){
  // Offset brick volume with a flat porch makes the modern transition explicit.
  box(M.wall,.73,.51,.58,-.015,.301,-.028,0,0,.019);
  courses(.741,.472,.59,-.015,.064,-.028,8,6,5,false,true);
  box(M.trim,.89,.085,.72,-.015,.574,-.03,0,0,.014);box(M.shadow,.78,.013,.61,-.015,.624,-.03,0,0,.005);
  box(M.trim,.37,.048,.35,-.245,.437,.30,0,0,.010);for(const x of [-.405,-.086])box(M.trim,.028,.38,.028,x,.233,.43,0,0,.005);
  door(-.22,.290,.17,.33,false,M.glass);window(.169,.315,.298,.24,.245);window(-.402,.324,-.053,.23,.236,-Math.PI/2);
  box(M.stoneLight,.47,.040,.20,-.23,.037,.36,0,0,.010);steps(-.23,.421,.29);planter(.194,.405,.23,0,true);pot(-.485,.27,0);
  box(M.wall,.124,.108,.136,.213,.678,-.189,0,0,.011);box(M.trim,.148,.025,.159,.213,.737,-.189,0,0,.006);
 }else if(stars===4){
  box(M.trim,.60,.57,.55,-.115,.328,-.078,0,0,.025);
  box(M.wall,.37,.385,.43,.288,.237,.001,0,0,.023);
  box(M.trim,.69,.060,.64,-.115,.638,-.078,0,0,.014);box(M.shadow,.60,.013,.55,-.115,.674,-.078,0,0,.005);
  box(M.trim,.45,.055,.50,.288,.455,.001,0,0,.012);
  for(let j=0;j<7;j++)box(M.lightwood,.021,.427,.017,-.370+j*.042,.310,.210,0,0,.003);
  window(-.061,.349,.208,.254,.36);window(.285,.249,.233,.242,.255);window(-.435,.352,-.115,.30,.35,-Math.PI/2);
  box(M.wood,.78,.05,.28,-.06,.057,.332,0,0,.010);
  for(let j=0;j<11;j++)box(M.lightwood,.057,.011,.264,-.415+(j+.5)*.71/11,.09,.332,0,0,.002);
  for(const x of [-.42,.02])box(M.wood,.024,.40,.025,x,.287,.432,0,0,.004);
  for(let j=0;j<6;j++)box(M.wood,.50,.019,.025,-.20,.49,.195+j*.05,0,0,.003);
  steps(-.05,.441,.28);planter(-.46,.245,.16,0,true);pot(.456,-.17,0);
  box(M.glass,.36,.012,.215,.284,.491,-.003,0,0,.003);
 }else{
  const grand=stars===5;
  // Restrained two-storey envelope. Five stars invests in the arcade,
  // terracotta roof, gardens and gold details instead of a much larger house.
  const trim=grand?M.trim:M.wall;
  box(trim,.77,.44,.57,-.035,.267,-.045,0,0,.022);
  box(M.trim,.58,.31,.45,-.13,.641,-.09,0,0,.020);
  box(M.stoneLight,1.08,.045,.88,-.048,.024,-.006,0,0,.020);
  for(let i=0;i<6;i++)box(M.wall,.009,.003,.78,-.50+i*.174,.049,-.004,0,0,.001);
  if(grand){
   gable(.62,.49,.796,.16,-.13,-.09,M.wall);pitchedRoof(.74,.64,.786,.17,-.13,-.095);
   box(M.trim,.32,.055,.47,.309,.498,-.04,0,0,.008);box(M.roof,.32,.027,.41,.31,.529,-.04,0,0,.008);
   for(let j=0;j<6;j++)beam(M.roofLight,[.165+j*.056,.55,-.241],[.165+j*.056,.55,.165],.011,6);
   // An arcade in front of the house: real open arches, no painted-on holes.
   for(const x of [-.36,-.045,.27]){
    cylinder(M.trim,.027,.030,.342,x,.25,.386,10);box(M.trim,.071,.028,.069,x,.089,.386,0,0,.006);box(M.trim,.065,.023,.067,x,.427,.386,0,0,.006);
   }
   for(const x of [-.2025,.1125]){
    const arc=new T.TorusGeometry(.1575,.024,6,18,Math.PI);add(arc,M.trim,x,.407,.386);
   }
   box(M.trim,.80,.035,.22,-.045,.575,.308,0,0,.008);
   rail(-.054,.584,.405,.73,8,0,true);rail(-.412,.584,.315,.18,3,Math.PI/2,true);
   window(-.254,.676,.161,.16,.21,0,true);window(.00,.676,.161,.16,.21,0,true);
   door(-.20,.263,.18,.345,true);window(.157,.286,.272,.19,.23,0,true);
   window(-.44,.29,-.058,.21,.24,-Math.PI/2,true);window(-.437,.668,-.11,.21,.18,-Math.PI/2,true);
   planter(-.511,-.202,.14,.05,true);planter(-.508,.128,.14,.05,true);planter(.399,-.283,.21,.05,true);
   for(const x of [-.49,.46]){cylinder(M.trim,.025,.03,.142,x,.12,.413,10);lantern(x,.245,.413);}
   for(const z of [-.325,-.105,.13])pot(-.55,z,.048,true);
   rail(-.56,.045,-.104,.47,6,Math.PI/2,false);rail(.045,.045,-.417,.94,9,0,false);
   box(M.trim,.13,.16,.115,-.274,.885,-.24,0,0,.009);box(M.roofLight,.154,.035,.14,-.274,.975,-.24,0,0,.006);
  }else{
   gable(.58,.45,.794,.15,-.13,-.09,M.wall);pitchedRoof(.74,.62,.789,.16,-.13,-.09);
   box(M.trim,.35,.045,.48,.283,.505,-.045,0,0,.008);
   box(M.wood,.72,.032,.21,-.05,.495,.289,0,0,.007);
   for(const x of [-.366,.257])box(M.trim,.036,.39,.036,x,.28,.375,0,0,.006);
   rail(-.054,.514,.37,.66,6);rail(-.379,.514,.292,.16,3,Math.PI/2);
   window(-.25,.658,.158,.14,.20);window(.008,.658,.158,.14,.20);
   door(-.18,.262,.17,.34);window(.173,.294,.270,.20,.235);window(-.441,.30,-.065,.20,.24,-Math.PI/2);
   pot(-.512,-.21,.048);planter(-.501,.166,.14,.045,true);
   box(M.trim,.055,.135,.055,.455,.114,-.339,0,0,.008);
  }
  steps(-.16,.395,.31);
 }

 // The island can be turned all the way around: side and rear elevations
 // have their own framed openings, rather than a detailed facade on a box.
 if(stars===.5){window(.292,.269,-.038,.10,.13,Math.PI/2,true);}
 else if(stars===1){window(.331,.289,-.012,.15,.17,Math.PI/2);window(.02,.303,-.278,.19,.16,Math.PI);}
 else if(stars===1.5){window(.356,.315,-.015,.15,.16,Math.PI/2);window(.06,.304,-.286,.15,.14,Math.PI);}
 else if(stars===2){window(.383,.326,-.03,.20,.185,Math.PI/2);window(.02,.326,-.315,.22,.18,Math.PI);}
 else if(stars===2.5){window(.387,.321,-.025,.17,.17,Math.PI/2,true);window(.03,.32,-.312,.18,.175,Math.PI,true);}
 else if(stars===3){window(.403,.343,-.024,.20,.20,Math.PI/2,true);window(.025,.341,-.328,.22,.20,Math.PI,true);}
 else if(stars===3.5){window(.383,.32,-.04,.245,.232,Math.PI/2);window(.005,.33,-.343,.29,.23,Math.PI);}
 else if(stars===4){window(.485,.264,-.02,.23,.24,Math.PI/2);window(-.10,.365,-.364,.30,.32,Math.PI);}
 else if(stars>=4.5){
  const a=stars===5;window(.367,.288,-.07,.22,.23,Math.PI/2,a);window(.18,.666,-.092,.19,.18,Math.PI/2,a);
  window(-.04,.29,-.347,.24,.23,Math.PI,a);window(-.127,.663,-.333,.25,.19,Math.PI,a);
 }

 // Distinct roofline, entry and courtyard at every completed half step.
 if(stars===.5){
  for(const dir of [-1,1]){
   beam(M.wood,[dir*.162,.04,.323],[dir*.162,.478,.323],.013,7);
   for(let j=0;j<3;j++)cylinder(M.strawLight,.017,.017,.008,dir*.162,.394+j*.015,.323,8);
  }
  for(let j=0;j<3;j++)beam(M.strawLight,[-.185,.438+.018*j,.332],[.185,.438+.018*j,.332],.013,8);
  lantern(-.163,.3,.351);
 }else if(stars===1){
  // A reed loggia, short rope lashings and a shaded front porch.
  for(const x of [-.29,.29]){
   cylinder(M.wood,.015,.017,.293,x,.414,.38,9);
   for(let k=0;k<3;k++)cylinder(M.strawLight,.019,.019,.007,x,.489+k*.012,.38,8);
  }
  for(let j=0;j<20;j++)beam(j%3?M.strawLight:M.straw,[-.318+j*.033,.561,.26],[-.318+j*.033,.49,.437],.017,7);
  lantern(-.288,.402,.402);vine(.29,.395,.19,.289,-.09);
 }else if(stars===1.5){
  for(let i=0;i<4;i++){
   const x=-.3+i*.2;beam(M.dark,[x,.59+x*.192,.24],[x,.59+x*.192,.362],.012,7);
  }
  const place=[-.262,.328,.322];lantern(...place);
  for(let j=0;j<4;j++)beam(M.wood,[-.39,.136+j*.037,-.194],[-.39,.166+j*.037,-.078],.014,6);
  vine(-.319,.312,.074,.389,.115);
 }else if(stars===2){
  vine(-.34,.337,.067,.421,.149);lantern(-.226,.36,.365);
  canopy(.198,.478,.326,.284,.103);
 }else if(stars===2.5||stars===3){
  vine(.355,.341,.066,.43,-.25);
  if(stars===3)vine(-.343,.349,.073,.424,.21);
  const px=stars===3?-.237:.224,py=stars===3?.928:.864,pz=stars===3?-.16:-.14;
  cylinder(M.roofLight,.044,.052,.055,px,py,pz,12);
  cylinder(M.dark,.035,.034,.005,px,py+.028,pz,12);
  for(const side of [-1,1])beam(M.roof,[px+side*.036,py+.011,pz],[px+side*.034,py+.064,pz],.006,5);
  cylinder(M.roof,.011,.063,.034,px,py+.081,pz,12);
 }else if(stars===3.5){
  canopy(.163,.505,.29,.362,.124);
  for(let j=0;j<11;j++)box(j%4?M.lightwood:M.wood,.063,.014,.592,-.352+j*.067,.636,-.029,0,0,.003);
  rail(-.036,.642,.236,.675);rail(.338,.642,-.052,.554,6,Math.PI/2);
  planter(-.23,-.192,.262,.643,true);
  vine(-.409,.451,.07,.354,.21);lantern(-.09,.32,.467);
 }else if(stars===4){
  canopy(.284,.418,.224,.317,.155);
  // Recessed lightwell under an open slatted roof, with a fern bed.
  for(let j=0;j<6;j++)box(M.wood,.025,.024,.54,-.401+j*.113,.695,-.077,0,0,.003);
  for(const z of [-.323,.155])box(M.trim,.607,.093,.044,-.116,.721,z,0,0,.011);
  box(M.trim,.044,.085,.49,-.397,.719,-.078,0,0,.007);
  for(const x of [-.247,.005])planter(x,-.205,.25,.693,true);
  vine(-.421,.44,.07,.431,.294);
  for(let i=0;i<4;i++)lantern(-.359+i*.105,.439,.436);
 }else{
  vine(-.358,.417,.083,stars===5?.486:.395,.26);
  vine(.261,.40,.076,stars===5?.483:.393,-.234);
  const v=stars===5;
  canopy(-.133,.81,.138,.54,v?.147:.126);
  if(v){
   // A shaded west terrace and wrapped balustrade over the side annex.
   for(let i=0;i<6;i++)box(M.trim,.05,.013,.302,.174+.053*i,.571,-.04,0,0,.004);
   rail(.452,.569,-.026,.366,5,Math.PI/2,true);
   planter(.37,-.119,.165,.58,true);
   vine(.336,.183,.057,.508,-.072);
  }else{
   for(let i=0;i<7;i++)box(M.wood,.041,.015,.385,.163+.046*i,.538,-.035,0,0,.003);
   planter(.333,-.126,.135,.546,true);lantern(.248,.353,.413);
  }
 }
 // Footings bridge the wall-to-sand clearance on the enlarged plot.
 // They share the existing batches and are released with the selected house.
 if(stars===.5){
  const base=new T.CylinderGeometry(.301,.315,.061,36);
  base.scale(1,1,.88);add(base,M.dark,0,.022,0);
 }else if(stars<=4){
  const support=(w,d,x,z,top)=>box(M.stone,w,top+.009,d,x,(top-.009)*.5,z,0,0,.006);
  if(stars===4){
   support(.594,.547,-.115,-.078,.053);
   support(.369,.425,.288,.001,.055);
  }else{
   const [w,d,top]=[[.621,.505,.060],[.647,.522,.075],[.701,.565,.066],
    [.722,.561,.055],[.752,.591,.055],[.722,.573,.056]][stars*2-2];
   support(w,d,stars===3.5?-.015:0,stars===3.5?-.028:0,top);
  }
 }
 const group=new T.Group();group.name='building-'+stars;group.userData.role='building-level';group.userData.stars=stars;
 let triangles=0;
 for(const [key,list] of parts){
  const merged=mergeGeometries(list,false);list.forEach(g=>g.dispose());
  merged.computeBoundingBox();merged.computeBoundingSphere();triangles+=merged.getAttribute('position').count/3;
  const mesh=new T.Mesh(merged,materials.get(key));mesh.castShadow=true;mesh.receiveShadow=true;mesh.name=key;group.add(mesh);
 }
 // Unused palette entries are released now; only active objects stay allocated.
 for(const [key,mat] of materials)if(!parts.has(key)){mat.dispose();materials.delete(key);}
 const usedTextures=new Set();for(const mat of materials.values())for(const key of ['map','bumpMap'])if(mat[key])usedTextures.add(mat[key]);
 for(const tex of textures.values())if(tex&&!usedTextures.has(tex))tex.dispose();
 const bounds=new T.Box3().setFromObject(group),size=bounds.getSize(new T.Vector3());
 return {group,triangles,calls:group.children.length,pieceCount,materials:[...materials.values()],textures:[...usedTextures],bounds:{min:bounds.min.toArray(),max:bounds.max.toArray(),size:size.toArray()}};
}

export function createBuildingSeries(parent,{position=[0,0,0],rotation=0,scale=1,initialLevel=0,onChange}={}){
 const root=new T.Group();root.name='building-series';root.userData.role='building-series';root.userData.stars=0;root.position.fromArray(position);root.rotation.y=rotation;root.scale.setScalar(scale);parent.add(root);
 let current=null,level=0,disposed=false,switches=0,geometriesCreated=0,geometriesDisposed=0;
 function release(){
  if(!current)return;
  root.remove(current.group);current.group.children.forEach(mesh=>{mesh.geometry.dispose();geometriesDisposed++;});
  current.materials.forEach(m=>m.dispose());current.textures.forEach(t=>t.dispose());current=null;
 }
 function getState(){
  const meta=BUILDING_LEVELS.find(v=>v.stars===level);
  return {stars:level,title:meta.title,description:meta.description,switches,disposed,triangles:current?.triangles||0,calls:current?.calls||0,pieces:current?.pieceCount||0,bounds:current?.bounds||null,
   resources:{geometries:current?.calls||0,materials:current?.materials.length||0,textures:current?.textures.length||0,geometriesCreated,geometriesDisposed}};
 }
 function setLevel(value){
  if(disposed)throw new Error('Building series is disposed');
  const next=Math.round(Number(value)*2)/2;
  if(!Number.isFinite(next)||next<0||next>5)throw new RangeError('Building stars must be from 0 to 5');
  if(next===level&&(current||next===0))return getState();
  const replacement=next===0?null:builder(next); // Complete before releasing the visible model.
  release();level=next;current=replacement;switches++;
  if(current){root.add(current.group);geometriesCreated+=current.calls;}
  root.userData.stars=level;const state=getState();onChange?.(state);return state;
 }
 function dispose(){if(disposed)return;release();parent.remove(root);disposed=true;}
 setLevel(initialLevel);
 return {root,setLevel,getState,dispose};
}
