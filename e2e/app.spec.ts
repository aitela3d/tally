import { readFileSync } from 'node:fs'
import { expect, test as base, type Page } from '@playwright/test'

const test = base.extend<{ app: Page }>({
  app: async ({ page }, use) => {
    const bad: string[] = []
    page.on('pageerror', (e) => bad.push(e.message)); page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) bad.push(m.text()) })
    await page.clock.install({ time: new Date('2027-01-05T12:00:00+05:00') })
    await page.goto('./'); await expect(page.locator('h1')).toBeVisible()
    await use(page)
    expect(bad).toEqual([])
  },
})
const phone = (p: Page) => (p.viewportSize()!.width < 820)
const open = async (p: Page, name: string) => {
  // The tabs are hidden while the iPhone keyboard is up: close it first.
  await p.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  const nav = p.locator('.side, .tabs')
  if (await nav.getByRole('button', { name, exact: true }).count()) await nav.getByRole('button', { name, exact: true }).click()
  else { await nav.getByRole('button', { name: 'Ещё', exact: true }).click(); await p.locator('.morel').getByRole('button', { name, exact: true }).click() }
}
const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).or(p.getByRole('radio', { name, exact: true })).or(p.getByRole('checkbox', { name, exact: true }))
const later = async (p: Page, iso: string) => { await p.clock.pauseAt(new Date(iso)); await p.clock.runFor(6000) }
const addHabit = async (p: Page, name: string, days?: number) => {
  await btn(p, 'Привычка').click(); await p.keyboard.type(name)
  if (days) { await btn(p, 'Дней подряд').click(); const n = p.locator('.numf input').last(); await n.fill(String(days)) }
  await btn(p, 'Сохранить').click(); await expect(p.locator('dialog')).toHaveCount(0)
  if (phone(p)) await p.locator('.crumb').click()
}

test('habit: create, mark, unmark, restart, midnight, miss', async ({ app: p }) => {
  await addHabit(p, 'Вода'); await addHabit(p, 'Душ', 2)
  const tick = (n: string) => p.getByRole('checkbox', { name: `${n}: Отметить` }), row = (n: string) => p.locator('.habit', { hasText: n })
  await tick('Вода').click(); await expect(tick('Вода')).toHaveClass(/on/); await tick('Вода').click(); await expect(tick('Вода')).not.toHaveClass(/on/)
  await tick('Вода').click(); await tick('Душ').click(); await expect(row('Вода').locator('.cnt')).toHaveText('1'); await p.reload(); await expect(row('Вода').locator('.cnt')).toHaveText('1'); await expect(p.locator('.under').first()).toContainText('сделано 2 из 2')
  await p.clock.pauseAt(new Date('2027-01-05T23:59:58+05:00')); await expect(tick('Вода')).toHaveClass(/on/); await later(p, '2027-01-06T00:00:01+05:00')
  await expect(tick('Вода')).not.toHaveClass(/on/); await expect(p.locator('.under').first()).toContainText('6 января'); await tick('Душ').click(); await expect(row('Душ')).toContainText('пройдена')
  await later(p, '2027-01-07T09:00:00+05:00'); await expect(row('Вода').locator('.cnt')).toHaveText('0'); await expect(row('Душ')).toHaveCount(0); await open(p, 'Банка'); await expect(p.locator('.page')).toContainText('Душ')
})

