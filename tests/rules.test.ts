import { describe, expect, it } from 'vitest'
import { DEFAULT_OFF, add, addMonths, changeZone, dayAt, daysAll, daysIn, daysLeft, diff, dow, endOf, isDay, keyOf, monday, num, shift, startOf, str, zoneNow, type Zone } from '../src/rules/day'
import { changeTerm, readHabit, stage, value, type Freq, type HabitRule, type HabitView, type Term, type Unit } from '../src/rules/habits'
import { canToggle, deadline, goalState, lowerKey, moveOn } from '../src/rules/goals'
import { canTick, occurs, taskState } from '../src/rules/tasks'
import { average, sleptFor } from '../src/rules/sleep'

const at = (s: string) => Date.parse(s + ':00Z')
const rng = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
const range = (a: string, b: string) => Array.from({ length: diff(a, b) + 1 }, (_, i) => add(a, i))
const habit = (from: string, f: Freq, o: Partial<HabitRule> & { goal?: number } = {}): HabitRule => ({ from, unit: o.unit ?? 'times', terms: o.terms ?? [{ from, f, ...(o.goal ? { goal: o.goal } : {}) }] })
const see = (h: HabitRule, days: string[], today: string) => readHabit(h, new Set(days), today)

describe('days', () => {
  it('match the calendar for 60 years, leap years included', () => {
    let d = '2020-01-01', w = 2
    for (let i = 0; i < 366 * 60; i++) {
      expect(dow(d)).toBe(w)
      expect(str(num(d))).toBe(d)
      const n = add(d, 1)
      if (n.slice(0, 7) !== d.slice(0, 7)) expect(+d.slice(8)).toBe(daysIn(+d.slice(0, 4), +d.slice(5, 7)))
      d = n; w = (w + 1) % 7
    }
    expect(daysIn(2028, 2)).toBe(29); expect(daysIn(2027, 2)).toBe(28); expect(daysIn(2100, 2)).toBe(28)
    expect(add('2028-02-28', 1)).toBe('2028-02-29'); expect(add('2027-02-28', 1)).toBe('2027-03-01')
    expect(dow('2027-01-01')).toBe(4); expect(monday('2027-01-01')).toBe('2026-12-28')
    expect(isDay('2027-02-29')).toBe(false); expect(isDay('2028-02-29')).toBe(true)
  })
  it('periods: year, month, week', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28'); expect(addMonths('2027-12-15', 1)).toBe('2028-01-15'); expect(addMonths('2027-01-15', -1)).toBe('2026-12-15')
    expect(shift('month', '2027-12', 1)).toBe('2028-01'); expect(shift('month', '2027-01', -1)).toBe('2026-12'); expect(shift('week', '2026-12-28', 1)).toBe('2027-01-04'); expect(shift('year', '2027', 1)).toBe('2028')
    expect(endOf('month', '2028-02')).toBe('2028-02-29'); expect(endOf('week', '2026-12-28')).toBe('2027-01-03')
    expect(daysAll('year', '2027')).toBe(365); expect(daysAll('year', '2028')).toBe(366)
    expect(daysLeft('year', '2027', '2027-12-31')).toBe(1); expect(daysLeft('year', '2027', '2027-01-01')).toBe(365); expect(daysLeft('year', '2027', '2026-12-26')).toBe(365); expect(daysLeft('year', '2027', '2028-01-01')).toBe(0)
    for (const s of ['year', 'month', 'week'] as const) for (let d = '2026-12-01'; d < '2029-03-01'; d = add(d, 1)) { const k = keyOf(s, d); expect(startOf(s, k) <= d && d <= endOf(s, k)).toBe(true); expect(keyOf(s, add(endOf(s, k), 1))).toBe(shift(s, k, 1)) }
  })
})

