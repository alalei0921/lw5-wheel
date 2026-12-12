import * as T from './vendor/three.module.min.js';
import {mergeGeometries,mergeVertices} from './vendor/BufferGeometryUtils.js';

// All residents face local +X. Static coloured detail is baked into one mesh;
// only tails or the two flippers/wings remain separate for a species-specific gait.
const AQUATIC_KINDS=['smallFish','clownfish','tang','puffer','boxfish','turtle','stingray','manta','reefShark','whaleShark'];
const WHITE='#fff6dd',INK='#182e36';
// Baked into the shared geometry below, so the arrival animation can keep owning
// root.scale. Keep the original physical sizes even with finer fins and gills.
const SMALL_SCALE=Object.freeze({smallFish:1.10,clownfish:1.10,tang:1.10,puffer:1.10,boxfish:1.10,turtle:1.08});
const v3=(a)=>new T.Vector3(...a);
function colored(geometry,color,paint){
 const g=geometry.index?geometry.toNonIndexed():geometry;
 if(g!==geometry)geometry.dispose();
 g.deleteAttribute('uv');
 const p=g.attributes.position,colors=new Float32Array(p.count*3),base=new T.Color(color);
 for(let i=0;i<p.count;i++){const c=paint?.(p.getX(i),p.getY(i),p.getZ(i))||base;const cc=c.isColor?c:new T.Color(c);colors[i*3]=cc.r;colors[i*3+1]=cc.g;colors[i*3+2]=cc.b;}
 g.setAttribute('color',new T.BufferAttribute(colors,3));return g;
}
function builder(){const pieces=[];return {
 add(g,color,position=[0,0,0],scale=[1,1,1],rotation=[0,0,0],paint){g=colored(g,color,paint);g.applyMatrix4(new T.Matrix4().compose(v3(position),new T.Quaternion().setFromEuler(new T.Euler(...rotation)),v3(scale)));pieces.push(g);return g;},
 ell(color,p,s,paint,segments=12,rings=8){return this.add(new T.SphereGeometry(1,segments,rings),color,p,s,[0,0,0],paint);},
 line(color,points,r=.012){return this.add(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(v3)),Math.max(5,points.length*3),r,5,false),color);},
 fin(color,points,{p=[0,0,0],r=[0,0,0],depth=.025}={}){const shape=new T.Shape();const n=points.length;for(let i=0;i<=n;i++){const a=points[i%n],b=points[(i+1)%n],prev=points[(i+n-1)%n];if(!i)shape.moveTo((prev[0]+a[0])/2,(prev[1]+a[1])/2);shape.quadraticCurveTo(a[0],a[1],(a[0]+b[0])/2,(a[1]+b[1])/2);}shape.closePath();const g=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:2,steps:1});g.translate(0,0,-depth/2);return this.add(g,color,p,[1,1,1],r);},
 finish(){const merged=mergeGeometries(pieces,false);pieces.forEach(g=>g.dispose());merged.computeBoundingBox();merged.computeBoundingSphere();return merged;}
};}
function eyes(b,{x=.22,y=.045,z=.13,size=.052,iris='#f7bf5f'}={}){
 // A double limbal ring and two highlights remain attached to the same
 // mesh as the skull: no separate transparent billboards or extra draws.
 for(const side of [-1,1]){
  for(const [col,r,dx,dy,dz,depth] of [
   ['#193044',1,0,0,-.05,.51],[iris,.87,.025,0,.14,.45],
   ['#122637',.69,.09,.04,.3,.38],['#fffdf5',.21,.24,.32,.64,.115],
   ['#9edacc',.11,-.20,-.28,.61,.065]
  ])b.ell(col,[x+dx*size,y+dy*size,side*(z+dz*size)],[r*size,r*size,size*depth],undefined,r>.6?12:7,r>.6?7:4);
 }
}
function face(b,x,y=0,z=.055){b.line(INK,[[x,y+.013,-z],[x+.007,y-.010,0],[x,y+.013,z]],.008);}
// A sealed, tapered membrane with a thicker root. The radial rays live in
// the mesh colours and normals so close inspection needs no extra draws.
function forkTail(color,edge){
 const tint=new T.Color(color),trim=new T.Color(edge||'#fff4c6');
 const pos=[],cols=[],indices=[],rows=22,steps=7;
 for(let side=0;side<2;side++)for(let i=0;i<=steps;i++)for(let j=0;j<=rows;j++){
  const u=i/steps,v=j/rows*2-1,k=pos.length/3;
  const fork=edge?.283-.067*v*v:.207+.145*Math.sin(Math.abs(v)*Math.PI*.58)**1.7;
  const span=.032+.206*u**.78,ray=j%2===0;
  const depth=(.018*(1-u)+.0045+.0025*Number(ray))*Math.sqrt(Math.max(0,1-v*v));
  pos.push(.033*(1-u)-u*fork,span*v,(side?1:-1)*depth);
  const c=tint.clone().lerp(trim,Math.min(1,(ray?.14:.02)*u+(i===steps?(edge?.94:.38):0)));
  if(edge&&i===steps-1)c.lerp(new T.Color(INK),.88);
  cols.push(c.r,c.g,c.b);
  if(i&&j){const a=k-rows-2,d=k-1;indices.push(...(side?[a,a+1,k,a,k,d]:[a,k,a+1,a,d,k]));}
 }
 const stride=(rows+1)*(steps+1);
 for(let j=0;j<rows;j++){
  const a=stride-rows-1+j,b=a+stride;indices.push(a,b,a+1,b,b+1,a+1,j,j+1,j+stride,j+1,j+stride+1,j+stride);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setAttribute('color',new T.Float32BufferAttribute(cols,3));g.setIndex(indices);g.computeVertexNormals();return g;
}
// Continuous skin: the clown's wavy dark piping and ivory bars are rings on
// the body itself. No overlapping shells to shimmer or break at grazing angles.
function fishSkin(kind){
 const clown=kind==='clownfish',tang=kind==='tang';
 const rows=tang?42:28,points=[],colors=[],indices=[],rings=clown?
  [-1,-.97,-.91,-.85,-.829,-.802,-.779,-.574,-.55,-.523,-.488,-.39,-.26,-.225,-.194,-.17,.03,.057,.085,.11,.22,.33,.392,.414,.444,.467,.654,.679,.704,.729,.79,.87,.94,.982,1]:
  Array.from({length:tang?46:32},(_,i)=>-Math.cos(i*Math.PI/(tang?45:31)));
 const base=new T.Color(tang?'#2552c3':clown?'#ff7524':'#358bb5'),pale=new T.Color(tang?'#84eff2':clown?'#ffcc6a':'#e1fff3');
 const stripe=new T.Color('#392e2f'),cream=new T.Color('#fff9e5'),ink=new T.Color('#102c57');
 for(let i=0;i<rings.length;i++)for(let j=0;j<rows;j++){
  const t=rings[i],angle=2*Math.PI*j/rows,y=Math.sin(angle),z=Math.cos(angle);
  const x=t+(clown?.045*y*Math.cos(4*t)*(1-t*t)+.03*z*z*Math.sin(6*t)*(1-t*t):0);
  const r=Math.sqrt(Math.max(0,1-x*x))*(1+.20*x-.09*x*x-.23*Math.exp(-((x+.8)**2)/.043)),k=i*rows+j;
  points.push(.005+x*.36,r*(y*(tang?.246:.19)-.034*x**4),r*z*(tang?.114:.14));
  const c=base.clone().lerp(pale,T.MathUtils.smoothstep(-y,-.18,.93));
  if(clown){
   if([4,5,8,9,13,14,17,18,23,24,27,28].includes(i))c.copy(stripe);
   if([6,7,15,16,25,26].includes(i))c.copy(cream);
  }else if(tang){
   // Blue tang's recurved ink sweep loops around a blue shoulder.
   const arch=.25+.26*Math.sin((x+.67)*3.1),h=.19+.15*Math.cos(x*2-.2);
   const bar=(1-T.MathUtils.smoothstep(Math.abs(y-arch),h-.065,h+.06))*(1-T.MathUtils.smoothstep(x,.60,.74));
   const curl=Math.hypot((x+.22)*1.60,(y-.055)*1.56);
   const loop=(1-T.MathUtils.smoothstep(Math.abs(curl-.538),.116,.218))*(1-T.MathUtils.smoothstep(x,.08,.21));
   c.lerp(ink,Math.max(loop,bar));
   if(x<-.75)c.lerp(new T.Color('#ffdf69'),T.MathUtils.smoothstep(-x-.25*Math.abs(y),.72,.94));
  }else{
   if(Math.abs(y)<.045)c.lerp(new T.Color('#fff1ac'),.98);
   else if(y<.31&&y>0)c.lerp(new T.Color('#42fbed'),.72);
   else if(y>.36)c.multiplyScalar(.69);
   if((i+j)%3===0&&y>.2&&y<.75)c.lerp(cream,.19);
  }
  c.multiplyScalar(.995+.064*y+.045*Math.cos(2*i+3*j));colors.push(c.r,c.g,c.b);
  if(i){const l=i*rows+(j+1)%rows;indices.push(k-rows,k,l,k-rows,l,l-rows);}
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points,3));
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();
 // Weld normals at the poles and leave colour indices intact.
 for(const pole of [0,rings.length-1])for(let j=0;j<rows;j++)g.attributes.normal.setXYZ(pole*rows+j,pole?1:-1,0,0);
 return g;
}
// A continuous banner fin with taper, scalloped edge, ribbing and a
// pigmented rim. The two sides meet at the tips rather than a flat extrusion.
function bannerFin(b,kind,sign){
 const tang=kind==='tang',clown=kind==='clownfish',steps=22;
 const pos=[],indices=[],height=tang?.239:.177;
 for(let side=0;side<2;side++)for(let i=0;i<=steps;i++){
  const u=i/steps,x=-.292+u*.548;
  const base=height*Math.sqrt(Math.max(0,1-((x-.005)/.36)**2))*(.845+.61*x);
  const crest=(sign>0?.108:.083)*Math.sin(u*Math.PI)**.68*(1-.32*u);
  for(let j=0;j<4;j++){
   const h=j===2?.87:j/3,k=pos.length/3;
   pos.push(x-.032*h,sign*(base+h*crest*(i%2?.938:1)),(side?1:-1)*(.014*(1-h)+.0015*(i%2)));
   if(i&&j)indices.push(...((side===1)===(sign>0)?[k-5,k-1,k,k-5,k,k-4]:[k-5,k,k-1,k-5,k-4,k]));
  }
 }
 const shape=new T.BufferGeometry();shape.setAttribute('position',new T.Float32BufferAttribute(pos,3));shape.setIndex(indices);shape.computeVertexNormals();
 b.add(shape,'#7dcde5',[0,0,0],[1,1,1],[0,0,0],(x,y,z)=>{
  const rim=tang?'#20275f':clown?'#422e38':'#f4c45a',base=tang?'#337eee':clown?'#ee6527':'#43b8c4';
  return Math.abs(z)<.002?rim:new T.Color(base).lerp(new T.Color('#ffeebe'),Math.abs(z)>.004&&Math.abs(z)<.006?.20:.05);
 });
}
function fish(kind){const b=builder(),isTang=kind==='tang',isClown=kind==='clownfish';
 const skin=fishSkin(kind);
 for(const sign of [-1,1]){
  bannerFin(b,kind,sign);
  const z=isTang?.107:.128,col=isTang?'#ffe071':isClown?'#ff973d':'#a3ece7';
  b.fin(col,[[.085,0],[.038,.057],[-.105,.138],[-.14,.088],[-.067,.015]],{p:[.024,-.018,sign*z],r:[sign*1.91,-sign*.24,-.09],depth:.017});
  b.line(isTang?'#2d376c':isClown?'#b04322':'#18869a',[[.122,.073,sign*z*.94],[.094,-.005,sign*z*1.104],[.134,-.082,sign*z*.92]],.0052);
  b.line('#ffefce',[[.125,.058,sign*z],[.110,.010,sign*z*1.103],[.122,-.045,sign*z*1.05]],.0029);
 }
 eyes(b,{x:.219,y:.038,z:isTang?.092:.115,size:isTang?.051:.048,iris:isTang?'#8bccee':'#ffc054'});
 face(b,.351,-.035,.047);
 const detail=b.finish();
 // Preserve shared skin vertices across rings (the colour cells are opaque).
 detail.setIndex(Array.from({length:detail.attributes.position.count},(_,i)=>i));
 const body=mergeGeometries([skin,detail],false);
 detail.dispose();skin.dispose();
 return {parts:[body,forkTail(isTang?'#f9d34d':isClown?'#f99a47':'#6bbaca',isClown?WHITE:undefined)],pivots:[[0,0,0],[-.30,0,0]],motion:'tail',dimensions:isTang?[.225,.088,.070]:isClown?[.22,.088,.076]:[.18,.071,.061]};
}
function roundFish(kind){
 const b=builder(),puffer=kind==='puffer',power=puffer?.97:.49;
 const signed=v=>Math.sign(v)*Math.pow(Math.abs(v),power);
 const base=new T.Color(puffer?'#d5a448':'#fbb22c'),cream=new T.Color('#fff0c8'),cap=new T.Color(puffer?'#86752d':'#ffe044');
 const pts=[],indices=[],steps=32,rows=24;
 // One smoothly tapered trunk: round at the belly on the porcupinefish,
 // a soft triangular box-section on the boxfish. Markings use this exact
 // parametrisation so spots and spines follow the surface with no floating.
 function point(u,v){
  const x=signed(Math.sin(u)),r=Math.abs(u)>=Math.PI/2-1e-9?0:signed(Math.cos(u)),y=signed(Math.cos(v))*r,z=signed(Math.sin(v))*r;
  return [(puffer?.322:.304)*x,(puffer?.291:.229)*y*(1+.04*x)-.028*x**3,
   z*(puffer?.268:.236)*(1+.045*x-(puffer?.025:.115)*y)];
 }
 for(let i=0;i<=steps;i++)for(let j=0;j<rows;j++){
  const u=(i/steps-.5)*Math.PI,v=j/rows*2*Math.PI,k=pts.length/3,l=i*rows+(j+1)%rows;
  pts.push(...point(u,v));if(i)indices.push(k-rows,l,k,k-rows,l-rows,l);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.setIndex(indices);g.computeVertexNormals();
 for(const pole of [0,steps])for(let j=0;j<rows;j++)g.attributes.normal.setXYZ(pole*rows+j,pole?1:-1,0,0);
 b.add(g,'#edc934',[0,0,0],[1,1,1],[0,0,0],(x,y,z)=>base.clone().lerp(cap,T.MathUtils.smoothstep(y,.07,.245)).lerp(cream,T.MathUtils.smoothstep(-y,.012+.015*Math.sin(24*x),.122)));
 const n=new T.Vector3(),xv=new T.Vector3(),zv=new T.Vector3(),up=new T.Vector3(0,1,0);
 function adorn(u,v,spike,i){
  xv.copy(v3(point(u+.001,v))).sub(v3(point(u-.001,v)));
  zv.copy(v3(point(u,v+.001))).sub(v3(point(u,v-.001)));
  n.crossVectors(zv,xv).normalize();
  const r=(spike?.019:.024)*(.79+.21*Math.sin(i*3.721));
  const node=spike?new T.ConeGeometry(r,.056,6):new T.SphereGeometry(1,8,5).scale(r,.005,r);
  node.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,n));
  b.add(node,spike?'#ffeca0':puffer?'#684a26':'#343449',v3(point(u,v)).addScaledVector(n,spike?.016:0).toArray());
 }
 for(let i=0;i<(puffer?42:29);i++){
  const v=i*2.399963,u=-1.18+(puffer?1.71:1.48)*(i+.5)/(puffer?42:29);
  if(Math.cos(v)<-.36||Math.abs(Math.cos(v))<.48&&u>.18)continue;
  adorn(u,v,puffer&&i%3>0,i);
 }
 for(const side of [-1,1]){
  const z=puffer?.224:.201;
  b.fin(puffer?'#ecd488':'#fbd470',[[.082,0],[.005,.085],[-.095,.16],[-.16,.035],[-.05,-.02]],{p:[-.079,0,side*z*.96],r:[side*1.81,0,0],depth:.023});
  b.line(puffer?'#a17541':'#c9741a',[[.026,.054,side*z*1.15],[.008,.01,side*z*1.201],[.041,-.05,side*z*1.151]],.006);
 }
 eyes(b,{x:puffer?.163:.204,y:.067,z:puffer?.223:.207,size:.064,iris:'#fff5be'});
 b.ell('#f8c18f',[puffer?.317:.302,-.049,0],[.024,.032,.064]);
 face(b,puffer?.337:.323,-.046,.042);
 const tail=forkTail(puffer?'#ecb057':'#f4bb42',INK);tail.scale(.88,.79,1);
 return {parts:[b.finish(),tail],pivots:[[0,0,0],[-.254,0,0]],motion:'tail',dimensions:puffer?[.20,.167,.17]:[.196,.142,.155]};
}
function turtle(){const b=builder();b.ell('#658c60',[-.025,.02,0],[.33,.153,.255],undefined,20,12);b.ell('#e4d39a',[0,-.069,0],[.31,.065,.24]);
 // Curved shell scutes sit on the shell surface rather than floating decals.
 const scutes=[[0,0,.115],[.17,0,.075],[-.18,0,.078],[.085,.139,.075],[-.105,.139,.077],[.085,-.139,.075],[-.105,-.139,.077]];
 for(let i=0;i<scutes.length;i++){const [x,z,r]=scutes[i];const pts=[];for(let j=0;j<6;j++){const a=j*Math.PI/3;pts.push([x+Math.cos(a)*r,z+Math.sin(a)*r*.76]);}const p=[];const emit=(a,b,c)=>{for(const [xx,zz] of [a,b,c])p.push(xx,.026+.154*Math.sqrt(Math.max(.025,1-((xx+.025)/.333)**2-(zz/.26)**2)),zz);};for(let j=0;j<6;j++){const A=[x,z],B=pts[(j+1)%6],C=pts[j],at=(u,v)=>[A[0]+(B[0]-A[0])*u+(C[0]-A[0])*v,A[1]+(B[1]-A[1])*u+(C[1]-A[1])*v];for(let u=0;u<3;u++)for(let v=0;v<3-u;v++){emit(at(u/3,v/3),at((u+1)/3,v/3),at(u/3,(v+1)/3));if(u+v<2)emit(at((u+1)/3,v/3),at((u+1)/3,(v+1)/3),at(u/3,(v+1)/3));}}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.computeVertexNormals();b.add(g,i%2?'#8ca871':'#9cae77');}
 b.ell('#89aa74',[.325,-.025,0],[.14,.10,.105],(x,y,z)=>y<-.3?'#ffe5a4':Math.sin(14*x+3*y)*Math.cos(15*z)>.47?'#476e53':'#91aa68',20,14);
 for(let i=0;i<28;i++){const a=i*Math.PI/14;
  b.ell(i%2?'#dbb75d':'#dea967',[-.025+.318*Math.cos(a),.018,.249*Math.sin(a)],[.031,.022,.032],undefined,8,4);
 }eyes(b,{x:.37,y:.011,z:.082,size:.035});face(b,.455,-.040,.027);
 b.fin('#849e67',[[-.23,0],[-.44,.05],[-.42,-.015],[-.25,-.06]],{r:[Math.PI/2,0,0],p:[0,-.060,0],depth:.038});
 const parts=[b.finish()],pivots=[[0,0,0]];
 for(const side of [-1,1]){const f=builder();f.fin('#8ba967',[[.22,0],[.17,.12],[.07,.23],[-.02,.19],[.025,.03]],{r:[side*Math.PI/2,0,0],depth:.035});f.fin('#91ab6a',[[-.14,0],[-.19,.14],[-.28,.16],[-.28,.08],[-.25,0]],{r:[side*Math.PI/2,0,0],depth:.03});parts.push(f.finish());pivots.push([0,-.045,side*.16]);}
 return {parts,pivots,motion:'flippers',dimensions:[.36,.132,.296]};
}
function wingGeometry(side,manta){const positions=[],colors=[],nx=19,nz=22;const top=manta?'#274460':'#326f86',bottom=WHITE;const sample=(u,v,under)=>{const arc=Math.sin(v*Math.PI),leading=(manta?.29:.25)*(1-v)-.082*v+arc*(manta?.079:.113);
 const trailing=-(manta?.37:.40)*(1-v)-.098*v-arc*(manta?.051:.108);return [T.MathUtils.lerp(trailing,leading,u),Math.sin(u*Math.PI)*arc*.034-.019*Math.sin(Math.PI*v*1.8)-.014*(1-u)**3*arc+(under?-.015:.013)*Math.sqrt(1-v**3),side*(.025+v*(manta?.66:.43))];};const tri=(a,b,c,col)=>{const p=side===1?[a,c,b]:[a,b,c];const cc=new T.Color(col);for(const v of p){
  const t=Math.abs(v[2])/(manta?.685:.455);
  const speck=Math.sin(62*v[0]+4*t)*Math.cos(42*t+8*v[0]);
  const value=col===top?.72+.42*Math.sin(t*Math.PI):1;
  const c=cc.clone().multiplyScalar(value);
  if(col===top){
   if(speck>.72&&t>.14&&t<.83)c.lerp(new T.Color('#80e3e7'),.82);
   if(t>.82)c.lerp(new T.Color('#f0db9e'),(t-.82)*3.75);
  }
  positions.push(...v);colors.push(c.r,c.g,c.b);
 }};
 for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){const u=i/nx,v=j/nz,U=(i+1)/nx,V=(j+1)/nz;tri(sample(u,v,false),sample(U,v,false),sample(U,V,false),top);tri(sample(u,v,false),sample(U,V,false),sample(u,V,false),top);tri(sample(u,v,true),sample(U,V,true),sample(U,v,true),bottom);tri(sample(u,v,true),sample(u,V,true),sample(U,V,true),bottom);}
 for(let i=0;i<nx;i++)for(const v of [0,1]){const a=sample(i/nx,v,false),b=sample((i+1)/nx,v,false),c=sample((i+1)/nx,v,true),d=sample(i/nx,v,true);tri(a,b,c,top);tri(a,c,d,top);}
 for(let j=0;j<nz;j++)for(const u of [0,1]){const a=sample(u,j/nz,false),b=sample(u,(j+1)/nz,false),c=sample(u,(j+1)/nz,true),d=sample(u,j/nz,true);tri(a,b,c,top);tri(a,c,d,top);}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));const smooth=mergeVertices(g,.00001);g.dispose();smooth.computeVertexNormals();return smooth;
}
function ray(kind){const manta=kind==='manta',b=builder(),color=manta?'#284b65':'#377086';b.ell(color,[.015,0,0],[manta?.31:.27,.065,manta?.14:.16],(x,y)=>y<-.25?WHITE:color,18,10);eyes(b,{x:.19,y:.035,z:.109,size:.035});
 b.line(color,[[-.23,0,0],[-.40,-.005,0],[-.62,.015,.015],[-.78,.038,.040]],manta?.014:.011);
 for(const side of [-1,1]){
  b.line('#5dacca',[[.152,.056,side*.046],[.042,.063,side*.055],[-.153,.05,side*.045],[-.253,.011,side*.018]],.0058);
  for(let i=0;i<3;i++)b.ell('#88d7d8',[.081-.061*i,.052,side*.088],[.012,.006,.011],undefined,6,4);
 }
 if(manta){for(const side of [-1,1])b.line('#528a97',[[.21,0,side*.075],[.37,-.016,side*.098],[.39,.025,side*.116],[.32,.040,side*.14]],.032);face(b,.309,-.026,.045);}
 else face(b,.274,-.018,.047);
 return {parts:[b.finish(),wingGeometry(-1,manta),wingGeometry(1,manta)],pivots:[[0,0,0],[0,0,0],[0,0,0]],motion:'wings',dimensions:manta?[.61,.095,.69]:[.37,.065,.33]};
}
function shark(kind){const whale=kind==='whaleShark',b=builder(),body=whale?'#2b6887':'#4c879d';
 const spots=[];for(let row=0;row<5;row++)for(let i=0;i<9;i++)spots.push([-.75+i*.18+(row%2)*.08,-.7+row*.34]);
 // Vertex-coloured spot rows follow the back and both flanks; no transparent decals.
 const paint=(x,y,z)=>{if(y<-.30)return WHITE;if(whale){const az=Math.atan2(z,y);const dotted=spots.some(([a,c])=>Math.hypot((x-a)*1.20,(az-c)/2)<.045);return dotted?'#edf7de':body;}return y>.5?'#6596a9':body;};
 if(whale){const g=new T.SphereGeometry(1,52,28);const p=g.attributes.position;
  // A broad, gently rounded frontal cap gives the whale shark its wide mouth;
  // the reef shark below keeps its pointed snout. This is opaque body geometry.
  for(let i=0;i<p.count;i++)p.setX(i,Math.min(p.getX(i),.68));
  g.computeVertexNormals();b.add(g,body,[.015,0,0],[.42,.128,.166],[0,0,0],paint);
 }
 else{
  const g=new T.SphereGeometry(1,36,22),p=g.attributes.position;
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),f=1-.39*x**2+.16*x;
   p.setXYZ(i,x,p.getY(i)*f-.064*x*x,p.getZ(i)*f);
  }
  g.computeVertexNormals();b.add(g,body,[.05,0,0],[.42,.13,.137],[0,0,0],paint);
 }
 b.ell(body,[-.365,-.013,0],[.14,.055,.046],undefined,12,8);
 b.fin(body,[[-.13,.055],[-.063,.15],[-.085,.27],[-.022,.256],[.149,.057]],{depth:.034});
 b.fin(whale?'#bfe7e8':'#143a54',[[-.065,.216],[-.082,.267],[-.026,.257],[.007,.215]],{depth:.037});
 b.fin(body,[[-.27,.035],[-.245,.108],[-.19,.029]],{depth:.02});
 for(const side of [-1,1])b.fin(body,[[.20,0],[.13,.055],[-.035,.29],[-.14,.29],[-.13,.02]],{p:[.012,-.044,side*.095],r:[side*Math.PI/2,0,0],depth:.024});
 eyes(b,{x:whale?.25:.32,y:.014,z:whale?.140:.093,size:whale?.035:.038});
 face(b,whale?.304:.455,-.043,whale?.105:.039);
 if(whale)for(const side of [-1,1])b.ell('#577f89',[.303,.008,side*.071],[.003,.004,.009],undefined,8,4);
 for(const side of [-1,1])for(let i=0;i<5;i++)b.line('#274355',[[.155-i*.024,.023,side*(whale?.159:.120)],[.158-i*.024,-.046,side*(whale?.152:.113)]],.0045);
 const tail=builder();tail.fin(body,[[.015,0],[-.070,.055],[-.19,.22],[-.215,.23],[-.165,.055],[-.09,0],[-.18,-.105],[-.15,-.12],[-.07,-.055]],{depth:.027});
 return {parts:[b.finish(),tail.finish()],pivots:[[0,0,0],[-.44,-.015,0]],motion:'shark',dimensions:whale?[1.30,.290,.520]:[.68,.198,.295]};
}
function recipe(kind){
 let r;if(['smallFish','clownfish','tang'].includes(kind))r=fish(kind);else if(['puffer','boxfish'].includes(kind))r=roundFish(kind);else if(kind==='turtle')r=turtle();else if(['stingray','manta'].includes(kind))r=ray(kind);else r=shark(kind);
 const factor=SMALL_SCALE[kind]||1;r.dimensions=r.dimensions.map(v=>v*factor);return r;
}
// Exact sinusoid extrema over each part's bounded stroke; no sampling gap can
// miss the widest tail or wing pose. The margin is added only after this union.
function rotationRange(a,b,limit){
 const value=t=>a*Math.cos(t)+b*Math.sin(t),left=value(-limit),right=value(limit);let low=Math.min(left,right),high=Math.max(left,right);const peak=Math.atan2(b,a);
 for(const t of [peak,peak-Math.PI,peak+Math.PI])if(t>=-limit&&t<=limit){const v=value(t);low=Math.min(low,v);high=Math.max(high,v);}return [low,high];
}
function animatedEnvelope(parts,pivots,motion){
 const envelope=new T.Box3(),axis=['wings','flippers'].includes(motion)?'x':'y',limit=motion==='tail'?.335:motion==='shark'?.265:motion==='wings'?.095:.30;
 parts.forEach((g,i)=>{const pivot=pivots[i];if(!i){envelope.union(g.boundingBox.clone().translate(v3(pivot)));return;}const p=g.attributes.position;
  for(let n=0;n<p.count;n++){const x=p.getX(n),y=p.getY(n),z=p.getZ(n),a=axis==='x'?rotationRange(y,-z,limit):rotationRange(x,z,limit),b=axis==='x'?rotationRange(z,y,limit):rotationRange(z,-x,limit);
   const low=axis==='x'?[x,a[0],b[0]]:[a[0],y,b[0]],high=axis==='x'?[x,a[1],b[1]]:[a[1],y,b[1]];
   for(let j=0;j<3;j++){envelope.min.setComponent(j,Math.min(envelope.min.getComponent(j),low[j]+pivot[j]));envelope.max.setComponent(j,Math.max(envelope.max.getComponent(j),high[j]+pivot[j]));}
  }
 });return envelope;
}

