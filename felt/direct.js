// The HTTPS home cannot assume an HTTP bridge is reachable. After an explicit
// local choice, allow one cancellable return on a recent, ordinary app launch.
// Only navigate to the fixed home URL. Never carry a command, ID or destination.
(() => {
  'use strict'
  const direct = document.querySelector('#connectionDirect')
  const cancel = document.querySelector('#cancelDirect')
  const button = document.querySelector('#homeConnection')
  const label = document.querySelector('#connectionText')
  const local = window.LW5LocalControl
  const url = new URL(location.href)
  if (!direct || !cancel || !button || !local || url.protocol !== 'https:' ||
      direct.href !== local.fallbackOrigin + '/home/' || url.searchParams.has('visual-test')) return
  const key = 'lw5.home.lastDirect.v1'
  const lifetime = 30 * 60 * 1000
  function remember(e) {
    if (!e.isTrusted || e.defaultPrevented) return
    try { localStorage.setItem(key, String(Date.now())) } catch {}
  }
  direct.addEventListener('click', remember)
  document.querySelector('.home-lan')?.addEventListener('click', remember)

  function recentChoice() {
    try {
      const age = Date.now() - Number(localStorage.getItem(key))
      return age >= 0 && age < lifetime
    } catch { return false }
  }
  // Back, refresh, updates and tool links must always stay on the public site.
  const entry = performance.getEntriesByType('navigation')[0]
  if (!recentChoice() || url.hash || url.search || entry?.type !== 'navigate' ||
      document.hidden || navigator.onLine === false || window.top !== window) return
  let timer
  const observer = new MutationObserver(consider)
  const events = new AbortController()
  function stop() {
    clearTimeout(timer)
    observer.disconnect()
    events.abort()
    cancel.hidden = true
    label.hidden = false
    direct.hidden = button.dataset.indicator !== 'retrying'
  }
  function maySwitch() {
    return recentChoice() && !document.hidden && navigator.onLine !== false &&
      navigator.connection?.type !== 'cellular' && location.href === url.href &&
      !document.querySelector('dialog[open],body.tool-active,body.nebula-active')
  }
  function consider() {
    if (!maySwitch() || ['online','paused'].includes(button.dataset.indicator)) return stop()
    if (timer || button.dataset.indicator !== 'retrying') return
    label.hidden = true
    cancel.hidden = false
    direct.hidden = true
    timer = setTimeout(() => {
      const proceed = maySwitch() && button.dataset.indicator === 'retrying'
      stop()
      if (proceed) location.assign(local.fallbackOrigin + '/home/')
    }, 2600)
  }
  function interact(e) {
    if (cancel.contains(e.target)) return
    stop()
  }
  cancel.addEventListener('click', () => {
    try { localStorage.removeItem(key) } catch {}
    stop()
  }, {signal:events.signal})
  for (const type of ['pointerdown','keydown','click']) {
    document.addEventListener(type, interact, {capture:true,signal:events.signal})
  }
  for (const type of ['pagehide','offline','visibilitychange']) {
    window.addEventListener(type, stop, {capture:true,signal:events.signal})
  }
  observer.observe(button, {attributes:true,attributeFilter:['data-indicator']})
  consider()
})()