describe('time zone', () => {
  it('the day changes exactly at midnight UTC+5', () => {
    expect(dayAt(at('2026-12-31T18:59'), [])).toBe('2026-12-31'); expect(dayAt(at('2026-12-31T19:00'), [])).toBe('2027-01-01')
    expect(dayAt(at('2026-12-31T19:00') - 1, [])).toBe('2026-12-31')
  })
  it('a new zone takes effect the next day and does not stretch today', () => {
    const west = changeZone([], '2027-03-10', -600)
    expect(dayAt(at('2027-03-10T18:59'), west)).toBe('2027-03-10'); expect(dayAt(at('2027-03-10T19:00'), west)).toBe('2027-03-11')
    // The new day is longer, but from there on everything follows the new zone.
    expect(dayAt(at('2027-03-12T09:59'), west)).toBe('2027-03-11'); expect(dayAt(at('2027-03-12T10:00'), west)).toBe('2027-03-12')
    const east = changeZone([], '2027-03-10', 780)
    expect(dayAt(at('2027-03-10T18:59'), east)).toBe('2027-03-10'); expect(dayAt(at('2027-03-10T19:00'), east)).toBe('2027-03-11'); expect(dayAt(at('2027-03-11T11:00'), east)).toBe('2027-03-12')
  })
  it('days follow each other without gaps after any changes', () => {
    const r = rng(11), offs = [-600, -300, 0, 180, 300, 330, 540, 780]
    for (let k = 0; k < 40; k++) {
      let zones: Zone[] = [], prev = dayAt(at('2027-01-01T00:00'), zones), len = 0
      for (let ms = at('2027-01-01T00:00'); ms < at('2027-03-01T00:00'); ms += 1_800_000) {
        const d = dayAt(ms, zones)
        expect([0, 1]).toContain(diff(prev, d))
        if (d !== prev) { if (len) expect(len).toBeGreaterThanOrEqual(1); len = 0 }
        len += 0.5
        prev = d
        if (r() < 0.02) { zones = changeZone(zones, d, offs[Math.floor(r() * offs.length)]!); expect(dayAt(ms, zones)).toBe(d) }
      }
    }
  })
  it('changed back on the same day: the zone is as before', () => {
    const z = changeZone(changeZone([], '2027-03-10', 0), '2027-03-10', DEFAULT_OFF)
    expect(z).toEqual([]); expect(zoneNow(changeZone([], '2027-03-10', 60))).toBe(60)
  })
})

/** The same streak counted in another way, straight from the definition. */
function oracle(h: HabitRule, marks: Set<string>, today: string) {
  const out: { start: string; end: string; marks: number; full: number; live: boolean; passed: boolean; f: Freq }[] = []
  const miss = new Set<string>()
  const terms = h.terms.filter((x, i) => x.from <= today && !(h.terms[i + 1] && h.terms[i + 1]!.from <= h.from))
  for (const [i, tm] of terms.entries()) {
    const a = i === 0 ? h.from : tm.from, next = terms[i + 1], b = next ? add(next.from, -1) : today
    if (a > today) break
    const days = range(a, b), on = (d: string) => d >= a && d <= b && marks.has(d), f = tm.f
    const settled = (d: string) => d < today
    const hits = new Map<string, number>()
    const breaks: string[] = []
    if (f.k === 'day') breaks.push(...days.filter((d) => settled(d) && !on(d)))
    else if (f.k === 'alt') breaks.push(...days.filter((d) => settled(d) && !on(d) && d > a && !on(add(d, -1))))
    else {
      const s = f.k === 'week' ? 'week' as const : 'month' as const
      for (const key of new Set(days.map((d) => keyOf(s, d)))) {
        const st = startOf(s, key), en = endOf(s, key), inside = range(st, en), quota = f.k === 'month' ? Math.min(f.n, inside.length) : f.n
        const done = inside.filter(on)
        if (done.length >= quota) hits.set(done[quota - 1]!, 1)
        if (st >= a) { const br = inside.find((d) => d <= b && settled(d) && !on(d) && inside.filter((x) => x <= d && on(x)).length + diff(d, en) < quota); if (br) breaks.push(br) }
      }
    }
    breaks.forEach((d) => miss.add(d))
    const cuts = [...breaks.sort(), null]
    let from = a
    for (const c of cuts) {
      const to = c ? add(c, -1) : b
      const mine = range(from, to > from ? to : from).filter((d) => d <= to && on(d))
      if (mine.length) {
        const start = mine[0]!
        const goalDay = tm.goal ? mine.find((d) => diff(start, d) + 1 >= tm.goal!) : undefined
        const live = !c && !next
        const end = goalDay ?? (live ? (on(today) ? today : add(today, -1)) : to)
        const upto = mine.filter((d) => d <= end)
        out.push({ start, end, marks: upto.length, full: upto.filter((d) => hits.has(d)).length, live: goalDay ? goalDay === today : live, passed: !!goalDay, f })
        if (goalDay) { for (const m of [...miss]) if (m > goalDay) miss.delete(m); return { out, miss, passed: goalDay } }
      }
      if (c) from = add(c, 1)
    }
  }
  return { out, miss, passed: null as string | null }
}

