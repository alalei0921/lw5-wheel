// Share only the controller's read-only identity check. Actions stay in their launchers.
(() => {
  'use strict'
  const button = document.querySelector('button#homeConnection')
  const local = window.LW5LocalControl
  if (!button || !local || new URL(location.href).searchParams.get('visual-test') === '1') return

  const note = document.querySelector('#connectionNote')
  const text = document.querySelector('#connectionText')
  const direct = document.querySelector('#connectionDirect')
  const localHome = local.origins.length === 1 && local.origins[0] === location.origin
  const canSwitch = !localHome && direct && new URL(direct.href).origin !== location.origin
  // A failed CORS fetch, including one blocked before dispatch, cannot tell
  // us whether the bridge received anything. Bound automatic work, not taps.
  const lifetime = 15000, delays = [2000, 5000]
  let recent = null, current = null, away = false, nextDelay = 0
  let silent = false, wasOnline = false
  let retryTimer, networkTimer, feedbackTimer, hideTimer, holding = false, unconfirmed = false

  function render() {
    const online = button.dataset.state === 'online'
    const visual = !available() ? 'paused' : holding ? 'checking' :
      online ? 'online' : unconfirmed ? 'retrying' : 'checking'
    const message = {
      checking:'正在连接…', online:localHome ? '已直连' : '已发现家庭中控',
      retrying:canSwitch ? '未能确认中控' : '未确认直连', paused:'网络离线，等待联网'
    }[visual]
    // A periodic local check must not cause a green icon to blink every 15 s.
    if (silent && visual === 'checking' && wasOnline && button.dataset.indicator === 'online') return
    if (button.dataset.indicator !== visual) button.dataset.indicator = visual
    const hint = visual === 'retrying' && canSwitch
      ? '未能自动确认家庭中控，不代表 Wi-Fi 已断开。点家庭直连可打开家庭地址'
      : '家庭中控，' + message
    button.title = hint + '，点按图标重新检查'
    button.setAttribute('aria-label', button.title)
    if (!note) return
    clearTimeout(hideTimer)
    if (text.textContent !== message) text.textContent = message
    if (direct) direct.hidden = !canSwitch || visual !== 'retrying'
    note.hidden = away || document.hidden || (silent && (online || visual === 'checking'))
    if (visual === 'online' && !note.hidden) hideTimer = setTimeout(() => { note.hidden = true }, 2200)
  }
  // A local reply or a browser refusal can arrive before the very next frame.
  // Hold only the visible feedback, never a consumer's verified result.
  function feedback() {
    clearTimeout(feedbackTimer)
    silent = false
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
    unconfirmed = !origin && available()
    if (origin) nextDelay = 0
    if (!origin) silent = false
    wasOnline = Boolean(origin)
    if (localHome) {
      // Store only the time, never an origin, job or device state. This suppresses
      // the return animation but cannot let a control bypass live discovery.
      try {
        if (origin) sessionStorage.setItem('lw5.home.ping.v1', String(Date.now()))
        else sessionStorage.removeItem('lw5.home.ping.v1')
      } catch {}
    }
    render()
    if (unconfirmed && nextDelay < delays.length) {
      // Only the same read-only identity check used by the status button.
      // Keep the manual link stable while a background check is pending.
      retryTimer = setTimeout(() => {
        if (available() && !current && !recent) discover()
      }, delays[nextDelay++])
    }
    if (localHome && origin) {
      retryTimer = setTimeout(() => {
        if (available() && !current) check(true)
      }, lifetime)
    }
    for (const done of probe.waiting) done(origin)
  }
  function invalidate() {
    clearTimeout(retryTimer)
    clearTimeout(networkTimer)
    clearTimeout(feedbackTimer)
    clearTimeout(hideTimer)
    holding = unconfirmed = silent = false
    nextDelay = 0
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
      clearTimeout(networkTimer)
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
          // Cancellation is not a failed identity check and starts no retry.
          invalidate()
          unconfirmed = true
          render()
        }
      }
      probe.waiting.add(done)
      signal?.addEventListener('abort', cancel, {once: true})
    })
  }
  function check(quiet = false) {
    if (!available()) return invalidate()
    if (quiet !== true) feedback()
    else if (!current) silent = true
    if (current && fresh(current.start, local.timeoutMs)) return
    nextDelay = 0
    unconfirmed = false
    recent = null
    discover()
  }
  function resume() {
    if (!available()) return invalidate()
    // pageshow and visibilitychange can arrive together after a history restore.
    if (current || unconfirmed || (recent && fresh(recent.time, lifetime))) return
    let quiet = false
    if (localHome) {
      try { quiet = fresh(Number(sessionStorage.getItem('lw5.home.ping.v1')), 30 * 60 * 1000) } catch {}
    }
    check(quiet)
  }
  function networkChanged() {
    invalidate()
    // A single transition may signal several connection property changes.
    if (available()) networkTimer = setTimeout(resume, 350)
  }

  window.LW5LocalControl = Object.freeze({...local, discover})
  button.addEventListener('click', () => check())
  window.addEventListener('offline', invalidate)
  window.addEventListener('online', resume)
  navigator.connection?.addEventListener?.('change', networkChanged)
  window.addEventListener('pagehide', () => { away = true; invalidate() })
  window.addEventListener('pageshow', event => {
    if (!away && !event.persisted) return
    away = false
    resume()
  })
  document.addEventListener('visibilitychange', resume)
  resume()
})()
