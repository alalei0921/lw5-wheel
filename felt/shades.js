// Discovery never moves a shade. Each trusted tap sends at most one group command.
(() => {
  'use strict'
  const local = window.LW5LocalControl
  const up = document.querySelector('.felt-home #shadeUp')
  const down = document.querySelector('.felt-home #shadeDown')
  if (!up || !down || !local) return

  const dialog = document.createElement('dialog')
  dialog.id = 'shadeDialog'
  dialog.className = 'felt-dialog'
  dialog.setAttribute('aria-labelledby','shadeTitle')
  dialog.setAttribute('aria-describedby','shadeMessage')
  dialog.innerHTML = `
    <style>
      #shadeDialog{width:min(364px,calc(100% - 32px));max-height:88vh;overflow:auto;text-align:center;padding:24px 20px 22px}
      #shadeDialog [hidden]{display:none!important}
      #shadeDialog button,#shadePanel{display:inline-block;background:#f1e5d5;color:#543c31;font-weight:630;border-radius:16px;padding:12px 16px;min-height:44px;font-size:15px}
      #shadeClose{position:absolute;top:15px;right:15px;width:40px;min-height:40px!important;border-radius:50%!important;padding:0!important;font-size:23px!important}
      #shadeDialog img{width:90px;height:82px;object-fit:contain;filter:drop-shadow(0 6px 8px #787e481f);margin:8px auto 16px}
      #shadeDialog h2{display:block;margin:0;line-height:1.4;font-size:21px}
      #shadeDialog p{margin:8px auto 0;font-size:14px;line-height:1.65;color:#755c50}
      #shadeDialog :is(#shadeCheck,#shadeHelp){margin-top:16px}
      #shadeDialog #shadePanel{width:100%;text-decoration:none;color:#2e5749;background:#d8efdd}
      #shadeDialog summary{cursor:pointer;padding:7px}
      @media(prefers-reduced-motion:no-preference){
        #shadeDialog[data-state=busy] img{animation:shadeMove 1.7s ease-in-out infinite alternate}
        #shadeDialog[data-direction=close] img{animation-direction:alternate-reverse}
        @keyframes shadeMove{from{transform:translateY(4px)}to{transform:translateY(-4px)}}
      }
    </style>
    <button id="shadeClose" type="button" aria-label="关闭遮阳帘窗口">×</button>
    <img src="./felt/curtain.webp" alt="">
    <div role="status" aria-atomic="true"><h2 id="shadeTitle"></h2><p id="shadeMessage"></p></div>
    <button id="shadeCheck" type="button" hidden>只查询当前状态</button>
    <div id="shadeHelp" hidden><a id="shadePanel" target="_top" rel="noreferrer">进入遮阳帘中控</a></div>`
  document.body.append(dialog)
  const $ = id => dialog.querySelector('#shade'+id)
  const check = $('Check'), panel = $('Panel'), help = $('Help')
  const panelPath = '/aurora'
  local.addHelp(panel, panelPath)
  const label = {open:'上升', close:'下降'}
  let pending = null

  function show(state,title,message) {
    dialog.dataset.state = state
    $('Title').textContent = title
    $('Message').textContent = message
    check.hidden = state !== 'unknown'
    help.hidden = state === 'busy' || state === 'ready'
  }
  function unavailable() {
    show('offline','还未连接家庭中控',
      '尚未发送指令。连接家庭 Wi-Fi 后，可进入中控点「全部'+label[dialog.dataset.direction]+'」。')
  }
  function unconfirmed() {
    show('unknown','遮阳帘状态未确认','可查询两间房的当前状态，不会自动重发指令。')
  }
  // The controller reports relay directions, not the physical limits of travel.
  function confirmed(data,direction) {
    if (!data || data.relayOnline !== true || data.relayError ||
        !Array.isArray(data.curtains) || data.curtains.length !== 4) return false
    return ['living','bedroom'].every(room =>
      ['open','close'].every(action => data.curtains.some(item =>
        item?.roomId === room && item.action === action && item.on === (direction === action))))
  }
  function finish(task) {
    if (!task || pending !== task) return
    pending = null
    task.controller.abort()
    up.disabled = down.disabled = false
  }
  async function run(event, direction, readOnly = false) {
    if (!event.isTrusted || pending || document.hidden || document.prerendering || window.self !== window.top) return
    if (readOnly) {
      if (!dialog.open || check.hidden) return
    } else {
      if (document.querySelector('dialog[open]') || document.body.matches('.tool-active,.nebula-active')) return
      dialog.dataset.direction = direction
      dialog.showModal()
      $('Close').focus({preventScroll:true})
    }
    const task = {controller:new AbortController(), readOnly, sent:false}
    const {signal} = task.controller
    pending = task
    up.disabled = down.disabled = true
    const target = panelPath + (direction === 'open' ? '#allOpen' : '#allClose')
    panel.href = local.fallbackOrigin + target
    show('busy','正在连接家庭中控',readOnly ? '只查询当前状态。' : '客厅和主卧遮阳帘全部'+label[direction]+'。')
    let timer
    try {
      const origin = navigator.onLine === false ? null : await local.discover({signal})
      if (pending !== task || signal.aborted || !dialog.open) return
      if (!local.origins.includes(origin) || navigator.onLine === false || document.hidden)
        return readOnly ? unconfirmed() : unavailable()
      panel.href = origin + target
      show('busy',readOnly ? '正在查询遮阳帘' : '正在确认'+label[direction]+'指令',
        readOnly ? '不会改变遮阳帘状态。' : '中控依次处理客厅和主卧。关闭窗口不会停止遮阳帘。')
      timer = setTimeout(() => task.controller.abort(), readOnly ? 12000 : 45000)
      task.sent = !readOnly
      const response = await fetch(origin + (readOnly ? '/api/aurora/status' : '/api/curtains/all/' + direction), {
        method:readOnly ? 'GET' : 'POST', cache:'no-store', credentials:'omit',
        redirect:'error', referrerPolicy:'no-referrer', signal
      })
      if (!response.ok) throw new Error()
      const data = await response.json()
      if (pending !== task || !dialog.open) return
      if ((!readOnly && data.ok !== true) || !confirmed(data,direction)) return unconfirmed()
      show('ready','两间房的'+label[direction]+'信号已确认','客厅和主卧均已确认方向。实际位置请以现场为准。')
    } catch {
      if (pending === task && dialog.open) {
        if (readOnly || task.sent) unconfirmed()
        else unavailable()
      }
    } finally {
      clearTimeout(timer)
      finish(task)
    }
  }
  for (const [button, direction] of [[up,'open'],[down,'close']]) {
    button.setAttribute('aria-controls',dialog.id)
    button.setAttribute('aria-haspopup','dialog')
    button.addEventListener('click', e => run(e, direction))
  }
  check.addEventListener('click', e => run(e,dialog.dataset.direction,true))
  function dismiss() {
    if (!pending?.sent) finish(pending)
    dialog.close()
    if (pending?.sent) window.LW5UI?.notify('中控仍在处理遮阳帘指令，请稍候。')
  }
  $('Close').addEventListener('click', dismiss)
  dialog.addEventListener('cancel', e => { e.preventDefault(); dismiss() })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && pending && !pending.sent) {
      pending.readOnly ? unconfirmed() : unavailable()
      finish(pending)
    }
  })
  window.addEventListener('pagehide', () => { finish(pending); dialog.close() })
})()