test('to-dos: add, complete, repeat, edit, trash, the past is closed', async ({ app: p }) => {
  await open(p, 'День'); const box = p.getByRole('textbox', { name: 'Дело' })
  for (const s of ['Почта', 'Полить цветы']) { await box.fill(s); await box.press('Enter') }
  await expect(p.locator('.task')).toHaveCount(2); await expect(box).toHaveValue('')
  await btn(p, 'Сделать текстом').click(); await p.getByRole('textbox', { name: 'Текст' }).fill('просто мысль'); await p.getByRole('textbox', { name: 'Текст' }).press('Enter'); await expect(p.locator('.tx')).toHaveText('просто мысль')
  await p.locator('.tt', { hasText: 'Полить' }).click(); await btn(p, 'Каждую неделю').click(); await expect(p.locator('.task em')).toHaveCount(1)
  await btn(p, 'Почта').first().click(); await expect(p.locator('.task.on')).toHaveCount(1)
  await p.locator('.tt', { hasText: 'Почта' }).click(); await p.locator('textarea.tt').fill('Почта и банк'); await p.locator('h1').last().click(); await expect(p.locator('.tt', { hasText: 'Почта и банк' })).toBeVisible()
  await p.goto('./#/day/2027-01-12'); await p.reload(); await expect(p.locator('.task')).toHaveCount(1); await p.locator('.tt').click(); await btn(p, 'Удалить').click(); await btn(p, 'Только это').click(); await expect(p.locator('.task')).toHaveCount(0)
  await btn(p, 'Вернуть').click(); await expect(p.locator('.task')).toHaveCount(1)
  await later(p, '2027-01-06T10:00:00+05:00'); await p.goto('./#/day/2027-01-05'); await expect(p.locator('.task.miss')).toHaveCount(1); await p.locator('.task.miss .tick').click(); await expect(p.locator('.task.miss')).toHaveCount(1); await expect(p.getByRole('textbox', { name: 'Дело' })).toHaveCount(0)
})

test('drafts and edits survive leaving and a restart', async ({ app: p }) => {
  await open(p, 'Заметки'); const box = p.getByRole('textbox', { name: 'Новая заметка' }); await box.fill('недописанное'); await open(p, 'День'); await p.getByRole('textbox', { name: 'Дело' }).fill('позвонить'); await open(p, 'Привычки'); await p.waitForTimeout(300); await p.reload()
  await open(p, 'Заметки'); await expect(box).toHaveValue('недописанное'); await btn(p, 'Сохранить').click(); await expect(p.locator('.note')).toContainText('недописанное'); await expect(box).toHaveValue('')
  await p.locator('.note').click(); await p.locator('.note textarea').fill('дописанное'); await open(p, 'День'); await expect(p.getByRole('textbox', { name: 'Дело' })).toHaveValue('позвонить'); await later(p, '2027-01-06T00:00:10+05:00'); await expect(p.getByRole('textbox', { name: 'Дело' })).toHaveValue('позвонить')
  await open(p, 'Заметки'); await expect(p.locator('.note')).toContainText('дописанное'); await p.locator('.note').click(); await p.locator('.note textarea').fill('не то'); await p.keyboard.press('Escape'); await expect(p.locator('.note')).toContainText('дописанное')
})

test('goal: category, emoji, photo, link, steps, complete, trash, erase, jar', async ({ app: p }) => {
  await open(p, 'Цели'); await btn(p, 'Цель').click(); await p.keyboard.type('Бег'); await btn(p, 'Эмодзи').click(); await p.locator('.emo input').fill('бег'); await p.locator('.eg button').first().click(); await btn(p, 'Новая категория').click(); await p.keyboard.type('Дом'); await btn(p, 'Сохранить').last().click(); await expect(p.locator('.opt.on')).toHaveText('Дом'); await btn(p, 'Сохранить').click()
  await expect(p.locator('.goal .g-e')).not.toBeEmpty(); await expect(p.locator('.cat h2').first()).toContainText('Дом'); await p.locator('.goal').click()
  await p.getByRole('textbox', { name: 'Новая запись' }).fill('план https://example.com/a.'); await p.locator('.compose input[type=file]').setInputFiles('public/icon-512.png'); await expect(p.locator('.pics img')).toHaveCount(1); await btn(p, 'Сохранить').click(); await expect(p.locator('.feed a')).toHaveAttribute('href', 'https://example.com/a'); await expect(p.locator('.ph img')).toBeVisible()
  await p.locator('.ph').click(); await expect(p.locator('dialog .full')).toBeVisible(); await p.locator('dialog .full').click(); await expect(p.locator('dialog')).toHaveCount(0)
  await p.getByRole('radio', { name: /^Шаги/ }).click(); const s = p.getByRole('textbox', { name: 'Шаг' }); await s.fill('раз'); await s.press('Enter'); await s.fill('два'); await s.press('Enter'); await btn(p, 'раз').first().click(); await expect(p.getByRole('radio', { name: 'Шаги 1 из 2' })).toBeVisible()
  await btn(p, 'Выполнить').click(); await expect(btn(p, 'Выполнено')).toBeVisible(); await p.reload(); await expect(btn(p, 'Выполнено')).toBeVisible()
  await btn(p, 'Изменить').last().click(); await btn(p, 'Удалить').click(); await open(p, 'Корзина'); await expect(p.locator('.bi')).toHaveCount(1); await btn(p, 'Стереть').click(); await p.locator('dialog .btn.red').click(); await expect(p.locator('.bi')).toHaveCount(0); await open(p, 'Банка'); await expect(p.locator('.goal.on')).toContainText('Бег')
})

