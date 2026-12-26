// Pictures of the example screens on one sheet. node scripts/shots.mjs <folder> <mac|phone> <dark|light> <ru|en> screen[,screen…]
import { webkit } from '@playwright/test'
import { mkdirSync, readFileSync } from 'node:fs'
const [dir, kind, theme, lang, list] = process.argv.slice(2)
mkdirSync(dir, { recursive: true })
const phone = kind === 'phone', b = await webkit.launch()
const ctx = await b.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 }, deviceScaleFactor: phone ? 1.5 : 1, hasTouch: phone, isMobile: phone })
const bad = []
const shots = await Promise.all(list.split(',').map(async (name, i) => {
  const p = await ctx.newPage()
  p.on('pageerror', (e) => bad.push(`${name}: ${e.message}`)); p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) bad.push(`${name}: ${m.text()}`) })
  const [route, ...acts] = name.split('+')
  await p.goto(`http://localhost:5175/tally/example/?theme=${theme}&lang=${lang}#/${route}`)
  await p.waitForSelector('.app h1', { timeout: 8000 }).catch(() => { throw new Error(name + ' did not open: ' + bad.join(' | ')) })
  for (const a of acts) { if (a.startsWith('~')) await p.locator('[data-scroll]').last().evaluate((e, y) => { e.scrollTop = y }, +a.slice(1)); else await p.locator(a.replaceAll('§', ',')).first().click(); await p.waitForTimeout(150) }
  await p.waitForTimeout(350)
  const wide = await p.evaluate(() => [...document.querySelectorAll('[data-scroll], .app')].filter((e) => e.scrollWidth > e.clientWidth + 1 && !e.matches('.ebox')).map((e) => `${e.className} ${e.scrollWidth}>${e.clientWidth}`))
  if (wide.length) bad.push(`${name}: wider than the screen ${wide}`)
  const file = `${dir}/${kind}-${theme}-${lang}-${i}.png`
  await p.screenshot({ path: file }); await p.close(); return file
}))
const cols = phone ? Math.min(shots.length, 4) : Math.min(shots.length, 2), w = phone ? 390 : 960
const s = await b.newPage({ viewport: { width: cols * (w + 10) + 10, height: 100 } })
await s.setContent(`<body style="margin:0;background:#777;display:grid;grid-template-columns:repeat(${cols},${w}px);gap:10px;padding:10px">${shots.map((f) => `<img width="${w}" src="data:image/png;base64,${readFileSync(f).toString('base64')}">`).join('')}`)
await s.screenshot({ path: `${dir}/sheet-${kind}-${theme}-${lang}.png`, fullPage: true })
console.log(bad.length ? bad.join('\n') : 'clean')
await b.close()
