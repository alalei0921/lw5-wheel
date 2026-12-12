// Only a tap on the existing link may leave the web app for the LAN home.
// A stored preference from an older version is not a connectivity result.
(() => {
  'use strict'
  const hint = '打开家庭直连会跳转到家庭地址，可能显示浏览器工具栏'
  for (const link of document.querySelectorAll('#connectionDirect, .home-lan')) {
    link.title = hint
    link.setAttribute('aria-label', '家庭直连，' + hint)
  }
})()
