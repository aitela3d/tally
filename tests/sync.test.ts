import { describe, expect, it } from 'vitest'
import { Data } from '../src/data/data'
import { loadCopy, makeCopy } from '../src/data/transfer'
import { add } from '../src/rules/day'
import { MemoryBackend } from '../src/store/backend'
import { Store } from '../src/store/store'
import { SyncEngine } from '../src/sync/engine'
import { FakeHub, KEY } from './hub'

const noon = (d: string) => Date.parse(d + 'T07:00:00Z')
const time = { ms: noon('2027-01-05') }
async function device(hub: FakeHub, backend = new MemoryBackend(), on = true) {
  const clock = () => ++time.ms, store = new Store(backend, clock), d = new Data(store, clock)
  await store.init()
  const s = new SyncEngine(store, (u, i) => hub.fetch(u, i), clock, async () => {})
  await s.init()
  if (on && !s.connected) expect(await s.connect(KEY)).toBeNull()
  return { store, d, s, backend, go: async () => { const ok = await s.sync({ force: true }); await store.flush(); return ok } }
}
type Dev = Awaited<ReturnType<typeof device>>
/** Content without the service parts: two devices must match to the last record. */
const all = (x: Dev) => x.store.everything().filter((r) => !r.deleted).map((r) => ({ id: r.id, type: r.type, at: r.updatedAt, p: r.payload })).sort((a, b) => (a.id < b.id ? -1 : 1))
const same = (a: Dev, b: Dev) => expect(all(a)).toEqual(all(b))
const start = (day: string) => { time.ms = noon(day) }

