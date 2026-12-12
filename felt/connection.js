// Share only the controller's read-only identity check. Actions stay in their launchers.
(() => {
  'use strict'
  const button = document.querySelector('button#homeConnection')
  const local = window.LW5LocalControl
  if (!button || !local || new URL(location.href).searchParams.get('visual-test') === '1') return

  const labels = {
    checking: '正在检查家庭中控连接',
    online: '上次检查已连接家庭中控，点按重新检查',
    offline: '暂未确认家庭中控连接，点按重试'
  }
  const lifetime = 15000
  let recent = null, current = null, away = false

  function show(state) {
    button.dataset.state = state
    button.title = labels[state]
    button.setAttribute('aria-label', labels[state])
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
    show(origin ? 'online' : 'offline')
    for (const done of probe.waiting) done(origin)
  }
  function invalidate() {
    recent = null
    if (!current) return show('offline')
    const probe = current
    probe.controller.abort()
    finish(probe, null)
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
      recent = null
      show('checking')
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
        if (current === probe && !probe.waiting.size) invalidate()
      }
      probe.waiting.add(done)
      signal?.addEventListener('abort', cancel, {once: true})
    })
  }
  function check() {
    if (!available()) return invalidate()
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
