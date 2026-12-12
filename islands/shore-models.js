import * as T from './vendor/three.module.min.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';

// Small shore inhabitants. +X is forward, +Y is up and the resting sole is y=0.
// Geometry/materials belong to the factory; removing an animal must NOT dispose
// them. Only four templates are ever cached (two shells, one crab, one hermit).
const V = p => new T.Vector3(...p);
const UP = new T.Vector3(0, 1, 0);
const TAU = Math.PI * 2;

// Approved rest-space extents measured on the original four shore templates.
// Fit the richer silhouettes and their pivot coordinates to those same limits.
const restExtents={
  'shell-0':[-.067,0,-.07266094,.07254621,.03546146,.07266094],
  'shell-1':[-.086,0,-.034,.07663132,.06670157,.03583210],
  crab:[-.06271193,0,-.12615141,.10733293,.10720539,.12601622],
  hermit:[-.105,0,-.08244539,.10732787,.14780001,.08266514]
};

function builder() {
  const parts = [];
  function add(geometry, color, position=[0,0,0], rotation=[0,0,0]) {
    geometry.applyMatrix4(new T.Matrix4().compose(V(position),
      new T.Quaternion().setFromEuler(new T.Euler(...rotation)), new T.Vector3(1,1,1)));
    let g=geometry;
    if(g.index){g=geometry.toNonIndexed();geometry.dispose();}
    for(const name of Object.keys(g.attributes))if(name!=='position'&&name!=='normal'&&name!=='color')g.deleteAttribute(name);
    if(!g.attributes.color){
      const c=new T.Color(color),a=new Float32Array(g.attributes.position.count*3);
      for(let i=0;i<a.length;i+=3){a[i]=c.r;a[i+1]=c.g;a[i+2]=c.b;}
      g.setAttribute('color',new T.BufferAttribute(a,3));
    }
    parts.push(g);
  }
  function ell(color,x,y,z,rx,ry,rz,segments=8,rings=6) {
    const g=new T.SphereGeometry(1,segments,rings);g.scale(rx,ry,rz);add(g,color,[x,y,z]);
  }
  function rod(color,a,b,r1,r2=r1,sides=5) {
    const start=V(a),end=V(b),axis=end.clone().sub(start);
    const g=new T.CylinderGeometry(r2,r1,axis.length(),sides,1);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(UP,axis.normalize()));
    add(g,color,start.add(end).multiplyScalar(.5).toArray());
  }
  function curve(color,points,radius,segments=10,sides=4) {
    add(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(V)),segments,radius,sides,false),color);
  }
  function finish() {
    const result=mergeGeometries(parts,false);
    for(const g of parts)g.dispose();
    result.computeBoundingBox();result.computeBoundingSphere();
    return result;
  }
  return {add,ell,rod,curve,finish};
}

