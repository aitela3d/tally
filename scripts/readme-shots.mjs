// Pictures for the README, taken from the example with an invented year. Needs `npm run dev`. node scripts/readme-shots.mjs
import { webkit } from '@playwright/test'
import { mkdirSync } from 'node:fs'
const OUT = 'docs/screenshots', b = await webkit.launch()
mkdirSync(OUT, { recursive: true })
const ctx = { mac: await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 }), phone: await b.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }) }
const LIGHTS = '<i style="position:absolute;left:20px;top:20px;width:12px;height:12px;border-radius:50%;background:#FF5F57;box-shadow:20px 0 #FEBC2E,40px 0 #28C840"></i>'
async function take(kind, route, { theme = 'dark', lang = 'en', click = [], scroll = 0 } = {}) {
  const p = await ctx[kind].newPage()
  await p.goto(`http://localhost:5175/tally/example/?theme=${theme}&lang=${lang}#/${route}`); await p.waitForSelector('.app h1')
  for (const c of click) { await p.locator(c).first().click(); await p.waitForTimeout(200) }
  if (scroll) await p.locator('[data-scroll]').last().evaluate((e, y) => { e.scrollTop = y }, scroll)
  await p.waitForTimeout(500)
  const s = (await p.screenshot()).toString('base64'); await p.close(); return `data:image/png;base64,${s}`
}
/** A window or a phone on a transparent background. */
const mac = (src, w) => `<div style="position:relative;width:${w}px;border-radius:12px;overflow:hidden;box-shadow:0 0 0 1px rgb(128 128 128/.35)"><img src="${src}" style="width:100%;display:block"><div style="position:absolute;inset:0;transform:scale(${w / 1280});transform-origin:0 0">${LIGHTS}</div></div>`
const phone = (src, w) => `<div style="width:${w}px;border-radius:${w * 0.13}px;overflow:hidden;border:${w * 0.022}px solid #1B1E1D;box-shadow:0 0 0 1px rgb(128 128 128/.45);background:#0F1312;padding:${w * 0.09}px 0 0"><img src="${src}" style="width:100%;display:block"></div>`
async function save(name, html, width) {
  const p = await b.newPage({ viewport: { width, height: 100 }, deviceScaleFactor: 1.5 })
  await p.setContent(`<body style="margin:0;width:${width}px"><div id="x" style="display:inline-block;padding:2px">${html}</div>`); await p.waitForTimeout(150)
  await p.locator('#x').screenshot({ path: `${OUT}/${name}.png`, omitBackground: true }); await p.close()
}
const [habits, iphone] = await Promise.all([take('mac', 'habits/x0', { click: ['text=Year'] }), take('phone', 'habits')])
await save('hero', `<div style="position:relative;padding:0 60px 46px 0">${mac(habits, 1080)}<div style="position:absolute;right:0;bottom:0">${phone(iphone, 250)}</div></div>`, 1160)
const M = { day: ['day'], goal: ['goals/half'], jar: ['jar'], sleep: ['sleep', { click: ['text=Month'] }], notes: ['notes'], light: ['habits/x0', { theme: 'light' }], russian: ['habits/x0', { lang: 'ru' }] }
const P = { 'phone-day': ['day'], 'phone-goals': ['goals'], 'phone-goal': ['goals/half'], 'phone-jar': ['jar'], 'phone-habit': ['habits/x0'] }
await Promise.all([...Object.entries(M).map(async ([n, [r, o]]) => save(n, mac(await take('mac', r, o), 940), 960)), ...Object.entries(P).map(async ([n, [r, o]]) => save(n, phone(await take('phone', r, o), 390), 400))])
await b.close()
