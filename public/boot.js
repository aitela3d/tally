// Before the first paint: theme and language without a flash.
(function () {
  var p = null
  try { p = JSON.parse(localStorage.getItem('tally.look') || 'null') } catch (e) {}
  p = p || { theme: 'dark' }
  var dark = p.theme === 'system' ? matchMedia('(prefers-color-scheme: dark)').matches : p.theme !== 'light'
  var d = document.documentElement
  d.dataset.theme = dark ? 'dark' : 'light'
  d.dataset.d = matchMedia('(min-width: 820px)').matches ? 'mac' : 'phone'
  d.lang = p.lang || (/^ru\b/i.test(navigator.language || 'ru') ? 'ru' : 'en')
  document.querySelector('meta[name="theme-color"]').content = dark ? '#0F1312' : '#F3F5F3'
})()
