import { addMonths, daysIn, dowN, num, str, type Day } from './day'

export type Freq = { k: 'day' } | { k: 'alt' } | { k: 'week'; n: number } | { k: 'month'; n: number }
export type Unit = 'times' | 'weeks' | 'months'
/** Frequency and length from a given day. A change starts a new streak, so the whole history is kept. */
export interface Term { from: Day; f: Freq; goal?: number }
export interface HabitRule { from: Day; unit: Unit; terms: Term[] }
/** on: done, miss: missed, rest: a free day, today: not done yet, before: before the start or after the end. */
export type DayState = 'on' | 'miss' | 'rest' | 'today' | 'future' | 'before'
export interface Run {
  start: Day
  /** The last day the streak was alive. */
  end: Day
  days: number
  marks: number
  weeks: number
  months: number
  live: boolean
  passed: boolean
}
export interface HabitView {
  runs: Run[]
  cur: Run | null
  /** The streak and the record in the units of the habit. */
  count: number
  record: number
  /** How many calendar days the streak has lasted: the badge depends on it. */
  days: number
  /** Waits for its first day. */
  waits: boolean
  /** The day the whole length was completed. */
  passed: Day | null
  term: Term
  /** How much is done in the current week or month. */
  period: { done: number; need: number } | null
  /** Every other day: done yesterday, so today is optional. */
  free: boolean
  state(d: Day): DayState
}

export const stage = (days: number): 0 | 1 | 2 | 3 | 4 | 5 => (days >= 365 ? 5 : days >= 100 ? 4 : days >= 30 ? 3 : days >= 7 ? 2 : days >= 1 ? 1 : 0)
export const sameFreq = (a: Freq, b: Freq) => a.k === b.k && ('n' in a ? a.n : 0) === ('n' in b ? b.n : 0)
export const defaultUnit = (f: Freq): Unit => (f.k === 'week' ? 'weeks' : f.k === 'month' ? 'months' : 'times')
export const unitsFor = (f: Freq): Unit[] => (f.k === 'month' ? ['times', 'months'] : ['times', 'weeks', 'months'])

/** Full months between the first and the last day, both included. */
function fullMonths(a: number, b: number): number {
  const s = str(a), e = str(b + 1)
  let m = (+e.slice(0, 4) - +s.slice(0, 4)) * 12 + +e.slice(5, 7) - +s.slice(5, 7)
  while (m > 0 && addMonths(s, m) > e) m--
  return m
}
const need = (f: Freq, from: number): number => (f.k === 'week' ? f.n : f.k === 'month' ? Math.min(f.n, daysIn(+str(from).slice(0, 4), +str(from).slice(5, 7))) : 1)
const periodEnd = (f: Freq, d: number): number => {
  if (f.k === 'week') return d + 6 - dowN(d)
  const s = str(d)
  return d + daysIn(+s.slice(0, 4), +s.slice(5, 7)) - +s.slice(8, 10)
}
const isPeriodStart = (f: Freq, d: number): boolean => (f.k === 'week' ? dowN(d) === 0 : str(d).endsWith('-01'))

export const value = (r: Run, u: Unit): number => (u === 'times' ? r.marks : u === 'weeks' ? r.weeks : r.months)

/** Everything about a habit, from its marks. Results are never stored, so the past cannot be edited. */
export function readHabit(h: HabitRule, marks: { has(d: Day): boolean }, today: Day): HabitView {
  const t = num(today), first = num(h.from)
  const terms = [...h.terms].sort((a, b) => (a.from < b.from ? -1 : 1))
  const states: DayState[] = []
  const runs: Run[] = []
  let run = null as { start: number; marks: number; full: number } | null
  let term = terms[0]!
  let passed: Day | null = null
  let period: HabitView['period'] = null
  let free = false

  const close = (end: number, live: boolean, done = false) => {
    if (!run) return
    const days = end - run.start + 1
    runs.push({
      start: str(run.start), end: str(end), days, marks: run.marks, live, passed: done,
      weeks: term.f.k === 'week' ? run.full : Math.floor(days / 7),
      months: term.f.k === 'month' ? run.full : fullMonths(run.start, end),
    })
    run = null
  }

  for (let i = 0; i < terms.length && passed === null; i++) {
    const a = i === 0 ? first : Math.max(first, num(terms[i]!.from))
    const next = terms[i + 1]
    const b = Math.min(t, next ? num(next.from) - 1 : t)
    if (next && num(next.from) <= first) continue
    if (a > t) break
    close(a - 1, false)
    term = terms[i]!
    const f = term.f
    const byPeriod = f.k === 'week' || f.k === 'month'
    let got = 0, quota = 0, end = 0, spare = true, prevOff = false
    for (let d = a; d <= b; d++) {
      const on = marks.has(str(d)), open = d === t
      if (byPeriod && (d === a || isPeriodStart(f, d))) {
        got = 0
        end = periodEnd(f, d)
        quota = need(f, d)
        // An incomplete first week or month does not break the streak.
        spare = !isPeriodStart(f, d)
      }
      let s: DayState
      if (on) {
        s = 'on'
        run ??= { start: d, marks: 0, full: 0 }
        run.marks++
        if (byPeriod && ++got === quota) run.full++
      } else if (open) s = 'today'
      else if (f.k === 'day') { s = 'miss'; close(d - 1, false) }
      else if (f.k === 'alt') { s = prevOff ? 'miss' : 'rest'; if (prevOff) close(d - 1, false) }
      else {
        s = 'rest'
        // The days left are no longer enough: this is the miss. The rest of the week counts for a new streak.
        if (!spare && got < quota && got + end - d < quota) { s = 'miss'; close(d - 1, false); spare = true }
      }
      if (open) free = f.k === 'alt' && !on && !prevOff && d > a
      prevOff = !on
      states.push(s)
      if (on && term.goal && run && d - run.start + 1 >= term.goal) { passed = str(d); close(d, open, true); break }
    }
    if (byPeriod) period = { done: got, need: quota }
  }
  close(marks.has(today) ? t : t - 1, true)

  const cur = runs.at(-1)?.live ? runs.at(-1)! : null
  const unit: Unit = term.goal ? 'times' : h.unit
  const val = (r: Run) => (term.goal ? r.days : value(r, unit))
  return {
    runs, cur, passed, term, free,
    count: cur ? val(cur) : passed ? val(runs.at(-1)!) : 0,
    record: runs.reduce((m, r) => Math.max(m, val(r)), 0),
    days: cur ? cur.days : passed ? runs.at(-1)!.days : 0,
    waits: first > t,
    period: passed === null && first <= t ? period : null,
    state: (d) => { const n = num(d); return n < first ? 'before' : states[n - first] ?? (n > t && passed === null ? 'future' : 'before') },
  }
}

/** A change of frequency or length from today. Changed back on the same day: the streak is intact. */
export function changeTerm(h: HabitRule, today: Day, f: Freq, goal: number | undefined): Term[] {
  if (h.from > today) return [{ from: h.from, f, ...(goal ? { goal } : {}) }]
  const kept = h.terms.filter((x) => x.from < today)
  const last = [...kept].sort((a, b) => (a.from < b.from ? -1 : 1)).at(-1)
  if (last && sameFreq(last.f, f) && last.goal === goal) return kept
  return [...kept, { from: kept.length ? today : h.from, f, ...(goal ? { goal } : {}) }]
}