describe('streaks', () => {
  it('every day: goes on, breaks, the record stays', () => {
    const h = habit('2027-01-01', { k: 'day' })
    const v = see(h, range('2027-01-01', '2027-01-10'), '2027-01-11')
    expect([v.count, v.days, v.record, v.state('2027-01-11')]).toEqual([10, 10, 10, 'today'])
    const w = see(h, range('2027-01-01', '2027-01-10'), '2027-01-12')
    expect([w.count, w.days, w.record, w.state('2027-01-11'), w.state('2027-01-13'), w.state('2026-12-31')]).toEqual([0, 0, 10, 'miss', 'future', 'before'])
  })
  it('waits for its start date', () => {
    const v = see(habit('2027-01-01', { k: 'day' }), ['2026-12-30'], '2026-12-31')
    expect([v.waits, v.count, v.runs.length, v.state('2026-12-30')]).toEqual([true, 0, 0, 'before'])
  })
  it('every other day: one free day is fine, two in a row are not', () => {
    const h = habit('2027-02-01', { k: 'alt' }), m = ['2027-02-01', '2027-02-03', '2027-02-04', '2027-02-06']
    const v = see(h, m, '2027-02-08')
    expect([v.count, v.days, v.state('2027-02-02'), v.state('2027-02-07'), v.free]).toEqual([4, 7, 'rest', 'rest', false])
    expect(see(h, m, '2027-02-07').free).toBe(true)
    const w = see(h, m, '2027-02-09')
    expect([w.count, w.record, w.state('2027-02-08')]).toEqual([0, 4, 'miss'])
  })
  it('4 times a week: an incomplete first week does not break it', () => {
    const h = habit('2027-01-01', { k: 'week', n: 4 }, { unit: 'weeks' })
    const v = see(h, ['2027-01-02', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07'], '2027-01-08')
    expect([v.count, v.days, v.period]).toEqual([1, 6, { done: 4, need: 4 }])
    // On Thursday it became clear that four could not be reached any more.
    const w = see(h, ['2027-01-02'], '2027-01-08')
    expect([w.count, w.cur, w.state('2027-01-06')]).toEqual([0, null, 'rest'])
    expect(['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07'].filter((d) => w.state(d) === 'miss')).toEqual(['2027-01-07'])
  })
  it('a new frequency starts over, the record and the past stay', () => {
    const h = habit('2027-01-01', { k: 'day' }), m = range('2027-01-01', '2027-02-20')
    const terms = changeTerm(h, '2027-02-20', { k: 'week', n: 3 }, undefined)
    const v = see({ ...h, terms }, m, '2027-02-20')
    expect([v.count, v.record, v.state('2027-01-15'), v.runs.length]).toEqual([1, 50, 'on', 2])
    expect(changeTerm({ ...h, terms }, '2027-02-20', { k: 'day' }, undefined)).toEqual(h.terms)
    expect(changeTerm({ ...h, terms }, '2027-02-21', { k: 'day' }, undefined)).toHaveLength(3)
    expect(changeTerm(h, '2027-01-01', { k: 'alt' }, 30)).toEqual([{ from: '2027-01-01', f: { k: 'alt' }, goal: 30 }])
  })
  it('with a length: completed exactly on the last day, not counted further', () => {
    const h = habit('2027-01-01', { k: 'day' }, { goal: 30 })
    expect(see(h, range('2027-01-01', '2027-01-29'), '2027-01-29').passed).toBeNull()
    const v = see(h, range('2027-01-01', '2027-01-30'), '2027-01-30')
    expect([v.passed, v.count, v.runs.at(-1)!.passed]).toEqual(['2027-01-30', 30, true])
    const w = see(h, range('2027-01-01', '2027-01-30'), '2027-06-01')
    expect([w.passed, w.count, w.runs.length, w.state('2027-02-05')]).toEqual(['2027-01-30', 30, 1, 'before'])
    const x = see(h, [...range('2027-01-01', '2027-01-20'), ...range('2027-01-22', '2027-02-20')], '2027-02-20')
    expect([x.passed, x.count, x.record]).toEqual(['2027-02-20', 30, 30])
  })
  it('in times, weeks and months', () => {
    const m = range('2027-01-15', '2027-04-14')
    const c = (unit: Unit) => see(habit('2027-01-15', { k: 'day' }, { unit }), m, '2027-04-14').count
    expect([c('times'), c('weeks'), c('months')]).toEqual([90, 12, 3])
    expect(see(habit('2028-01-31', { k: 'day' }, { unit: 'months' }), range('2028-01-31', '2028-02-28'), '2028-02-28').count).toBe(1)
  })
  it('badge levels', () => { expect([0, 1, 6, 7, 29, 30, 99, 100, 364, 365, 4000].map(stage)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]) })
  it('ten years in a row, across two leap years', () => {
    const h = habit('2027-01-01', { k: 'day' }), all = new Set(range('2027-01-01', '2036-12-31'))
    const v = readHabit(h, all, '2036-12-31')
    expect([v.count, v.days, stage(v.days), v.state('2028-02-29'), v.runs.length]).toEqual([3653, 3653, 5, 'on', 1])
    all.delete('2032-02-29')
    const w = readHabit(h, all, '2036-12-31')
    expect([w.runs.length, w.state('2032-02-29'), w.record]).toEqual([2, 'miss', 1885])
  })

  const seeds = Array.from({ length: 300 }, (_, i) => i + 1)
  it('300 random histories of 1 to 3 years match a check by definition', () => {
    for (const seed of seeds) {
      const r = rng(seed * 7919), pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)]!
      const freq = (): Freq => pick<Freq>([{ k: 'day' }, { k: 'day' }, { k: 'alt' }, { k: 'week', n: 1 + Math.floor(r() * 6) }, { k: 'week', n: 1 + Math.floor(r() * 6) }, { k: 'month', n: 1 + Math.floor(r() * 28) }])
      const from = add('2026-12-20', Math.floor(r() * 60)), last = add(from, 200 + Math.floor(r() * 900))
      const terms: Term[] = [{ from, f: freq(), ...(r() < 0.25 ? { goal: pick([7, 30, 100]) } : {}) }]
      let d = from
      while (r() < 0.45) { d = add(d, 1 + Math.floor(r() * 200)); if (d <= last) terms.push({ from: d, f: freq(), ...(r() < 0.2 ? { goal: 30 } : {}) }) }
      const marks = new Set<string>()
      let p = 0.9
      for (const x of range(from, last)) { if (r() < 0.02) p = pick([0.1, 0.5, 0.8, 0.95, 1]); if (r() < p) marks.add(x) }
      const unit = pick<Unit>(['times', 'weeks', 'months']), h = { from, unit, terms }
      const today = r() < 0.5 ? last : add(from, Math.floor(r() * diff(from, last)))
      const seen = new Set([...marks].filter((x) => x <= today)), v = readHabit(h, seen, today), o = oracle(h, seen, today)
      expect(v.runs.map((x) => ({ start: x.start, end: x.end, marks: x.marks, live: x.live, passed: x.passed })), `история ${seed}`).toEqual(o.out.map((x) => ({ start: x.start, end: x.end, marks: x.marks, live: x.live, passed: x.passed })))
      v.runs.forEach((x, i) => { const f = o.out[i]!.f; if (f.k === 'week') expect(x.weeks).toBe(o.out[i]!.full); if (f.k === 'month') expect(x.months).toBe(o.out[i]!.full); expect(x.days).toBe(diff(x.start, x.end) + 1) })
      expect(v.passed).toBe(o.passed)
      for (const x of range(from, today)) {
        if (o.passed && x > o.passed) { expect(v.state(x)).toBe('before'); continue }
        expect(v.state(x), `${seed} ${x}`).toBe(seen.has(x) ? 'on' : x === today ? 'today' : o.miss.has(x) ? 'miss' : 'rest')
      }
    }
  })
  it('the past never changes: two years, day by day', () => {
    for (const [i, f] of ([{ k: 'day' }, { k: 'alt' }, { k: 'week', n: 3 }, { k: 'month', n: 10 }] as Freq[]).entries()) {
      const r = rng(77 + i), h = habit('2027-01-01', f, { unit: 'times' }), marks = new Set<string>()
      let prev: HabitView | null = null
      for (const d of range('2027-01-01', '2028-12-31')) {
        const before = readHabit(h, marks, d)
        // Until today is marked, the streak is what it was last night, unless yesterday broke it.
        if (prev && before.cur) expect(before.count).toBe(prev.count)
        if (prev) { expect(before.record).toBe(prev.record); const y = add(d, -1); if (prev.state(y) === 'today') expect(['miss', 'rest']).toContain(before.state(y)) }
        if (prev) for (let k = 2; k < 40; k++) { const x = add(d, -k); expect(before.state(x)).toBe(prev.state(x)) }
        if (r() < 0.8) { marks.add(d); const v = readHabit(h, marks, d); expect(v.count).toBe((before.cur ? before.count : 0) + 1); marks.delete(d); expect(readHabit(h, marks, d).count).toBe(before.count); marks.add(d) }
        prev = readHabit(h, marks, d)
        prev.runs.forEach((x) => expect(value(x, 'times')).toBeLessThanOrEqual(prev!.record))
      }
    }
  })
})