export function createAquaticModelFactory({whaleAsset:initialWhaleAsset=null}={}){
 const cache=new Map(),ownedWhaleAssets=new Set(),marineAssets=new Map(),ownedMarineAssets=new Set();let disposed=false,whaleAsset=null,assetError=null;
 // The controller owns stable actor wrappers. Registering a loaded source does
 // not rebuild existing residents; it changes only later whale create() calls.
 function setWhaleAsset(asset){
  if(disposed||!asset||typeof asset.create!=='function'||typeof asset.dispose!=='function'||typeof asset.getStats!=='function')return false;
  try{const b=asset.bounds;if(asset.getStats().disposed||!b||!['length','width','halfHeight','radius'].every(k=>Number.isFinite(b[k])&&b[k]>0))return false;}catch{return false;}
  whaleAsset=asset;ownedWhaleAssets.add(asset);assetError=null;return true;
 }
 setWhaleAsset(initialWhaleAsset);
 function setAsset(kind,asset,{variants=kind==='smallFish'?[0,1]:null}={}){
  if(disposed||!['manta','turtle','reefShark','smallFish'].includes(kind)||!asset||asset.kind!==kind||typeof asset.create!=='function'||typeof asset.dispose!=='function'||typeof asset.getStats!=='function')return false;
  if(variants!==null){if(!Array.isArray(variants)||!variants.length||variants.some(v=>!Number.isInteger(v)||v<0))return false;variants=[...new Set(variants)].sort((a,b)=>a-b);if(kind==='smallFish'&&variants.length>2)return false;}
  if(kind==='smallFish'&&variants===null)return false;
  try{const b=asset.bounds;if(asset.getStats().disposed||!b||!['length','width','halfHeight','radius'].every(k=>Number.isFinite(b[k])&&b[k]>0))return false;}catch{return false;}
  marineAssets.set(kind,{asset,variants,error:null});ownedMarineAssets.add(asset);return true;
 }
 function clearAsset(kind,asset){
  const registered=marineAssets.get(kind);if(disposed||!registered||registered.asset!==asset)return false;
  marineAssets.delete(kind);if(![...marineAssets.values()].some(record=>record.asset===asset))ownedMarineAssets.delete(asset);
  // Transaction rollback transfers the rejected source back to the caller,
  // who releases staged instances before disposing that source.
  return true;
 }
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.47,metalness:0});
 function acquire(kind){if(cache.has(kind))return cache.get(kind);const r=recipe(kind),box=new T.Box3();r.parts.forEach((g,i)=>{g.computeBoundingBox();box.union(g.boundingBox.clone().translate(v3(r.pivots[i])));});const size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3()),scale=new T.Vector3(r.dimensions[0]/size.x,r.dimensions[1]/size.y,r.dimensions[2]/size.z);for(let i=0;i<r.parts.length;i++){
   // Recenter at the parent level, not inside the articulated mesh. This
   // keeps the root of a swinging tail attached throughout its full stroke.
   r.parts[i].scale(scale.x,scale.y,scale.z);
   r.parts[i].computeBoundingBox();r.parts[i].computeBoundingSphere();
   r.pivots[i]=r.pivots[i].map((x,k)=>(x-center.getComponent(k))*scale.getComponent(k));
  }
  const envelope=animatedEnvelope(r.parts,r.pivots,r.motion);
  const ex=Math.max(Math.abs(envelope.min.x),Math.abs(envelope.max.x)),ez=Math.max(Math.abs(envelope.min.z),Math.abs(envelope.max.z));
  r.bounds={length:ex*2+.001,width:ez*2+.001,halfHeight:Math.max(Math.abs(envelope.min.y),Math.abs(envelope.max.y))+.001,radius:Math.hypot(ex,ez)+.004};r.triangles=r.parts.reduce((n,g)=>n+(g.index?g.index.count:g.attributes.position.count)/3,0);cache.set(kind,r);return r;
 }
 return {
  kinds:[...AQUATIC_KINDS],setWhaleAsset,setAsset,clearAsset,
  create(kind,{seed=0,variant=0}={}){if(disposed)throw new Error('Aquatic model factory is disposed');if(!AQUATIC_KINDS.includes(kind))throw new Error(`Unknown aquatic kind: ${kind}`);
   if(kind==='whaleShark'&&whaleAsset){try{return whaleAsset.create({seed});}catch{assetError='create-failed';}}
   const registered=marineAssets.get(kind);if(registered&&(registered.variants===null||registered.variants.includes(variant))){try{const model=registered.asset.create({seed,variant,kind});registered.error=null;return model;}catch{registered.error='create-failed';}}
   const r=acquire(kind),root=new T.Group();root.name=`marine-${kind}`;const parts=r.parts.map((geometry,i)=>{const mesh=new T.Mesh(geometry,material);mesh.position.fromArray(r.pivots[i]);mesh.castShadow=false;mesh.receiveShadow=true;root.add(mesh);return mesh;});const phase=Number.isFinite(seed)?seed*2.399963:0;root.userData.marineKind=kind;root.userData.modelTriangles=r.triangles;root.userData.marineSource='procedural';
   // Integrate rate over elapsed time. Multiplying the absolute scene
   // clock (including a large per-animal seed) by live flow made fins snap.
   const rate=r.motion==='tail'?5.4:r.motion==='shark'?2.4:r.motion==='wings'?1.3:2;
   const gain=r.motion==='tail'?3.2:r.motion==='shark'?1.6:r.motion==='wings'?.7:.8;
   let previous=null,cycle=0,effort=0;
   return {root,kind,source:'procedural',animationClip:null,bounds:{...r.bounds},animate(time,speed=1){
    const t=Number.isFinite(time)?time:0,s=T.MathUtils.clamp(Number.isFinite(speed)?speed:1,0,3);
    if(previous===null||t<previous){cycle=t*rate+phase;effort=s;}
    else{
     const dt=t-previous;
     effort+=(s-effort)*(1-Math.exp(-dt*6));
     cycle=(cycle+dt*(rate+effort*gain))%(2*Math.PI);
    }
    previous=t;
    const stroke=Math.sin(cycle+.085*Math.sin(cycle*2));
    if(r.motion==='tail'||r.motion==='shark')parts[1].rotation.y=stroke*(r.motion==='tail'?.17+effort*.055:.16+effort*.035);
    else{const a=stroke*(r.motion==='wings'?.095:.30);parts[1].rotation.x=a;parts[2].rotation.x=-a;}
   }};
  },
  getStats(){return {assetStatus:disposed?'disposed':whaleAsset&&!assetError?'ready':'fallback',assetError,whaleAsset:whaleAsset?.getStats()||null,ownedWhaleAssets:ownedWhaleAssets.size,marineAssets:Object.fromEntries([...marineAssets].map(([kind,r])=>[kind,{...r.asset.getStats(),status:disposed?'disposed':r.error?'fallback':'ready',error:r.error,variants:r.variants?[...r.variants]:null}])),ownedMarineAssets:ownedMarineAssets.size,cachedKinds:cache.size,geometries:[...cache.values()].reduce((n,r)=>n+r.parts.length,0),materials:disposed?0:1,disposed,kinds:[...cache].map(([kind,r])=>({kind,meshes:r.parts.length,triangles:r.triangles,bounds:{...r.bounds}}))};},
  dispose(){if(disposed)return;disposed=true;for(const r of cache.values())r.parts.forEach(g=>g.dispose());cache.clear();material.dispose();for(const asset of ownedWhaleAssets)asset.dispose();ownedWhaleAssets.clear();for(const asset of ownedMarineAssets)asset.dispose();ownedMarineAssets.clear();}
 };
}