test('sleep and money', async ({ app: p }) => {
  await open(p, 'Сон'); const f = p.locator('.sl:not(.h) .time'); await f.nth(0).fill('2340'); await f.nth(1).fill('730'); await f.nth(1).press('Enter'); await expect(p.locator('.sl:not(.h)').first()).toContainText('7 ч 50 мин'); await p.reload(); await expect(f.nth(0)).toHaveValue('23:40')
  await f.nth(2).fill('25:99'); await f.nth(2).blur(); await expect(p.locator('.sl:not(.h)').nth(1)).not.toContainText('мин')
  await open(p, 'Настройки'); await p.getByRole('switch', { name: 'Раздел «Деньги»' }).click(); await open(p, 'Деньги'); await btn(p, 'Новая запись').click(); await p.locator('dialog input').first().fill('6490,5'); await btn(p, 'Сохранить').click(); await expect(p.locator('.mo')).toContainText('6 490,5'.replace(' ', '\u00a0'))
})

test('copy to a file, "Delete everything", loading it back', async ({ app: p }) => {
  await addHabit(p, 'Вода'); await p.getByRole('checkbox', { name: 'Вода: Отметить' }).click(); await open(p, 'Настройки')
  // On the iPhone the copy leaves through the share sheet. It is refused once here: preparing took too long, a second tap is needed.
  let text = ''
  if (phone(p)) {
    await p.evaluate(() => { let n = 0; Object.assign(navigator, { canShare: () => true, share: async (d: ShareData) => { if (!n++) throw new DOMException('', 'NotAllowedError'); (window as unknown as { got: string }).got = await d.files![0]!.text() } }) })
    await btn(p, 'Сохранить в файл').click(); await expect(p.locator('dialog')).toContainText('Копия готова'); await p.locator('dialog .btn.pri').click(); await expect(p.locator('.toast')).toBeVisible(); text = await p.evaluate(() => (window as unknown as { got: string }).got)
  } else { const [file] = await Promise.all([p.waitForEvent('download'), btn(p, 'Сохранить в файл').click()]); text = readFileSync(await file.path(), 'utf8') }
  await btn(p, 'Удалить всё').click(); await expect(p.locator('dialog .btn.red')).toBeDisabled(); await p.locator('dialog input').fill('удалить'); await p.locator('dialog .btn.red').click(); await expect(p.locator('dialog')).toHaveCount(0); await open(p, 'Привычки'); await expect(p.locator('.habit')).toHaveCount(0); await p.reload(); await expect(p.locator('.habit')).toHaveCount(0)
  await open(p, 'Настройки'); await p.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(text) }); await expect(p.locator('.toast')).toContainText('2'); await open(p, 'Привычки'); await expect(p.locator('.habit .cnt')).toHaveText('1')
})

test('look: theme, language, accent, sound and motion are remembered; dialogs close', async ({ app: p }) => {
  await open(p, 'Настройки'); await btn(p, 'Светлая').click(); await btn(p, 'Бордовый').click(); await p.getByRole('switch', { name: 'Анимации' }).click(); await btn(p, 'Короткий').click(); await btn(p, 'English').click(); await expect(p.locator('h1')).toHaveText('Settings'); await p.waitForTimeout(200); await p.reload(); await expect(p.locator('html')).toHaveAttribute('data-theme', 'light'); await expect(p.locator('html')).toHaveAttribute('data-motion', 'off'); await expect(btn(p, 'Burgundy')).toHaveAttribute('aria-pressed', 'true'); await expect(btn(p, 'Brief')).toHaveClass(/on/)
  await open(p, 'Habits'); await btn(p, 'Habit').click(); await p.keyboard.press('Escape'); await expect(p.locator('dialog')).toHaveCount(0); await btn(p, 'Habit').click(); await p.mouse.click(5, 5); await expect(p.locator('dialog')).toHaveCount(0)
})

