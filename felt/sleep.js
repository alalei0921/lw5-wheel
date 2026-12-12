// A single deliberate tap, a single request, and a verified nine-circuit receipt.
(() => {
  'use strict'
  const launch = document.querySelector('.felt-home #sleepLaunch')
  const local = window.LW5LocalControl
  if (!launch || !local) return

  const style = document.createElement('style')
  style.textContent = `
    #sleepDialog{position:fixed;inset:0;margin:auto;box-sizing:border-box;width:min(364px,calc(100% - 32px));max-height:88vh;overflow:auto;padding:24px 20px 22px;border:0;border-radius:30px;color:#543c31;background:#fffaf0;text-align:center;box-shadow:0 20px 70px #18183060}
    #sleepDialog::backdrop{background:#19203870;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
    #sleepDialog button{cursor:pointer;border:0;color:inherit;background:#f1e5d5;min-height:44px;padding:8px 16px;border-radius:16px;font:inherit;font-weight:600}
    #sleepDialog #sleepClose{position:absolute;top:15px;right:15px;min-height:40px;width:40px;padding:0;border-radius:50%;font-size:23px}
    #sleepDialog img{width:87px;height:87px;margin:7px auto 14px;object-fit:contain;filter:drop-shadow(0 6px 10px #d6832226)}
    #sleepDialog h2{display:block;font-size:21px;line-height:1.4;margin:0;color:inherit}
    #sleepDialog p{line-height:1.65;font-size:14px;color:#7e6354;margin:8px 0 0}
    #sleepDialog #sleepHelp{margin-top:18px;line-height:1.5}
    #sleepDialog #sleepPanel{display:block;text-decoration:none;background:#d7e6ff;color:#334e74;border-radius:16px;padding:12px;font-size:15px;font-weight:650}
    #sleepDialog #sleepCheck{margin-top:16px}
    #sleepDialog summary{padding:8px;cursor:pointer}
    #sleepDialog:not([data-state=ready]) #sleepCheck[hidden],#sleepDialog [hidden]{display:none!important}
    @media(prefers-reduced-motion:no-preference){
      #sleepDialog[data-state=busy] img{animation:feltSleepDrift 2.4s ease-in-out infinite}
      @keyframes feltSleepDrift{50%{transform:translateY(-4px) rotate(-8deg)}}
    }`
  document.head.append(style)
  const dialog = document.createElement('dialog')
  dialog.id = 'sleepDialog'
  dialog.setAttribute('aria-labelledby', 'sleepTitle')
  dialog.setAttribute('aria-describedby', 'sleepDetail')
  dialog.innerHTML = `
    <button id="sleepClose" type="button" aria-label="关闭睡眠面板">×</button>
    <img src="./felt/moon.webp" alt="">
    <div role="status" aria-live="polite" aria-atomic="true">
      <h2 id="sleepTitle"></h2><p id="sleepDetail"></p>
    </div>
    <button type="button" id="sleepCheck" hidden>仅查询灯光状态</button>
    <div id="sleepHelp" hidden><a id="sleepPanel" target="_top" rel="noreferrer">进入家庭中控</a></div>`
  document.body.append(dialog)
  launch.setAttribute('aria-controls', dialog.id)
  const title = dialog.querySelector('#sleepTitle')
  const detail = dialog.querySelector('#sleepDetail')
  const help = dialog.querySelector('#sleepHelp')
  const panel = dialog.querySelector('#sleepPanel')
  const check = dialog.querySelector('#sleepCheck')
  const close = dialog.querySelector('#sleepClose')
  const panelPath = '/#sleepMode'
  local.addHelp(panel, panelPath)
  let current = null

  function show(state, heading, message) {
    dialog.dataset.state = state
    title.textContent = heading
    detail.textContent = message
    check.hidden = state !== 'unknown'
    help.hidden = state !== 'unavailable' && state !== 'unknown'
  }
  function unavailable() {
    show('unavailable', '还未连接家庭中控', '尚未发送指令。连上家庭 Wi-Fi 后，可进入中控点「睡眠模式」。')
  }
  function unconfirmed() {
    show('unknown', '灯光状态未确认', '可查询当前状态，不会自动重复发送睡眠指令。')
  }
  function targetReached(lights) {
    if (!Array.isArray(lights) || lights.length !== 9) return false
    const states = new Map(lights.map(light => [light.loop, light]))
    for (let i = 1; i <= 9; i++) {
      if (states.get(i)?.on !== (i === 9)) return false
    }
    return !states.get(9).name || states.get(9).name === '主卧射灯'
  }
  function stop() {
    const task = current
    if (!task) return
    current = null
    task.controller.abort()
    launch.disabled = false
  }
  async function run(event, readOnly) {
    if (!event.isTrusted || current || document.hidden || window.top !== window.self) return
    if (readOnly) {
      if (!dialog.open || check.hidden) return
    } else {
      if (document.querySelector('dialog[open]') || document.body.matches('.tool-active,.nebula-active')) return
      dialog.showModal()
      close.focus({preventScroll:true})
    }
    const task = {controller:new AbortController(), sent:false, readOnly}
    const {signal} = task.controller
    current = task
    launch.disabled = true
    panel.href = local.fallbackOrigin + panelPath
    show('busy', '正在连接家庭中控', readOnly ? '只查询灯光状态' : '仅保留主卧射灯，关闭其余 8 盏灯。')
    let timer
    try {
      const origin = navigator.onLine === false ? null : await local.discover({signal})
      if (task !== current || !dialog.open || signal.aborted) return
      if (!local.origins.includes(origin) || navigator.onLine === false || document.hidden) {
        return readOnly ? unconfirmed() : unavailable()
      }
      panel.href = origin + panelPath
      show('busy', readOnly ? '正在查询灯光' : '正在准备入睡',
        readOnly ? '不会改变灯光。' : '等待中控确认 9 路灯光。关闭此窗口不会撤回指令。')
      timer = setTimeout(() => task.controller.abort(), readOnly ? 12000 : 45000)
      task.sent = !readOnly
      const response = await fetch(origin + (readOnly ? '/api/status' : '/api/sleep'), {
        method: readOnly ? 'GET' : 'POST', cache:'no-store', credentials:'omit',
        redirect:'error', referrerPolicy:'no-referrer', signal
      })
      if (!response.ok) throw new Error()
      const data = await response.json()
      if (current !== task || !dialog.open) return
      if ((!readOnly && data.ok !== true) || !targetReached(data.lights)) return unconfirmed()
      show('ready', '晚安，好梦', '主卧射灯亮着，其余 8 盏灯已关闭。')
    } catch {
      if (current === task && dialog.open) (readOnly || task.sent) ? unconfirmed() : unavailable()
    } finally {
      clearTimeout(timer)
      if (current === task) stop()
    }
  }
  launch.addEventListener('click', event => run(event, false))
  check.addEventListener('click', event => run(event, true))
  function dismiss() {
    if (!current?.sent) stop()
    dialog.close()
    if (current?.sent) window.LW5UI?.notify('中控正在处理睡眠指令，请稍候。')
  }
  close.addEventListener('click', dismiss)
  dialog.addEventListener('cancel', e => { e.preventDefault(); dismiss() })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && current && !current.sent) {
      current.readOnly ? unconfirmed() : unavailable()
      stop()
    }
  })
  window.addEventListener('pagehide', () => { stop(); dialog.close() })
})()
