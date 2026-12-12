// Share only the controller's read-only identity check. Actions stay in their launchers.
(() => {
  'use strict'
  const button = document.querySelector('button#homeConnection')
  const local = window.LW5LocalControl
  if (!button || !local || new URL(location.href).searchParams.get('visual-test') === '1') return

  const note = document.querySelector('#connectionNote')
  const text = document.querySelector('#connectionText')
  const direct = document.querySelector('#connectionDirect')
  const canSwitch = direct && new URL(direct.href).origin !== location.origin
  const lifetime = 15000, interval = 1000
  let recent = null, current = null, away = false
  let retryTimer, feedbackTimer, hideTimer, holding = false, retrying = false

  function render() {
    const online = button.dataset.state === 'online'
    const visual = !available() ? 'paused' : holding ? 'checking' :
      online ? 'online' : retrying ? 'retrying' : 'checking'
    const message = {
      checking:'正在连接…', online:'已连接中控', retrying:'每秒重试中', paused:'网络离线，等待联网'
    }[visual]
    button.dataset.indicator = visual
    button.title = '家庭中控，' + message + '，点按重新检查'
    button.setAttribute('aria-label', button.title)
    if (!note) return
    clearTimeout(hideTimer)
    if (text.textContent !== message) text.textContent = message
    direct.hidden = !canSwitch || visual !== 'retrying'
    note.hidden = away || document.hidden
    if (visual === 'online') hideTimer = setTimeout(() => { note.hidden = true }, 2200)
  }
  // A local reply or a browser refusal can arrive before the very next frame.
  // Hold only the visible feedback, never a consumer's verified result.
  function feedback() {
    clearTimeout(feedbackTimer)
    holding = true
    render()
    feedbackTimer = setTimeout(() => { holding = false; render() }, 800)
  }
  function available() {
    return !away && !document.hidden && navigator.onLine !== false
  }
  function fresh(start, limit) {
    const age = Date.now() - start
    return age >= 0 && age < limit
  }
  function finish(probe, origin) {
    if (probe !== current) return
    current = null
    if (!available() || !fresh(probe.start, local.timeoutMs) || !local.origins.includes(origin)) origin = null
    recent = origin ? {origin, time: Date.now()} : null
    button.dataset.state = origin ? 'online' : 'offline'
    retrying = !origin && available()
    render()
    if (retrying) {
      // Keep a one-second cadence without overlapping a slow identity check.
      // Only discover() can be scheduled. Never retain a device command here.
      const elapsed = Math.max(0, Date.now() - probe.start)
      retryTimer = setTimeout(() => {
        if (available() && !current && !recent) discover()
      }, interval - elapsed % interval)
    }
    for (const done of probe.waiting) done(origin)
  }
  function invalidate() {
    clearTimeout(retryTimer)
    clearTimeout(feedbackTimer)
    holding = retrying = false
    recent = null
    if (current) {
      const probe = current
      current = null
      probe.controller.abort()
      for (const done of probe.waiting) done(null)
    }
    button.dataset.state = 'offline'
    render()
  }
  function discover({signal} = {}) {
    if (signal?.aborted || !available()) return Promise.resolve(null)
    const hit = recent
    if (hit && fresh(hit.time, lifetime)) {
      return Promise.resolve().then(() => !signal?.aborted && available() && recent === hit &&
        fresh(hit.time, lifetime) ? hit.origin : null)
    }
    if (current && !fresh(current.start, local.timeoutMs)) invalidate()
    if (!current) {
      clearTimeout(retryTimer)
      recent = null
      button.dataset.state = 'checking'
      render()
      const probe = {controller: new AbortController(), start: Date.now(), waiting: new Set()}
      current = probe
      local.discover({signal: probe.controller.signal}).then(
        origin => finish(probe, origin), () => finish(probe, null)
      )
    }
    // A dismissed sheet stops waiting immediately. Abort the underlying probe
    // only when neither the home indicator nor another caller still needs it.
    const probe = current
    return new Promise(resolve => {
      function done(origin) {
        signal?.removeEventListener('abort', cancel)
        probe.waiting.delete(done)
        resolve(origin)
      }
      function cancel() {
        done(null)
        if (current === probe && !probe.waiting.size) {
          probe.controller.abort()
          finish(probe, null)
        }
      }
      probe.waiting.add(done)
      signal?.addEventListener('abort', cancel, {once: true})
    })
  }
  function check() {
    if (!available()) return invalidate()
    feedback()
    if (current && fresh(current.start, local.timeoutMs)) return
    recent = null
    discover()
  }
  function reconnect() {
    invalidate()
    if (available()) check()
  }

  window.LW5LocalControl = Object.freeze({...local, discover})
  button.addEventListener('click', check)
  window.addEventListener('offline', invalidate)
  window.addEventListener('online', reconnect)
  navigator.connection?.addEventListener?.('change', reconnect)
  window.addEventListener('pagehide', () => { away = true; invalidate() })
  window.addEventListener('pageshow', event => {
    if (!away && !event.persisted) return
    away = false
    check()
  })
  document.addEventListener('visibilitychange', check)
  check()
})()
