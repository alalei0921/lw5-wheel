// The same felt sky is used by the public home and the local controller.
(() => {
  'use strict'
  const clouds = document.querySelector('.scene .clouds')
  const image = clouds?.querySelector('img[src$="balloon.webp"]')
  if (!image || document.getElementById('limenLaunch')) return

  const style = document.createElement('style')
  style.textContent = `
    /* Fit the original 970 × 525 image into its 94% × 95% box. Only the
       balloon and basket are interactive, not the surrounding clouds. */
    .phone .scene{container-name:limen-sky}
    .scene .clouds{container-type:size;top:max(calc(17% + var(--inset) * .64),calc(var(--inset) + clamp(88px,24cqw,125px)))}
    .limen-art{position:relative;width:min(94cqw,175.524cqh);aspect-ratio:970/525}
    .clouds .limen-art img{inset:0;width:100%;height:100%}
    .phone #limenLaunch{
      position:absolute;left:18%;top:6%;width:32.4%;height:83.5%;touch-action:manipulation;
      pointer-events:auto;cursor:pointer;border:0;background:transparent;padding:0;
      clip-path:polygon(0 37%,4% 24%,14% 13%,32% 4%,51% 0,70% 2%,87% 9%,97% 20%,100% 32%,
        95% 46%,85% 55%,79% 76%,82% 89%,78% 97%,55% 100%,42% 90%,39% 82%,29% 62%,14% 54%,4% 45%)
    }
    .phone #limenLaunch:focus-visible{background:#fff5bf55}
    /* The landscape layout normally hides this art. Fit it in the sky
       above the pets. On short screens leave the two header corners clear. */
    @container limen-sky (min-aspect-ratio:19/20){
      .scene .clouds{display:grid;inset:max(calc(var(--inset) + 112px),12cqh) 12% 55cqw 7%}
    }
    @container limen-sky (min-aspect-ratio:19/20) and (max-height:620px){
      .scene .clouds{height:min(24cqh,21cqw);inset:max(calc(var(--inset) + 6px),calc(76cqh - 55cqw)) 0 auto}
      .limen-art{translate:16% 0}
      .clouds .limen-art img{clip-path:polygon(17% 0,51% 0,51% 51%,46% 57%,45% 91%,36% 91%,32% 80%,29% 74%,25% 58%,17% 55%)}
    }
    @container limen-sky (min-aspect-ratio:19/20) and (max-width:455px){
      .scene .clouds{top:max(calc(var(--inset) + 55px),calc(76cqh - 55cqw))}
    }
    @container limen-sky (min-aspect-ratio:19/20) and (max-aspect-ratio:6/5) and (min-width:456px) and (max-height:620px){
      .scene .clouds{
        --header:calc(var(--inset) + clamp(88px,23cqw,116px));
        top:max(var(--header),calc(76cqh - 55cqw));
        height:min(24cqh,max(56px,calc(100cqh - 53cqw - var(--header))))
      }
    }
    @container limen-sky (min-aspect-ratio:27/20){
      .scene .clouds{top:0;height:18cqh}
    }
    #limenFilm{
      position:fixed;inset:0 auto auto 0;margin:0;border:0;background:#000;
      box-sizing:border-box;padding:0;
      width:100%;height:100%;max-width:none;max-height:none;
      overflow:hidden;overscroll-behavior:none;touch-action:none;user-select:none
    }
    #limenFilm::backdrop{background:#000}
    #limenFilm canvas{
      position:absolute;display:block;max-width:none;max-height:none;
      object-fit:cover;object-position:center;pointer-events:none;transform-origin:center
    }
    #limenFilm button{
      position:absolute;z-index:1;top:calc(8px + var(--inset,0px));right:calc(8px + var(--right,0px));
      height:44px;width:44px;padding:0;border:0;border-radius:50%;cursor:pointer;
      background:radial-gradient(#0005 45%,transparent 48%);color:#fffc
    }
    #limenFilm button:focus:not(:focus-visible){outline:none}
    #limenFilm button:focus-visible{outline:2px solid #ffffffb0;outline-offset:-6px}
    #limenFilm button::before,#limenFilm button::after{
      content:"";display:block;position:absolute;left:13px;top:21px;width:18px;height:1.5px;
      background:currentColor;border-radius:2px;transform:rotate(45deg)
    }
    #limenFilm button::after{transform:rotate(-45deg)}
    #limenFilm.loading::after{
      content:"";position:absolute;left:50%;top:50%;margin:-13px;
      width:24px;height:24px;border:1px solid #ffe1b444;border-top-color:#ffe1b4;
      border-radius:50%;animation:limen-wait 1s linear infinite
    }
    @keyframes limen-wait{to{transform:rotate(1turn)}}
    @media(prefers-reduced-motion:reduce){#limenFilm.loading::after{animation:none}}
  `
  document.head.append(style)
  const art = document.createElement('div')
  art.className = 'limen-art'
  const launch = document.createElement('button')
  launch.type = 'button'
  launch.id = 'limenLaunch'
  launch.setAttribute('aria-label', '热气球，播放实时动画')
  launch.setAttribute('aria-haspopup', 'dialog')
  clouds.removeAttribute('aria-hidden')
  art.append(image, launch)
  clouds.append(art)

  const film = document.createElement('dialog')
  film.id = 'limenFilm'
  film.setAttribute('aria-label', '热气球实时动画')
  const close = document.createElement('button')
  close.type = 'button'
  close.setAttribute('aria-label', '关闭短片')
  film.append(close)
  document.body.append(film)

  let playback, scoreBytes
  const bgm = document.getElementById('homeBgm')

  // The web view can resize independently of the screen, including while
  // the dialog is closed. Measure the visible area on this tap, not the sky
  // column or viewport units retained from a previous fold orientation.
  function trackLayout(current) {
    const viewport = window.visualViewport
    const events = new AbortController()
    const listen = (target, type) => target?.addEventListener(type, refresh, {signal: events.signal})
    let frame
    function fit() {
      if (playback?.canvas !== current || !film.open) return
      const w = viewport?.width || document.documentElement.clientWidth || innerWidth
      const h = viewport?.height || document.documentElement.clientHeight || innerHeight
      if (!(w > 0 && h > 0)) return
      film.style.left = (viewport?.offsetLeft || 0) + 'px'
      film.style.top = (viewport?.offsetTop || 0) + 'px'
      film.style.width = w + 'px'
      film.style.height = h + 'px'
      // Render under the status indicators. Only the close control needs
      // a safe inset. Convert screen axes to the actual camera axes.
      const turn = w / h <= .75
      const vw = turn ? h : w
      const vh = turn ? w : h
      const density = window.devicePixelRatio || 1
      playback.steering.layout(turn,vw)
      playback.width = vw * density
      playback.height = vh * density
      current.style.width = vw + 'px'
      current.style.height = vh + 'px'
      current.style.left = (w - vw) / 2 + 'px'
      current.style.top = (h - vh) / 2 + 'px'
      current.style.transform = turn ? 'rotate(90deg)' : 'none'
    }
    function refresh() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(fit)
    }
    for (const type of ['resize','orientationchange','pageshow']) listen(window, type)
    for (const type of ['resize','scroll']) listen(viewport, type)
    listen(document, 'fullscreenchange')
    listen(document, 'visibilitychange')
    const observer = window.ResizeObserver && new ResizeObserver(refresh)
    observer?.observe(document.documentElement)
    fit()
    refresh()
    return () => {
      events.abort()
      observer?.disconnect()
      cancelAnimationFrame(frame)
    }
  }

  // Only the current playback owns sensor listeners. Keep the attitude in
  // memory and project the back camera's optical axis onto the initial screen.
  function steering(s) {
    const signal=s.events.signal
    const rad=Math.PI/180
    const clamp=x=>Math.min(1,Math.max(-1,x))
    const output=[0,0]
    let right,up,headingAvailable
    let dx=0,dy=0,vx=0,vy=0
    let screenAngle, turned, span, settle=0, last
    let drag, suppressClick=false
    function reset(delay=0) {
      right=up=null
      dx=dy=0
      drag=null
      settle=performance.now()+delay
    }
    function layout(rotated,width) {
      const angle=screen.orientation?.angle ?? window.orientation ?? 0
      if(turned!==undefined && (turned!==rotated || angle!==screenAngle ||
          Math.abs(width/span-1)>.24)) reset(220)
      screenAngle=angle
      turned=rotated
      span=width
    }
    function orient(e) {
      if(signal.aborted || document.hidden || performance.now()<settle ||
          !Number.isFinite(e.beta) || !Number.isFinite(e.gamma)) return
      // W3C intrinsic Z-X'-Y'' rotation. Using a relative basis also covers
      // 359 -> 0 heading wrap and near-vertical portrait holds.
      const hasHeading=Number.isFinite(e.alpha)
      const a=hasHeading?e.alpha*rad:0,b=e.beta*rad,g=e.gamma*rad
      const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b),cg=Math.cos(g),sg=Math.sin(g)
      if(!right || headingAvailable!==hasHeading) {
        right=[ca*cg-sa*sb*sg,sa*cg+ca*sb*sg,-cb*sg]
        up=[-sa*cb,ca*cb,sb]
        headingAvailable=hasHeading
        dx=dy=0
        return
      }
      const x=-ca*sg-sa*sb*cg,y=-sa*sg+ca*sb*cg,z=-cb*cg
      const project=axis=>axis[0]*x+axis[1]*y+axis[2]*z
      const h=project(right),v=project(up)
      // Rotate from the natural device frame into the current film frame.
      const angle=(screenAngle+(turned?90:0))*rad
      const u=h*Math.cos(angle)-v*Math.sin(angle)
      const w=h*Math.sin(angle)+v*Math.cos(angle)
      const len=Math.hypot(u,w)
      const gain=len>0.009?Math.tanh((len-.009)*4.15)/len:0
      dx=u*gain
      dy=w*gain
    }
    async function allow() {
      try {
        if(!window.isSecureContext || !window.DeviceOrientationEvent) return
        const sensor=window.DeviceOrientationEvent
        if(typeof sensor.requestPermission==='function'){
          s.asking=true
          // This must execute synchronously in the actual launch gesture.
          if(await sensor.requestPermission()!=='granted') return
        }
        if(signal.aborted) return
        window.addEventListener('deviceorientation',orient,{passive:true,signal})
      } catch {
        // Denial and embedded views without sensors keep the automatic camera.
      } finally {
        s.asking=false
      }
    }
    document.addEventListener('visibilitychange',()=>reset(),{signal})
    window.addEventListener('orientationchange',()=>reset(240),{signal})
    screen.orientation?.addEventListener?.('change',()=>reset(240),{signal})

    // Drag the scene directly on an insecure LAN, desktop or denied sensor.
    // A drag also works with sensors enabled and blends back on release.
    film.addEventListener('pointerdown',e=>{
      if(!e.isPrimary || e.button!==0) return
      suppressClick=false
      if(e.target.closest('button')) return
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,x0:output[0],y0:output[1]}
      film.setPointerCapture?.(e.pointerId)
    },{signal})
    film.addEventListener('pointermove',e=>{
      if(!drag || e.pointerId!==drag.id) return
      let x=e.clientX-drag.x,y=e.clientY-drag.y
      if(!suppressClick && Math.hypot(x,y)<7) return
      suppressClick=true
      if(turned) [x,y]=[y,-x]
      const range=Math.max(74,span*.16)
      drag.targetX=clamp(drag.x0-x/range)
      drag.targetY=clamp(drag.y0+y/range)
    },{signal})
    for(const type of ['pointerup','pointercancel','lostpointercapture']) {
      film.addEventListener(type,e=>{if(e.pointerId===drag?.id)drag=null},{signal})
    }
    function sample(now) {
      // Two short exponential filters give frame-rate independent damping.
      const dt=last==null?16:Math.min(60,Math.max(0,now-last))
      last=now
      const k=1-Math.exp(-dt/(drag?36:68))
      vx+=((drag?.targetX??dx)-vx)*k
      vy+=((drag?.targetY??dy)-vy)*k
      output[0]+=(vx-output[0])*k
      output[1]+=(vy-output[1])*k
      return output
    }
    return {layout,allow,sample,ignoreClick:()=>suppressClick}
  }

  // The shader sources are embedded so the same app works on the isolated home LAN.
  function programs() {
    const common = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D noiseMap;
uniform vec2 size;
uniform float tFrame;
uniform vec2 look;
out vec4 outColor;
const float PI=3.14159265359, TAU=6.28318530718;
float sq(float x){return x*x;}
float g(float x){return exp(-x*x);}
float saturate(float x){return clamp(x,0.,1.);}
float sm(float a,float b,float x){
    float v=saturate((x-a)/((b==a)?1.e-6:(b-a)));
    return v*v*(3.-2.*v);
}
vec2 rot(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(c*p.x-s*p.y,s*p.x+c*p.y);}
vec2 spin(vec2 p){return vec2(.8*p.x+.6*p.y,-.6*p.x+.8*p.y);}
vec4 nv(vec2 p){
    vec2 i=floor(p),f=p-i;
    return textureLod(noiseMap,(i+f*f*(3.-2.*f)+.5)/1024.,0.);
}
float n(vec2 p){return nv(p).x;}
vec4 cloud(vec2 p){
    vec4 v=vec4(0.);
    float b=.51;
    for(int i=0;i<5;i++){
        v+=b*nv(p); b*=.52; p=spin(p)*2.08+17.3;
    }
    return v*1.029;
}
float n3(vec3 p){
    vec3 i=floor(p),f=p-i;
    f=f*f*(3.-2.*f);
    vec2 k=vec2(37,117);
    vec2 uv=(i.xy+f.xy+i.z*k+.5)/1024.;
    return mix(textureLod(noiseMap,uv,0.).y,textureLod(noiseMap,uv+k/1024.,0.).y,f.z);
}
vec4 hashcell(vec2 cell){return texelFetch(noiseMap,ivec2(cell)&ivec2(1023),0);}
vec3 stars(vec2 p,float px,float density,float seed,float show,float intensity){
    vec2 u=p*density+seed;
    vec4 h=hashcell(floor(u));
    vec2 local=(fract(u)-.14-.72*h.xy)/density;
    float r=.00029+.00059*pow(h.z,6.)+.00041*pow(h.w,28.);
    float radius2=r*r+px*px*.38;
    float r2=dot(local,local)/radius2;
    float mag=sm(1.-show,1.,h.w)*(.12+pow(h.z,10.)*3.4);
    float w=(exp(-r2)*r*r/radius2+.027*exp(-r2*.074))*mag;
    return mix(vec3(.37,.65,1.1),vec3(1,.72,.43),sm(.32,.91,h.x))*intensity*w;
}
vec3 firmament(vec2 p,float px){
    return stars(p,px,40.,73.,.28,2.2)+stars(spin(p),px,104.,87.,.33,1.3)
        +stars(p,px,228.,473.,.36,.64);
}
vec3 flare(vec2 uv,float s,vec3 tint){
    vec2 p=uv/s;
    float r=length(p);
    vec2 st=rot(p,.76);
    float diag=g(st.x/.0012)*g(st.y/.046)+g(st.y/.0012)*g(st.x/.047);
    float sun=.38*exp(-r*14.)+2.*exp(-r*80.)+13.*g(r/.009)+.45*diag;
    float streak=(.028*g(p.y/.0085)+.2*g(p.y/.0012))*exp(-abs(p.x)*4.);
    return tint*sun+mix(tint,vec3(.21,.47,1.15),.78)*streak;
}
`
    const rush = `// Each lane is a repeating stream of particles in cylindrical log-depth.
// Integrate across the beam width rather than sampling it repeatedly in time.
vec3 rush(vec2 dir,float radius,float px,float travel,float spinAngle,float warm){
    vec3 light=vec3(0.);
    float z=log(max(.001,radius)), phi=atan(dir.y,dir.x)/TAU+.5;
    for(int j=0;j<12;j++){
        float layer=float(j)*13./11., closeness=layer/14.;
        float lanes=floor(1443.-1354.*closeness);
        float a=fract(phi+(.01+.05*closeness)*spinAngle+.134*layer)*lanes;
        vec2 idx=vec2(floor(a),floor(layer*47.));
        vec4 grain=hashcell(idx);
        float u=(z-(.56+.85*grain.x)*travel)/2.85+grain.z;
        vec4 h=hashcell(idx+vec2(329.,floor(u)));
        float over=abs(fract(a)-.12-.76*h.x)*radius*TAU/lanes;
        float q=sq(closeness);
        float w=min(radius*.88*TAU/lanes*.14,.00042+.0028*q*q*h.y);
        float aa=sqrt(w*w+.45*px*px);
        float depth=(fract(u)-.5)*2.85;
        float trail=.041+.71*sq(h.w)+.23*q;
        float beam=exp(-abs(depth)*2.96/trail)*sm(-trail,.0,depth)*sm(.21*trail,.0,depth);
        beam+=.64*g(depth/(.053*trail));
        float illuminance=w/aa*beam*(g(over/aa)+.072*g(over/(4.4*aa)));
        vec3 shade=mix(vec3(.065,.33,1.12),vec3(1.25,.234,.023),sm(.42,.57,grain.y+(warm-.5)*.75));
        shade=mix(shade,vec3(1.),sq(sq(h.z))*.92);
        float strength=.041+.71*sq(sq(grain.w))*grain.w+4.3*sq(sq(sq(sq(h.z))));
        light+=illuminance*strength*shade*sm(.022+q*.126,.11+q*.49,radius);
    }
    return light*1.12;
}
`
    const ocean = `// SHOT 01   |   Syzygy
struct Sun {
    vec2 c;
    float radius, seconds, bead;
    vec2 tip;
};
vec3 eclipse(vec2 uv, Sun s, float aa, bool reflected){
    vec2 p=(uv-s.c)/s.radius;
    float r=max(.0002,length(p)), d=r-1.;
    vec2 dir=p/r;
    float a=max(.00056,aa/s.radius);
    float tt=s.seconds;
    float x=length(uv-s.tip);
    float arc=saturate(dot(dir,normalize(vec2(.50,.86))));
    float fire=.32+.59*pow(saturate(.5+.5*dir.y),2.1)+.85*pow(arc,24.)+.28*dir.x;
    vec3 hot=vec3(1,.355,.081), pale=vec3(.37,.66,.99);
    vec3 tint=mix(pale,hot,sm(-.8,-.09,dir.x+dir.y*.52));
    float profile=exp(-max(0.,d)*6.)*sm(-.008-a*.4,.004+a*.4,d);
    vec3 col=tint*fire*(.093*profile+.016*exp(-abs(d)*2.65));
    float flicker=.7+.48*n(dir*24.+.23*tt);
    if(!reflected && d>-.15 && d<1.5){
        vec2 u=dir*(1.0+.23*d)+vec2(.05,-.1)*tt;
        vec4 f=cloud(dir*7.3+vec2(tt*.1,.04*tt)+.34*p);
        vec2 w=dir+(.006+.05*max(0.,d))*(f.zw-.5)*2.;
        float stream=cloud(93.*w+rot(p,.8)*2.+.2*tt).x;
        float haze=(.42+f.g)*(.11+2.*pow(stream,1.9)+2.3*sq(f.r));
        col+=tint*fire*haze*profile*.155;
        vec2 contour=u*vec2(37,39)+(f.xy-.5)*4.;
        float plumes=cloud(contour).g;
        float z=max(0.,d);
        float wisps=exp(-z*(51.-43.*f.y))*(.04+sq(sm(.37,.73,plumes)));
        col+=hot*fire*(3.6*wisps+.11*haze*exp(-z*18.))*sm(-.001,.003,d);
        flicker*=.49+1.4*n(rot(dir,.05*tt)*195.);
    }
    float l=max(.0021,a*.77);
    float core=(.025/l)*g(d/l);
    float edge=.32*exp(-abs(d)*150./(1.+16.*a))+.12*exp(-abs(d)*48.);
    col+=(tint+.16)*flicker*fire*(edge+core);
    col+=hot*fire*.035*exp(-abs(d)*10.);
    if(reflected){
        col+=vec3(1,.60,.235)*s.bead*(10.8*g(x/.036)+.8*g(x/.12));
    }else{
        vec3 glint=flare(uv-s.tip,.96+.4*s.bead,vec3(1,.65,.27));
        col+=glint*(.11+2.16*s.bead);
        col+=s.bead*vec3(1,.41,.18)*.042*exp(-x*4.8);
    }
    return col;
}
float ridge(float x,float seed){
    float a=.5,v=0.;
    for(int i=0;i<10;i++){
        float u=n(vec2(x,seed));
        v+=a*(.74*u+.26*(1.-abs(2.*u-1.)));
        x=x*2.11+2.3; a*=.546;
    }
    return v;
}
vec3 skies(vec2 uv, Sun s,float aa,bool reflected){
    float y=max(0.,uv.y);
    float dist=length(uv-s.c);
    vec3 dusk=mix(vec3(.009,.024,.048),vec3(.0006,.0023,.0065),sm(.0,.53,y));
    vec3 fog=vec3(.17,.29,.41)*(.17+.6*exp(-abs(uv.x)*2.))*exp(-y*8.7);
    vec3 haze=vec3(.83,.298,.071)*(.58+1.08*s.bead)*exp(-abs(uv.x)*5.5-y*10.0);
    vec3 sky=dusk+fog+haze;
    float outside=sm(-aa,aa,dist-s.radius);
    float clouds=1.;
    if(!reflected && (outside>0. || y<.32)) {
        vec2 w=uv+vec2(.005*s.seconds,0);
        vec4 h=cloud(w*vec2(2.7,6.8)+vec2(38.3,30.1));
        vec2 streak=w*vec2(2.62,24.5)+vec2(42.17,62.5)+2.23*h.rb;
        vec4 k=cloud(streak);
        float v=sm(.32,.72,.52*k.b+.29*k.g+.35*h.g);
        clouds=mix(.32,1.45,v);
        sky*=mix(.5,1.45,v);
        sky+=vec3(.012,.033,.051)*pow(v,4.)*exp(-y*2.8);
        sky+=firmament(uv+.001*s.seconds,aa)*sm(.10,.41,y)*(.61-.46*v);
    }
    sky=mix(vec3(.00032,.00081,.00142)+.05*fog+.062*haze,sky,outside);
    sky+=eclipse(uv,s,aa,reflected);
    if(!reflected) {
        float atm=exp(-y*22.);
        sky+=atm*(fog*.6+haze*.37)*clouds;
        if(y<.36){
            for(int j=0;j<3;j++) {
                float layer=float(j);
                float xx=uv.x+.016*look.x*layer*(1.-sm(3.1,4.,s.seconds))+s.seconds*(.001+layer*.003);
                float w=sm(.2,.98,abs(xx)+.065*layer);
                float h=ridge(xx*(2.4+layer*.96)+8.*layer+6.,72.34+layer*20.);
                float high=(.024+.36*w)*(h*.92+.03)-layer*.026;
                vec3 mountain=vec3(.004,.009,.019)*(.9-layer*.4)+fog*.5*exp(-layer*1.53)+haze*(.66-.236*layer);
                mountain+=(fog+.23*haze)*exp(-y*50.)*.3;
                sky=mix(sky,mountain,sm(-aa,aa,high-uv.y));
            }
        }
    }
    return sky;
}
// Wind waves plus steeper capillary ripples. The band limit scales with view distance.
float water(vec2 p,float t,float footprint,int count){
    p*=vec2(.57,1.)*.75;
    float v=0., b=.69;
    vec2 velocity=vec2(.31,-.77)*t;
    float freq=1.;
    for(int i=0;i<count;i++){
        float weight=sm(1.12,.25,freq*footprint);
        if(weight<.001)break;
        float a=nv(p+velocity).y;
        float c=nv(p-velocity*.79+31.35).z;
        float f=.61*a+.39*c;
        v+=weight*b*(f-.52+.82*sq(f-.5));
        p=spin(p)*2.08+18.1;
        velocity=rot(velocity,.78)*1.387;
        freq*=2.08;
        b*=.405;
    }
    return v;
}
// Bracket only the displacement bands, then interpolate the two residuals.
// A continuous hit distance keeps highlights from snapping between depth bins.
float oceanHit(vec3 eye,vec3 ray,float t,float px,float height,float margin){
    float invY=1./max(.0005,-ray.y);
    float lo=(eye.y-margin)*invY,hi=(eye.y+margin)*invY;
    float a=margin,b=-margin;
    if(eye.y*invY>430.)return eye.y*invY;
    for(int j=0;j<6;j++){
        float d=.5*(lo+hi);
        vec3 pt=eye+d*ray;
        float delta=pt.y-height*water(pt.xz,t,px*d,4);
        if(delta>0.){lo=d;a=delta;}
        else{hi=d;b=delta;}
    }
    return mix(lo,hi,a/max(.00001,a-b));
}
// A symmetric triangular stencil needs three height evaluations for both slopes.
vec3 oceanNormal(vec2 p,float t,float fp,float eps,float height){
    vec2 k=vec2(.8660254,-.5);
    float a=water(p+eps*k,t,fp,6);
    float b=water(p+eps*vec2(-k.x,k.y),t,fp,6);
    float c=water(p+vec2(0.,eps),t,fp,6);
    vec2 slope=height*vec2(k.x*(a-b),c-.5*(a+b));
    return normalize(vec3(-slope.x,1.5*eps,-slope.y));
}
vec3 seaScene(vec2 uv,float px,float t){
    float accel=pow(sm(2.8,4.3,t),3.);
    float dive=sm(3.12,4.04,t);
    float focal=.99+4.33*accel;
    float tilt=.034+.084*sm(-.3,3.12,t)+.155*dive;
    vec2 p=rot(uv,-.009*sin(t*1.45)-accel*.32)/focal+vec2(0,tilt);
    // Pan the actual view ray. The sea hit and its reflection follow the new eye.
    vec2 pan=look*(1.-sm(3.1,4.,t));
    p+=pan*vec2(.159,.079)/focal;
    float aa=px/focal;
    Sun s;
    s.seconds=t;
    s.radius=.206+.0175*t+.047*accel;
    s.c=vec2(.012*sin(.86*t),.068+.195*sm(-.21,3.4,t));
    s.bead=.041+.079*g((t-1.54)/.139)+.81*g((t-2.5)/.259)+.4*g((t-2.52)/.075)+1.43*dive;
    s.tip=s.c+s.radius*rot(vec2(1,0),1.47-.223*t);
    vec3 col;
    if(p.y>=0.)col=skies(p,s,aa,false);
    else{
        vec3 ray=normalize(vec3(p,1));
        vec3 eye=vec3(.47*t+.16*pan.x,1.11-.24*sin(t*1.7),t*2.92+accel*18.);
        float dist=oceanHit(eye,ray,t,aa,1.,.55);
        vec2 coord=eye.xz+ray.xz*dist;
        float fp=aa*dist;
        vec3 norm=oceanNormal(coord,t,fp,.011+fp*.94,1.);
        vec3 ref=reflect(ray,norm);
        vec2 sc=vec2(ref.x,abs(ref.y))/max(.22,ref.z);
        float fres=.064+.91*pow(saturate(1.+dot(norm,ray)),4.2);
        vec3 spec=skies(sc,s,.009+min(fp*.083,.032),true);
        float shape=sm(.0,.048,ref.y);
        vec3 body=vec3(.00027,.0018,.0038)+vec3(.002,.0081,.014)*sm(.009,.23,eye.y+dist*ray.y);
        col=spec*(.26+fres*.92)*mix(.15,1.,shape)+body;
        vec3 horizon=vec3(.016,.041,.067)+vec3(.38,.163,.053)*exp(-abs(p.x)*5.);
        col=mix(col,horizon,sm(70.,430.,dist)*.91);
    }
    float ingress=sm(3.41,3.93,t);
    float r=length(p-s.c)/s.radius;
    col*=1.-ingress*sm(1.1,.45,r);
    col*=1.-sm(3.84,4.,t);
    return col;
}
`
    const passage = `vec3 tunnel(vec2 uv,float px,float t){
    float u=t-4.;
    float sprint=sm(-.36,1.64,u);
    float collapse=sm(1.52,1.86,u);
    float go=2.48*u+3.15*u*u;
    vec2 center=vec2(.045*sin(4.4*u),.031*sin(5.4*u-.38))*(1.-collapse);
    // Steering banks the passage and moves the vanishing point, then eases
    // back to the axis of the next cut.
    vec2 steer=look*sm(-.4,.03,u)*(1.-collapse);
    center+=vec2(.207,.139)*steer;
    vec2 p=uv-center;
    float r=max(1.e-5,length(p));
    float z=log(r)-go*.61;
    float spinAngle=.048*go+.42*sm(-.32,1.66,u)-.35*r+.095*steer.x*r;
    vec2 dir=rot(p/r,spinAngle);
    float warm=sm(.81,-.16,u)+.17*g((u-1.4)/.31)+.16*dir.x;
    vec3 c=rush(dir,r,px,go,spinAngle,warm);
    vec3 vapor=vec3(0.);
    for(int j=0;j<3;j++){
        float depth=float(j);
        float lz=z-.092*depth*go;
        vec2 d=rot(dir,.255*lz+.5*depth);
        vec4 h=cloud(d*3.3+vec2(21.5*depth,lz));
        vec2 x=(d+.24*h.rb)*vec2(19.3,21.1);
        vec4 v=cloud(x+vec2(lz,49.*depth));
        vec4 k=cloud(d*146.+3.38*h.bg+2.32*v.xy+vec2(21.*depth,lz*4.8));
        float color=sm(.19,.72,h.g+.46*warm-.265);
        vec3 tint=mix(vec3(.033,.32,.89),vec3(.85,.19,.03),color);
        float body=sm(.36,.92,.45*v.x+.23*v.z+.31*h.b+.14*k.y);
        float streaks=(.42+.83*v.x)*(.12+1.47*k.x);
        float gate=exp(-2.82*abs(lz+.54*go+1.9-.55*depth+1.64*(h.r-.5)));
        vapor+=(.12*sq(body)+.026*body+.81*gate*pow(body,3.5))*streaks*tint;
    }
    float phase=sm(-.38,.44,u);
    float core=.082+.039*cos(4.5*u);
    float lensRadius=core*(1.-collapse);
    float detail=sm(lensRadius*.81,lensRadius+.19,r);
    c=(c+vapor*.74*detail)*(.93+.57*sprint);
    vec3 copper=vec3(1,.33,.062),ice=vec3(.15,.64,1);
    vec3 tint=mix(ice,copper,warm);
    float halo=exp(-abs(r-lensRadius)*34.);
    float stream=cloud(dir*9.+.5*z).y;
    c+=tint*halo*pow(stream*1.2,4.f)*(.08+.45*phase);
    c+=tint*(.034*exp(-4.*r)+.59*g((r-lensRadius)/.0028))*stream;
    c*=sm(.82*lensRadius,lensRadius+.0001,r);
    float flash=sm(.79,1.635,u);
    float downbeat=g((u-.016)/.064);
    c*=1.+.39*downbeat;
    c+=copper*.15*downbeat*g((r-lensRadius)/.051);
    vec3 source=flare(p,.46+flash*1.6,vec3(.58,.83,1.));
    c+=source*(.018+1.16*flash*flash);
    c+=ice*(.33*exp(-r*5.f)+.16*g(p.y/.019)*g(p.x/.42))*flash;
    c*=sm(1.835,1.52,u);
    c+=vec3(.34,.66,1.)*g((u-1.765)/.048)*g(p.x/.44)*g(p.y/.0024)*.84;
    return c;
}
`
    const lens = `// SHOT 03   |   Null geodesics. Lengths are measured in Schwarzschild radii.
// In the ray's orbital plane, u=1/r obeys u'' + u = 3 u² / 2.
// March in polar angle up to each crossing of the equatorial sheet.
float grav(float u){ return u*(1.5*u-1.); }
vec2 orbit(vec2 s,float span,int steps){
    float h=span/float(steps);
    for(int j=0;j<steps;j++){
        float u=s.x,v=s.y;
        float a=grav(u), b=grav(u+.5*h*v);
        float c=grav(u+.5*h*(v+.5*h*a));
        float d=grav(u+h*(v+.5*h*b));
        s.x=u+h*(v+h*(a+b+c)/6.);
        s.y=v+h*(a+2.*b+2.*c+d)/6.;
        if(s.x>1.01||s.x<0.)break;
    }
    return s;
}
float dust(vec3 p,int count){
    float total=0., a=.52;
    // Replace subpixel octaves by their expected value.
    for(int j=0;j<5;j++){
        if(j>=count) break;
        total+=a*n3(p);
        p=p.yzx*2.12+vec3(15.46,3.41,6.06);
        a*=.535;
    }
    if(count>5) total+=.5*a;
    if(count>6) total+=.5*a*.535;
    return total;
}
vec3 cosmos(vec3 ray,float aa,float t) {
    vec3 u=ray*2.5+vec3(5.1,34,9.27);
    float arm=dot(ray,normalize(vec3(.34,.91,-.07)));
    float value=dust(u,5);
    float h=arm-.45*(value-.5);
    vec3 coord=u*3.58+vec3(.7,.5,.4)*value*3.9;
    float ext=dust(coord,7);
    float structure=dust(u*11.6+2.2*ext,6);
    float ridges=exp(-abs(h+.082-.32*(ext-.55))*5.8)*sm(.18,.97,value);
    float body=(.19+.94*sm(.32,.76,structure))*sq(sm(.26,.82,ext));
    float band=g(h*3.64)*.18+g(h*1.4)*.048+.008;
    vec3 bg=vec3(.00051,.00116,.00253);
    vec3 smoke=mix(vec3(.058,.26,.48),vec3(.53,.74,.87),sm(.39,.81,structure));
    bg+=smoke*(.038+body)*band*(.18+.72*value);
    bg+=vec3(.075,.122,.162)*ridges*sq(ext);
    vec2 st=ray.xy/(1.+abs(ray.z))+.1*t;
    vec3 star=firmament(st*1.85,aa)+stars(st,aa,601.,99.,.45,.47);
    star+=stars(spin(st),aa,896.,52.,.5,.23);
    bg+=star*(.24+.74*sm(.41,.77,ext))*(.24+1.93*ridges);
    return bg*.44;
}
// Differential rotation, stretched magnetic filaments and orbiting bright knots.
vec4 plasma(float r,vec2 dir,float phase,float impact,float inc,float t,int order,float filterWidth) {
    if(r<2.21 || r>32.)return vec4(0);
    vec2 pos=vec2(dir.x*sin(phase),-cos(phase)/cos(inc));
    float omega=pow(3./max(3.,r),1.5);
    float age=t*1.09;
    float spinAngle=age*omega+2.3*log(r);
    vec2 q=rot(pos,spinAngle);
    vec4 f=cloud(3.52*q+vec2(r*.74,.21*r)+33.23);
    vec2 v=rot(q,(f.r-.5)*.37+.075*r);
    float x=r+.183*(f.b-.5)+.058*(f.g-.5);
    vec4 lanes=cloud(vec2(4.71*x,17.73)+v*1.52);
    vec4 tiny=cloud(vec2(x*24.,42)+v*7.44+lanes.zy*.53);
    vec4 hot=cloud(q*8.66+vec2(2.18*r,0)+1.26*f.yw);
    float flecks=mix(n(vec2(87.*x,24)+v*14.6+tiny.rg),.5,sm(.003,.02,filterWidth));
    float turbulent=1.33*(f.r-.5)+.83*(hot.z-.51)+1.88*(lanes.r-.51)
                   +.94*(tiny.b-.52)*(1.-sm(.014,.095,filterWidth))+.21*(flecks-.5);
    float rings=exp2(turbulent*2.82);
    rings=mix(rings,1.2,sm(.018,.235,filterWidth)*.68);
    float inner=sm(2.24,3.43,x);
    float outerFade=sm(29.,9.,x);
    float energy=inner*outerFade*pow(3.62/r,3.36);
    float forwardRate=-impact*dir.x*cos(inc)/(r*sqrt(2.*(r-1.)));
    float gain=pow(clamp(sqrt(1.-1.5/r)/(1.-forwardRate),.26,1.6),3.);
    float temp=saturate(.36+.75*energy+.45*forwardRate-.18*log(r/4.)+.12*turbulent);
    vec3 heat=mix(vec3(.94,.117,.017),vec3(1.08,.46,.121),sm(.0,.71,temp));
    heat=mix(heat,vec3(1,.812,.535),sm(.63,1.,temp));
    vec3 lit=heat*(.17+.96*rings)*energy*(.32+1.22*gain);
    float line=exp2(-abs(r-2.93)*24.);
    lit+=vec3(1,.4,.116)*line*(.71+.74*gain);
    float opacity=inner*outerFade*(.12+.84*sm(21.,4.,r))*(.52+.46*sm(.28,1.19,rings));
    lit*=.414;
    if(order>0)lit*=.35;
    return vec4(lit,opacity);
}
vec3 lens(vec2 p,float scale,float px,float inc,float t,float roll){
    float rp=max(1e-5,length(p));
    const float bc=2.59807621;
    vec2 D=p/rp;
    float b=rp*bc/scale;
    float aa=px*bc/scale;
    float first=atan(sin(inc),-D.y*cos(inc));
    vec2 s=vec2(0.,1./max(b,.001));
    vec3 col=vec3(0.);
    float trans=1.;
    for(int k=0;k<3;k++){
        s=orbit(s,k==0?first:PI,11);
        if(s.x>1.||s.x<=.000001)break;
        float r=1./s.x;
        vec4 hit=plasma(r,D,first+float(k)*PI,b,inc,t,k,aa*r/max(.00001,b));
        col+=hit.rgb*trans;
        trans*=1.-hit.a;
        if(trans<.012)break;
    }
    float e=abs(b-bc);
    float ring=exp(-e*7.)*.063+.15*exp(-e*46.)+.12*g(e/(.008+aa));
    col+=vec3(1,.345,.074)*ring*(.49+.71*sq(.5-.5*D.x))*trans;
    if(b>bc){
        float q=bc/b;
        float angle=atan(rp*1.61)-(-log(max(1.e-7,1.-q))-.2302*q-.16*q*q);
        vec2 skyD=rot(D,-.62*roll);
        vec3 ray=vec3(skyD*sin(angle),cos(angle));
        ray.xz=rot(ray.xz,.034*t-.094*look.x);
        ray.yz=rot(ray.yz,.06*look.y);
        vec3 bg=cosmos(ray,px*(1.+.52/max(.12,e)),0.);
        col+=bg*trans*sm(0.,.23,e);
    }
    float atmo=.016*exp(-abs(p.y+.255*scale)/(.22*scale))*exp(-rp/(2.35*scale));
    col+=vec3(1,.267,.045)*atmo;
    return col;
}
vec3 holeScene(vec2 uv,float px,float t){
    float dt=t-6.;
    float fast=exp(-dt*1.83);
    float f=sm(0.,5.,dt);
    float scale=.150+.075*(1.-f)+.128*fast;
    float roll=-.33+.76*fast+.132*f;
    float inc=.103+.107*fast+.012*f;
    vec2 center=vec2(.057*fast,.014+.074*f);
    // One consistent orbit across the 9 s handoff. Change the lens angle
    // and background ray, keeping the critical curve in the composition.
    vec2 orbitView=look*sm(6.,6.6,t)*sm(13.98,13.3,t);
    inc+=.070*orbitView.y;
    roll+=.095*orbitView.x;
    vec2 p=rot(uv-center+orbitView*vec2(.112,.071),roll);
    vec3 col=lens(p,scale,px,inc,dt,roll);
    col*=1.+1.34*exp(-dt*8.);
    return col;
}
`
    const world = `// 04 · A polar dive through the orbiting luminous sheet
vec3 diveScene(vec2 uv,float px,float t){
    if(t<=9.)return holeScene(uv,px,t);
    float s=t-9., dt=t-6.;
    float f=sm(0.,5.,dt),fast=exp(-dt*1.83);
    float tilt=sm(.1,4.47,s);
    float push=pow(saturate(sm(.48,5.76,s)),3.);
    float scale=.150+.075*(1.-f)+.128*fast+.125*tilt+1.84*push*push;
    float roll=-.33+.76*fast+.132*f-1.15*tilt-2.68*push;
    float inc=.103+.107*fast+.012*f+1.20*tilt;
    vec2 center=vec2(.057*fast-.089*sin(tilt*TAU),(.014+.074*f)*(1.-tilt));
    // One consistent orbit across the 9 s handoff. Change the lens angle
    // and background ray, keeping the critical curve in the composition.
    vec2 orbitView=look*sm(6.,6.6,t)*sm(13.98,13.3,t);
    inc+=.070*orbitView.y;
    roll+=.095*orbitView.x;
    vec2 p=rot(uv-center+orbitView*vec2(.112,.071),roll);
    vec3 c=lens(p,scale,px,inc,dt,roll);
    float r=length(p);
    float seed=sm(2.47,4.88,s);
    float blast=sm(4.52,5.0,s);
    c+=flare(p,.12+.94*seed+1.65*blast,vec3(.63,.81,1.))*(.04*seed+1.1*blast);
    c+=vec3(.13,.47,.91)*(seed*.011+blast*1.7)*exp(-5.4*r);
    if(s>2.9) c+=rush(rot(p/max(1.e-6,r),.47*r),r,px,4.25*s*s/5.,s,.68)
        *sm(2.9,4.8,s)*.14;
    return c;
}
vec3 jewelStars(vec2 coord,float px,float t) {
    vec3 d=normalize(vec3(coord,1));
    d.xy=rot(d.xy,.35);
    vec3 c=cosmos(d,px,0.)*.67;
    vec3 u=vec3(coord*2.68,17.8);
    float filaments=dust(u,6);
    float lane=g((coord.y+.1+coord.x*.37+.52*(filaments-.5))*4.5);
    float v=dust(u*7.61+filaments*3.33,6);
    float n1=dust(u*12.05+1.3*v,5);
    float k=(.01+.97*lane)*(sm(.37,.94,v)+.08)*sm(.27,.84,filaments);
    c+=k*mix(vec3(.046,.092,.23),vec3(.58,.192,.106),sm(.39,.81,n1));
    c+=firmament(coord*1.18,px)*(.31+.85*k);
    return c;
}
// Translucent ring optical depth. Adjacent gaps have different widths.
float iceDensity(float r,float width) {
    // Attenuate fine ice lanes as the tilted ring plane becomes edge-on.
    float v=.47*mix(n(vec2(13.6*r,18)),.5,sm(.034,.132,width))
           +.28*mix(n(vec2(73.*r,32)),.5,sm(.007,.025,width))
           +.16*mix(n(vec2(245.*r,37)),.5,sm(.002,.008,width))
           +.18*mix(n(vec2(559.*r,16)),.5,sm(.0009,.0035,width));
    float lanes=sm(1.26,1.35,r)*sm(2.52,2.32,r)*(.36+.61*sm(1.33,1.82,r));
    lanes+=.49*sm(1.52,1.65,r)*sm(2.029,2.016,r);
    lanes*=1.-.94*sm(2.016,2.022,r)*sm(2.115,2.089,r);
    lanes*=1.-.81*g((r-1.74)/.008);
    lanes*=1.-.9*g((r-2.3)/.016);
    lanes+=.43*g((r-2.529)/.014)+.27*g((r-1.16)/.012);
    return lanes*(.13+1.11*sm(.17,.83,v));
}
vec3 gasWorld(vec3 nrm,vec3 N,vec3 sun,float t,float glance,float px){
    vec3 pt=nrm;
    float inc=atan(-N.z,N.y);
    pt.yz=rot(pt.yz,inc);
    pt.xz=rot(pt.xz,t*.052);
    vec3 pos=pt*vec3(2.9,5.,2.9)+vec3(6,4,12);
    float storm=dust(pos,5);
    float layers=dust(pt*12.74+3.65*storm,6);
    float wisps=dust(pt*34.21+3.85*layers+storm,5);
    float h=pt.y+.033*(storm-.5)+.016*(layers-.5)+.009*(wisps-.5);
    vec4 flow=cloud(vec2(h*24.7+3.22,12.35+storm*.52+layers*.33));
    float fine=n(vec2(h*441.,7.31));
    float clouds=sm(.34,.8,.58*flow.g+.28*layers+.22*wisps+.06*fine);
    vec3 col=mix(vec3(.017,.089,.155),vec3(.27,.65,.78),clouds);
    col=mix(col,vec3(.77,.72,.57),sm(.52,.87,flow.r)*sm(.28,.64,wisps));
    col+=vec3(.41,.69,.76)*pow(sm(.36,.92,layers),3.2);
    float mu=dot(nrm,sun);
    float k=-dot(nrm,N)/dot(sun,N);
    float shadow=k>0.?iceDensity(length(nrm+sun*k),px*2.):0.;
    float transmission=exp(-3.55*shadow);
    col*=.0024+.68*pow(saturate(mu),.76)*transmission;
    col+=vec3(.013,.089,.25)*exp(-abs(mu)*6.)*transmission;
    col+=vec3(.017,.094,.17)*pow(saturate(1.-glance),3.)*(.055+1.72*sm(-.25,.78,mu));
    return col;
}
vec3 satellite(vec2 p,float rad,vec3 light,vec3 bg,float t,float px){
    float r=length(p)/rad;
    if(r>1.11)return bg;
    vec3 nrm=vec3(p/rad,-sqrt(saturate(1.-r*r)));
    float shade=max(dot(light,nrm),0.);
    nrm.xz=rot(nrm.xz,.07*t);
    float clouds=dust(nrm*4.+3.2,7);
    float col=pow(max(0.,clouds*1.8),3.8)*shade;
    vec3 c=vec3(.0008,.0016,.0039)+vec3(.44,.35,.26)*col;
    return mix(bg,c,sm(1.+px/rad,1.-px/rad,r))+
        vec3(.32,.54,.71)*.41*g((r-1.)/.017)*shade;
}
// Orbiting fragments. A rough ellipsoid is clipped by planes of a tumbling
// crystal, then the illuminated faces are roughened at finer scales.
vec3 shard(vec3 bg,vec2 delta,float radius,float seed,float t,float px){
    if(any(greaterThan(abs(delta),vec2(radius*1.2))))return bg;
    vec2 p=rot(delta/radius,.91*seed+.79*t);
    vec2 aspect=vec2(.79+.17*sin(seed),.92+.16*cos(seed));
    p/=aspect;
    float rr=dot(p,p);
    if(rr>1.18)return bg;
    float base=sqrt(saturate(1.-rr));
    float z=-base,zExit=base;
    vec3 norm=vec3(p,z);
    for(int j=0;j<13;j++){
        vec3 m=normalize(hashcell(vec2(j+3,seed*91.)).xyz-.5);
        m.yz=rot(m.yz,1.25*t);
        if(abs(m.z)<.00001)continue;
        float h=(.70+.18*cos(seed*1.81+float(j))-dot(m.xy,p))/m.z;
        if(m.z<0. && h>z) {z=h;norm=m;}
        if(m.z>0.)zExit=min(zExit,h);
    }
    vec3 point=vec3(p,z);
    float rocks=dust(point*6.+seed,5);
    float aa=min(.24,.67*px/radius);
    float margin=min(zExit-z+(rocks-.5)*.23,1.-rr+(rocks-.5)*.31);
    if(margin<=-aa)return bg;
    vec3 light=normalize(vec3(.95,.45,.37));
    norm.xy=rot(norm.xy,-.91*seed-.79*t);
    vec4 grit=cloud(p*22.+rocks*1.1);
    norm=normalize(norm+.57*(grit.xyz-.52));
    float diffuse=max(0.,dot(light,norm));
    vec3 c=vec3(.0014,.0026,.0044)+vec3(.13,.34,.51)*sq(rocks)*(.10+.17*norm.y);
    c+=vec3(1.,.71,.39)*diffuse*sq(rocks)*1.38*(.13+grit.x);
    c+=vec3(.2,.61,.88)*g((rr-1.)/.1)*.37*diffuse;
    return mix(bg,c,sm(.16,1.,radius/px)*sm(-aa,aa,margin));
}
vec3 passageIce(vec3 bg,vec2 uv,float px,float t){
    for(int k=0;k<2;k++){
        float side=k==0?-1.:1.;
        float tau=t-(k==0?16.65:18.62);
        if(tau< -1.82||tau>.85)continue;
        vec2 p=rot(uv,k==0?-.04:.154);
        p.y+=(k==0?.04:-.19);
        vec3 col=bg;
        for(int i=0;i<5;i++){
            float depth=float(i)*.16;
            float scale=(.026+.12*depth)/max(.22,1.-tau*.72);
            vec2 disp=(p-vec2(.16*side,.03))*vec2(1.,1.37)/scale;
            disp.x-=tau*side*(3.+depth*12.)+.74*float(i);
            disp.y-=tau*(3.-depth*1.3)+3.41*float(i);
            vec4 h=hashcell(floor(disp)+vec2(764,92*i));
            vec2 delta=fract(disp)-.22-.56*h.zw;
            float r=.014+.21*pow(h.x,12.);
            if(h.g<.44&&abs(delta.x)<r*1.13&&abs(delta.y)<r*1.13) {
                vec3 piece=shard(col,delta,r,h.y*331.,t,px/scale);
                col=mix(col,piece,exp(-abs(p.y)*7.)*.86);
            }
        }
        vec2 hero=vec2(side*(.61+1.99*tau),.089+tau*.58);
        float size=(k==0?.163:.102)*exp(tau*1.55);
        col=shard(col,p-hero,size,k==0?65.:46.,t,px);
        col=shard(col,p-hero+vec2(side*.24,.15),size*.34,22.+float(k),t,px);
        col=shard(col,p-hero+vec2(-side*.28,-.078),size*.41,118.+float(k),t,px);
        bg=mix(bg,col,sm(-1.82,-.35,tau)*sm(.78,.28,tau));
    }
    return bg;
}
vec3 planetScene(vec2 uv,float px,float t){
    float dt=t-14.;
    float fly=sm(.0,6.8,dt);
    float advance=sm(2.79,6.25,dt);
    // Distinct depths for sky, moons, planet and foreground fragments.
    vec2 pan=look*vec2(.128,.085);
    vec2 center=vec2(-.24+.43*fly,-.028-.42*advance)-pan;
    float roll=-.242+.48*sm(0.,5.94,dt)+.071*look.x;
    float inc=.285-.487*sm(.2,4.65,dt)+.084*look.y;
    float d=4.6-1.32*fly-1.34*advance;
    float focal=1.33+.43*fly;
    vec3 eye=vec3(0,0,-d);
    vec2 p=rot(uv-center,roll);
    vec3 ray=normalize(vec3(p,focal));
    vec3 N=vec3(0,cos(inc),-sin(inc));
    vec3 sun=normalize(vec3(.89,.48,.49-.48*fly));
    vec2 starfield=rot(uv+.31*pan,-.092*dt)+vec2(.062,-.015)*dt;
    float minD=length(cross(eye,ray));
    float face=-dot(eye,ray);
    float depth=1.e4;
    float glow=saturate(.49+.57*dot(normalize(vec3(p,.00001)),sun));
    float aa=.58*px*d/focal;
    vec3 c=vec3(0.);
    if(minD>1.-aa){
        c=jewelStars(starfield,px,t)*.63;
        c=satellite(uv+.67*pan-vec2(.443-.045*dt,.283-.016*dt),.064+.0031*dt,sun,c,dt,px);
        c=satellite(uv+.52*pan-vec2(.762-.055*dt,.165-.021*dt),.016+.0007*dt,sun,c,dt,px);
    }
    if(minD<1.+aa){
        float glance=sqrt(saturate(1.-minD*minD));
        depth=face-glance;
        vec3 normal=normalize(eye+ray*depth);
        c=mix(c,gasWorld(normal,N,sun,dt,glance,aa),sm(1.+aa,1.-aa,minD));
    }
    float air=exp(-abs(minD-1.)*66.)*.21+exp(-abs(minD-1.)*319.)*.5+.051*exp(-abs(minD-1.)*12.);
    c+=vec3(.12,.61,1.13)*air*(.042+2.77*pow(glow,3.5));
    float plane=dot(N,ray);
    if(abs(plane)>1.e-6){
        float z=-dot(N,eye)/plane;
        vec3 loc=eye+z*ray;
        float r=length(loc);
        if(z>0. && z<depth && r>1.11 && r<2.64){
            float rings=iceDensity(r,px*z/(focal*max(.0001,abs(plane))));
            float shadow=dot(sun,loc)<0.?sm(.91,1.08,length(cross(loc,sun))):1.;
            float scatter=dust(loc*39.+dt*.24,3);
            vec3 albedo=mix(vec3(.29,.46,.65),vec3(1.21,.75,.371),sm(.3,.95,rings));
            vec3 ice=albedo*(.005+shadow*(.058+.085*scatter+.31*rings*rings));
            float thick=1.-exp(-1.33*rings/(.34+abs(plane)));
            c=mix(c,ice,thick);
            c+=vec3(1.,.58,.27)*.084*rings*shadow;
        }
    }
    return passageIce(c,uv+1.48*pan,px,t);
}
`
    const edge = `// 06 · First light skimming the upper cloud deck
vec3 edgeScene(vec2 uv,float px,float t) {
    float s=t-20.;
    float f=sm(-.15,4.1,s), w=sm(1.66,4.0,s);
    vec2 p=rot(uv+look*vec2(.143,.096),.36*(1.-.86*f)+.047*look.x);
    float rad=1.83+1.97*f;
    vec2 co=p+vec2(0,rad-.16+.288*f);
    float r=length(co);
    float h=r-rad;
    vec2 spot=vec2(.37-.32*f,-.014-.091*f+.069*w);
    float dist=length(p-spot);
    vec3 c=vec3(0.);
    if(h>=0.){
        c=jewelStars(p-.062*look+vec2(.34+.058*s,.21-.19*f),px,t)*.56;
        c=satellite(p-.032*look-vec2(-.436-.056*s,.479-.21*f),.082,normalize(vec3(.74,-.44,.57)),c,t,px);
    }
    float halo=g((p.x-spot.x)/(.244+.21*w));
    float exposure=sm(.16,3.94,s);
    vec3 glow=mix(vec3(.03,.23,1.),vec3(1.29,.326,.036),halo*(.46+.54*exposure));
    vec3 blue=vec3(.068,.37,.86);
    vec3 hot=vec3(1.,.46,.137);
    float dawn=.18+.82*exposure;
    vec3 atm=glow*exp(-abs(h)*18.4)*(.137+.29*dawn+.73*halo*dawn);
    atm+=mix(blue,hot,halo*dawn)*(.53*g(h/.009)+2.6*g(h/max(.0026,.68*px))+.23*g(h/.021));
    if(h<0.){
        vec3 norm=vec3(co/rad,-sqrt(max(.0,1.-sq(r/rad))));
        norm.xz=rot(norm.xz,-.069*s);
        vec3 u=norm*rad*3.96+vec3(1.4,6.88,.23*s);
        float deck=dust(u,6);
        float billow=dust(u*3.37+2.92*deck,6);
        float vapor=dust(u*11.26+2.1*billow+1.64*deck,5);
        float cirrus=dust(u*48.12+1.37*billow,4);
        float amount=sm(.27,.8,.36*deck+.41*billow+.31*vapor+.11*cirrus);
        float sparkle=(.28+sq(cirrus)*1.66)*amount;
        vec3 dark=vec3(.0009,.0022,.0052);
        vec3 snow=mix(vec3(.011,.067,.143),vec3(.492,.604,.77),sq(amount));
        c=dark+snow*sparkle*(.009+(.27+.41*dawn)*exp(h*12.));
        float streak=exp(-abs(spot.x-p.x)*6.);
        float flash=exp(h*6.)*(.073+.81*streak)*dawn;
        c+=vec3(1,.25,.061)*flash*(.074+.92*sparkle)*sq(amount);
        c+=blue*.143*g(h/.077)*(.23+.77*amount);
    }
    c+=atm;
    float direct=sm(-.067,.054,spot.y-(.16-.288*f));
    c+=hot*exp(-5.3*dist)*(.069+.79*direct)*dawn;
    c+=flare(p-spot,.82+2.04*direct,vec3(1.,.58,.214))*(direct*.94+2.77*sq(sq(w)));
    c+=vec3(1.32,.91,.53)*sm(.072,.0,dist)*12.*direct;
    return c;
}
`
    const home = `// Thin meteors echo the metallic notes from the opening.
vec3 fallingStar(vec2 p, vec2 origin, vec2 travel, float t, float px) {
    if(t<=0. || t>=1.)return vec3(0.);
    vec2 x=p-(origin+travel*t);
    vec2 dir=normalize(travel);
    float a=dot(x,dir), b=dot(x,vec2(dir.y,-dir.x));
    float size=max(.00072,.60*px);
    float bri=sm(.0,.34,t)*sm(1.,.66,t);
    float core=g(length(x)/(.00138+px*.35))*2.21;
    float tail=sm(-.21,0.,a)*sm(.0009,0.,a)*g(b/size)*.48;
    return vec3(.72,.85,1.04)*bri*(core+tail+.12*g(length(x)/.006));
}
// Homecoming. Folded sheets of emission seen at changing elevations.
// Green in their lower atmosphere, violet in their rarefied upper portions.
vec3 curtains(vec2 uv,float t,bool reflectOnly){
    if(uv.y<.051)return vec3(0.);
    float x=uv.x*(1.+.21*uv.y)-.16*uv.y;
    float y=uv.y/sqrt(1.+sq(uv.x));
    vec3 col=vec3(0.);
    for(int j=0;j<3;j++){
        float f=float(j);
        if(reflectOnly && j>1)break;
        float a=x+.059*t*(1.-.7*f)+3.69*f;
        vec4 u=nv(vec2(2.13*a+13.73,1.69-.17*t));
        vec4 v=nv(vec2(5.2*a-.27*t,25.6+u.x*1.3));
        float k=a+.108*(u.y-.5)+.05*(v.z-.5);
        vec4 w=nv(vec2(k*14.4+2.,31.3+.34*t));
        float crest=.268+.12*sin(3.15*a-2.31+f*5.4-.29*t)+.049*sin(7.4*k+1.8);
        crest+=.092*(u.r-.5)+.049*(v.g-.5)+.014*(w.a-.5);
        crest*=1.-.155*f;
        float h=(y-crest)/max(.08,crest);
        float span=.68+.4*v.r+.48*u.a;
        vec4 ray=nv(vec2(k*57.-t*.3,55.4+.26*t));
        vec4 b=nv(vec2(k*195.,41.4+.22*t));
        float striations=.37+.54*ray.y+.38*b.z+.72*w.g;
        float energy=sq(.33+.85*v.z+.09*w.r)*(.52+u.z);
        float strength=(reflectOnly?1.4:striations)*energy*exp(-f*.54);
        float body=sm(-.062,.09,h)*exp(-max(0.,h)*3.1/span);
        float veil=.17*exp(-abs(h)*4.);
        vec3 tint=mix(vec3(.007,.93,.57),vec3(.009,.358,.98),sm(.0,.69,h+.12*f));
        tint=mix(tint,vec3(.59,.125,1.),sm(.35,.99,h));
        col+=(body+veil)*tint*strength;
    }
    return col*.18*sm(.051,.15,uv.y);
}

vec3 afterlight(vec2 p,vec2 sun,float t,float px,bool reflected){
    float y=max(.0,p.y);
    float r=length(p-sun);
    vec3 sky=mix(vec3(.016,.039,.084),vec3(.001,.003,.012),sm(.0,.37,y));
    vec3 violet=vec3(.134,.04,.08)*exp(-6.69*y-1.08*abs(p.x));
    vec3 warm=vec3(1,.255,.061)*(.58+.43*exp(-t*.29))*exp(-4.4*abs(p.x-sun.x)-13.4*y);
    vec3 cool=vec3(.057,.144,.214)*exp(-y*21.);
    if(!reflected){
        vec4 k=cloud(p*vec2(3.,19.)+vec2(52.8+.026*t,82.71));
        vec4 h=cloud(p*vec2(2.,33.)+1.6*k.zy+2.98);
        float cirrus=sm(.3,.78,.37*k.r+.63*h.y);
        sky*=.71+cirrus*.54;
        sky+=firmament(p+vec2(.004*t,.039),px)*sm(.085,.31,y)*(.32+.16*h.z);
        sky+=vec3(.007,.021,.042)*sq(h.r)*sm(.22,.51,y);
        sky+=fallingStar(p,vec2(-.91,.556),vec2(.65,-.314),(t-.64)/.85,px);
        sky+=fallingStar(p,vec2(.8,.565),vec2(-.58,-.232),(t-3.36)/.71,px);
        violet*=.42+.85*cirrus;
        warm*=.91+.31*cirrus;
    }
    sky+=violet+warm+cool;
    sky+=curtains(p,t,reflected)*(.57+.77*sm(-.2,3.79,t));
    vec3 gold=vec3(1.,.397,.099);
    sky+=gold*(.52*exp(-r*12.)+1.62*exp(-r*50.));
    float rr=.027;
    sky+=vec3(6.,4.05,1.57)*sm(rr+px,rr-px,r);
    if(!reflected && y<.38){
        vec3 mist=warm+cool+.34*violet;
        for(int j=0;j<3;j++) {
            float layer=float(j);
            float xx=p.x+.014*look.x*layer+.004*t*(1.+layer);
            float w=sm(.2,.98,abs(xx)+.065*layer);
            float h=ridge(xx*(2.4+layer*.96)+8.*layer+6.,72.34+layer*20.);
            float high=(.024+.36*w)*(h*.92+.03)-layer*.026;
            vec3 mountain=vec3(.003,.008,.017)*(.9-layer*.4)+mist*.49*exp(-layer*1.69);
            mountain+=mist*exp(-y*50.)*.18;
            sky=mix(sky,mountain,sm(-px,px,high-p.y));
        }
    }
    if(!reflected)sky+=flare(p-sun,.8,gold)*.27;
    return sky;
}
vec3 homeScene(vec2 uv,float px,float time){
    float t=time-24.;
    float tilt=.144+.033*sm(0.,6.,t);
    // A raised camera reveals more of the overhead aurora.
    vec2 p=rot(uv,.002*sin(t*.8))+vec2(0,tilt)+look*vec2(.15,.124);
    vec2 sun=vec2(.05-.008*t,.044-.0049*t);
    if(p.y>=0.)return afterlight(p,sun,t,px,false);
    vec3 ray=normalize(vec3(p,1));
    vec3 eye=vec3(3.3-.173*t+.18*look.x,1.44-.05*cos(t*1.34),21.8+.76*t);
    float speed=1.2+t*.43;
    float d=oceanHit(eye,ray,speed,px,.54,.43);
    float fp=px*d;
    vec3 norm=oceanNormal(eye.xz+ray.xz*d,speed,fp,.014+fp*.97,.54);
    vec3 ref=reflect(ray,norm);
    vec2 sc=vec2(ref.x,abs(ref.y))/max(.22,ref.z);
    float fres=.21+.81*pow(saturate(1.+dot(norm,ray)),4.7);
    vec3 spec=afterlight(sc,sun,t,.021+min(.05*fp,.03),true);
    vec3 body=vec3(.00081,.0027,.0068)+vec3(.002,.005,.011)*sm(.009,.14,eye.y+d*ray.y);
    vec3 col=spec*fres*.61*mix(.22,1.,sm(.0,.062,ref.y))+body;
    vec3 horizon=vec3(.016,.041,.067)+vec3(.38,.163,.053)*exp(-abs(p.x)*5.);
    return mix(col,horizon,sm(76.,432.,d)*.91);
}
`
    const vertex = `#version 300 es
      out vec2 st;
      void main(){
        st=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
        gl_Position=vec4(st*2.-1.,0.,1.);
      }`
    const transport = `
      // Store square-root compressed highlights for devices with only RGBA8 targets.
      vec4 encodeLight(vec3 c){
        c=clamp(c,0.,60.);
        return vec4(sqrt(c/(1.+c)),1.);
      }
      vec3 sampleLight(sampler2D src, vec2 uv){
        vec3 v=texture(src,uv).rgb;
        return v*v/max(vec3(.012),1.-v*v);
      }`
    function shot(body, expression) {
      return common + body + transport + `
        void main(){
          // Keep the camera isotropic. A squarer screen opens up the view
          // above and below, trading a small amount of the far sides for scale.
          float extra=clamp((32./15.)*size.y/size.x-1.,0.,1.5);
          float framing=tFrame<6.?.41:(tFrame<14.?.32:(tFrame<20.?.72:.54));
          float t=tFrame, px=(1.+framing*extra)/size.y;
          vec2 uv=(gl_FragCoord.xy-size*.5)*px;
          vec3 c=vec3(0.);
          ${expression}
          c+=vec3(.77,.86,1.)*1.13*g((t-14.)/.159);
          c+=vec3(1.,.75,.44)*.75*g((t-23.934)/.218);
          outColor=encodeLight(c);
        }`
    }
    const worlds = rush + lens + world
    const post = common + transport + `
      in vec2 st;
      uniform sampler2D image, diffusion;
      uniform vec2 scale;
      vec3 sceneAt(vec2 p){
        vec2 pad=.5/size;
        return sampleLight(image,clamp(p,pad,1.-pad)*scale);
      }`
    const bloom = post + `
      uniform vec2 stepUV;
      uniform bool horizontal;
      vec3 tap(float d){
        vec2 uv=st+d*stepUV;
        if(!horizontal) return sampleLight(image,uv);
        vec3 c=sceneAt(uv);
        return c*(.22+.78*sm(.08,.83,max(max(c.r,c.g),c.b)));
      }
      void main(){
        vec3 b=tap(0.)*.17;
        b+=(tap(-1.34)+tap(1.34))*.145;
        b+=(tap(-3.35)+tap(3.35))*.118;
        b+=(tap(-6.)+tap(6.))*.085;
        b+=(tap(-10.)+tap(10.))*.045;
        b+=(tap(-16.)+tap(16.))*.022;
        outColor=encodeLight(b);
      }`
    const finish = post + `
      void main(){
        vec2 d=st-.5;
        float r2=dot(d,d);
        // Very mild chromatic separation. Preserve the fine blue and red star trails.
        vec2 fringe=d*(.00015+r2*.0008);
        vec3 c=sceneAt(st);
        c.r=sceneAt(st+fringe).r;
        c.b=sceneAt(st-fringe).b;
        c+=sampleLight(diffusion,st)*.35;
        c*=1.05-.82*r2;
        c=pow(clamp((c*(2.51*c+.035))/(c*(2.43*c+.59)+.14),0.,1.),vec3(.4545));
        c=vec3(.008,.011,.019)+c*vec3(.996,.99,.982);
        vec2 grain=hashcell(floor(gl_FragCoord.xy)+vec2(747,291)*floor(tFrame*60.)).xy;
        c+=(grain.x+grain.y-1.)*(.007+.008*c.g*(1.-c.g)*4.);
        outColor=vec4(c*sm(29.97,28.75,tFrame),1.);
      }`
    return {vertex, fragments:[
      shot(ocean, 'c=seaScene(uv,px,t);'),
      shot(ocean+ rush+ passage, 'c=seaScene(uv,px,t)+tunnel(uv,px,t)*sm(3.6,4.,t);'),
      shot(rush+ passage, 'c=tunnel(uv,px,t);'),
      shot(worlds, 'c=diveScene(uv,px,t);'),
      shot(worlds, 'c=planetScene(uv,px,t);'),
      shot(worlds+edge, 'c=edgeScene(uv,px,t);'),
      shot(ocean+home, 'c=homeScene(uv,px,t);'),
      bloom,finish
    ]}
  }

  // Reproduce the original Metal renderer's seeded mt19937 noise, byte for byte.
  function noiseBytes() {
    const mt = new Uint32Array(624)
    mt[0] = 0x6c696d65
    for (let i=1;i<624;i++) mt[i] = Math.imul(1812433253,mt[i-1] ^ mt[i-1]>>>30) + i
    const image = new Uint32Array(1024*1024)
    for (let i=0,j=0;i<image.length;i++,j=j===623?0:j+1) {
      const bits = (mt[j]&0x80000000) | (mt[(j+1)%624]&0x7fffffff)
      let x=mt[j]=mt[(j+397)%624] ^ bits>>>1 ^ (bits&1?0x9908b0df:0)
      x^=x>>>11
      x^=(x<<7)&0x9d2c5680
      x^=(x<<15)&0xefc60000
      image[i]=x^(x>>>18)
    }
    return new Uint8Array(image.buffer)
  }

  function createRenderer(canvas, gl) {
    const {vertex, fragments}=programs()
    const asyncCompile=gl.getExtension('KHR_parallel_shader_compile')
    const TEX=gl.TEXTURE_2D, FB=gl.FRAMEBUFFER
    function shader(type, source) {
      const s=gl.createShader(type)
      gl.shaderSource(s,source)
      gl.compileShader(s)
      return s
    }
    const vs=shader(gl.VERTEX_SHADER,vertex)
    const passes=fragments.map(src=>{
      const program=gl.createProgram(), fs=shader(gl.FRAGMENT_SHADER,src)
      gl.attachShader(program,vs)
      gl.attachShader(program,fs)
      gl.linkProgram(program)
      return {program,fs}
    })
    function texture(unit,w,h,bytes) {
      gl.activeTexture(gl.TEXTURE0+unit)
      const tex=gl.createTexture()
      gl.bindTexture(TEX,tex)
      for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(TEX,p,bytes?gl.REPEAT:gl.CLAMP_TO_EDGE)
      for(const p of [gl.TEXTURE_MAG_FILTER,gl.TEXTURE_MIN_FILTER]) gl.texParameteri(TEX,p,gl.LINEAR)
      gl.texImage2D(TEX,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,bytes)
      return tex
    }
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.BLEND)
    gl.disable(gl.DITHER)
    const noise=texture(0,1024,1024,noiseBytes())
    let targets=[], disposed=false, level=0, nextCheck=0, lastTime=-1, stable=0
    let total=0, slow=0, n=0
    const scales=[1,.88,.76,.65,.54,.45,.36]
    const limit=Math.min(2688,gl.getParameter(gl.MAX_TEXTURE_SIZE))
    function cleanupTargets(){
      for (const item of targets) {
        gl.deleteTexture(item.tex)
        gl.deleteFramebuffer(item.fb)
      }
      targets=[]
    }
    function resize(w,h) {
      cleanupTargets()
      canvas.width=w
      canvas.height=h
      for(let i=0;i<3;i++){
        const width=i?Math.ceil(w/4):w, height=i?Math.ceil(h/4):h
        const tex=texture(1,width,height,null), fb=gl.createFramebuffer()
        gl.bindFramebuffer(FB,fb)
        gl.framebufferTexture2D(FB,gl.COLOR_ATTACHMENT0,TEX,tex,0)
        if(gl.checkFramebufferStatus(FB)!==gl.FRAMEBUFFER_COMPLETE) throw Error('Limen framebuffer')
        targets.push({tex,fb,width,height})
      }
      gl.bindFramebuffer(FB,null)
      level=w*h>4000000?2:w*h>2050000?1:0
      total=slow=n=stable=nextCheck=0
      lastTime=-1
    }
    // Measure actual presentation intervals. Reduce only the scene resolution,
    // so the display buffer, grain, safe area and final image remain pixel-aligned.
    function adapt(ms) {
      const gap=ms-lastTime
      if(lastTime>=0 && gap>0 && gap<200){
        n++
        total+=gap
        if(gap>23) slow++
      }
      lastTime=ms
      if(n<10 || ms<nextCheck) return
      const mean=total/n
      if(mean>20 && slow>=3) {
        // A precise 30 Hz system cap should not keep forcing quality down.
        const limited=slow===n && Math.abs(mean-1000/30)<1.1
        if(!limited || level<2) level=Math.min(scales.length-1,level+(mean>42?2:1))
        stable=0
      } else if(mean<18.5 && slow<=1) {
        if(++stable>=3){ level=Math.max(0,level-1); stable=0 }
      } else stable=0
      total=slow=n=0
      nextCheck=ms+300
    }
    function bind(unit,tex) {
      gl.activeTexture(gl.TEXTURE0+unit)
      gl.bindTexture(TEX,tex)
    }
    function pass(index,output,w,h) {
      const p=passes[index]
      gl.useProgram(p.program)
      gl.bindFramebuffer(FB,output ? output.fb : null)
      gl.viewport(0,0,w,h)
      return p
    }
    const paint=()=>gl.drawArrays(gl.TRIANGLES,0,3)
    function draw(t,ms=t*1000,w=canvas.width,look=[0,0],h=canvas.height) {
      // Use the same scale on both axes. Limit memory on large foldables,
      // leaving the display plane at native resolution on the Duo.
      const factor=Math.min(1,limit/Math.max(w,h),Math.sqrt(5100000/(w*h)))
      const width=Math.max(1,Math.round(w*factor)), height=Math.max(1,Math.round(h*factor))
      if(!targets.length || canvas.width!==width || canvas.height!==height) resize(width,height)
      adapt(ms)
      const [scene,bx,by]=targets
      const rw=Math.max(1,Math.round(width*scales[level]))
      const rh=Math.max(1,Math.round(height*scales[level]))
      const index=t<3.6?0:t<4?1:t<6?2:t<14?3:t<20?4:t<24?5:6
      const p=pass(index,scene,rw,rh)
      gl.uniform2f(p.size,rw,rh)
      gl.uniform1f(p.tFrame,t)
      gl.uniform2f(p.look,look[0],look[1])
      paint()
      const b=pass(7,bx,bx.width,bx.height)
      gl.uniform2f(b.size,rw,rh)
      gl.uniform2f(b.scale,rw/width,rh/height)
      gl.uniform1i(b.horizontal,1)
      gl.uniform2f(b.stepUV,.0014*rh/rw,0)
      bind(1,scene.tex)
      paint()
      gl.bindFramebuffer(FB,by.fb)
      gl.uniform1i(b.horizontal,0)
      gl.uniform2f(b.stepUV,0,.00105)
      bind(1,bx.tex)
      paint()
      const f=pass(8,null,scene.width,scene.height)
      gl.uniform2f(f.scale,rw/width,rh/height)
      gl.uniform2f(f.size,rw,rh)
      gl.uniform1f(f.tFrame,t)
      bind(1,scene.tex)
      bind(2,by.tex)
      paint()
    }
    function ready() {
      if(gl.isContextLost()) throw Error('Limen context unavailable')
      if(asyncCompile && passes.some(p=>!gl.getProgramParameter(p.program,asyncCompile.COMPLETION_STATUS_KHR))) return false
      for(const p of passes) {
        if(!gl.getProgramParameter(p.program,gl.LINK_STATUS))
          throw Error(gl.getShaderInfoLog(p.fs)||gl.getProgramInfoLog(p.program)||'Limen shader link failed')
        gl.useProgram(p.program)
        for (const name of ['size','tFrame','look','scale','stepUV','horizontal']) p[name]=gl.getUniformLocation(p.program,name)
        for (const [name,unit] of [['noiseMap',0],['image',1],['diffusion',2]]) gl.uniform1i(gl.getUniformLocation(p.program,name),unit)
        gl.deleteShader(p.fs)
      }
      gl.deleteShader(vs)
      // Force the driver's first-use compilation before starting the audio clock.
      resize(128,60)
      for (const [i,t] of [1,3.86,4.7,9.8,16,22,26].entries()) {
        const p=pass(i,targets[0],32,15)
        gl.uniform2f(p.size,32,15)
        gl.uniform1f(p.tFrame,t)
        paint()
      }
      gl.bindFramebuffer(FB,null)
      gl.flush()
      return true
    }
    function dispose(){
      if(disposed) return
      disposed=true
      cleanupTargets()
      gl.deleteTexture(noise)
      for(const p of passes) gl.deleteProgram(p.program)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
    return {draw,ready,dispose}
  }

function lowPower(canvas){
 const w=canvas.width=1280,h=canvas.height=600,c=canvas.getContext('2d',{alpha:false}),
 m=document.createElement('canvas'),o=m.getContext('2d'),{sin:S,cos:C,PI:P,exp:E,abs:A}=Math
 m.width=w;m.height=h
 const grad=(g,...a)=>{a.forEach((v,i)=>g.addColorStop(i/(a.length-1),v));return g},
 fill=(v,x=-640,y=-300,b=w,d=h)=>{c.fillStyle=v;c.fillRect(x,y,b,d)},
 rad=(x,y,r,...a)=>grad(c.createRadialGradient(x,y,0,x,y,r),...a),
 glow=(x,y,r,v)=>fill(rad(x,y,r,v,v.slice(0,7)+'00'),x-r,y-r,r*2,r*2),
 disk=(x,y,r,v)=>{c.fillStyle=v;c.beginPath();c.arc(x,y,r,0,2*P);c.fill()},
 star=(x,y,r)=>{glow(x,y,r,'#ff913966');glow(x,y,r*.31,'#ffcd7bba');disk(x,y,r*.056,'#fffce6')},
 sat=(x,y,r)=>disk(x,y,r,rad(x-r*.42,y+r*.25,r*1.45,'#040912','#0a1931','#20517b','#bcf6ff')),
 fade=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
 return {dispose(){m.width=0},draw(t,ms,width,look=[0,0]){
 const [pan,lift]=look
 let seed=712,R=()=>((seed=seed*16807%2147483647)/2147483647),i,j,x,y,r,q
 c.save();c.translate(640,300)
 let end=t>=24,u=end?t-24:t,l=end?86+20*fade(u/6):20+55*fade(t/3),z=end?0:fade(t-3)**4
 l+=lift*(end?72:43)
 fill(grad(c.createLinearGradient(0,-300,0,l),'#030817',end?'#212653':t<4?'#152749':'#0b1327',end?'#87486e':t<4?'#9cb3d1':'#03050c'))
 if(end)glow(0,l,530,'#ff746d88')
 for(i=0;i<1450;i++){
  x=(R()*1320+t*2+1320-26*pan)%1320-660;y=(R()*600+600+16*lift)%600-300;r=R()**6*1.9+.55
  fill(i%4?'#d7ecff99':'#fddba5bd',x,y,r,r)
 }
 if(t<4||end){
  x=(end?30-u*4.8:0)-90*pan
  if(end){
   let g=grad(c.createLinearGradient(0,-225,0,7),'#4232da00','#346dba3a','#0ac5bd78','#38ffd000')
   for(j=0;j<2;j++)for(i=-640;i<640;i+=2){
    c.save();c.globalAlpha=(.54+R()*.46)/(1+j);c.translate(i,l-141-63*S((i+87*pan)*.006+t*.55+3*j)-23*S(i*.012-t*.59)-9*S(i*.034+t))
    fill(g,0,-225,2,232);c.restore()
   }
   for(let [a,b,d,e,v] of [[-546,334,390,188,(u-.64)/.85],[480,339,-348,139,(u-3.36)/.71]])if(v>0&&v<1){
    c.save();c.translate(a+d*v-90*pan,l-b+e*v);c.rotate(Math.atan2(e,d));c.globalAlpha=fade(v*3)*fade((1-v)*3)
    fill(grad(c.createLinearGradient(-124,0,0,0),'#fff0','#fff'),-124,0,124,1.4);glow(0,0,9,'#e0faff');c.restore()
   }
   star(x,l-26+3*u,275)
  }else{
   c.save();c.translate(x,0);r=124+t*11+600*z;y=l-44-115*fade(t/3.2)
   glow(0,y,r*1.8,'#ffb45f');glow(0,y,r*1.35,'#fffccd')
   for(i=0;i<880;i++){
    q=P*(1+i/880);let a=1+.27*R()**2*(.61+.39*S(q*13+t))
    c.beginPath();c.moveTo(r*C(q),y+r*S(q));c.lineTo(r*a*C(q),y+r*a*S(q));c.strokeStyle='#ffd28436';c.stroke()
   }
   disk(0,y,r+2,'#ffecc2');disk(0,y,r,grad(c.createLinearGradient(0,y-r,0,l),'#02040a','#14111a','#564652'))
   q=1.47-.223*t;let tip=C(q)*r;star(tip,y-S(q)*r,92+109*E(-20*(t-2.5)**2));c.restore();x+=tip
  }
  for(j=0;j<3;j++){
   c.beginPath();c.moveTo(-640,l)
   for(i=-640;i<=640;i+=3)c.lineTo(i,l-Math.max(0,A(i+(80+8*j)*pan)-105)*(.35-.072*j+.053*S((i+90*pan)/41+j)+.022*S(i/13+j)+R()*.023))
   c.lineTo(640,l);c.fillStyle=['#293049','#161b2e','#070b15'][j];c.fill()
  }
  l=Math.round(l);fill('#050915',-640,l);o.drawImage(canvas,0,0)
  c.globalAlpha=.41
  for(i=0;i<300-l;i++){
   q=2+i*.15
   c.drawImage(m,0,300+l-i*.8+q*(.7*S(i*.36+t*4)+R()-.5)-10,w,1,-640-q*2+q*S(i+t),l+i,w+q*4,1)
   for(j=0;j<3;j++){
    let a=R()-.5
    c.globalAlpha=(.25+.22*S(i*.5-4*t+j))*(1-1.9*A(a))
    fill('#ffce91',x+(65+1.12*i)*a+q*C(i+t+j),l+i,3+q*.67,1)
   }
   c.globalAlpha=.41
  }
 }else if(t<6){
  c.translate(124*pan,-84*lift);c.rotate(t*.31+.09*pan)
  for(i=0;i<1250;i++){
   q=R()*6.28;r=48+770*((R()+t*(.6+R()))%1)**2
   c.beginPath();c.moveTo(r*C(q),r*S(q));c.lineTo(r*1.4*C(q+.05),r*1.4*S(q+.05))
   c.strokeStyle=R()<t-4?'#7ecaff99':'#ff914577';c.lineWidth=.4+R()**6*3;c.stroke()
  }
  glow(0,0,530*fade(t-4.7)+5,'#8fe6ff')
 }else if(t<20){
  let b=t<14,v=t-(b?6:14),f=fade(v/6),d=fade((v-3)/4.5),k=E(-v*1.83)
  if(!b){sat(266-v*27-46*pan,-170+10*v+33*lift,38+2*v);c.translate(-144+258*f,17+252*d)}
  c.translate(-72*pan,48*lift);c.rotate(.085*pan);c.rotate(b?-.31+.76*k-2.2*d:-.24+.48*f)
  r=b?134-44*f+77*k+72*d+598*d**5:178+143*f+257*d
  glow(0,0,r*1.98,b?'#ff761b':'#44c4ff')
  if(b){disk(0,0,r,'#fff5cf');disk(0,0,r-2,'#030307')}
  for(j=0;j<2;j++){
   if(j&&!b)sat(0,0,r)
   c.globalCompositeOperation='lighter'
   for(i=0;i<116;i++){
    q=R();x=r*(1.1+q*(b?3:1.45))
    y=b?j?x*(.084+.81*d):r*(1.14+q*.63):x*(.024+A(.23-.42*f))
    c.lineWidth=1+q*r*.009;c.globalAlpha=b?1-q*.84:.52;c.strokeStyle=b?q<.2?'#ffd07994':'#fe741c26':i%2?'#a4dfff64':'#ffba7366'
    c.beginPath();c.ellipse(0,0,b&&!j?y:x,y,0,j||b?0:P,j?P:P*2);c.stroke()
   }
   c.globalAlpha=1;c.globalCompositeOperation='source-over'
  }
  if(b)glow(0,0,1+500*fade(t-12.9),'#aeeaff')
 }else{
  c.translate(-80*pan,57*lift);q=fade((t-20)/4);c.rotate(.36-.31*q);sat(-263-130*q,-287+126*q,49)
  y=-96+173*q;r=1100+1180*q
  disk(0,y+r,r+66,grad(c.createRadialGradient(0,y+r,r,0,y+r,r+66),'#68c2ff','#167cff46','#418ffa00'))
  disk(0,y+r,r+2,'#a2efff');disk(0,y+r,r,grad(c.createLinearGradient(0,y,0,y+180),'#397abb','#0a1e3b','#030816'))
  star(222-192*q,y+24-68*q,34+430*q)
 }
 c.restore();c.save();c.globalAlpha=.95*(E(-40*(t-14)**2)+E(-23*(t-23.93)**2));fill(t<20?'#effaff':'#ffefdd',0,0)
 c.globalAlpha=t<6?fade((t-5.56)/.27):fade((t-28.75)/1.22);fill('#000',0,0);c.restore()
 }}
}

  function dismiss(fromHistory=false) {
    const s=playback
    if(!s) return
    playback=null
    cancelAnimationFrame(s.frame)
    s.events.abort()
    s.stopLayout?.()
    s.renderer?.dispose()
    s.canvas.remove()
    s.canvas.width=s.canvas.height=1
    s.audio?.close().catch(()=>{})
    film.classList.remove('loading')
    film.close()
    if(s.ownsFullscreen && document.fullscreenElement===document.documentElement)
      document.exitFullscreen().catch(()=>{})
    if(!fromHistory && history.state?.lw5Film) history.back()
    if(s.resumeMusic && !document.hidden) bgm.play().catch(()=>{})
  }

  function useCanvas(s) {
    if(playback!==s || s.simple) return
    s.simple=true
    s.stopLayout?.()
    const old=s.canvas
    s.canvas=document.createElement('canvas')
    old.replaceWith(s.canvas)
    s.renderer?.dispose()
    s.renderer=lowPower(s.canvas)
    s.stopLayout=trackLayout(s.canvas)
    s.ready=true
  }

  // Unlock audio during the tap. Only the instrumental score ever crosses
  // the network. If it arrives late, enter at the current frame's timecode.
  async function prepareScore(s) {
    try {
      const Audio=window.AudioContext || window.webkitAudioContext
      if(!Audio) return
      const ctx=s.audio=new Audio()
      ctx.resume().catch(()=>{})
      if(!scoreBytes){
        const res=await fetch('./felt/limen-score.m4a',{signal:s.events.signal})
        if(!res.ok) return
        const data=await res.arrayBuffer()
        if(playback!==s) return
        scoreBytes=data
      }
      const buffer=await ctx.decodeAudioData(scoreBytes.slice(0))
      if(playback!==s) return
      s.sound=ctx.createBufferSource()
      s.sound.buffer=buffer
      s.sound.connect(ctx.destination)
    } catch(e) {
      if(playback===s) scoreBytes=null
    } finally {s.audioReady=true}
  }

  function play(){
    if(playback || document.querySelector('dialog[open],body.tool-active,body.nebula-active')) return
    const s=playback={canvas:document.createElement('canvas'),events:new AbortController(),
      resumeMusic:bgm && !bgm.paused, launched:performance.now(), elapsed:0}
    s.steering=steering(s)
    if(s.resumeMusic) bgm.pause()
    film.prepend(s.canvas)
    film.classList.add('loading')
    film.showModal()
    s.stopLayout=trackLayout(s.canvas)
    try {history.pushState({...history.state,lw5Film:true},'')} catch {}
    prepareScore(s)
    s.steering.allow()
    // A browser may reserve its own chrome. Ask only from the launch gesture,
    // and only when the browser supports element fullscreen on touch devices.
    const root=document.documentElement
    if(navigator.maxTouchPoints && document.fullscreenEnabled && root.requestFullscreen &&
       !document.fullscreenElement && !navigator.standalone &&
       !matchMedia('(display-mode: standalone)').matches){
      try {
        root.requestFullscreen({navigationUI:'hide'}).then(()=>{
          if(document.fullscreenElement!==root) return
          if(playback===s) s.ownsFullscreen=true
          else if(!playback) document.exitFullscreen().catch(()=>{})
        }).catch(()=>{})
      } catch {}
    }

    function render(now){
      if(playback!==s || document.hidden) return
      if(!s.ready){
        try {
          if(!s.renderer) {
            const gl=s.canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,
              stencil:false,preserveDrawingBuffer:false,powerPreference:'high-performance'})
            if(!gl) return useCanvas(s)
            s.canvas.addEventListener('webglcontextlost',e=>{
              e.preventDefault()
              useCanvas(s)
            },{signal:s.events.signal})
            s.renderer=createRenderer(s.canvas,gl)
          }
          s.ready=s.renderer.ready()
          if(!s.ready && now-s.launched>5000) useCanvas(s)
        } catch(e) {
          console.warn('Limen: switching to Canvas',e)
          useCanvas(s)
        }
      }
      if(s.asking || !s.ready || (!s.audioReady && now-s.launched<2400)) return
      if(s.last!=null) s.elapsed+=Math.max(0,now-s.last)*.001
      s.last=now
      if(s.elapsed>=30) return dismiss()
      if(s.sound && s.audio.state==='running' && !s.started){
        s.started=true
        const offset=s.elapsed
        s.audioZero=s.audio.currentTime-offset
        s.sound.start(0,offset)
      }
      // Follow the sample clock without exposing its small render-quantum steps.
      if(s.started && s.audio.state==='running'){
        const diff=s.audio.currentTime-s.audioZero-s.elapsed
        if(Math.abs(diff)<.24) s.elapsed+=diff*.12
      }
      if(s.drawn!=null && now-s.drawn<14) return
      s.drawn=now
      s.renderer.draw(s.elapsed,now,s.width,s.steering.sample(now),s.height)
      film.classList.remove('loading')
    }
    function tick(now) {
      if(playback!==s || document.hidden) return
      try {render(now)} catch(e) {
        if(s.simple) return dismiss()
        useCanvas(s)
      }
      if(playback===s) s.frame=requestAnimationFrame(tick)
    }
    document.addEventListener('visibilitychange',()=>{
      if(playback!==s) return
      cancelAnimationFrame(s.frame)
      s.last=null
      if(document.hidden) s.audio?.suspend().catch(()=>{})
      else {
        s.audio?.resume().catch(()=>{})
        s.frame=requestAnimationFrame(tick)
      }
    },{signal:s.events.signal})
    s.frame=requestAnimationFrame(tick)
  }
  launch.addEventListener('click',play)
  film.addEventListener('click',event=>{
    if(event.target.closest('button') || !playback?.steering.ignoreClick()) dismiss()
  })
  film.addEventListener('cancel',event=>{event.preventDefault();dismiss()})
  window.addEventListener('popstate',()=>dismiss(true))
  window.addEventListener('pagehide',()=>dismiss(true))
})()
