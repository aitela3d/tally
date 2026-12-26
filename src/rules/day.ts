/** Days, weeks, months. No clock and no network here: the moment always comes from outside. */
export type Day = string
const MS = 86_400_000

export const num = (d: Day): number => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / MS
export const str = (n: number): Day => new Date(n * MS).toISOString().slice(0, 10)
export const add = (d: Day, n: number): Day => str(num(d) + n)
export const diff = (a: Day, b: Day): number => num(b) - num(a)
/** 0 is Monday, 6 is Sunday. */
export const dowN = (n: number): number => (((n + 3) % 7) + 7) % 7
export const dow = (d: Day): number => dowN(num(d))
export const monday = (d: Day): Day => add(d, -dow(d))
export const daysIn = (y: number, m: number): number => new Date(Date.UTC(y, m, 0)).getUTCDate()
/** The same day n months later; the last day of the month if there is no such day. */
export function addMonths(d: Day, n: number): Day {
  const i = +d.slice(0, 4) * 12 + +d.slice(5, 7) - 1 + n
  const y = Math.floor(i / 12), m = i - y * 12 + 1
  return ymd(y, m, Math.min(+d.slice(8, 10), daysIn(y, m)))
}
export const ymd = (y: number, m: number, d: number): Day => `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
export const isDay = (x: unknown): x is Day => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x) && !Number.isNaN(Date.parse(x)) && str(num(x)) === x

/** The time zone of the app: from which day which offset in minutes. */
export interface Zone { from: Day; off: number }
export const DEFAULT_OFF = 300
const local = (ms: number, off: number): number => Math.floor((ms + off * 60_000) / MS)

/**
 * The day at this moment. A new zone starts on the next day: the current day ends at midnight
 * of the old zone, so changing the zone cannot stretch it.
 */
export function dayAt(ms: number, zones: readonly Zone[]): Day {
  const z = [...zones].sort((a, b) => (a.from < b.from ? -1 : 1))
  let off = DEFAULT_OFF
  let floor = -Infinity
  for (const e of z) {
    const from = num(e.from)
    if (ms < from * MS - off * 60_000) break
    off = e.off
    floor = from
  }
  return str(Math.max(floor, local(ms, off)))
}
/** The list of zones after a change on the day `today`. */
export function changeZone(zones: readonly Zone[], today: Day, off: number): Zone[] {
  const from = add(today, 1)
  const kept = zones.filter((z) => z.from < from)
  const last = kept.length ? kept.reduce((a, b) => (a.from > b.from ? a : b)).off : DEFAULT_OFF
  return last === off ? kept : [...kept, { from, off }]
}
/** The zone chosen last, even if it takes effect tomorrow. */
export const zoneNow = (zones: readonly Zone[]): number => (zones.length ? zones.reduce((a, b) => (a.from > b.from ? a : b)).off : DEFAULT_OFF)

/* ---- Periods: year, month, week ---- */
export type Scope = 'year' | 'month' | 'week'
/** The key of a period: "2027", "2027-11", the Monday of the week "2027-11-15". */
export const keyOf = (s: Scope, d: Day): string => (s === 'year' ? d.slice(0, 4) : s === 'month' ? d.slice(0, 7) : monday(d))
export const startOf = (s: Scope, key: string): Day => (s === 'year' ? `${key}-01-01` : s === 'month' ? `${key}-01` : key)
export const endOf = (s: Scope, key: string): Day => (s === 'year' ? `${key}-12-31` : s === 'month' ? `${key}-${String(daysIn(+key.slice(0, 4), +key.slice(5, 7))).padStart(2, '0')}` : add(key, 6))
export const shift = (s: Scope, key: string, n: number): string =>
  s === 'week' ? add(key, n * 7) : keyOf(s, addMonths(startOf(s, key), s === 'year' ? n * 12 : n))
export const isKey = (s: Scope, k: unknown): k is string => typeof k === 'string' && isDay(startOf(s, k)) && keyOf(s, startOf(s, k)) === k
/** Days left, today included. */
export const daysLeft = (s: Scope, key: string, today: Day): number => Math.max(0, diff(today > startOf(s, key) ? today : startOf(s, key), endOf(s, key)) + 1)
export const daysAll = (s: Scope, key: string): number => diff(startOf(s, key), endOf(s, key)) + 1