describe('goals', () => {
  const g = { year: '2027', month: '2027-11', week: '2027-11-15' }
  it('one goal in three places, the latest deadline counts', () => {
    expect(deadline(g)).toBe('2027-12-31'); expect(deadline({ week: '2027-11-15' })).toBe('2027-11-21')
    expect(canToggle(g, '2027-12-31')).toBe(true); expect(canToggle(g, '2028-01-01')).toBe(false)
    expect(goalState(g, 'week', '2027-11-21')).toBe('open'); expect(goalState(g, 'week', '2027-11-22')).toBe('missed'); expect(goalState(g, 'year', '2027-11-22')).toBe('open')
    expect(goalState({ ...g, done: '2027-11-20' }, 'month', '2029-01-01')).toBe('done')
  })
  it('moving on and adding to a shorter period', () => {
    expect(moveOn(g, 'month', '2027-12-03')).toEqual({ year: '2027', month: '2027-12' })
    expect(moveOn({ month: '2027-08' }, 'month', '2027-12-03')).toEqual({ month: '2027-12' })
    expect(moveOn({ week: '2027-12-27' }, 'week', '2028-01-05')).toEqual({ week: '2028-01-03' })
    expect(moveOn({ year: '2027', month: '2027-12' }, 'year', '2028-01-01')).toEqual({ year: '2028' })
    expect(lowerKey({ year: '2027' }, 'month', '2026-12-26')).toBe('2027-01'); expect(lowerKey({ year: '2027' }, 'month', '2027-05-26')).toBe('2027-05')
    expect(lowerKey({ month: '2027-01' }, 'week', '2026-12-20')).toBe('2026-12-28'); expect(lowerKey({ month: '2027-05' }, 'week', '2027-05-26')).toBe('2027-05-24')
  })
})

