import { isDay, isKey, type Day, type Scope, type Zone } from '../rules/day'
import type { Freq, Term, Unit } from '../rules/habits'
import type { Every } from '../rules/tasks'

export type Currency = 'KZT' | 'USD' | 'EUR'
export const CURRENCIES: readonly Currency[] = ['KZT', 'USD', 'EUR']
export type MoneyKind = 'in' | 'out' | 'owe' | 'lent'

/** `bin`: when it was moved to the trash. `ord`: its place in the list. */
export interface Payloads {
  habit: { name: string; from: Day; unit: Unit; terms: Term[]; created: number; bin?: number }
  mark: { habit: string; day: Day; on: boolean }
  task: { day: Day; kind: 'do' | 'text'; text: string; done?: boolean; ord: number; rep?: string; bin?: number }
  /** A repeat. The text changes from a certain day, so past days stay as they were. `bin`: stopped, `until`: the last day. */
  rep: { texts: { from: Day; text: string }[]; every: Every; from: Day; until?: Day; ord: number; bin?: number }
  /** Its place in the list is separate for the year, the month and the week. */
  goal: { title: string; emoji: string; cat?: string; year?: string; month?: string; week?: string; done?: Day; ord: Partial<Record<Scope, number>>; created: number; bin?: number }
  entry: { goal: string; text: string; day: Day; at: number; photos?: string[]; bin?: number }
  photo: { goal: string; w: number; h: number }
  step: { goal: string; text: string; done: boolean; ord: number; bin?: number }
  cat: { name: string; ord: number; gone?: boolean }
  folder: { name: string; ord: number; gone?: boolean }
  memo: { folder: string; text: string; day: Day; at: number; bin?: number }
  sleep: { day: Day; bed?: number; up?: number }
  money: { kind: MoneyKind; cur: Currency; sum: number; what: string; day: Day; at: number; paid?: Day; bin?: number }
  /** An achievement kept apart from its goal or habit: it stays even if that one was erased for good. */
  award: Award
  setting: { key: 'zones'; value: Zone[] } | { key: 'money'; value: boolean }
  /** "Delete everything": entries older than this moment do not return from any device. */
  wipe: { at: number }
}
export interface Award {
  src: string
  kind: 'year' | 'month' | 'passed' | 'run'
  title: string
  day: Day
  emoji?: string
  days?: number
  count?: number
  unit?: Unit
  /** The length in days, if the habit was completed. */
  goal?: number
}
export type RecType = keyof Payloads
export const REC_TYPES: readonly RecType[] = ['habit', 'mark', 'task', 'rep', 'goal', 'entry', 'photo', 'step', 'cat', 'folder', 'memo', 'sleep', 'money', 'award', 'setting', 'wipe']

/** The unit of storage and sync. `dev`: the device that wrote this version. The payload of an erased one is empty. */
export interface Rec<T extends RecType = RecType> { id: string; type: T; updatedAt: number; deleted: boolean; dev: string; payload: Payloads[T] }
export const SCHEMA = 1

type Obj = Record<string, unknown>
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const isTime = (x: unknown): x is number => isNum(x) && Math.abs(x) < 8.64e15
const isStr = (x: unknown): x is string => typeof x === 'string'
const isBool = (x: unknown): x is boolean => typeof x === 'boolean'
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x)
const maybe = (x: unknown, ok: (x: unknown) => boolean) => x === undefined || ok(x)
const one = (...a: unknown[]) => (x: unknown) => a.includes(x)
const isUnit = one('times', 'weeks', 'months')
const isMin = (x: unknown) => isNum(x) && x >= 0 && x < 1440
const isFreq = (f: unknown): f is Freq => isObj(f) && (f.k === 'day' || f.k === 'alt' || (isNum(f.n) && Number.isInteger(f.n) && f.n >= 1 && ((f.k === 'week' && f.n <= 6) || (f.k === 'month' && f.n <= 31))))
const isTerm = (t: unknown) => isObj(t) && isDay(t.from) && isFreq(t.f) && maybe(t.goal, (g) => isNum(g) && Number.isInteger(g) && g > 0 && g < 100_000)
const isZones = (z: unknown) => Array.isArray(z) && z.every((e) => isObj(e) && isDay(e.from) && isNum(e.off) && Math.abs(e.off) <= 900)
const listed = (p: Obj) => isStr(p.name) && isNum(p.ord) && maybe(p.gone, isBool)

