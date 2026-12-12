(() => {
  'use strict'
  const $=s=>document.querySelector(s)
  const media=matchMedia('(prefers-reduced-motion: reduce)')
  const sky=$('#skyImage'), label=$('#today'),land=$('.land')
  const sceneInfo={
    spring:['清晨','#99e6f2','两只小宝蛋在晨光中分享一朵雏菊'],
    noon:['午间','#6bd0fd','两只小宝蛋在草地上野餐，分享草莓'],
    evening:['傍晚','#f99ca3','夕阳下，两只小宝蛋一起捧着一颗爱心'],
    night:['深夜','#090f46','夜幕降临，两只小宝蛋相依睡去']
  }
  let syncOffset=0, checked=0, syncing=false, source='手机时间', selection='auto', scene='', replyTimer, sceneToken=0
  const chinaTime=()=>new Date(Date.now()+syncOffset+8*3600*1000)
  const period=h=>h<5||h>=21?'night':h<11?'spring':h<17?'noon':'evening'
  const pad=n=>String(n).padStart(2,'0')
  function hideReply(){
    $('.reply').classList.remove('show')
    land.classList.remove('cuddle')
    clearTimeout(replyTimer)
  }
  function draw(next){
    const id=++sceneToken
    const img=new Image()
    const file='./felt/'+next+'.webp'
    function paint(){
      if(id!==sceneToken)return
      hideReply()
      const old=sky.src && sky.complete && sky.naturalWidth && !media.matches?sky.cloneNode():null
      if(old){
        old.removeAttribute('id')
        old.alt=''
        sky.after(old)
        const fade=old.animate([{opacity:1},{opacity:0}],{duration:650,easing:'ease-out',fill:'forwards'})
        fade.onfinish=()=>old.remove()
      }
      sky.alt=sceneInfo[next][2];sky.src=file
      for(const k of Object.keys(sceneInfo))document.body.classList.toggle(k==='night'?'dusk':k,next===k)
      $('meta[name="theme-color"]').content=sceneInfo[next][1]
      $('#theme use')?.setAttribute('href',next==='night'?'#i-sun':'#i-moon')
      scene=next
    }
    if(!sky.getAttribute('src')){paint();return}
    img.onload=paint
    img.onerror=()=>{if(id===sceneToken)window.LW5UI?.notify('暂时无法加载新布景，已保留当前画面')}
    img.src=file
  }
  function refresh(){
    const now=chinaTime()
    const time=pad(now.getUTCHours())+':'+pad(now.getUTCMinutes())
    const next=selection==='auto'?period(now.getUTCHours()):selection
    label.textContent=(now.getUTCMonth()+1)+'月'+now.getUTCDate()+'日  星期'+'日一二三四五六'[now.getUTCDay()]+'  ·  '+time
    label.dateTime=now.toISOString().slice(0,16)+'+08:00'
    $('#sceneTime').setAttribute('aria-label',label.textContent+'，当前'+sceneInfo[next][0]+'，切换时段')
    $('#sourceTime').textContent=source+' · 北京时间 '+time+' · '+(selection==='auto'?'自动切换':'下次打开恢复自动')
    document.querySelectorAll('[data-scene]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.scene===selection))
    if(scene!==next)draw(next)
    else sceneToken++
  }
  async function synchronize(){
    if(syncing||document.hidden||!navigator.onLine||Date.now()-checked<15*60*1000)return
    syncing=true
    const controller=new AbortController()
    const timeout=setTimeout(()=>controller.abort(),4200)
    try{
      const t0=Date.now()
      const r=await fetch('./felt/time.txt?t='+t0,{cache:'no-store',credentials:'omit',redirect:'error',signal:controller.signal})
      const stamp=Date.parse(r.headers.get('Date'))
      const age=Number(r.headers.get('Age')||0)
      if(!r.ok||!Number.isFinite(stamp)||age>30||!(await r.text()).startsWith('LW5'))return
      // This tiny, uncached same-origin response carries the edge server clock.
      syncOffset=stamp+500-(Date.now()+t0)/2
      checked=Date.now()
      source='站点时间'
      refresh()
    }catch{}finally{syncing=false;clearTimeout(timeout)}
  }
  function resume(){if(!document.hidden){refresh();synchronize()}}
  refresh()
  synchronize()
  setInterval(resume,15000)
  window.addEventListener('online',resume)
  window.addEventListener('pageshow',resume)
  document.addEventListener('visibilitychange',resume)
  for(const button of document.querySelectorAll('.felt-close'))button.onclick=()=>button.closest('dialog').close()
  for(const dialog of document.querySelectorAll('.felt-dialog'))dialog.addEventListener('click',e=>{
    if(e.target!==dialog)return
    const r=dialog.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()
  })
  $('#startOrbit')?.addEventListener('click',()=>$('#sunPress').click())
  if($('#toolboxDialog') && ['#toolbox','#orbit'].includes(location.hash)){
    const to=location.hash
    history.replaceState(history.state,'',location.pathname+location.search)
    $(to==='#toolbox'?'#toolboxLaunch':'#sunPress').click()
  }
  for(const trigger of document.querySelectorAll('#sceneTime,#theme')){
    trigger.onclick=()=>{refresh();$('#timeSheet').showModal()}
  }
  for(const btn of document.querySelectorAll('[data-scene]'))btn.onclick=()=>{
    selection=btn.dataset.scene
    $('#timeSheet').close()
    refresh()
  }
  const house=$('#houseLaunch'), panel=$('#houseDialog')
  house.onclick=()=>{
    if(panel.open)return
    panel.showModal()
    house.setAttribute('aria-expanded','true')
    if(media.matches||!panel.animate)return
    const a=house.getBoundingClientRect(), b=panel.getBoundingClientRect()
    const x=a.left+a.width/2-b.left-b.width/2, y=a.top+a.height/2-b.top-b.height/2
    panel.animate([
      {transform:'translate('+x+'px,'+y+'px) scale(.12)',opacity:0},
      {transform:'none',opacity:1}
    ],{duration:340,easing:'cubic-bezier(.18,.75,.16,1.07)'})
    panel.querySelectorAll('.entry').forEach((el,i)=>el.animate([
      {opacity:0,transform:'translateY(22px) scale(.63)'},
      {opacity:1,transform:'translateY(-4px) scale(1.04)',offset:.74},
      {opacity:1,transform:'none'}
    ],{duration:310,delay:100+i*62,easing:'ease-out',fill:'backwards'}))
  }
  panel.addEventListener('close',()=>house.setAttribute('aria-expanded','false'))
  $('#supplementDialog')?.addEventListener('close',()=>$('#toolboxLaunch').focus({preventScroll:true}))
  $('.scene').append($('.fireflies'))
  for(let j=0;j<16;j++){
    const f=document.createElement('b')
    f.style.cssText='left:'+([4,81,45,30,62,92,15,74,38][j%9]+(j>8?4:0))+'%;top:'+([64,66,18,13,26,72,35,11,24,80,54,26,18,15,38,60][j])+'%;animation-delay:-'+(j*.94)+'s;animation-duration:'+(5+j%4)+'s'
    $('.fireflies').append(f)
  }
  const words={
    spring:['给你一朵小花！','花花收好啦！'],
    noon:['这颗最甜，给你！','给你留了一颗～'],
    evening:['一起回家吧！','今天也想贴贴！'],
    night:['晚安，做个好梦。','明天也要一起呀。']
  }
  function pet(i){
    if(!scene)return
    const reply=$('.reply')
    reply.textContent=words[scene][i]
    reply.style.left=i?'57%':'44%'
    reply.classList.add('show')
    land.classList.toggle('cuddle',scene==='spring')
    clearTimeout(replyTimer)
    replyTimer=setTimeout(hideReply,2250)
    hearts(i?64:36)
  }
  for(const petButton of document.querySelectorAll('[data-pet]'))petButton.onclick=()=>pet(+petButton.dataset.pet)
  const icon=name=>'<img src="./felt/'+name+'.webp" alt="">'
function hearts(x){
  if(media.matches)return
  for(let i=0;i<7;i++){
    const node=document.createElement('span')
    node.className='floating'
    node.innerHTML=icon(i%3===0?'daisy':'heart')
    node.setAttribute('aria-hidden','true')
    const size=17+9*Math.random()
    node.style.cssText='left:'+x+'%;top:40%;opacity:0;width:'+size+'px;height:'+size+'px'
    $('.land').append(node)
    const dx=(i-3)*32, dy=-56-Math.random()*34
    node.animate([{opacity:0,transform:'translate(-50%,0) scale(.25)'},{opacity:1,offset:.16},
      {opacity:.98,offset:.56,transform:'translate('+dx*.77+'px,'+dy*.68+'px) scale(1) rotate('+dx*.2+'deg)'},
      {opacity:0,transform:'translate('+dx+'px,'+dy+'px) scale(.87) rotate('+dx*.4+'deg)'}],
      {duration:1200,delay:52*i,easing:'ease-out'}).onfinish=()=>node.remove()
  }
}
})()