function makeScallop() {
  const b=builder(),positions=[],colors=[],indices=[];
  const radial=22,angular=66,a0=-1.13,a1=1.13;
  const peach=new T.Color('#db7454'),cream=new T.Color('#ffebce');
  // The ridges are actual rounded relief, with a scalloped outer lip. They run
  // from the hinge through the complete fan rather than sitting as loose lines.
  function point(t,a,lower=false) {
    const ridge=(Math.cos(a*25)+1)*.5;
    const r=.123*t*(1+.028*Math.cos(a*25)*t);
    return [-.055+r*Math.cos(a),lower?.003+.002*t:
      .008+.025*Math.sin(t*Math.PI*.84)+.0043*ridge*Math.sin(t*Math.PI*.88),r*Math.sin(a)*.65];
  }
  for(let j=0;j<=radial;j++)for(let i=0;i<=angular;i++){
    const t=j/radial,a=a0+(a1-a0)*i/angular,p=point(t,a);
    positions.push(...p);
    // Growth rings and warm pigment in each channel of the fan.
    const growth=.10*Math.cos(t*42+.45*Math.cos(a*25))-.12*(t>.7&&t<.76)+.12*(t>.83&&t<.90);
    const c=peach.clone().lerp(cream,.073+.54*Math.pow((1+Math.cos(a*25))*.5,2)+.16*(1-t)+growth);
    colors.push(c.r,c.g,c.b);
  }
  for(let j=0;j<radial;j++)for(let i=0;i<angular;i++){
    const k=j*(angular+1)+i;
    indices.push(k,k+1,k+angular+1,k+1,k+angular+2,k+angular+1);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();
  b.add(g,'#ffe1bd');
  const outline=[];
  for(let i=0;i<=angular;i++)outline.push(point(1,a0+(a1-a0)*i/angular));
  const hinge=point(0,0),bottom=[],bottomIndex=[];
  bottom.push(hinge[0],.003,hinge[2]);
  for(const p of outline)bottom.push(p[0],.003,p[2]);
  for(let i=1;i<outline.length;i++)bottomIndex.push(0,i,i+1);
  const base=new T.BufferGeometry();base.setAttribute('position',new T.Float32BufferAttribute(bottom,3));base.setIndex(bottomIndex);base.computeVertexNormals();b.add(base,'#edb697');
  const border=[];
  for(let j=0;j<=radial;j++)border.push(point(j/radial,a0));
  for(let i=1;i<=angular;i++)border.push(point(1,a0+(a1-a0)*i/angular));
  for(let j=radial-1;j>=0;j--)border.push(point(j/radial,a1));
  const sidePosition=[],sideIndex=[];
  for(const p of border)sidePosition.push(...p,p[0],.003,p[2]);
  for(let i=0;i<border.length-1;i++){
    const k=i*2;sideIndex.push(k,k+2,k+1,k+2,k+3,k+1);
  }
  const sides=new T.BufferGeometry();sides.setAttribute('position',new T.Float32BufferAttribute(sidePosition,3));sides.setIndex(sideIndex);sides.computeVertexNormals();b.add(sides,'#f2cbaa');
  // A soft closed rim conceals the side seam, including the two hinge edges.
  b.curve('#f8d9b4',[hinge,...outline,hinge],.0026,42,4);
  const enamel=[];
  for(let i=0;i<=angular;i++){
    const a=a0+(a1-a0)*i/angular;
    const [x,y,z]=point(.90,a);
    enamel.push([x,y+.0004,z]);
  }
  b.curve('#ffecc5',enamel,.0014,64,4);
  b.ell('#e9ae96',-.047,.007,-.019,.020,.007,.013);
  b.ell('#e9ae96',-.047,.007,.019,.020,.007,.013);
  return [{geometry:b.finish(),pivot:[0,0,0]}];
}

function makeConch() {
  const b=builder();
  // Closed tapered spiral. Its pigment, ribbing and whorl share the
  // same vertices, avoiding a floating wire over stacked ellipsoids.
  const pos=[],cols=[],indices=[],rows=32,steps=48;
  const cream=new T.Color('#ffe6b5'),rose=new T.Color('#b45b40');
  for(let i=0;i<=steps;i++)for(let j=0;j<rows;j++){
    const u=i/steps,a=j*TAU/rows,k=i*rows+j,l=i*rows+(j+1)%rows;
    const angle=u*TAU*3.3-a;
    const pigment=Math.pow(.5+.5*Math.cos(angle),4);
    const rib=Math.sin(a*12+3*u);
    const x=-.085+u*.14,cy=.049-.018*u;
    const radius=(.007+.030*Math.pow(u,.76))*(1+.118*Math.cos(angle)+.045*rib+.024*Math.cos(35*u+a));
    const close=Math.min(1,Math.sqrt(u*16));
    const bell=1-.32*Math.pow(u,10);
    pos.push(x,cy+Math.sin(a)*radius*.90*close*bell,Math.cos(a)*radius*close*bell);
    const c=cream.clone().lerp(rose,.13+.68*pigment+.10*rib-.13*Math.cos(2*angle));
    cols.push(c.r,c.g,c.b);
    if(i)indices.push(k-rows,k,l,k-rows,l,l-rows);
  }
  // Close the forward throat just inside the rolled lip.
  const center=pos.length/3;pos.push(.053,.027,0);cols.push(.49,.19,.12);
  for(let j=0;j<rows;j++)indices.push(center,steps*rows+(j+1)%rows,steps*rows+j);
  const shell=new T.BufferGeometry();shell.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  shell.setAttribute('color',new T.Float32BufferAttribute(cols,3));shell.setIndex(indices);
  shell.computeVertexNormals();b.add(shell,'#f0d5ad');
  // The dark peach aperture and the thick cream lip give the conch a clear
  // opening instead of a generic sphere. Both face forward and slightly up.
  b.ell('#7b332e',.055,.026,0,.003,.021,.021,20,10);
  for(let i=0;i<10;i++){
    const a=TAU*i/10;
    b.ell('#f4d78b',.057,.026+.022*Math.cos(a),.022*Math.sin(a),.0026,.0034,.0034,6,4);
  }
  const lip=new T.TorusGeometry(.024,.0044,6,24);lip.scale(1,.94,1);
  b.add(lip,'#ffe6c3',[.054,.026,0],[0,Math.PI/2,0]);
  b.curve('#ffe6c3',[[.045,.010,-.015],[.063,.008,-.012],[.073,.014,-.004]],.0055,7,5);
  return [{geometry:b.finish(),pivot:[0,0,0]}];
}

function eye(b,x,y,z,size,stalkStart) {
  b.rod('#d78961',stalkStart,[x,y-.003,z],.0038,.0034,6);
  b.ell('#fff2d4',x,y,z,size,size,size,10,7);
  b.ell('#7d4c23',x+size*.72,y+.001,z,size*.48,size*.72,size*.72,12,7);
  b.ell('#241d21',x+size*.885,y+.0007,z,size*.40,size*.61,size*.59,12,7);
  b.ell('#fff9e5',x+size*1.22,y+size*.30,z-size*.10,size*.13,size*.205,size*.205,6,4);
}

function crabLegs(sign,hermit=false) {
  const b=builder(),color=hermit?'#d68d60':'#e98460';
  const pivot=[hermit?.032:0,.029,sign*(hermit?.029:.047)];
  const local=p=>p.map((x,i)=>x-pivot[i]);
  // All four feet and a pincer form one mesh on each side. Sideways alternating
  // steps remain legible at phone size without one draw call for every joint.
  const feet=hermit?3:4;
  for(let i=0;i<feet;i++){
    const x=hermit?.034-i*.022:.033-i*.024;
    const spread=hermit?.027:.047;
    const knee=[x+.009-i*.007,.045,sign*(spread+.032-(i===feet-1?.006:0))];
    const foot=[x-.020-i*.002,.004,sign*(spread+(hermit?.054:.078)-i*.003)];
    const hip=[x*.76,.040,sign*spread*.60];
    b.rod(color,local(hip),local(knee),.006,.0045);
    b.ell(hermit?'#f1b881':'#ffae76',...local(knee),.0058,.0058,.0058,6,4);
    const ankle=knee.map((v,j)=>v*.35+foot[j]*.65);
    const band=knee.map((v,j)=>v*.44+foot[j]*.56);
    b.rod(hermit?'#c97848':'#de5735',local(knee),local(band),.0048,.00335,7);
    b.rod('#ffc489',local(band),local(ankle),.00335,.00315,7);
    b.rod('#a34531',local(ankle),local(foot),.00315,.00145,7);
  }
  const cx=hermit?.081:.073,cy=hermit?.042:.056,cz=sign*(hermit?.052:.087);
  const elbow=local([cx-.029,cy-.014,cz-sign*.011]);
  b.rod(color,local([hermit?.041:.024,.041,sign*(hermit?.021:.033)]),elbow,.009,.0072,7);
  b.rod('#e0764a',elbow,local([cx-.008,cy-.004,cz]),.0072,.011,7);
  const palm=local([cx,cy,cz]);
  b.ell(hermit?'#df9766':'#ee9470',...palm,hermit?.017:.023,hermit?.018:.022,hermit?.016:.019,10,7);
  for(let i=0;i<3;i++){
    const angle=.37+i*.46;
    b.ell('#ffe3ad',palm[0]+Math.cos(angle)*(hermit?.015:.021),palm[1]+Math.sin(angle)*(hermit?.017:.021),palm[2]+sign*.005,.0024,.0025,.0024,6,4);
  }
  const xsize=hermit?.023:.030,zsize=hermit?.013:.016;
  b.curve(hermit?'#edb886':'#ffc098',[
    local([cx+.005,cy+.003,cz+sign*zsize*.65]),
    local([cx+xsize*.68,cy+.003,cz+sign*zsize]),
    local([cx+xsize,cy+.003,cz+sign*zsize*.30])],hermit?.0045:.006,6,5);
  b.curve(color,[local([cx+.001,cy-.001,cz-sign*zsize*.55]),
    local([cx+xsize*.66,cy,cz-sign*zsize*.70]),
    local([cx+xsize*.87,cy+.001,cz-sign*zsize*.08])],hermit?.0045:.006,6,5);
  return {geometry:b.finish(),pivot};
}

function makeCrab() {
  const b=builder();
  b.ell('#d9502b',-.004,.048,0,.048,.031,.065,16,10);
  // Convex carapace with two broad lobes, marginal teeth and a raised seam.
  const g=new T.SphereGeometry(1,32,18),p=g.attributes.position;
  const coat=new T.Color('#ed542b'),flame=new T.Color('#ffb76f'),cols=[];
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.atan2(z,x);
    const ridge=1+.072*Math.cos(15*a)**6*Math.abs(z);
    const h=.059+y*.022+(1-y*y)*.002*Math.sin(3*a)+.003*Math.cos(5*z);
    p.setXYZ(i,x*.044*ridge,h,z*.066*ridge*(1+.12*x));
    const c=coat.clone().lerp(flame,.065+.24*(y+.5)+.22*Math.cos(z*15+x*2)**4);
    cols.push(c.r,c.g,c.b);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(cols,3));g.computeVertexNormals();b.add(g,'#ec7345');
  const edge=[];
  for(let i=0;i<=42;i++){
    const a=i/42*TAU,x=Math.cos(a),z=Math.sin(a),k=1+.065*Math.cos(15*a)**6*Math.abs(z);
    edge.push([x*.044*k,.059+.002*Math.sin(3*a)+.003*Math.cos(5*z),z*.066*k*(1+.12*x)]);
  }
  b.curve('#f79662',edge,.0026,50,5);
  for(const side of [-1,1]){
    b.curve('#ffc384',[[-.027,.072,.017*side],[-.008,.078,.028*side],[.013,.075,.035*side]],.00135,8,4);
    b.ell('#fff0ba',.012,.078,.012*side,.003,.002,.003,6,4);
  }
  b.ell('#ffcca0',.042,.041,0,.010,.014,.030,8,6);
  for(const s of [-1,1]){
    eye(b,.037,.098,s*.030,.0116,[.026,.065,s*.025]);
    b.ell('#e46854',.045,.052,s*.043,.004,.005,.009,6,4);
  }
  b.curve('#864d3b',[[.052,.046,-.014],[.055,.041,0],[.052,.046,.014]],.0018,7,4);
  // Two pale shell dimples, deliberately sparse so its orange silhouette reads.
  for(const s of [-1,1])b.ell('#ffbb8c',-.013,.077,s*.024,.008,.002,.005,6,4);
  return [{geometry:b.finish(),pivot:[0,0,0]},crabLegs(-1),crabLegs(1)];
}