test('reordering a to-do and a goal', async ({ app: p }) => {
  await open(p, 'День'); const box = p.getByRole('textbox', { name: 'Дело' }); for (const s of ['а', 'б', 'в']) { await box.fill(s); await box.press('Enter') }
  const settle = async () => { for (let i = 0; i < 4; i++) { await new Promise((r) => setTimeout(r, 200)); await p.clock.runFor(40) } }
  const drag = async (from: string, to: string) => {
    const a = (await p.locator(from).boundingBox())!, b = (await p.locator(to).boundingBox())!, x = a.x + a.width - 40, y = a.y + a.height / 2, y2 = b.y + b.height / 2 + 4, x2 = b.x + b.width - 40
    if (!phone(p)) { await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x, y + 10, { steps: 3 }); await p.mouse.move(x2, y2, { steps: 12 }); await settle(); await p.mouse.up(); return }
    await p.evaluate(([x, y]) => { document.elementFromPoint(x!, y!)!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', pointerId: 7, clientX: x!, clientY: y!, button: 0, isPrimary: true })) }, [x, y]); await p.clock.runFor(300)
    for (let i = 1; i <= 10; i++) { await p.evaluate(([x, y]) => { window.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'touch', pointerId: 7, clientX: x!, clientY: y! })) }, [x + ((x2 - x) * i) / 10, y + ((y2 - y) * i) / 10]); await p.clock.runFor(20) }
    await settle(); await p.evaluate(() => window.dispatchEvent(new PointerEvent('pointerup', { pointerType: 'touch', pointerId: 7 })))
  }
  await drag('.task:nth-child(1)', '.task:nth-child(3)'); await expect(p.locator('.tt')).toHaveText(['б', 'в', 'а']); await expect(p.locator('.ghost')).toHaveCount(0); await p.clock.runFor(400); await p.reload(); await expect(p.locator('.tt')).toHaveText(['б', 'в', 'а'])
  await open(p, 'Цели'); for (const s of ['раз', 'два']) { await btn(p, 'Цель').click(); await p.keyboard.type(s); await btn(p, 'Сохранить').click(); await expect(p.locator('dialog')).toHaveCount(0) }
  await drag('.goal:nth-child(1)', '.goal:nth-child(2)'); await expect(p.locator('.goal p')).toHaveText(['два', 'раз'])
})
test('an expired key: seen on every screen, a new one goes right in', async ({ page: p }) => {
  let good = 'github_pat_old_0000000000000000'
  await p.route('https://api.github.com/**', (r) => {
    const u = new URL(r.request().url()), h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h })
    if (!r.request().headers().authorization?.endsWith(good)) return r.fulfill({ status: 401, headers: h, json: {} })
    if (u.pathname === '/user') return r.fulfill({ headers: h, json: { login: 'me' } })
    if (u.pathname === '/repos/me/tally-data') return r.fulfill({ headers: h, json: { full_name: 'me/tally-data', private: true, default_branch: 'main' } })
    return r.fulfill({ status: 404, headers: h, json: {} })
  })
  await p.goto('./'); await expect(p.locator('h1')).toBeVisible(); await open(p, 'Настройки')
  const key = p.locator('input[type=password]')
  await key.fill(good); await btn(p, 'Подключить').click(); await expect(btn(p, 'Отключить')).toBeVisible(); await expect(key).toHaveCount(0)
  good = 'github_pat_new_0000000000000000'
  await btn(p, 'Синхронизировать').click(); await expect(p.locator('.alarm')).toHaveText('Ключ не подходит или закончился. Создай новый.')
  await expect(key).toBeVisible(); await open(p, 'День'); await expect(p.locator('.alarm')).toBeVisible(); await open(p, 'Настройки')
  await key.fill(good); await btn(p, 'Подключить').click(); await expect(p.locator('.alarm')).toHaveCount(0); await expect(key).toHaveCount(0); await expect(btn(p, 'Отключить')).toBeVisible()
})
test.describe('another device language', () => {
  test.use({ locale: 'en-US' })
  test('the first start is in English, a chosen language stays', async ({ app: p }) => {
    await expect(p.locator('h1').first()).toHaveText('Habits'); await p.goto('./#/settings'); await btn(p, 'Русский').click(); await p.goto('./#/habits'); await p.reload(); await expect(p.locator('h1').first()).toHaveText('Привычки')
  })
})
