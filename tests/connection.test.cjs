// Run the shipping scripts with only a fake clock, DOM and transport. No network.
const {test} = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const root = path.resolve(__dirname, '..')
const source = file => fs.readFileSync(path.join(root, file), 'utf8')
const bridge = source('shared/local-control-v1.js')
const connection = source('felt/connection.js')
const flush = () => new Promise(resolve => setImmediate(resolve))
const valid = () => ({ok:true, json:async () => ({ok:true, service:'lw5-local-control'})})

async function setup({buttonPresent=true, search='', online=true, hidden=false, networkAPI=true, directURL} = {}) {
  let now = 1_800_000_000_000, nextTimer = 1
  const timers = new Map(), requests = [], storage = []
  const window = new EventTarget(), button = new EventTarget()
  button.dataset = {}
  button.setAttribute = (name, value) => { button[name] = value }
  Object.defineProperties(button, {textContent:{value:'中控'}, innerHTML:{value:'<i></i>中控'}})
  const ui = directURL ? {
    connectionNote:{hidden:true}, connectionText:{textContent:''}, connectionDirect:{hidden:true, href:directURL}
  } : {}
  if (buttonPresent) ui.homeConnection = button
  const document = Object.assign(new EventTarget(), {
    hidden, querySelector: selector => ui[selector.replace(/^(button)?#/, '')] || null,
    getElementById: id => ui[id] || null
  })
  const navigator = {onLine:online, connection:networkAPI ? new EventTarget() : undefined}
  const schedule = (fn, ms, repeat=false) => {
    const id = nextTimer++
    timers.set(id, {fn, at:now + ms, repeat:repeat ? ms : 0})
    return id
  }
  const location = new URL('https://home.invalid/' + search)
  Object.assign(window, {
    location, setTimeout:schedule, clearTimeout:id => timers.delete(id),
    setInterval:(fn, ms) => schedule(fn, ms, true), clearInterval:id => timers.delete(id)
  })
  const context = vm.createContext({
    window, document, navigator, URL, AbortController, location,
    Date:{now:() => now},
    localStorage:{getItem: k => storage.push(k), setItem: k => storage.push(k)},
    setTimeout:window.setTimeout, clearTimeout:window.clearTimeout,
    setInterval:window.setInterval, clearInterval:window.clearInterval,
    fetch:(url, init) => new Promise((resolve, reject) => requests.push({url, init, resolve, reject}))
  })
  vm.runInContext(bridge, context)
  const original = window.LW5LocalControl
  vm.runInContext(connection, context)
  await flush()
  const api = window.LW5LocalControl
  const emit = async (target, type, props) => {
    target.dispatchEvent(Object.assign(new Event(type), props))
    await flush()
  }
  return {
    api, original, button, requests, navigator, document, window, emit, ui,
    async tick(ms) {
      // Timers have independent handles, even when scheduled with the same
      // callback. Flush continuations at every deadline before advancing again.
      const end = now + ms
      let iterations = 0
      await flush()
      for (;;) {
        const next = [...timers].filter(([,t]) => t.at <= end).sort((a,b) => a[1].at - b[1].at)[0]
        if (!next) break
        assert(++iterations < 1000, 'timer loop did not yield')
        const [id, timer] = next
        now = timer.at
        if (timer.repeat) timer.at += timer.repeat
        else timers.delete(id)
        timer.fn()
        await flush()
      }
      now = end
      await flush()
    },
    async visible(value) {
      document.hidden = !value
      await emit(document, 'visibilitychange')
    },
    async answer(index) {
      requests[index].resolve(valid())
      await flush()
    },
    async fail() {
      const round = requests.slice(-original.origins.length)
      assert.equal(round.length, original.origins.length)
      for (const req of round) req.reject(Error('controller unreachable'))
      await flush()
    },
    count(rounds) {
      assert.equal(requests.length, rounds * original.origins.length)
      assert.deepEqual(storage, [])
      for (const [i, {url, init}] of requests.entries()) {
        assert(url.startsWith(original.origins[i % original.origins.length] + '/api/ping?ts='))
        assert.equal(init.method, 'GET')
        assert.equal(init.body, undefined)
        assert.equal(init.redirect, 'error')
        assert.equal(init.credentials, 'omit')
        assert.equal(init.mode, 'cors')
        assert.equal(init.cache, 'no-store')
      }
    },
    state(value) {
      assert.equal(button.dataset.state, value)
      assert.equal(button.title, button['aria-label'])
      assert.match(button.title, /家庭中控/)
    }
  }
}

test('only the new home loads the script before launchers capture discovery; worker caches the same URL', () => {
  const html = source('index.html')
  const scripts = html.match(/<script src="\.\/shared\/local-control-v1\.js"><\/script>\s*<script src="(\.\/felt\/connection\.js[^"]*)"><\/script>/)
  assert(scripts)
  assert(html.slice(0, scripts.index).includes('id="homeConnection"'))
  assert(html.indexOf('const localDiscovery = window.LW5LocalControl') > scripts.index)
  assert(source('sw.js').includes(scripts[1]))
  assert.doesNotMatch(source('classic.html'), /felt\/connection\.js|id="homeConnection"/)
})

test('classic and visual-test skip preflight and keep the original API', async () => {
  for (const options of [{buttonPresent:false}, {search:'?visual-test=1'}]) {
    const s = await setup(options)
    await s.emit(s.window, 'online')
    await s.visible(true)
    await s.tick(60000)
    s.count(0)
    assert.equal(s.api, s.original)
  }
})

test('unconfirmed probes keep the link stable and stop after two backed-off retries', async () => {
  const s = await setup({directURL:'http://local.invalid/home/'})
  const {connectionText, connectionDirect} = s.ui
  s.count(1)
  await s.fail()
  for (const [index, delay] of [2000,5000].entries()) {
    await s.tick(delay-1)
    s.count(index+1)
    assert.equal(connectionText.textContent,'未能确认中控')
    assert.match(s.button['aria-label'], /Wi-Fi.*家庭直连/)
    assert(!connectionDirect.hidden)
    await s.tick(1)
    s.count(index+2)
    s.state('checking')
    assert(!connectionDirect.hidden)
    await s.fail()
  }
  await s.tick(60000)
  s.state('offline')
  s.count(3)
  assert(!connectionDirect.hidden)
  await s.emit(s.button,'click')
  s.count(4)
  await s.answer(9)
  await s.tick(60000)
  s.count(4)
  s.state('online')
})

test('delay starts after a failed identity check, not at a fixed timer boundary', async () => {
  const s = await setup()
  for (const [index, delay] of [2000,5000].entries()) {
    await s.tick(1300)
    s.count(index+1)
    await s.fail()
    await s.tick(delay-1)
    s.count(index+1)
    await s.tick(1)
    s.count(index+2)
  }
  await s.answer(8)
  s.state('online')
  await s.tick(60000)
  s.count(3)
})

test('slow probes are shared with taps and callers; 3.5 s timeout is followed by the longer backoff', async () => {
  const s = await setup()
  await s.fail()
  await s.tick(2000)
  s.count(2)
  const waiting = s.api.discover()
  for (let i = 0; i < 3; i++) {
    await s.emit(s.button, 'click')
    await s.tick(1000)
    s.count(2)
    assert(s.requests.slice(3).every(r => !r.init.signal.aborted))
  }
  await s.tick(499)
  s.state('checking')
  await s.tick(1)
  assert.equal(await waiting, null)
  assert(s.requests.slice(3).every(r => r.init.signal.aborted))
  s.state('offline')
  await s.tick(4999)
  s.count(2)
  await s.tick(1)
  s.count(3)
  await s.answer(3)
  s.state('checking')
  await s.answer(7)
  s.state('online')
  await s.tick(60000)
  s.count(3)
})

test('manual retry supersedes the pending automatic timer, including after another failure', async () => {
  const s = await setup()
  await s.fail()
  await s.tick(600)
  await s.emit(s.button, 'click')
  s.count(2)
  await s.fail()
  await s.tick(1999)
  s.count(2)
  await s.tick(1)
  s.count(3)
  await s.fail()
  await s.emit(s.button, 'click')
  s.count(4)
  await s.answer(9)
  s.state('online')
  await s.tick(60000)
  s.count(4)
})

test('feedback never delays the caller, and the direct link appears only for a different unavailable origin', async () => {
  for (const different of [true, false]) {
    const s = await setup({directURL:different ? 'http://local.invalid/home/' : 'https://home.invalid/home/'})
    const {connectionNote:note, connectionText:text, connectionDirect:link} = s.ui
    assert(!note.hidden && link.hidden && text.textContent)
    await s.fail()
    await s.tick(950)
    assert(!note.hidden)
    assert.equal(link.hidden, !different)
    await s.emit(s.button, 'click')
    assert(link.hidden)
    const pending = s.api.discover()
    await s.answer(3)
    assert.equal(await pending, s.api.origins[0])
    s.state('online')
    await s.tick(950)
    assert(!note.hidden && link.hidden)
    await s.tick(5000)
    assert(note.hidden)
    s.count(2)
  }
})

for (const [name, pause, resume] of [
  ['visibility', s => s.visible(false), s => s.visible(true)],
  ['page history', s => s.emit(s.window, 'pagehide'), s => s.emit(s.window, 'pageshow', {persisted:true})],
  ['network', s => { s.navigator.onLine = false; return s.emit(s.window, 'offline') },
    s => { s.navigator.onLine = true; return s.emit(s.window, 'online') }]
]) {
  test(name + ' suspends pending and active retries, then resumes immediately without replay', async () => {
    const s = await setup()
    await s.fail()
    await s.tick(500)
    await pause(s)
    await s.tick(60000)
    s.count(1)
    await resume(s)
    s.count(2)
    s.state('checking')
    const waiting = s.api.discover()
    await pause(s)
    assert.equal(await waiting, null)
    assert(s.requests.slice(3).every(r => r.init.signal.aborted))
    await s.answer(3)
    await s.emit(s.button, 'click')
    await s.tick(60000)
    s.count(2)
    s.state('offline')
    await resume(s)
    s.count(3)
    await s.answer(7)
    s.state('online')
    await s.tick(60000)
    s.count(3)
  })
}

test('startup performs one read-only round, preserves all other API fields and reuses only fresh success', async () => {
  const s = await setup({networkAPI:false})
  assert(Object.isFrozen(s.api))
  for (const key of Object.keys(s.original)) if (key !== 'discover') assert.equal(s.api[key], s.original[key])
  await s.emit(s.window, 'pageshow', {persisted:false})
  const pending = s.api.discover()
  await s.emit(s.button, 'click')
  s.state('checking')
  s.count(1)
  await s.answer(1)
  assert.equal(await pending, s.api.origins[1])
  s.state('online')
  await s.tick(14999)
  assert.equal(await s.api.discover(), s.api.origins[1])
  s.count(1)
  await s.tick(1)
  const newer = s.api.discover()
  await flush()
  s.count(2)
  await s.answer(5)
  assert.equal(await newer, s.api.origins[2])
  await s.emit(s.button, 'click')
  s.count(3)
  s.state('checking')
})

test('failed HTTP, invalid JSON and wrong service never mark online or poison a retry', async () => {
  const s = await setup()
  const pending = s.api.discover()
  s.requests[0].resolve({...valid(), ok:false})
  s.requests[1].resolve({ok:true, json:async () => { throw Error('bad body') }})
  s.requests[2].resolve({ok:true, json:async () => ({ok:true, service:'wrong'})})
  assert.equal(await pending, null)
  s.state('offline')
  await s.emit(s.button,'click')
  s.count(2)
  for (const req of s.requests.slice(3)) req.reject(Error('mixed content blocked'))
  await flush()
  s.state('offline')
  const retry = s.api.discover()
  await flush()
  s.count(3)
  await s.answer(6)
  assert.equal(await retry, s.api.origins[0])
})

test('cancellation settles one caller without aborting others; the last cancellation aborts transport', async () => {
  const s = await setup()
  const a = new AbortController()
  const one = s.api.discover({signal:a.signal}), other = s.api.discover()
  a.abort()
  assert.equal(await one, null)
  assert(!s.requests[0].init.signal.aborted)
  await s.answer(0)
  assert.equal(await other, s.api.origins[0])
  const b = new AbortController()
  const cached = s.api.discover({signal:b.signal})
  b.abort()
  assert.equal(await cached, null)
  await s.tick(16000)
  assert.equal(await s.api.discover({signal:b.signal}), null)
  s.count(1)
  const c = new AbortController()
  const last = s.api.discover({signal:c.signal})
  await flush()
  c.abort()
  assert.equal(await last, null)
  assert(s.requests.slice(3).every(r => r.init.signal.aborted))
  await s.answer(3)
  await s.tick(60000)
  s.state('offline')
  s.count(2)
})

test('timeout includes body reads; a delayed response cannot replace a newer probe', async () => {
  const s = await setup()
  let finishBody
  s.requests[0].resolve({ok:true, json:() => new Promise(resolve => {finishBody = resolve})})
  const slow = s.api.discover()
  await flush()
  await s.tick(3500)
  assert.equal(await slow, null)
  s.state('offline')
  await s.emit(s.button, 'click')
  finishBody(await valid().json())
  await flush()
  s.state('checking')
  await s.answer(4)
  s.state('online')
  s.count(2)
})

test('network switch drops old results, aborts pending consumers and retries once online', async () => {
  const s = await setup()
  await s.answer(0)
  const cached = s.api.discover()
  await s.emit(s.navigator.connection, 'change')
  assert.equal(await cached, null)
  await s.emit(s.navigator.connection, 'change')
  await s.tick(349)
  s.count(1)
  await s.tick(1)
  s.count(2)
  const pending = s.api.discover()
  await s.emit(s.navigator.connection, 'change')
  assert.equal(await pending, null)
  assert(s.requests[3].init.signal.aborted)
  await s.answer(3)
  await s.tick(350)
  s.state('checking')
  await s.answer(6)
  s.state('online')
  s.navigator.onLine = false
  await s.emit(s.window, 'offline')
  s.state('offline')
  assert.equal(await s.api.discover(), null)
  await s.emit(s.button, 'click')
  s.count(3)
  s.navigator.onLine = true
  await s.emit(s.window, 'online')
  s.count(4)
  s.state('checking')
})

test('hidden, offline and history lifecycle never replay an action or reuse a stale address', async () => {
  const s = await setup({hidden:true, online:false})
  await s.visible(true)
  s.count(0)
  await s.visible(false)
  s.navigator.onLine = true
  await s.emit(s.window, 'online')
  s.count(0)
  await s.visible(true)
  await s.answer(1)
  await s.visible(false)
  assert.equal(await s.api.discover(), null)
  await s.tick(60000)
  s.count(1)
  await s.visible(true)
  s.count(2)
  const pending = s.api.discover()
  await s.emit(s.window, 'pagehide')
  assert.equal(await pending, null)
  await s.answer(4)
  s.state('offline')
  await s.emit(s.window, 'pageshow', {persisted:true})
  s.count(3)
  s.state('checking')
})
