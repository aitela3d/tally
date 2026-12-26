import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { Data, markId } from '../src/data/data'
import { IdbBackend, MemoryBackend, type Backend } from '../src/store/backend'
import { Store } from '../src/store/store'
import { monthOf } from '../src/store/types'
import { add } from '../src/rules/day'

const noon = (day: string) => Date.parse(day + 'T07:00:00Z')
async function world(day: string, backend: Backend = new MemoryBackend()) {
  const clock = { ms: noon(day) }
  const store = new Store(backend, () => clock.ms), d = new Data(store, () => clock.ms)
  await store.init()
  return { clock, store, d, backend, go: (x: string) => { clock.ms = noon(x) } }
}
const again = async (w: Awaited<ReturnType<typeof world>>) => { await w.store.flush(); const n = await world('2027-01-01', w.backend); n.clock.ms = w.clock.ms; return n }

describe('storage', () => {
  for (const [name, make] of [['memory', () => new MemoryBackend()], ['phone database', () => new IdbBackend('t' + Math.random())]] as const) {
    it(`${name}: everything is there after a restart`, async () => {
      const w = await world('2027-01-05', make())
      const h = w.d.addHabit({ name: 'Вода', from: '2027-01-05', unit: 'times', f: { k: 'day' } })
      w.d.toggleMark(h); w.d.addTask('2027-01-05', 'do', 'Почта'); w.d.setNight('2027-01-04', { bed: 1410, up: 430 })
      const n = await again(w)
      expect(n.d.habits()[0]!.v.count).toBe(1); expect(n.d.day('2027-01-05')[0]!.text).toBe('Почта'); expect(n.d.night('2027-01-04')).toEqual({ bed: 1410, up: 430 })
      expect(n.store.deviceId).toBe(w.store.deviceId)
      await n.store.backend.putPhoto('p', new Blob([new Uint8Array([1, 2, 3])])); expect((await n.store.backend.getPhoto('p'))!.size).toBe(3)
      await n.store.backend.backup('daily')
    })
    it(`${name}: "Delete everything" erases entries and photos, keeps settings`, async () => {
      const w = await world('2026-12-30', make())
      const g = w.d.addGoal({ title: 'Бег', emoji: '🏃' }, 'year', '2027')
      await w.backend.putPhoto('ph', new Blob(['x'])); w.d.addEntry(g, '', [{ id: 'ph', w: 1, h: 1 }])
      w.d.toggleGoal(g); w.d.setMoneyOn(true); w.d.setZone(180)
      w.store.setPref({ prefs: { lang: 'en' } })
      expect(w.d.jar()).toHaveLength(1)
      expect(await w.store.wipeAll()).toBe(true)
      const n = await again(w)
      expect(n.d.goals('year', '2027')).toEqual([]); expect(n.d.jar()).toEqual([]); expect(await n.backend.photoIds()).toEqual([])
      expect(n.d.moneyOn).toBe(true); expect(n.d.zone()).toBe(180); expect(n.store.getKv('prefs')).toEqual({ lang: 'en' })
      expect(n.store.everything().filter((r) => r.type !== 'setting' && r.type !== 'wipe')).toEqual([])
      n.d.addTask('2026-12-31', 'do', 'после'); expect((await again(n)).d.day('2026-12-31')).toHaveLength(1)
    })
  }
  it('the disk does not write: nothing is lost, it is saved later', async () => {
    const b = new MemoryBackend(), w = await world('2027-01-05', b)
    await w.store.flush(); b.fail = true
    w.d.addTask('2027-01-05', 'do', 'раз'); expect(await w.store.flush()).toBe(false); expect(w.store.saveError).toBe(true)
    w.d.addTask('2027-01-05', 'do', 'два'); b.fail = false
    expect(await w.store.flush()).toBe(true); expect(w.store.saveError).toBe(false)
    expect((await again(w)).d.day('2027-01-05').map((x) => x.text)).toEqual(['раз', 'два'])
  })
  it('the disk fails during "Delete everything": erased on retry', async () => {
    const b = new MemoryBackend(), w = await world('2027-01-05', b)
    w.d.addTask('2027-01-05', 'do', 'раз'); await w.store.flush(); b.fail = true
    expect(await w.store.wipeAll()).toBe(false); b.fail = false; expect(await w.store.flush()).toBe(true)
    expect([...b.records.keys()]).toEqual(['wipe'])
  })
  it('merging: the later edit wins, the order does not matter', async () => {
    const a = await world('2027-01-05'), b = await world('2027-01-05')
    const h = a.d.addHabit({ name: 'Вода', from: '2027-01-05', unit: 'times', f: { k: 'day' } })
    b.store.merge(a.store.everything()); a.d.toggleMark(h)
    b.clock.ms += 1000; b.d.toggleMark(h); b.clock.ms += 1000; b.d.toggleMark(h)
    const fa = a.store.everything(), fb = b.store.everything()
    a.store.merge(fb); b.store.merge([...fa].reverse())
    expect(a.d.habits()[0]!.v.count).toBe(0); expect(b.d.habits()[0]!.v.count).toBe(0)
    expect(a.store.merge(fb)).toBe(0)
  })
  it('"Delete everything" reaches another device: old entries do not return, new ones stay', async () => {
    const a = await world('2026-12-30'), b = await world('2026-12-30')
    a.d.addTask('2026-12-30', 'do', 'проба'); b.store.merge(a.store.everything()); b.d.addTask('2026-12-30', 'do', 'проба на телефоне'); b.d.setMoneyOn(true)
    const old = b.store.everything()
    a.clock.ms += 60_000; await a.store.wipeAll()
    b.clock.ms += 120_000; b.d.addTask('2026-12-31', 'do', 'уже настоящее')
    b.store.merge(a.store.everything())
    expect(b.d.day('2026-12-30')).toEqual([]); expect(b.d.day('2026-12-31')).toHaveLength(1); expect(b.d.moneyOn).toBe(true)
    expect(a.store.merge(old)).toBe(1) // settings only
    expect(a.d.day('2026-12-30')).toEqual([])
    expect((await again(b)).d.day('2026-12-31')).toHaveLength(1)
    // All surviving records go to the storage again.
    expect(b.store.dirtyMonths().map((x) => x.month)).toEqual([monthOf(b.clock.ms)])
  })
  it('the clock of the other device runs fast: "Delete everything" still erases', async () => {
    const a = await world('2026-12-30'), b = await world('2027-03-01')
    b.d.addTask('2027-03-01', 'do', 'из будущего'); a.store.merge(b.store.everything()); await a.store.wipeAll()
    expect(a.d.day('2027-03-01')).toEqual([]); b.store.merge(a.store.everything()); expect(b.d.day('2027-03-01')).toEqual([])
    a.d.addTask('2026-12-30', 'do', 'новое'); b.store.merge(a.store.everything()); expect(b.d.day('2026-12-30')).toHaveLength(1)
  })
  it('a copy from a file brings erased entries back and leaves newer ones alone', async () => {
    const w = await world('2027-01-05')
    w.d.addTask('2027-01-05', 'do', 'раз'); w.d.addTask('2027-01-05', 'do', 'два')
    const copy = structuredClone(w.store.everything()), id = w.d.day('2027-01-05')[0]!.id
    w.clock.ms += 1000; w.d.editTask('2027-01-05', id, 'новее')
    expect(w.store.restore(copy)).toBe(0)
    await w.store.wipeAll(); expect(w.store.restore(copy)).toBe(2)
    expect(w.d.day('2027-01-05').map((x) => x.text)).toEqual(['раз', 'два'])
    expect(w.store.restore([{ id: 'x' }, null, 5])).toBe(0)
  })
  it('a damaged record does not stop the others and is not erased from the disk', async () => {
    const b = new MemoryBackend(), w = await world('2027-01-05', b)
    w.d.addTask('2027-01-05', 'do', 'раз'); await w.store.flush()
    const load = b.load.bind(b); (b as Backend).load = async () => ({ ...(await load()), rejected: [{ bad: 1 }] })
    const n = await world('2027-01-05', b); expect(n.d.day('2027-01-05')).toHaveLength(1); expect(b.backups).toEqual(['damaged'])
  })
})