describe('sync', () => {
  it('the Mac and the iPhone see the same, edits go both ways', async () => {
    start('2027-01-05'); const hub = new FakeHub(), a = await device(hub), b = await device(hub)
    const h = a.d.addHabit({ name: 'Вода', from: '2027-01-05', unit: 'times', f: { k: 'day' } }); a.d.toggleMark(h); a.d.addTask('2027-01-05', 'do', 'Почта')
    expect(await a.go()).toBe(true); expect(await b.go()).toBe(true); same(a, b); expect(b.d.habits()[0]!.v.count).toBe(1)
    b.d.toggleTask('2027-01-05', b.d.day('2027-01-05')[0]!.id); await b.go(); await a.go(); same(a, b); expect(a.d.day('2027-01-05')[0]!.state).toBe('on'); expect(a.s.view()).toMatchObject({ on: true, error: null, waiting: false })
  })
  it('a mark made offline on the 5th that arrives on the 6th counts for the 5th', async () => {
    start('2027-01-04'); const hub = new FakeHub(), a = await device(hub), b = await device(hub), h = a.d.addHabit({ name: 'Вода', from: '2027-01-04', unit: 'times', f: { k: 'day' } })
    a.d.toggleMark(h); await a.go(); await b.go(); start('2027-01-05'); hub.offline = true; b.d.toggleMark(h); expect(await b.go()).toBe(false); expect(b.s.view()).toMatchObject({ error: 'offline', waiting: true })
    start('2027-01-06'); hub.offline = false; await a.go(); expect(a.d.habits()[0]!.v.count).toBe(0); await b.go(); await a.go(); expect(a.d.habits()[0]!.v.count).toBe(2)
  })
  it('photos arrive and are erased', async () => {
    start('2027-01-05'); const hub = new FakeHub(), a = await device(hub), b = await device(hub), g = a.d.addGoal({ title: 'Бег', emoji: '' }, 'year', '2027'), bytes = new Uint8Array(5000).map((_, i) => i % 256)
    await a.backend.putPhoto('p1', new Blob([bytes])); a.d.addEntry(g, '', [{ id: 'p1', w: 3, h: 2 }]); await a.go(); await b.go()
    expect(new Uint8Array(await b.backend.photos.get('p1')!.arrayBuffer())).toEqual(bytes); same(a, b); expect(hub.files.has('photos/p1.jpg')).toBe(true)
    b.d.erase([g]); await b.go(); expect(hub.files.has('photos/p1.jpg')).toBe(false); await a.go(); same(a, b); expect(a.d.goals('year', '2027')).toEqual([])
  })
  it('a habit erased for good: its achievement arrives together with the erasing', async () => {
    start('2027-01-01'); const hub = new FakeHub(), a = await device(hub), b = await device(hub), h = a.d.addHabit({ name: 'Вода', from: '2027-01-01', unit: 'times', f: { k: 'day' } })
    for (let i = 0; i < 40; i++) { start(add('2027-01-01', i)); a.d.toggleMark(h) }
    await a.go(); await b.go(); expect(b.d.jar()).toHaveLength(1); a.d.bin(h, 'habit'); a.d.erase([h]); await a.go(); await b.go(); expect(b.d.habits()).toEqual([]); expect(b.d.jar()).toMatchObject([{ days: 40, title: 'Вода' }]); same(a, b)
  })
  it('"Delete everything": the storage has no past, an offline phone erases its own later', async () => {
    start('2026-12-28'); const hub = new FakeHub(), a = await device(hub), b = await device(hub)
    const g = a.d.addGoal({ title: 'Проба', emoji: '' }, 'year', '2027'); await a.backend.putPhoto('p1', new Blob(['x'])); a.d.addEntry(g, 'x', [{ id: 'p1', w: 1, h: 1 }]); a.d.setZone(180); await a.go(); await b.go(); b.d.setMoneyOn(true); await b.go(); await a.go()
    hub.offline = true; b.d.addTask('2026-12-28', 'do', 'проба без сети'); await b.go(); hub.offline = false; expect(hub.history.length).toBeGreaterThan(1)
    start('2026-12-30'); await a.store.wipeAll(); expect(await a.go()).toBe(true)
    expect(hub.history).toHaveLength(1); expect([...hub.files.keys()].some((k) => k.startsWith('photos/'))).toBe(false); expect([...hub.files.keys()].flatMap((k) => hub.json(k).records.map((r) => r.type)).sort()).toEqual(['setting', 'setting', 'wipe'])
    start('2026-12-31'); expect(await b.go()).toBe(true); expect(b.d.day('2026-12-28')).toEqual([]); expect(b.backend.photos.size).toBe(0); expect(b.d.zone()).toBe(180); expect(b.d.moneyOn).toBe(true); same(a, b)
    a.d.addTask('2027-01-01', 'do', 'начало'); await a.go(); await b.go(); same(a, b); expect(b.d.day('2027-01-01')).toHaveLength(1)
    const c = await device(hub); await c.go(); same(a, c)
  })
  it('"Delete everything" while the phone writes in the same second', async () => {
    start('2026-12-28'); const hub = new FakeHub(), a = await device(hub), b = await device(hub)
    a.d.addTask('2026-12-28', 'do', 'а'); await a.go(); await b.go(); await a.store.wipeAll(); b.d.addTask('2026-12-29', 'do', 'новое'); let sent = false
    hub.before = (w) => { if (w.startsWith('PATCH') && !sent) { sent = true; hub.files.set('devices/other/2026-12.json', '{}'); hub.history.push(new Map(hub.files)) } }
    await b.go(); await a.go(); await b.go(); await a.go(); same(a, b); expect(a.d.day('2026-12-29')).toHaveLength(1); expect(a.d.day('2026-12-28')).toEqual([])
    for (const k of hub.files.keys()) if (k.startsWith('devices/')) expect(JSON.stringify(hub.json(k))).not.toContain('"а"')
  })
  it('the network is lost in the middle of "Delete everything": finished later', async () => {
    for (const at of [/POST .*trees/, /POST .*commits/, /PATCH/, /trees\/c/]) { start('2026-12-28'); const hub = new FakeHub(), a = await device(hub), b = await device(hub); a.d.addTask('2026-12-28', 'do', 'а'); await a.go(); await b.go(); await a.store.wipeAll(); hub.next = { status: 500, on: at }; expect(await a.go()).toBe(false); expect(a.s.view().waiting).toBe(true); expect(await a.go()).toBe(true); expect(hub.history).toHaveLength(1); await b.go(); expect(b.d.day('2026-12-28')).toEqual([]); same(a, b) }
  })
  it('public storage, wrong key, no rights, rate limit, a newer version', async () => {
    start('2027-01-05'); const hub = new FakeHub(), a = await device(hub, new MemoryBackend(), false)
    hub.private = false; expect(await a.s.connect(KEY)).toBe('public'); expect(hub.files.size).toBe(0); hub.private = true; expect(await a.s.connect('wrong-key-00000000000000')).toBe('auth'); expect(await a.s.connect('коротко')).toBe('auth'); hub.exists = false; expect(await a.s.connect(KEY)).toBe('missing'); hub.exists = true; hub.offline = true; expect(await a.s.connect(KEY)).toBe('offline'); hub.offline = false; expect(await a.s.connect(KEY)).toBeNull()
    a.d.addTask('2027-01-05', 'do', 'x'); hub.next = { status: 403, on: /PUT/ }; await a.go(); expect(a.s.view().error).toBe('rights'); hub.next = { status: 403, headers: { 'retry-after': '60' } }; await a.go(); expect(a.s.view().error).toBe('limit'); expect(await a.s.sync()).toBe(false); await a.go(); expect(a.s.view().error).toBeNull()
    hub.files.set('devices/new/2027-01.json', JSON.stringify({ v: 99, records: [] })); hub.history.push(new Map()); await a.go(); expect(a.s.view().error).toBe('newer'); hub.files.set('devices/new/2027-01.json', 'не json'); expect(await a.go()).toBe(true)
    time.ms += 3_700_000; hub.private = false; a.d.addTask('2027-01-05', 'do', 'тайна'); const n = hub.log.length; await a.go(); expect(a.s.view().error).toBe('public'); expect(hub.log.slice(n).some((l) => l.startsWith('PUT'))).toBe(false)
  })
  it('restart, turning off, a new key, a missing storage', async () => {
    start('2027-01-05'); const hub = new FakeHub(), a = await device(hub); a.d.addTask('2027-01-05', 'do', 'x'); await a.go(); const n = await device(hub, a.backend); expect(n.s.view().on).toBe(true); expect(await n.go()).toBe(true)
    hub.files.clear(); hub.history = []; expect(await n.go()).toBe(true); expect(hub.files.size).toBe(1); await n.s.disconnect(); expect(n.backend.token).toBeNull(); expect(n.d.day('2027-01-05')).toHaveLength(1); expect(await n.s.connect(KEY)).toBeNull(); expect(await n.go()).toBe(true); expect(JSON.stringify([...n.backend.records.values(), n.backend.kv])).not.toContain(KEY)
  })
  it('copy to a file: everything comes back, the key is not in it', async () => {
    start('2027-01-05'); const hub = new FakeHub(), a = await device(hub), g = a.d.addGoal({ title: 'Бег', emoji: '🏃' }, 'year', '2027'); await a.backend.putPhoto('p1', new Blob([new Uint8Array([1, 2, 255])])); a.d.addEntry(g, 'т', [{ id: 'p1', w: 1, h: 1 }]); a.d.toggleGoal(g)
    const text = await makeCopy(a.d), was = all(a).filter((x) => x.type !== 'wipe').map((x) => x.p); expect(text).not.toContain(KEY); await a.store.wipeAll(); expect(all(a).map((x) => x.type)).toEqual(['wipe'])
    expect(await loadCopy(a.d, text)).toEqual({ ok: true, count: 3 }); expect(all(a).filter((x) => x.type !== 'wipe').map((x) => x.p)).toEqual(was); expect(a.backend.photos.get('p1')!.size).toBe(3); expect(await loadCopy(a.d, text)).toEqual({ ok: true, count: 0 })
    expect(await loadCopy(a.d, '{}')).toEqual({ ok: false, why: 'badFile' }); expect(await loadCopy(a.d, text.replace('"v":1', '"v":2'))).toEqual({ ok: false, why: 'newerFile' }); await a.go(); const b = await device(hub); await b.go(); same(a, b)
  })
  it('60 random histories: two devices with dropped connections end up equal', async () => {
    for (let seed = 1; seed <= 60; seed++) {
      let x = seed * 7919; const r = () => (x = (x * 16807) % 2147483647) / 2147483647, pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)]
      start('2026-12-28'); const hub = new FakeHub(), a = await device(hub), b = await device(hub); let day = '2026-12-28'
      for (let i = 0; i < 70; i++) {
        const w = r() < 0.5 ? a : b, d = w.d, k = r(), id = `${seed}.${i}`
        if (k < 0.12) { day = add(day, 1 + Math.floor(r() * 3)); time.ms = Math.max(time.ms, noon(day)) }
        else if (k < 0.2) d.addHabit({ name: id, from: day, unit: 'times', f: { k: 'day' }, goal: r() < 0.3 ? 2 : undefined })
        else if (k < 0.4) { const h = pick(d.habits()); if (h) d.toggleMark(h.id) }
        else if (k < 0.5) d.addTask(day, r() < 0.7 ? 'do' : 'text', id, r() < 0.2 ? 'week' : undefined)
        else if (k < 0.6) { const t = pick(d.day(day)); if (t) pick([() => d.toggleTask(day, t.id), () => d.editTask(day, t.id, id), () => d.binTask(day, t.id, r() < 0.5), () => d.moveTask(day, t.id, null)])!() }
        else if (k < 0.7) { const g = pick(d.goals('year', '2027')); if (!g || r() < 0.4) d.addGoal({ title: id, emoji: '' }, 'year', '2027'); else pick([() => d.toggleGoal(g.id), () => d.addTo(g.id, 'month'), () => d.binGoal(g.id), () => d.addStep(g.id, id), () => d.moveGoal('year', '2027', g.id, null)])!() }
        else if (k < 0.76) { const t = pick(d.trash()); if (t) { if (r() < 0.5) d.putBack(t.id); else d.erase([t.id]) } }
        else if (k < 0.775) await w.store.wipeAll()
        else if (k < 0.8) hub.next = { status: pick([500, 409, 401])!, on: pick([/PUT/, /GET/, /POST/, /DELETE/])! }
        else if (k < 0.83) hub.offline = !hub.offline
        else await w.go()
      }
      hub.offline = false; hub.next = null
      for (let i = 0; i < 4; i++) { expect(await a.go()).toBe(true); expect(await b.go()).toBe(true) }
      same(a, b); expect(a.d.jar()).toEqual(b.d.jar()); const c = await device(hub); await c.go(); same(a, c)
      const again = await device(hub, a.backend); expect(all(again)).toEqual(all(a)); expect(a.s.view().waiting || b.s.view().waiting).toBe(false)
    }
  }, 60_000)
})
