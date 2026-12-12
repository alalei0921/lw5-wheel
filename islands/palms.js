import * as T from './vendor/three.module.min.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
import {bedHeight} from './terrain.js';

const v=(x,y,z)=>new T.Vector3(x,y,z);
function seededRandom(seed){return ()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};}
// [base x, base z, height, crown bend, yaw]. Sideways crowns leave a dry
// downslope route beside the trunk instead of sending fruit through its base.
export const PALM_PLACEMENTS=Object.freeze([
 Object.freeze([-1.02,-.49,1.60,.32,-Math.PI/2]),
 Object.freeze([.70,-.88,1.84,.42,-Math.PI/2]),
 Object.freeze([1.14,-.10,1.26,Math.hypot(.20,.30),Math.atan2(.30,-.20)]),
]);

function trunkGeometry(height,bend){
 const positions=[],uv=[],indices=[],rings=84,sides=16;
 for(let j=0;j<=rings;j++){
  const t=j/rings;
  for(let k=0;k<=sides;k++){
   const angle=k/sides*Math.PI*2;
   // Old leaf scars wrap unevenly around a tapered, gently bent stem.
   const phase=t*height*57+Math.sin(angle*3)*.22;
   const scars=1+.061*Math.cos(phase)+.035*Math.sin(2*phase);
   const flare=1+.42*Math.pow(Math.max(0,1-9*t),1.3)*Math.pow(.5+.5*Math.cos(angle*8+2*t),2)
                +.21*Math.exp(-Math.pow((t-.93)*25,2));
   const foot=1+.27*Math.exp(-t*24)*(.8+.2*Math.cos(angle*7));
   const radius=(.081*(1-t)+.029*t)*flare*foot*scars*(1+.018*Math.sin(angle*5+t*8));
   positions.push(bend*t*t+Math.cos(angle)*radius,t*height,Math.sin(angle)*radius+.012*Math.sin(t*Math.PI));
   uv.push(k/sides,t);
   if(j<rings&&k<sides){const n=j*(sides+1)+k;indices.push(n,n+sides+1,n+1,n+1,n+sides+1,n+sides+2)}
  }
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geometry.setIndex(indices);geometry.computeVertexNormals();return geometry;
}

// One narrow atlas for all pinnae. Thin fibres track the leaflet UVs; mip
// filtering naturally removes the veins before they resolve to a single pixel.
function leafletTexture(){
 const cv=document.createElement('canvas');cv.width=128;cv.height=256;
 const ctx=cv.getContext('2d'),rng=seededRandom(530);
 const colour=ctx.createLinearGradient(0,0,128,0);
 for(const [x,c] of [[0,'#becaa2'],[.12,'#f8f5df'],[.448,'#fafbe8'],[.474,'#a9c1a1'],[.496,'#fffebf'],[.516,'#fffbb4'],[.548,'#bed5b3'],[.85,'#eef8ea'],[1,'#bcc8a0']])colour.addColorStop(x,c);
 ctx.fillStyle=colour;ctx.fillRect(0,0,128,256);
 for(let i=0;i<160;i++){
  const x=rng()*128,y=rng()*235;
  ctx.strokeStyle=rng()>.5?'rgba(55,83,36,.15)':'rgba(255,254,179,.23)';
  ctx.lineWidth=.35+rng()*1.25;
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+.9*(rng()-.5),y+12+rng()*105);ctx.stroke();
 }
 const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex;
}