describe('actions', () => {
  it('habit: created in December, starts on January 1', async () => {
    const w = await world('2026-12-28'), h = w.d.addHabit({ name: 'Зал', from: '2027-01-01', unit: 'weeks', f: { k: 'week', n: 4 } })
    expect(w.d.toggleMark(h)).toBe('deny'); expect(w.d.habit(h)!.v.waits).toBe(true)
    w.clock.ms = Date.parse('2026-12-31T18:59:59Z'); expect(w.d.toggleMark(h)).toBe('deny')
    w.clock.ms = Date.parse('2026-12-31T19:00:00Z'); expect(w.d.toggleMark(h)).toBe('on'); expect(w.d.toggleMark(h)).toBe('off'); expect(w.d.toggleMark(h)).toBe('on')
    w.d.editHabit(h, { name: 'Зал', from: '2027-02-01', unit: 'weeks', f: { k: 'week', n: 4 } }); expect(w.d.habit(h)!.h.from).toBe('2027-01-01')
  })
  it('the past cannot be marked, a mark always lands on today', async () => {
    const w = await world('2027-01-01'), h = w.d.addHabit({ name: 'Вода', from: '2026-12-01', unit: 'times', f: { k: 'day' } })
    expect(w.d.habit(h)!.h.from).toBe('2027-01-01')
    w.d.toggleMark(h); w.go('2027-01-03'); w.d.toggleMark(h)
    expect(w.d.habit(h)!.v.count).toBe(1); expect(w.d.habit(h)!.v.state('2027-01-02')).toBe('miss')
  })
  it('changing the time zone does not save a streak', async () => {
    const w = await world('2027-01-01'), h = w.d.addHabit({ name: 'Вода', from: '2027-01-01', unit: 'times', f: { k: 'day' } })
    w.d.toggleMark(h); w.clock.ms = Date.parse('2027-01-02T18:50:00Z'); w.d.setZone(-600)
    expect(w.d.today()).toBe('2027-01-02'); w.clock.ms = Date.parse('2027-01-02T19:01:00Z'); expect(w.d.today()).toBe('2027-01-03'); w.d.toggleMark(h); expect(w.d.habit(h)!.v.count).toBe(1)
  })
  it('a completed habit goes to the jar and stays there after it is erased', async () => {
    const w = await world('2027-01-01'), h = w.d.addHabit({ name: 'Без сахара', from: '2027-01-01', unit: 'times', f: { k: 'day' }, goal: 30 })
    for (let i = 0; i < 30; i++) { w.go(add('2027-01-01', i)); expect(w.d.toggleMark(h)).toBe('on') }
    expect(w.d.habits()).toHaveLength(1); expect(w.d.jar()[0]).toMatchObject({ kind: 'passed', days: 30, goal: 30, day: '2027-01-30' })
    w.d.toggleMark(h); expect(w.d.jar()).toEqual([]); w.d.toggleMark(h)
    w.go('2027-01-31'); expect(w.d.habits()).toEqual([]); expect(w.d.toggleMark(h)).toBe('deny'); expect(w.d.habit(h)).not.toBeNull()
    w.d.bin(h, 'habit'); expect(w.d.jar()).toHaveLength(1); w.d.erase([h]); expect(w.d.trash()).toEqual([])
    const n = await again(w); expect(n.d.jar()).toMatchObject([{ kind: 'passed', title: 'Без сахара', days: 30, open: false }]); expect(n.store.get(markId(h, '2027-01-05'))!.deleted).toBe(true)
    await n.store.wipeAll(); expect(n.d.jar()).toEqual([])
  })
  it('streaks of 30 days and more are in the jar, shorter ones are not', async () => {
    const w = await world('2027-01-01'), h = w.d.addHabit({ name: 'Вода', from: '2027-01-01', unit: 'times', f: { k: 'day' } })
    for (let i = 0; i < 80; i++) { w.go(add('2027-01-01', i)); if (i !== 40 && i !== 60) w.d.toggleMark(h) }
    expect(w.d.jar().map((x) => x.days)).toEqual([40]); w.d.erase([h]); expect(w.d.jar().map((x) => x.days)).toEqual([40]); expect(w.d.best()[0]!.title).toBe('Вода')
  })
  it('a habit restored from the trash keeps its misses', async () => {
    const w = await world('2027-01-01'), h = w.d.addHabit({ name: 'Вода', from: '2027-01-01', unit: 'times', f: { k: 'day' } })
    w.d.toggleMark(h); w.d.bin(h, 'habit'); expect(w.d.habits()).toEqual([]); w.go('2027-01-04'); w.d.putBack(h)
    expect([w.d.habit(h)!.v.count, w.d.habit(h)!.v.record]).toEqual([0, 1])
  })
  it('one goal in a year, a month and a week', async () => {
    const w = await world('2027-11-17'), g = w.d.addGoal({ title: 'Полумарафон', emoji: '🏃', cat: 'cat:sport' }, 'year', '2027')
    w.d.addTo(g, 'month'); w.d.addTo(g, 'week'); expect(w.d.canAdd(w.d.goal(g)!, 'month')).toBe(false)
    expect([w.d.goals('month', '2027-11').length, w.d.goals('week', '2027-11-15').length]).toEqual([1, 1])
    w.d.toggleGoal(g); expect(w.d.goals('year', '2027')[0]!.state).toBe('done'); expect(w.d.goals('week', '2027-11-15')[0]!.state).toBe('done')
    w.d.leave(g, 'week'); w.d.leave(g, 'month'); w.d.leave(g, 'year'); expect(w.d.goals('month', '2027-11')).toEqual([]); expect(w.d.goals('year', '2027')).toHaveLength(1)
    w.go('2028-01-01'); expect(w.d.toggleGoal(g)).toBe('deny'); expect(w.d.jar()).toMatchObject([{ kind: 'year', day: '2027-11-17' }])
    w.d.binGoal(g); w.d.erase([g]); expect(w.d.jar()).toMatchObject([{ kind: 'year', title: 'Полумарафон', open: false }])
  })
  it('a week goal never reaches the jar, an overdue one can be moved', async () => {
    const w = await world('2027-11-17'), a = w.d.addGoal({ title: 'а', emoji: '' }, 'week', '2027-11-15'), b = w.d.addGoal({ title: 'б', emoji: '' }, 'week', '2027-11-15')
    w.d.toggleGoal(a); expect(w.d.jar()).toEqual([]); w.go('2027-12-01')
    expect(w.d.goals('week', '2027-11-15').map((x) => x.state)).toEqual(['missed', 'done']); w.d.moveGoalOn(b, 'week'); w.d.moveGoalOn(a, 'week')
    expect(w.d.goals('week', '2027-11-29').map((x) => x.id)).toEqual([b]); expect(w.d.goals('week', '2027-11-15').map((x) => x.id)).toEqual([a])
  })
  it('order of goals: dragging, separate for each period, completed ones last', async () => {
    const w = await world('2027-11-17'), ids = ['а', 'б', 'в', 'г'].map((t) => { w.clock.ms++; return w.d.addGoal({ title: t, emoji: '' }, 'year', '2027') })
    const titles = (s: 'year' | 'month') => w.d.goals(s, s === 'year' ? '2027' : '2027-11').map((x) => x.g.title).join('')
    w.d.moveGoal('year', '2027', ids[3]!, ids[0]!); expect(titles('year')).toBe('габв'); w.d.moveGoal('year', '2027', ids[3]!, null); expect(titles('year')).toBe('абвг')
    w.d.addTo(ids[2]!, 'month'); w.d.addTo(ids[0]!, 'month'); expect(titles('month')).toBe('ва'); w.d.moveGoal('month', '2027-11', ids[0]!, ids[2]!); expect(titles('month')).toBe('ав'); expect(titles('year')).toBe('абвг')
    w.d.toggleGoal(ids[0]!); expect(titles('year')).toBe('бвга'); w.d.moveGoal('year', '2027', ids[1]!, null, 'cat:sport'); expect(w.d.goal(ids[1]!)!.cat).toBe('cat:sport')
  })
  it('entries, steps and photos of a goal are erased with it', async () => {
    const w = await world('2027-11-17'), g = w.d.addGoal({ title: 'а', emoji: '' }, 'year', '2027')
    await w.backend.putPhoto('p1', new Blob(['1'])); w.d.addEntry(g, 'текст', [{ id: 'p1', w: 2, h: 2 }]); w.d.addStep(g, 'шаг'); w.d.addStep(g, 'шаг 2'); w.d.moveStep(g, w.d.steps(g)[1]!.id, w.d.steps(g)[0]!.id)
    expect(w.d.steps(g).map((x) => x.text)).toEqual(['шаг 2', 'шаг']); expect(w.d.addEntry(g, ' ', [])).toBe('deny')
    w.d.erase([g]); await w.store.flush(); expect([w.d.entries(g), w.d.steps(g), await w.backend.photoIds()]).toEqual([[], [], []]); expect(w.d.jar()).toEqual([])
  })
  it('day: marks until midnight, the past is closed, text can be edited', async () => {
    const w = await world('2027-01-05'), D = '2027-01-05'
    w.d.addTask(D, 'do', 'раз'); w.d.addTask(D, 'text', 'мысль'); w.d.addTask(D, 'do', 'два')
    const [a, , c] = w.d.day(D); expect(w.d.toggleTask(D, a!.id)).toBe('on'); w.d.moveTask(D, c!.id, a!.id)
    w.go('2027-01-06'); expect(w.d.day(D).map((x) => [x.text, x.state])).toEqual([['два', 'miss'], ['раз', 'on'], ['мысль', 'open']]); expect(w.d.missed(D)).toBe(true)
    expect(w.d.toggleTask(D, c!.id)).toBe('deny'); expect(w.d.toggleTask(D, a!.id)).toBe('deny'); w.d.editTask(D, c!.id, 'два, исправлено'); expect(w.d.day(D)[0]).toMatchObject({ text: 'два, исправлено', state: 'miss' })
    expect(w.d.addTask(D, 'do', 'задним числом')).toBe('deny'); expect(w.d.addTask(D, 'text', 'вспомнил')).toBe('ok'); expect(w.d.day('2027-01-06')).toEqual([])
    w.d.binTask(D, c!.id); expect(w.d.trash()).toMatchObject([{ type: 'task', day: D }]); w.d.putBack(c!.id); expect(w.d.day(D)).toHaveLength(4)
  })
  it('repeats: an edit from this day on, a single day, stop and restore', async () => {
    const w = await world('2027-01-06'), t = (d: string) => w.d.day(d).map((x) => `${x.text}:${x.state}`).join()
    w.d.addTask('2027-01-06', 'do', 'Уборка', 'week'); w.d.toggleTask('2027-01-06', w.d.day('2027-01-06')[0]!.id)
    w.go('2027-01-14'); expect([t('2027-01-06'), t('2027-01-13'), t('2027-01-20'), t('2027-01-21')]).toEqual(['Уборка:on', 'Уборка:miss', 'Уборка:open', ''])
    w.d.editTask('2027-01-20', w.d.day('2027-01-20')[0]!.id, 'Большая уборка'); expect([t('2027-01-13'), t('2027-01-20'), t('2027-01-27')]).toEqual(['Уборка:miss', 'Большая уборка:open', 'Большая уборка:open'])
    w.d.binTask('2027-01-27', w.d.day('2027-01-27')[0]!.id); expect([t('2027-01-27'), t('2027-02-03')]).toEqual(['', 'Большая уборка:open'])
    w.d.moveTask('2027-02-03', w.d.day('2027-02-03')[0]!.id, null); w.go('2027-02-03'); w.d.toggleTask('2027-02-10', w.d.day('2027-02-10')[0]!.id); w.d.toggleTask('2027-02-10', w.d.day('2027-02-10')[0]!.id)
    w.d.binTask('2027-02-03', w.d.day('2027-02-03')[0]!.id, true); expect([t('2027-01-20'), t('2027-02-03'), t('2027-02-10'), t('2027-06-02')]).toEqual(['Большая уборка:miss', '', '', ''])
    const rep = w.d.trash().find((x) => x.type === 'rep')!; w.d.putBack(rep.id); expect([t('2027-02-03'), t('2027-02-10'), t('2027-06-02')]).toEqual(Array(3).fill('Большая уборка:open'))
    w.d.binTask('2027-02-10', w.d.day('2027-02-10')[0]!.id, true); w.d.erase(w.d.trash().map((x) => x.id)); expect(w.d.trash()).toEqual([]); expect([t('2027-01-13'), t('2027-01-27'), t('2027-02-10')]).toEqual(['Уборка:miss', '', ''])
    w.d.addTask('2027-02-28', 'do', 'Счёт'); w.d.setRepeat('2027-02-28', w.d.day('2027-02-28')[0]!.id, 'month'); expect([t('2027-02-28'), t('2027-03-28')]).toEqual(['Счёт:open', 'Счёт:open'])
  })
  it('categories and sections', async () => {
    const w = await world('2027-01-06'); expect(w.d.cats().map((c) => c.id)).toEqual(['cat:sport', 'cat:career', 'cat:self', 'cat:hobby'])
    const id = w.d.saveNamed('cat', 'Семья'); w.d.saveNamed('cat', 'Бег', 'cat:sport'); w.d.dropNamed('cat', 'cat:career'); expect(w.d.cats().map((c) => c.name || c.id)).toEqual(['Бег', 'cat:self', 'cat:hobby', 'Семья'])
    w.d.saveMemo('f:ideas', 'идея'); w.d.dropNamed('folder', 'f:ideas'); expect(w.d.trash()).toHaveLength(1); w.d.putBack(w.d.trash()[0]!.id); expect(w.d.folders()).toHaveLength(3); expect(w.d.memos('f:ideas')).toHaveLength(1); void id
  })
  it('money and sleep', async () => {
    const w = await world('2027-01-06'); expect(w.d.moneyOn).toBe(false); expect(w.d.saveMoney({ kind: 'owe', cur: 'KZT', sum: 0, what: '', day: '2027-01-06' })).toBe('deny')
    w.d.saveMoney({ kind: 'owe', cur: 'KZT', sum: 5000, what: 'Другу', day: '2027-01-06' }); const id = w.d.money()[0]!.id; expect(w.d.togglePaid(id)).toBe('on'); expect(w.d.money()[0]!.paid).toBe('2027-01-06'); w.d.togglePaid(id); expect(w.d.money()[0]!.paid).toBeUndefined()
    expect(w.d.setNight('2027-01-07', { bed: 1 })).toBe('deny'); expect(w.d.setNight('2026-12-30', { bed: 60, up: 500 })).toBe('ok')
  })
})