function makeHermit() {
  const b=builder();
  // A ridged ammonite-like spiral. Growth rings are actual surface relief;
  // the two flanks share the same pitch and phase as the cream enamel inlay.
  const shell=new T.SphereGeometry(1,42,26),p=shell.attributes.position,colors=[];
  const chestnut=new T.Color('#95462b'),golden=new T.Color('#efad66');
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.atan2(y,x);
    const h=.5+.5*Math.cos(a*21+3*z*z+2.1*x),g=.5+.5*Math.cos(a-12*Math.hypot(x,y));
    const k=1+.045*h**3*(1-z*z)+.021*g;
    p.setXYZ(i,-.031+x*.061*k,.086+y*.064*k,.055*z*(1+.021*g));
    const c=chestnut.clone().lerp(golden,.11+.34*h+.28*g);
    colors.push(c.r,c.g,c.b);
  }
  shell.setAttribute('color',new T.Float32BufferAttribute(colors,3));shell.computeVertexNormals();b.add(shell,'#ac5f39');
  for(let i=0;i<4;i++){
    const a=.71+i*.49,points=[];
    for(let j=-4;j<=4;j++){
      const v=j*.16;
      points.push([-.031+.061*Math.cos(a)*Math.cos(v),.086+.064*Math.sin(a)*Math.cos(v),.055*Math.sin(v)]);
    }
    b.curve('#dc9c59',points,.0011,9,4);
  }
  b.ell('#d6ad7d',-.060,.108,-.007,.037,.037,.039,10,7);
  b.ell('#e2c38e',-.080,.119,-.008,.025,.027,.026,8,6);
  // A raised golden spiral faces both visible flanks of the shell. The rear
  // tip and forward aperture distinguish it from a crab carrying a round ball.
  for(const s of [-1,1]){
    const spiral=[];
    for(let i=0;i<=36;i++){
      const t=i/36,a=t*TAU*1.65,r=.004+.045*t;
      const x=-.034+Math.cos(a)*r,y=.089+Math.sin(a)*r;
      const nx=(x+.031)/.061,ny=(y-.086)/.064;
      const z=s*(.055*Math.sqrt(Math.max(.06,1-nx*nx-ny*ny))+.0015);
      spiral.push([x,y,z]);
    }
    b.curve('#f0d7a2',spiral,.0032,48,6);
  }
  const lip=new T.TorusGeometry(.031,.005,4,16);lip.scale(1,1.05,1);
  b.add(lip,'#edc68f',[.016,.040,0],[0,Math.PI/2,0]);
  b.ell('#cc865e',.032,.031,0,.041,.023,.038,10,7);
  b.ell('#eaaa77',.063,.044,0,.023,.022,.030,8,6);
  for(const s of [-1,1]){
    eye(b,.073,.078,s*.020,.0094,[.060,.054,s*.017]);
    b.curve('#bc6441',[[.072,.047,s*.013],[.086,.058,s*.020],[.098,.064,s*.031]],.0014,9,5);
    b.ell('#ffda9a',.098,.064,s*.031,.0023,.0023,.0023,6,4);
  }
  b.curve('#85583f',[[.085,.044,-.008],[.087,.040,0],[.085,.044,.008]],.0016,6,4);
  return [{geometry:b.finish(),pivot:[0,0,0]},crabLegs(-1,true),crabLegs(1,true)];
}