export function makePalms(scene){
 const textureCanvas=document.createElement('canvas');textureCanvas.width=256;textureCanvas.height=1024;
 const ctx=textureCanvas.getContext('2d'),barkRandom=seededRandom(34);
 const stem=ctx.createLinearGradient(0,0,0,1024);
 for(const [k,c] of [[0,'#846641'],[.12,'#b39268'],[.4,'#cfad84'],[.8,'#c19d75'],[1,'#946d4a']])stem.addColorStop(k,c);
 ctx.fillStyle=stem;ctx.fillRect(0,0,256,1024);
 // Fine fibres and soft irregular scars remain a single shared texture.
 for(let i=0;i<6500;i++){
  ctx.fillStyle=barkRandom()>.48?'#e3c9a124':'#66574222';
  ctx.fillRect(barkRandom()*256,barkRandom()*1024,.35+barkRandom()*.65,2+barkRandom()*9);
 }
 for(let y=5;y<1024;y+=20+barkRandom()*8){
  const phase=barkRandom()*Math.PI*2;
  for(let x=0;x<256;x++){
   const sy=y+Math.sin(x*.028+phase)*1.6+Math.sin(x*.08+phase)*.6;
   ctx.fillStyle=`rgba(78,55,36,${.29+barkRandom()*.155})`;ctx.fillRect(x,sy,1,2.1);
   ctx.fillStyle='rgba(255,237,189,.36)';ctx.fillRect(x,sy+2.6,1,1.4);
  }
 }
 const bark=new T.CanvasTexture(textureCanvas);bark.colorSpace=T.SRGBColorSpace;bark.wrapS=T.RepeatWrapping;bark.anisotropy=4;
 const trunkMat=new T.MeshStandardMaterial({map:bark,bumpMap:bark,bumpScale:.006,roughness:.96,color:'#eee6d4'});
 const leafMat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,map:leafletTexture(),roughness:.53,metalness:0});
 // Warm transmitted light through narrow backlit leaflets. Use the same
 // vertex colours and mip-filtered map, with no second transparency pass.
 leafMat.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
   #include <emissivemap_fragment>
   totalEmissiveRadiance+=diffuseColor.rgb*vec3(.19,.22,.10);
  `);
 };
 const ribMat=new T.MeshStandardMaterial({color:'#657942',roughness:.88});
 const huskCanvas=document.createElement('canvas');huskCanvas.width=128;huskCanvas.height=128;
 const husk=huskCanvas.getContext('2d'),huskRandom=seededRandom(2307);
 husk.fillStyle='#e8dcc4';husk.fillRect(0,0,128,128);
 for(let i=0;i<210;i++){
  const x=huskRandom()*128,y=huskRandom()*128;
  husk.strokeStyle=huskRandom()>.5?'#69573735':'#fff0c22b';husk.lineWidth=.35+huskRandom()*.8;
  husk.beginPath();husk.moveTo(x,y);husk.bezierCurveTo(x+2,y+8,x-2,y+19,x+1,y+27);husk.stroke();
 }
 // Three small husk pores give the rolling shell a readable orientation.
 husk.fillStyle='#5e4b36';for(const [x,y] of [[39,51],[47,50],[44,58]]){husk.beginPath();husk.ellipse(x,y,2,2.5,-.2,0,Math.PI*2);husk.fill();}
 const huskTexture=new T.CanvasTexture(huskCanvas);huskTexture.colorSpace=T.SRGBColorSpace;huskTexture.wrapS=T.RepeatWrapping;
 const coconutMats=['#8a7752','#7d7752'].map(color=>new T.MeshStandardMaterial({color,map:huskTexture,bumpMap:huskTexture,bumpScale:.001,roughness:.9}));
 const coconutGeometry=new T.SphereGeometry(1,16,12),frondGroups=[];

 function palm(x,z,height,bend,seedIndex,yaw=0){
  const random=seededRandom(1941+seedIndex*891),tree=new T.Group();
  tree.position.set(x,bedHeight(x,z)-.018,z);tree.rotation.y=yaw;scene.add(tree);
  const trunk=new T.Mesh(trunkGeometry(height,bend),trunkMat);trunk.castShadow=true;trunk.receiveShadow=true;tree.add(trunk);
  const crown=new T.Group();crown.position.set(bend,height,0);tree.add(crown);frondGroups.push(crown);
  const positions=[],colors=[],indices=[],texcoords=[],stemParts=[];
  const collarParts=[];
  for(let j=0;j<8;j++){
   const a=2*Math.PI*j/8,b=a+.14,r=.043;
   const ridge=new T.CatmullRomCurve3([
    v(Math.cos(a)*.019,-.165,Math.sin(a)*.019),
    v(Math.cos(a)*.035,-.077,Math.sin(a)*.035),
    v(Math.cos(b)*r,.023,Math.sin(b)*r),
    v(Math.cos(b)*.092,.048,Math.sin(b)*.092)
   ]);
   collarParts.push(new T.TubeGeometry(ridge,7,.0095,5,false));
  }
  const collar=new T.Mesh(mergeGeometries(collarParts),trunkMat);
  collarParts.forEach(g=>g.dispose());collar.name='palm-woven-collar';
  collar.userData.nearDetail=true;collar.visible=false;collar.receiveShadow=true;crown.add(collar);

  function leaflet(root,tip,width,color,twist){
   const along=tip.clone().sub(root);
   const side=v(-along.z,0,along.x).normalize().applyAxisAngle(along.clone().normalize(),twist).multiplyScalar(width);
   const p1=root.clone().lerp(tip,.34),p2=root.clone().lerp(tip,.76);
   p1.y+=.048;p2.y+=.043;
   // Unequal sweep and a light longitudinal curl prevent a rigid comb edge.
   p1.addScaledVector(side,twist*.85);p2.addScaledVector(side,twist*1.4);
   const curve=new T.CubicBezierCurve3(root,p1,p2,tip),start=positions.length/3;
   const segments=6;
   for(let j=0;j<=segments;j++){
    const t=j/segments,center=curve.getPoint(t),spread=Math.pow(Math.sin(t*Math.PI),.59)*(1.14-.43*t);
    center.y+=twist*.037*Math.sin(Math.PI*t*1.5);
    const left=center.clone().addScaledVector(side,spread),right=center.clone().addScaledVector(side,-spread);
    left.y+=twist*t*spread*.027;right.y-=twist*t*spread*.027;
    const ridge=center.clone().add(v(0,.005*spread,0));
    texcoords.push(0,t,.5,t,1,t);
    positions.push(...left.toArray(),...ridge.toArray(),...right.toArray());
    for(let k=0;k<3;k++){
     const c=color.clone().multiplyScalar((.75+t*.42)*(k===1?1.12:k===0?.92:1.04));
     c.lerp(new T.Color('#bed25d'),Math.pow(t,4)*.125);colors.push(c.r,c.g,c.b);
    }
    if(j<segments){const n=start+j*3;indices.push(n,n+3,n+1,n+1,n+3,n+4,n+1,n+4,n+2,n+2,n+4,n+5)}
   }
  }

  for(let k=0;k<11;k++){
   // A lower tier of open fans and shorter, more vertical spears above.
   const young=k>=8,old=k%2===0&&!young;
   const angle=(young?(k-8)*2.094+.28:k*.7854)+seedIndex*.43+(random()-.5)*.21;
   const length=young?.46+random()*.19:old?.73+random()*.157:.85+random()*.22;
   const direction=v(Math.cos(angle),0,Math.sin(angle)),across=v(-Math.sin(angle),0,Math.cos(angle));
   const lift=young?.37+random()*.15:(old?.19:.305)+random()*.094;
   const drop=young?.05+random()*.15:(old?.429:.203)+random()*.119,sweep=(random()-.5)*.32;
   const point=t=>direction.clone().multiplyScalar(t*length)
    .addScaledVector(across,Math.sin(t*Math.PI*.8)*sweep)
    .add(v(0,lift*Math.sin(t*Math.PI*.87)-drop*t*t,0));
   const curve=new T.CatmullRomCurve3(Array.from({length:15},(_,i)=>point(i/14)));
   stemParts.push(new T.TubeGeometry(curve,20,young?.0045:.0058,4,false));
   // Broad, softly folded leaflets read as a cohesive frond on a phone.
   const pairs=young?10:16;
   const hue=(young?.215:old?.323:.279)+random()*.033,saturation=.614+random()*.096,lightness=(old?.137:.165)+random()*.032+(young?.067:0);
   for(let j=0;j<pairs;j++){
    for(const sign of [-1,1]){
     // Alternating insertion, length and roll break the previous symmetric comb.
     const t=.085+(j+(sign===1?.4:0)+(random()-.5)*.2)/(pairs+.8)*.86;
     const root=point(t),lengthScale=young?.72:1;
     const leafletLength=(.105+Math.pow(Math.sin(t*Math.PI),.8)*.16)*(1-t*.36)*(.84+random()*.28)*lengthScale;
     const tip=root.clone().addScaledVector(across,leafletLength*sign)
      .addScaledVector(direction,.055+t*.10+(random()-.5)*.045);
     tip.y-=(.035+t*.11+random()*.044)*(young?.67:1);
     tip.addScaledVector(across,sign*(.22-t)*.027);
     const color=new T.Color().setHSL(hue,saturation,lightness+(random()-.5)*.008);
     leaflet(root,tip,(.0214+Math.sin(t*Math.PI)*.014)*(young?.91:1),color,(random()-.5)*.55+sign*.12);
    }
   }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(texcoords,2));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const leaves=new T.Mesh(geometry,leafMat);leaves.castShadow=true;leaves.receiveShadow=true;crown.add(leaves);
  const ribs=new T.Mesh(mergeGeometries(stemParts),ribMat);ribs.castShadow=true;ribs.receiveShadow=true;crown.add(ribs);
  stemParts.forEach(g=>g.dispose());
  for(let i=0;i<3;i++){
   const coconut=new T.Mesh(coconutGeometry,coconutMats[i%2]);coconut.scale.set(.064,.081,.066);
   coconut.name=`coconut-${seedIndex}-${i}`;
   Object.assign(coconut.userData,{role:'coconut',coconutId:coconut.name,treeIndex:seedIndex,slot:i});
   coconut.position.set(Math.cos(i*2.1)*.06,-.055,Math.sin(i*2.1)*.065);coconut.rotation.z=(i-1)*.19;coconut.castShadow=true;coconut.receiveShadow=true;crown.add(coconut);
  }
  // Buttresses meet the sampled slope; no floating ring at the trunk base.
  const roots=[];
  for(let j=0;j<8;j++){
   const a=j*Math.PI/4,dist=.118+random()*.037,dx=Math.cos(a)*dist,dz=Math.sin(a)*dist;
   const bottom=bedHeight(x+dx*Math.cos(yaw)+dz*Math.sin(yaw),z+dz*Math.cos(yaw)-dx*Math.sin(yaw))-tree.position.y;
   const curve=new T.CatmullRomCurve3([v(dx*.26,.156,dz*.26),v(dx*.56,.091,dz*.56),v(dx*.78,.038+bottom*.52,dz*.78),v(dx,bottom-.013,dz)]);
   const strip=new T.TubeGeometry(curve,6,.021,7,false);roots.push(strip);
  }
  const root=new T.Mesh(mergeGeometries(roots),trunkMat);roots.forEach(g=>g.dispose());
  root.name='palm-finger-roots';root.castShadow=true;root.receiveShadow=true;tree.add(root);
 }
 PALM_PLACEMENTS.forEach(([x,z,height,bend,yaw],i)=>palm(x,z,height,bend,i,yaw));
 islandGarden(scene);
 return frondGroups;
}

// One opaque batch for all the bank planting. No separate billboards,
// transparent sorting or asset fetches. The back garden faces the sea too.
function islandGarden(scene){
 const random=seededRandom(58032),pos=[],rgb=[],index=[],pi=Math.PI;
 const hue=c=>new T.Color(c);
 const vertex=(p,c)=>{pos.push(...p.toArray());rgb.push(c.r,c.g,c.b);return pos.length/3-1};
 function blade(origin,a,run,rise,curl,width,green,tip,split){
  const dir=v(Math.cos(a),0,Math.sin(a)),side=v(-dir.z,0,dir.x);
  const count=split?14:7,base=pos.length/3,yaw=(random()-.5)*.42;
  const tilt=(random()-.5)*.91;
  for(let j=0;j<=count;j++){
   const t=j/count,s=Math.sin(pi*t),half=width*Math.pow(Math.max(0,s),.68)*(.72+.49*t);
   const p=origin.clone().addScaledVector(dir,run*t*(.58+.42*t)).addScaledVector(side,run*yaw*s*t);
   p.y+=rise*t+curl*s;
   const col=green.clone().lerp(tip,.87*t).multiplyScalar(.58+.52*t);
   for(let k=-1;k<=1;k++){
    const notch=split&&j>=4&&j<count-1&&(j+(k<0?1:0))%3===1;
    const spread=k*(notch?.44:1);
    const q=p.clone().addScaledVector(side,half*spread);
    q.y+=half*(tilt*t*spread+.23*Math.abs(spread));
    q.addScaledVector(dir,.58*half*Math.abs(spread));
    vertex(q,col.clone().multiplyScalar(k?1:1.32));
   }
   if(j<count){
    const n=base+j*3;
    index.push(n,n+1,n+3,n+3,n+1,n+4,n+1,n+2,n+4,n+4,n+2,n+5);
   }
  }
 }
 function boulder(x,z,size){
  const geo=new T.IcosahedronGeometry(1,0),p=geo.attributes.position;
  const center=v(x,bedHeight(x,z)-size*.08,z);
  const color=hue(['#88634b','#bc8a65','#88675c','#a68165'][Math.floor(random()*4)]);
  for(let j=0;j<p.count;j++){
   const a=v(p.getX(j),p.getY(j),p.getZ(j));
   const c=color.clone().multiplyScalar(.68+.48*a.y);
   a.set(a.x*1.18+a.y*.24,a.y*.82,a.z*.90);
   index.push(vertex(a.multiplyScalar(size).add(center),c));
  }
  geo.dispose();
 }
 function cluster(x,z,r,phase){
  const origin=v(x,bedHeight(x,z)-.006,z);
  for(let i=0;i<18;i++){
   const t=i/17,angle=phase+i*2.39997;
   const broad=(i%3!==0&&t<.84);
   const a=hue(i%3?'#145744':'#4c6a27'),b=hue(['#84bd55','#49af71','#a5d949','#6cbc63'][i%4]);
   blade(origin,angle,r*(1.04-.78*t)*(.84+.25*random()),r*(.18+t*1.28),r*(.37-.24*t),r*(broad?.253:.106),a,b,broad);
  }
  // A multi-layered bird-of-paradise bloom on each clump.
  for(let k=0;k<3;k++){
   const a=k*2.094+phase,run=r*.36,rise=r*(1.08+random()*.29);
   const end=origin.clone().add(v(Math.cos(a)*run,rise,Math.sin(a)*run));
   blade(origin,a,run,rise,0,.004,hue('#2e573a'),hue('#8fae35'),false);
   const c=hue(k===0?'#ff4b46':'#f47a20');
   for(let j=0;j<4;j++)blade(end,a+j*1.573,r*.19,r*(.11+j*.067),r*.04,r*.092,c,hue(j%2?'#ffe052':'#ff886b'),false);
  }
  for(let j=0;j<4;j++)boulder(x+Math.cos(j*1.57+phase)*r*.66,z+Math.sin(j*1.57+phase)*r*.66,r*(.20+random()*.153));
 }
 for(const [j,[x,z]] of PALM_PLACEMENTS.entries()){
  const dir=j===0?1:-1;
  cluster(x+.069*dir,z-.035,.139,j*.76);
  cluster(x+.067*dir,z+.062,.079,j*1.017);
 }
 cluster(-.48,-1.026,.153,.64);
 cluster(.265,-1.007,.145,2.43);
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
 g.setIndex(index);g.computeVertexNormals();g.computeBoundingSphere();
 const plants=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.87}));
 plants.name='paradise-bank';plants.castShadow=true;plants.receiveShadow=true;scene.add(plants);
}
