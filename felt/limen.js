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
      box-sizing:border-box;padding:var(--inset) var(--right) var(--base) var(--left);
      width:100%;height:100%;max-width:none;max-height:none;
      overflow:hidden;overscroll-behavior:none;touch-action:manipulation;user-select:none
    }
    #limenFilm::backdrop{background:#000}
    #limenFilm video{
      position:absolute;display:block;max-width:none;max-height:none;
      object-fit:contain;object-position:center;pointer-events:none;transform-origin:center
    }
    #limenFilm button{
      position:absolute;z-index:1;top:max(8px,var(--inset));right:max(8px,var(--right));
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

  let video, resumeMusic = false, timer, stopLayout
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
      if (video !== current || !film.open || current.webkitDisplayingFullscreen) return
      const w = viewport?.width || document.documentElement.clientWidth || innerWidth
      const h = viewport?.height || document.documentElement.clientHeight || innerHeight
      if (!(w > 0 && h > 0)) return
      film.style.left = (viewport?.offsetLeft || 0) + 'px'
      film.style.top = (viewport?.offsetTop || 0) + 'px'
      film.style.width = w + 'px'
      film.style.height = h + 'px'
      const css = getComputedStyle(film)
      const left = parseFloat(css.paddingLeft), top = parseFloat(css.paddingTop)
      const width = w - left - parseFloat(css.paddingRight)
      const height = h - top - parseFloat(css.paddingBottom)
      if (!(width > 0 && height > 0)) return
      // Both encodes are 32:15. Reserve that exact rectangle before metadata
      // arrives, then use the decoded dimensions even after a source change.
      const ratio = current.videoWidth && current.videoHeight ? current.videoWidth / current.videoHeight : 32 / 15
      const turn = width / height <= .75
      const vw = Math.min(turn ? height : width, (turn ? width : height) * ratio)
      const vh = vw / ratio
      current.style.width = vw + 'px'
      current.style.height = vh + 'px'
      current.style.left = (left + (width - vw) / 2) + 'px'
      current.style.top = (top + (height - vh) / 2) + 'px'
      current.style.transform = turn ? 'rotate(90deg)' : 'none'
    }
    function refresh() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(fit)
    }
    for (const type of ['resize','orientationchange','pageshow']) listen(window, type)
    for (const type of ['resize','scroll']) listen(viewport, type)
    for (const type of ['loadedmetadata','resize','playing','webkitendfullscreen']) listen(current, type)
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

  function dismiss(fromHistory = false) {
    if (!video) return
    clearTimeout(timer)
    stopLayout?.()
    stopLayout = null
    const current = video
    video = null
    current.pause()
    current.removeAttribute('src')
    current.load()
    current.remove()
    film.close()
    if (!document.hidden && launch.isConnected) launch.focus({preventScroll:true})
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
    stopLayout = trackLayout(current)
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