export function createShoreModelFactory() {
  const cache=new Map();
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.47,metalness:0});
  let disposed=false;
  function getTemplate(kind,variant) {
    const key=kind==='shell'?`shell-${variant}`:kind;
    if(cache.has(key))return cache.get(key);
    const entries=kind==='shell'?(variant?makeConch():makeScallop()):kind==='crab'?makeCrab():makeHermit();
    const box=new T.Box3();
    for(const e of entries)box.union(e.geometry.boundingBox.clone().translate(V(e.pivot)));
    const ref=restExtents[key],target=new T.Box3(V(ref.slice(0,3)),V(ref.slice(3)));
    const size=target.getSize(new T.Vector3()),scale=size.clone().divide(box.getSize(new T.Vector3()));
    for(const e of entries){
      e.pivot=V(e.pivot).sub(box.min).multiply(scale).add(target.min).toArray();
      e.geometry.scale(scale.x,scale.y,scale.z);
    }
    box.copy(target);
    // Radius includes each extremity and a small margin for articulated feet.
    const radius=Math.hypot(Math.max(Math.abs(box.min.x),Math.abs(box.max.x)),Math.max(Math.abs(box.min.z),Math.abs(box.max.z)))+.004;
    const bounds=Object.freeze({radius,halfHeight:size.y/2,length:size.x,width:size.z,height:size.y});
    const triangles=entries.reduce((sum,e)=>sum+e.geometry.attributes.position.count/3,0);
    const template={entries,bounds,triangles};cache.set(key,template);return template;
  }
  function create(kind,{variant=0,seed=0}={}) {
    if(disposed)throw new Error('Shore model factory has been disposed');
    if(!['shell','crab','hermit'].includes(kind))throw new Error(`Unknown shore model kind: ${kind}`);
    // Only two fixed shell variants; arbitrary seeds never allocate new caches.
    const v=kind==='shell'?(variant==='conch'||Math.abs(Math.trunc(Number(variant)||0))%2===1?1:0):0;
    const t=getTemplate(kind,v),root=new T.Group();root.name=`shore-${kind}${kind==='shell'?`-${v?'conch':'scallop'}`:''}`;
    const limbs=[];
    for(let i=0;i<t.entries.length;i++){
      const e=t.entries[i],mesh=new T.Mesh(e.geometry,material);mesh.position.fromArray(e.pivot);
      mesh.castShadow=true;mesh.receiveShadow=true;root.add(mesh);if(i>0)limbs.push(mesh);
    }
    root.userData.shoreModel={kind,variant:v,triangles:t.triangles,drawCalls:t.entries.length};
    const phase=(Number.isFinite(Number(seed))?Number(seed):0)*2.399963229728653;
    let previous=null,clock=phase,pace=0;
    function animate(time,speed=0) {
      if(kind==='shell')return;
      const movement=Math.min(1,Math.max(0,Number.isFinite(speed)?Math.abs(speed):0)/.065);
      const t=Number.isFinite(time)?time:0;
      if(previous===null||t<previous){clock=phase+t*1.5;pace=movement;}
      else{
        const dt=t-previous;
        pace+=(movement-pace)*(1-Math.exp(-dt*5));
        clock+=dt*(1.5+pace*5.5);
      }
      previous=t;
      for(let i=0;i<limbs.length;i++){
        const sign=i===0?-1:1;
        limbs[i].rotation.x=Math.sin(clock+i*Math.PI)*(.010+pace*.030);
        limbs[i].rotation.y=sign*Math.sin(clock*.72+i*Math.PI*.4)*(.012+pace*.040);
      }
    }
    return {root,animate,bounds:t.bounds,kind};
  }
  function dispose() {
    if(disposed)return;
    for(const t of cache.values())for(const e of t.entries)e.geometry.dispose();
    cache.clear();material.dispose();disposed=true;
  }
  return {create,dispose};
}
