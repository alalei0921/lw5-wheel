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
      position:fixed;inset:0;margin:0;padding:0;border:0;background:#000;
      width:100vw;height:100vh;height:100dvh;max-width:none;max-height:none;
      overflow:hidden;overscroll-behavior:none;touch-action:manipulation;user-select:none
    }
    #limenFilm::backdrop{background:#000}
    #limenFilm video{
      display:block;width:100%;height:100%;object-fit:contain;pointer-events:none
    }
    @media (max-aspect-ratio:3/4){
      #limenFilm video{
        position:absolute;left:50%;top:50%;width:100vh;width:100dvh;height:100vw;
        max-width:none;max-height:none;transform:translate(-50%,-50%) rotate(90deg)
      }
    }
    #limenFilm button{
      position:absolute;top:max(8px,env(safe-area-inset-top));right:max(8px,env(safe-area-inset-right));
      height:44px;width:44px;padding:0;border:0;border-radius:50%;cursor:pointer;
      background:radial-gradient(#0005 45%,transparent 48%);color:#fffc
    }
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
  launch.setAttribute('aria-label', '热气球，播放短片')
  launch.setAttribute('aria-haspopup', 'dialog')
  clouds.removeAttribute('aria-hidden')
  art.append(image, launch)
  clouds.append(art)

  const film = document.createElement('dialog')
  film.id = 'limenFilm'
  film.setAttribute('aria-label', '热气球短片')
  const close = document.createElement('button')
  close.type = 'button'
  close.setAttribute('aria-label', '关闭短片')
  film.append(close)
  document.body.append(film)

  let video, resumeMusic = false, timer
  const bgm = document.getElementById('homeBgm')

  function dismiss(fromHistory = false) {
    if (!video) return
    clearTimeout(timer)
    const current = video
    video = null
    current.pause()
    current.removeAttribute('src')
    current.load()
    current.remove()
    film.close()
    if (!fromHistory && history.state?.lw5Film) history.back()
    if (resumeMusic && !document.hidden) bgm.play().catch(() => {})
    resumeMusic = false
  }

  function play() {
    if (video || document.querySelector('dialog[open],body.tool-active,body.nebula-active')) return
    const current = document.createElement('video')
    current.playsInline = true
    current.setAttribute('webkit-playsinline', '')
    current.disablePictureInPicture = true
    current.preload = 'none'
    video = current
    film.prepend(current)
    film.showModal()
    resumeMusic = bgm && !bgm.paused
    if (resumeMusic) bgm.pause()
    // One same-URL entry makes Back dismiss the video without opening a tool.
    try { history.pushState({...history.state, lw5Film:true}, '') } catch {}
    function finish() { if (video === current) dismiss() }
    // Prefer the 60 fps encode for each new tap. Reuse the same element so
    // an emergency quality change keeps inline playback and the original gesture.
    let lightweight = false
    function recover() {
      if (video !== current) return
      if (lightweight) return finish()
      lightweight = true
      const position = current.currentTime
      if (position > 0) {
        current.addEventListener('loadedmetadata', () => {
          if (video === current) current.currentTime = Math.min(position, current.duration)
        }, {once:true})
      }
      startSource()
    }
    function waiting() {
      if (video !== current) return
      film.classList.add('loading')
      clearTimeout(timer)
      timer = setTimeout(recover, lightweight ? 20000 : 12000)
    }
    current.addEventListener('waiting', waiting)
    current.addEventListener('playing', () => {
      if (video !== current) return
      film.classList.remove('loading')
      clearTimeout(timer)
    })
    current.addEventListener('ended', finish)
    current.addEventListener('error', () => {
      if (current.error) recover()
    })
    function startSource() {
      waiting()
      const low = lightweight
      current.src = low ? './felt/limen-v1.mp4' : './felt/limen-v2.mp4'
      current.play().catch(err => {
        if (video !== current || low !== lightweight) return
        if (err.name === 'NotAllowedError') return finish()
        recover()
      })
    }
    startSource()
  }

  launch.addEventListener('click', play)
  film.addEventListener('click', () => dismiss())
  film.addEventListener('cancel', event => { event.preventDefault(); dismiss() })
  window.addEventListener('popstate', () => dismiss(true))
  window.addEventListener('pagehide', () => dismiss(true))
})()