const OK: Record<RecType, (p: Obj) => boolean> = {
  habit: (p) => isStr(p.name) && isDay(p.from) && isUnit(p.unit) && Array.isArray(p.terms) && p.terms.length > 0 && p.terms.every(isTerm) && isTime(p.created),
  mark: (p) => isStr(p.habit) && isDay(p.day) && isBool(p.on),
  task: (p) => isDay(p.day) && one('do', 'text')(p.kind) && isStr(p.text) && maybe(p.done, isBool) && isNum(p.ord) && maybe(p.rep, isStr),
  rep: (p) => Array.isArray(p.texts) && p.texts.length > 0 && p.texts.every((t) => isObj(t) && isDay(t.from) && isStr(t.text)) && one('week', 'month')(p.every) && isDay(p.from) && maybe(p.until, isDay) && isNum(p.ord),
  goal: (p) => isStr(p.title) && isStr(p.emoji) && maybe(p.cat, isStr) && maybe(p.year, (k) => isKey('year', k)) && maybe(p.month, (k) => isKey('month', k)) && maybe(p.week, (k) => isKey('week', k)) && maybe(p.done, isDay) && isObj(p.ord) && Object.values(p.ord).every(isNum) && isTime(p.created),
  entry: (p) => isStr(p.goal) && isStr(p.text) && isDay(p.day) && isTime(p.at) && maybe(p.photos, (a) => Array.isArray(a) && a.every(isStr)),
  photo: (p) => isStr(p.goal) && isNum(p.w) && isNum(p.h),
  step: (p) => isStr(p.goal) && isStr(p.text) && isBool(p.done) && isNum(p.ord),
  cat: listed,
  folder: listed,
  memo: (p) => isStr(p.folder) && isStr(p.text) && isDay(p.day) && isTime(p.at),
  sleep: (p) => isDay(p.day) && maybe(p.bed, isMin) && maybe(p.up, isMin),
  money: (p) => one('in', 'out', 'owe', 'lent')(p.kind) && CURRENCIES.includes(p.cur as Currency) && isNum(p.sum) && isStr(p.what) && isDay(p.day) && isTime(p.at) && maybe(p.paid, isDay),
  award: (p) => isStr(p.src) && one('year', 'month', 'passed', 'run')(p.kind) && isStr(p.title) && isDay(p.day) && maybe(p.emoji, isStr) && maybe(p.days, isNum) && maybe(p.count, isNum) && maybe(p.unit, isUnit) && maybe(p.goal, isNum),
  setting: (p) => (p.key === 'zones' && isZones(p.value)) || (p.key === 'money' && isBool(p.value)),
  wipe: (p) => isTime(p.at),
}

/** Everything that comes from the disk, a file or the network passes here. */
export const isRec = (x: unknown): x is Rec =>
  isObj(x) && isStr(x.id) && x.id.length > 0 && x.id.length < 200 && REC_TYPES.includes(x.type as RecType) && isTime(x.updatedAt)
  && isBool(x.deleted) && isStr(x.dev) && isObj(x.payload) && (x.deleted || (OK[x.type as RecType](x.payload) && maybe(x.payload.bin, isTime)))

/** Files leave out the obvious: the device and "not deleted". */
export const toFile = (r: Rec): object => ({ id: r.id, type: r.type, updatedAt: r.updatedAt, ...(r.deleted ? { deleted: true } : {}), payload: r.payload })
export function fromFile(x: unknown, dev: string): Rec | null {
  if (!isObj(x)) return null
  const r = { id: x.id, type: x.type, updatedAt: x.updatedAt, deleted: x.deleted ?? false, dev: isStr(x.dev) && x.dev ? x.dev : dev, payload: x.payload }
  return isRec(r) ? r : null
}

/** The later edit wins. Equal times are resolved the same way on every device. */
export const newer = (a: Rec, b: Rec): Rec => (a.updatedAt !== b.updatedAt ? (a.updatedAt > b.updatedAt ? a : b) : a.dev >= b.dev ? a : b)

export const monthOf = (ms: number): string => {
  const d = new Date(ms)
  return Number.isNaN(d.getTime()) ? '1970-01' : `${String(d.getUTCFullYear()).padStart(4, '0')}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}
/** What a "Delete everything" made at `at` erases. */
export const wiped = (r: Rec, at: number): boolean => r.type !== 'setting' && r.type !== 'wipe' && r.updatedAt <= at