describe('to-dos and sleep', () => {
  it('repeats', () => {
    const w = { every: 'week', from: '2027-01-06' } as const, m = { every: 'month', from: '2027-01-31' } as const
    expect(range('2027-01-01', '2027-01-31').filter((d) => occurs(w, d))).toEqual(['2027-01-06', '2027-01-13', '2027-01-20', '2027-01-27'])
    expect(range('2027-01-01', '2028-03-01').filter((d) => occurs(m, d))).toHaveLength(14)
    expect(occurs(m, '2027-02-28')).toBe(true); expect(occurs(m, '2028-02-28')).toBe(false); expect(occurs(m, '2028-02-29')).toBe(true)
    expect(occurs({ ...w, until: '2027-01-12' }, '2027-01-13')).toBe(false)
  })
  it('not done by midnight: red and closed', () => {
    expect([taskState(false, '2027-01-05', '2027-01-05'), taskState(false, '2027-01-05', '2027-01-06'), taskState(true, '2027-01-05', '2027-01-06')]).toEqual(['open', 'miss', 'on'])
    expect([canTick('2027-01-05', '2027-01-05'), canTick('2027-01-05', '2027-01-06')]).toEqual([true, false])
  })
  it('sleep across midnight', () => {
    expect(sleptFor({ bed: 23 * 60 + 30, up: 7 * 60 })).toBe(450); expect(sleptFor({ bed: 60, up: 9 * 60 })).toBe(480); expect(sleptFor({ bed: 60 })).toBeNull()
    expect(average([{ bed: 23 * 60, up: 7 * 60 }, { bed: 60, up: 9 * 60 }])).toEqual({ bed: 0, up: 480, slept: 480 })
  })
})
