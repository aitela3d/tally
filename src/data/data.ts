import { add, changeZone, dayAt, keyOf, zoneNow, type Day, type Scope, type Zone } from '../rules/day'
import { canToggle, goalState, lowerKey, moveOn, SCOPES, type GoalState } from '../rules/goals'
import { changeTerm, readHabit, unitsFor, value, type Freq, type HabitView, type Unit } from '../rules/habits'
import { canTick, occurs, taskState, textAt, type Every, type TaskState } from '../rules/tasks'
import type { Night } from '../rules/sleep'
import { uuid } from '../app/platform'
import type { Draft, Store } from '../store/store'
import type { Award, Currency, MoneyKind, Payloads, Rec, RecType } from '../store/types'

export interface HabitItem { id: string; h: Payloads['habit']; v: HabitView }
export interface DayItem { id: string; kind: 'do' | 'text'; text: string; state: TaskState; ord: number; every?: Every; rep?: string }
export interface GoalItem { id: string; g: Payloads['goal']; state: GoalState }
export interface Named { id: string; name: string; ord: number }
export interface JarItem extends Award { key: string; live: boolean; /** Whether the habit or goal itself still exists. */ open: boolean }
export interface BinItem { id: string; type: RecType; title: string; emoji?: string; at: number; within?: string; day?: Day }
/** A saved action or a polite refusal. */
export type Did = 'ok' | 'deny'

export const markId = (habit: string, day: Day) => `m:${habit}:${day}`
export const sleepId = (day: Day) => `s:${day}`
export const occId = (rep: string, day: Day) => `r:${rep}:${day}`
const CATS = ['cat:sport', 'cat:career', 'cat:self', 'cat:hobby'], FOLDERS = ['f:thoughts', 'f:quotes', 'f:ideas']
export const LONG_RUN = 30
type Of<T extends RecType> = Payloads[T] & { id: string }

/** All actions and queries. Screens never touch the records directly. */
export class Data {
  private marks = new Map<string, Set<Day>>()
  private memo = new Map<string, { rev: string; value: unknown }>()
  constructor(readonly store: Store, readonly now: () => number = Date.now) {
    store.onReset = () => { this.marks.clear() }
    store.onHold = (r) => {
      if (r.type !== 'mark') return
      // An erased mark has no payload, but its habit and day are written in its id.
      const [, habit, day] = r.id.split(':') as [string, string, string]
      let s = this.marks.get(habit)
      if (!s) this.marks.set(habit, (s = new Set()))
      if (!r.deleted && (r.payload as Payloads['mark']).on) s.add(day); else s.delete(day)
    }
  }
  private cached<T>(key: string, types: RecType[], make: () => T): T {
    const rev = `${this.store.revOf(...types, 'setting')}|${this.today()}`, hit = this.memo.get(key)
    if (hit?.rev === rev) return hit.value as T
    if (this.memo.size > 200) this.memo.clear()
    const v = make()
    this.memo.set(key, { rev, value: v })
    return v
  }
  private list<T extends RecType>(type: T): Of<T>[] { return this.store.all(type).map((r) => ({ ...r.payload, id: r.id })) }
  private live<T extends RecType>(type: T): Of<T>[] { return this.list(type).filter((x) => !(x as { bin?: number }).bin) }
  private read<T extends RecType>(type: T, id: string): Payloads[T] | null { const r = this.store.get<T>(id); return r && !r.deleted && r.type === type ? r.payload : null }
  private patch<T extends RecType>(type: T, id: string, p: Partial<Payloads[T]>): Draft { return { id, type, payload: { ...this.read(type, id)!, ...p } } as unknown as Draft }

  /* ---- Time ---- */
  zones(): Zone[] { const s = this.read('setting', 'set:zones'); return s?.key === 'zones' ? s.value : [] }
  zone(): number { return zoneNow(this.zones()) }
  today(): Day { return dayAt(this.now(), this.zones()) }
  setZone(off: number) { this.store.put('setting', { key: 'zones', value: changeZone(this.zones(), this.today(), off) }, 'set:zones') }
  dayOf(ms: number): Day { return dayAt(ms, this.zones()) }

  /* ---- Habits ---- */
  private allHabits(): (HabitItem & { bin: boolean })[] {
    return this.cached('habits', ['habit', 'mark'], () => this.list('habit').sort((a, b) => a.created - b.created || (a.id < b.id ? -1 : 1))
      .map(({ id, ...h }) => ({ id, h, v: readHabit(h, this.marks.get(id) ?? new Set(), this.today()), bin: !!h.bin })))
  }
  /** Completed habits are not listed: from the next day on they live only in the jar. */
  habits(): HabitItem[] { const t = this.today(); return this.allHabits().filter((x) => !x.bin && !(x.v.passed && x.v.passed < t)) }
  habit(id: string): HabitItem | null { return this.allHabits().find((x) => x.id === id && !x.bin) ?? null }
  addHabit(p: { name: string; from: Day; unit: Unit; f: Freq; goal?: number | undefined }): string {
    const id = uuid(), from = p.from < this.today() ? this.today() : p.from
    this.store.put('habit', { name: p.name.trim(), from, unit: fitUnit(p.unit, p.f), terms: [{ from, f: p.f, ...(p.goal ? { goal: p.goal } : {}) }], created: this.now() }, id)
    return id
  }
  editHabit(id: string, p: { name: string; from: Day; unit: Unit; f: Freq; goal?: number | undefined }) {
    const h = this.read('habit', id)
    if (!h) return
    const t = this.today()
    // The start moves only while the habit is still waiting: otherwise it could be used to erase misses.
    const from = h.from > t && p.from >= t ? p.from : h.from
    const terms = h.from > t ? [{ from, f: p.f, ...(p.goal ? { goal: p.goal } : {}) }] : changeTerm(h, t, p.f, p.goal)
    this.store.putAll([this.patch('habit', id, { name: p.name.trim() || h.name, from, unit: fitUnit(p.unit, p.f), terms })])
  }
  /** Only today can be marked, and unmarked. */
  toggleMark(id: string): 'on' | 'off' | 'deny' {
    const x = this.habit(id), day = this.today()
    if (!x || x.v.waits || (x.v.passed && x.v.passed < day)) return 'deny'
    const on = !this.marks.get(id)?.has(day)
    this.store.put('mark', { habit: id, day, on }, markId(id, day))
    return on ? 'on' : 'off'
  }

  /* ---- Day ---- */
  day(day: Day): DayItem[] {
    return this.cached(`day:${day}`, ['task', 'rep'], () => {
      const t = this.today(), out: DayItem[] = []
      const every = new Map(this.list('rep').map((r) => [r.id, r.every]))
      for (const x of this.tasksBy().get(day) ?? []) out.push({ id: x.id, kind: x.kind, text: x.text, state: x.kind === 'do' ? taskState(!!x.done, day, t) : 'open', ord: x.ord, ...(x.rep ? { rep: x.rep } : {}), ...(x.rep && every.has(x.rep) ? { every: every.get(x.rep)! } : {}) })
      for (const r of this.list('rep')) if (occurs(r, day) && !this.store.get(occId(r.id, day))) out.push({ id: occId(r.id, day), kind: 'do', text: textAt(r.texts, day), state: taskState(false, day, t), ord: r.ord, rep: r.id, every: r.every })
      return out.sort((a, b) => a.ord - b.ord || (a.id < b.id ? -1 : 1))
    })
  }
  private tasksBy(): Map<Day, Of<'task'>[]> {
    return this.cached('tasks', ['task'], () => { const m = new Map<Day, Of<'task'>[]>(); for (const x of this.live('task')) { const a = m.get(x.day); if (a) a.push(x); else m.set(x.day, [x]) } return m })
  }
  missed(day: Day): boolean { return day < this.today() && this.day(day).some((x) => x.state === 'miss') }
  private endOrd(day: Day) { return this.day(day).reduce((m, x) => Math.max(m, x.ord), 0) + 1 }
  /** A past day accepts more text, but no more to-dos. */
  addTask(day: Day, kind: 'do' | 'text', text: string, every?: Every): Did {
    const s = text.trim()
    if (!s || (kind === 'do' && !canTick(day, this.today()))) return 'deny'
    if (every && kind === 'do') this.store.put('rep', { texts: [{ from: day, text: s }], every, from: day, ord: this.endOrd(day) })
    else this.store.put('task', { day, kind, text: s, ord: this.endOrd(day) })
    return 'ok'
  }
  private taskPayload(day: Day, x: DayItem): Payloads['task'] { return this.read('task', x.id) ?? { day, kind: x.kind, text: x.text, ord: x.ord, ...(x.rep ? { rep: x.rep } : {}) } }
  toggleTask(day: Day, id: string): 'on' | 'off' | 'deny' {
    const x = this.day(day).find((i) => i.id === id)
    if (!x || x.kind !== 'do' || !canTick(day, this.today())) return 'deny'
    const done = x.state !== 'on'
    this.store.put('task', { ...this.taskPayload(day, x), done }, id)
    return done ? 'on' : 'off'
  }
  /** The new text of a repeating to-do applies from this day on; in the past only that one day changes. */
  editTask(day: Day, id: string, text: string): Did {
    const x = this.day(day).find((i) => i.id === id), s = text.trim()
    if (!x || !s) return 'deny'
    if (s === x.text) return 'ok'
    const rep = x.rep ? this.read('rep', x.rep) : null
    if (rep && day >= this.today()) {
      const later = this.live('task').filter((t) => t.rep === x.rep && t.day >= day)
      this.store.putAll([this.patch('rep', x.rep!, { texts: [...rep.texts.filter((t) => t.from < day), { from: day, text: s }] }), ...later.map((t) => this.patch('task', t.id, { text: s }))])
    } else this.store.put('task', { ...this.taskPayload(day, x), text: s }, id)
    return 'ok'
  }
  setRepeat(day: Day, id: string, every: Every): Did {
    const x = this.day(day).find((i) => i.id === id), p = this.read('task', id)
    if (!x || !p || x.rep || x.kind !== 'do' || !canTick(day, this.today())) return 'deny'
    const rep = uuid()
    // The to-do itself becomes the first repeat, together with its mark.
    this.store.putAll([{ id: rep, type: 'rep', payload: { texts: [{ from: day, text: x.text }], every, from: day, ord: x.ord } }, { id: occId(rep, day), type: 'task', payload: { ...p, rep } }, { id, type: 'task', payload: {} as Payloads['task'], deleted: true }])
    return 'ok'
  }
  /** `next`: together with all the following repeats. */
  binTask(day: Day, id: string, next = false) {
    const x = this.day(day).find((i) => i.id === id)
    if (!x) return
    const bin = this.now()
    if (next && x.rep && this.read('rep', x.rep)) {
      const later = this.live('task').filter((t) => t.rep === x.rep && t.day >= day && !t.done)
      this.store.putAll([this.patch('rep', x.rep, { until: prev(day), bin }), ...later.map((t): Draft => ({ id: t.id, type: 'task', payload: {} as Payloads['task'], deleted: true }))])
    } else this.store.put('task', { ...this.taskPayload(day, x), bin }, id)
  }
  moveTask(day: Day, id: string, before: string | null) {
    const next = arrange(this.day(day), id, before)
    this.store.putAll(next.flatMap((x, i): Draft[] => (x.ord === i + 1 ? [] : [{ id: x.id, type: 'task', payload: { ...this.taskPayload(day, x), ord: i + 1 } }])))
  }

  /* ---- Goals ---- */
  private named(type: 'cat' | 'folder', base: string[]): Named[] {
    const saved = new Map(this.list(type).map((x) => [x.id, x]))
    const own = base.map((id, i) => saved.get(id) ?? { id, name: '', ord: i - base.length, gone: false })
    return [...own, ...[...saved.values()].filter((x) => !base.includes(x.id))].filter((x) => !x.gone).sort((a, b) => a.ord - b.ord || (a.id < b.id ? -1 : 1)).map(({ id, name, ord }) => ({ id, name, ord }))
  }
  /** An empty name of a built-in category means the name from the dictionary. */
  cats(): Named[] { return this.named('cat', CATS) }
  folders(): Named[] { return this.named('folder', FOLDERS) }
  saveNamed(type: 'cat' | 'folder', name: string, id?: string): string {
    const all = type === 'cat' ? this.cats() : this.folders(), old = all.find((x) => x.id === id), key = id ?? uuid()
    this.store.put(type, { name: name.trim(), ord: old?.ord ?? Math.max(0, ...all.map((x) => x.ord)) + 1 }, key)
    return key
  }
  /** Goals stay without a category, notes go to the trash: nothing is erased. */
  dropNamed(type: 'cat' | 'folder', id: string) {
    const x = (type === 'cat' ? this.cats() : this.folders()).find((i) => i.id === id)
    if (!x) return
    const bin = this.now()
    this.store.putAll([{ id, type, payload: { name: x.name, ord: x.ord, gone: true } }, ...(type === 'folder' ? this.memos(id).map((m) => this.patch('memo', m.id, { bin })) : [])])
  }

  goals(scope: Scope, key: string): GoalItem[] {
    return this.cached(`goals:${scope}:${key}`, ['goal'], () => {
      const t = this.today()
      return this.live('goal').filter((g) => g[scope] === key).map(({ id, ...g }) => ({ id, g, state: goalState(g, scope, t) }))
        .sort((a, b) => +(a.state === 'done') - +(b.state === 'done') || (a.g.ord[scope] ?? 0) - (b.g.ord[scope] ?? 0) || a.g.created - b.g.created || (a.id < b.id ? -1 : 1))
    })
  }
  goal(id: string): Payloads['goal'] | null { const g = this.read('goal', id); return g && !g.bin ? g : null }
  private lastOrd(scope: Scope, key: string) { return this.goals(scope, key).reduce((m, x) => Math.max(m, x.g.ord[scope] ?? 0), 0) + 1 }
  addGoal(p: { title: string; emoji: string; cat?: string | undefined }, scope: Scope, key: string): string {
    const id = uuid()
    this.store.put('goal', { title: p.title.trim(), emoji: p.emoji, ...(p.cat ? { cat: p.cat } : {}), [scope]: key, ord: { [scope]: this.lastOrd(scope, key) }, created: this.now() }, id)
    return id
  }
  editGoal(id: string, p: { title: string; emoji: string; cat?: string | undefined }) { if (this.goal(id)) this.store.putAll([this.patch('goal', id, { title: p.title.trim(), emoji: p.emoji, cat: p.cat as string })]) }
  toggleGoal(id: string): 'on' | 'off' | 'deny' {
    const g = this.goal(id)
    if (!g || !canToggle(g, this.today())) return 'deny'
    const done = g.done ? undefined : this.today(), award = this.read('award', goalAward(id))
    this.store.putAll([this.patch('goal', id, { done: done as Day }), ...(!done && award ? [{ id: goalAward(id), type: 'award', payload: {} as Award, deleted: true } as Draft] : [])])
    return done ? 'on' : 'off'
  }
  /** Whether the goal can be added to a shorter period: it is not there yet, or that period is over. */
  canAdd(g: Payloads['goal'], to: 'month' | 'week'): boolean {
    if (g.done || !canToggle(g, this.today()) || (to === 'month' && !g.year) || (to === 'week' && !g.year && !g.month)) return false
    return !g[to] || g[to]! < lowerKey(g, to, this.today())
  }
  addTo(id: string, to: 'month' | 'week') {
    const g = this.goal(id)
    if (!g || !this.canAdd(g, to)) return
    const key = lowerKey(g, to, this.today())
    this.store.putAll([this.patch('goal', id, { [to]: key, ord: { ...g.ord, [to]: this.lastOrd(to, key) } })])
  }
  moveGoalOn(id: string, scope: Scope) {
    const g = this.goal(id)
    if (!g || !g[scope] || g.done) return
    const next = moveOn(g, scope, this.today()), p = { ...g }
    for (const s of SCOPES) { delete p[s]; if (next[s]) p[s] = next[s]! }
    this.store.put('goal', { ...p, ord: { ...g.ord, [scope]: this.lastOrd(scope, next[scope]!) } }, id)
  }
  /** The longest period of the goal: deleting it there deletes the whole goal. */
  isRoot(g: Payloads['goal'], scope: Scope): boolean { return SCOPES.find((s) => g[s]) === scope }
  /** Take it out of the week or month: the year goal and its achievement stay. */
  leave(id: string, scope: Scope) {
    const g = this.goal(id)
    if (!g || !g[scope] || this.isRoot(g, scope)) return
    const p = { ...g }
    delete p[scope]
    this.store.putAll([{ id, type: 'goal', payload: p }])
  }
  binGoal(id: string) { if (this.goal(id)) this.store.putAll([this.patch('goal', id, { bin: this.now() })]) }
  moveGoal(scope: Scope, key: string, id: string, before: string | null, cat?: string | null) {
    this.store.putAll(arrange(this.goals(scope, key), id, before).map((x) => x.id).flatMap((x, i): Draft[] => {
      const o = this.goal(x)!, moved = x === id && cat !== undefined && (o.cat ?? null) !== cat
      if (o.ord[scope] === i + 1 && !moved) return []
      return [this.patch('goal', x, { ord: { ...o.ord, [scope]: i + 1 }, ...(moved ? { cat: (cat ?? undefined) as string } : {}) })]
    }))
  }

  entries(goal: string): Of<'entry'>[] { return this.cached(`entries:${goal}`, ['entry'], () => this.live('entry').filter((x) => x.goal === goal).sort((a, b) => b.at - a.at)) }
  steps(goal: string): Of<'step'>[] { return this.cached(`steps:${goal}`, ['step'], () => this.live('step').filter((x) => x.goal === goal).sort((a, b) => a.ord - b.ord || (a.id < b.id ? -1 : 1))) }
  addEntry(goal: string, text: string, photos: { id: string; w: number; h: number }[]): Did {
    if (!text.trim() && !photos.length) return 'deny'
    this.store.putAll([...photos.map((p): Draft => ({ id: p.id, type: 'photo', payload: { goal, w: p.w, h: p.h } })),
      { id: uuid(), type: 'entry', payload: { goal, text: text.trim(), day: this.today(), at: this.now(), ...(photos.length ? { photos: photos.map((p) => p.id) } : {}) } }])
    return 'ok'
  }
  editEntry(id: string, text: string): Did {
    const x = this.read('entry', id)
    if (!x || (!text.trim() && !x.photos?.length)) return 'deny'
    this.store.putAll([this.patch('entry', id, { text: text.trim() })])
    return 'ok'
  }
  addStep(goal: string, text: string): Did {
    if (!text.trim()) return 'deny'
    this.store.put('step', { goal, text: text.trim(), done: false, ord: this.steps(goal).reduce((m, x) => Math.max(m, x.ord), 0) + 1 })
    return 'ok'
  }
  editStep(id: string, text: string): Did { if (!text.trim() || !this.read('step', id)) return 'deny'; this.store.putAll([this.patch('step', id, { text: text.trim() })]); return 'ok' }
  toggleStep(id: string): 'on' | 'off' | 'deny' { const s = this.read('step', id); if (!s) return 'deny'; this.store.putAll([this.patch('step', id, { done: !s.done })]); return s.done ? 'off' : 'on' }
  moveStep(goal: string, id: string, before: string | null) {
    this.store.putAll(arrange(this.steps(goal), id, before).flatMap((x, i) => (x.ord === i + 1 ? [] : [this.patch('step', x.id, { ord: i + 1 })])))
  }

  /* ---- Notes ---- */
  memos(folder: string): Of<'memo'>[] { return this.cached(`memos:${folder}`, ['memo'], () => this.live('memo').filter((x) => x.folder === folder).sort((a, b) => b.at - a.at)) }
  saveMemo(folder: string, text: string, id?: string): Did {
    if (!text.trim()) return 'deny'
    if (id) { if (this.read('memo', id)) this.store.putAll([this.patch('memo', id, { text: text.trim() })]) }
    else this.store.put('memo', { folder, text: text.trim(), day: this.today(), at: this.now() })
    return 'ok'
  }

  /* ---- Sleep ---- */
  night(day: Day): Night { const s = this.read('sleep', sleepId(day)); return s ? { ...(s.bed === undefined ? {} : { bed: s.bed }), ...(s.up === undefined ? {} : { up: s.up }) } : {} }
  setNight(day: Day, n: Night): Did { if (day > this.today()) return 'deny'; this.store.put('sleep', { day, ...(n.bed === undefined ? {} : { bed: n.bed }), ...(n.up === undefined ? {} : { up: n.up }) }, sleepId(day)); return 'ok' }

  /* ---- Money ---- */
  get moneyOn(): boolean { const s = this.read('setting', 'set:money'); return s?.key === 'money' ? s.value : false }
  setMoneyOn(value: boolean) { this.store.put('setting', { key: 'money', value }, 'set:money') }
  money(): Of<'money'>[] { return this.cached('money', ['money'], () => this.live('money').sort((a, b) => (a.day === b.day ? b.at - a.at : a.day < b.day ? 1 : -1))) }
  saveMoney(p: { kind: MoneyKind; cur: Currency; sum: number; what: string; day: Day }, id?: string): Did {
    if (!(p.sum > 0) || p.day > this.today()) return 'deny'
    const old = id ? this.read('money', id) : null
    this.store.put('money', { ...(old ?? { at: this.now() }), ...p, what: p.what.trim() }, id ?? uuid())
    return 'ok'
  }
  togglePaid(id: string): 'on' | 'off' | 'deny' { const m = this.read('money', id); if (!m || (m.kind !== 'owe' && m.kind !== 'lent')) return 'deny'; this.store.putAll([this.patch('money', id, { paid: (m.paid ? undefined : this.today()) as Day })]); return m.paid ? 'off' : 'on' }

  /* ---- Cookie jar ---- */
  private goalAward(id: string, g: Payloads['goal']): JarItem | null {
    const kind = g.year ? 'year' : g.month ? 'month' : null
    return g.done && kind ? { key: goalAward(id), src: id, kind, title: g.title, emoji: g.emoji, day: g.done, live: false, open: !g.bin } : null
  }
  private habitAwards(x: HabitItem, bin: boolean): JarItem[] {
    return x.v.runs.filter((r) => r.passed || r.days >= LONG_RUN).map((r) => ({
      key: `a:${x.id}:${r.start}`, src: x.id, kind: r.passed ? 'passed' : 'run', title: x.h.name, day: r.end, days: r.days, count: value(r, fitUnit(x.h.unit, x.v.term.f)), unit: fitUnit(x.h.unit, x.v.term.f),
      ...(r.passed && x.v.term.goal ? { goal: x.v.term.goal } : {}), live: r.live && !bin && !r.passed, open: !bin,
    }))
  }
  /** Everything in the jar: from live entries and from those kept separately. */
  jar(): JarItem[] {
    return this.cached('jar', ['goal', 'habit', 'mark', 'award'], () => {
      const live = [...this.list('goal').flatMap(({ id, ...g }) => this.goalAward(id, g) ?? []), ...this.allHabits().flatMap((x) => this.habitAwards(x, x.bin))], keys = new Set(live.map((x) => x.key))
      const kept = this.store.all('award').filter((r) => !keys.has(r.id)).map((r): JarItem => ({ ...r.payload, key: r.id, live: false, open: this.goal(r.payload.src) !== null || this.habit(r.payload.src) !== null }))
      return [...live, ...kept].sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : a.key < b.key ? -1 : 1))
    })
  }
  /** The best streak of every habit, longest first. */
  best(): JarItem[] {
    const top = new Map<string, JarItem>()
    for (const x of this.jar()) if (x.days && (top.get(x.src)?.days ?? 0) < x.days) top.set(x.src, x)
    return [...top.values()].sort((a, b) => b.days! - a.days! || (a.key < b.key ? -1 : 1))
  }
  private freeze(items: readonly JarItem[]): Draft[] {
    return items.map(({ key, live: _l, open: _o, ...a }) => ({ id: key, type: 'award', payload: a }))
  }

  /* ---- Trash ---- */
  bin(id: string, type: 'habit' | 'entry' | 'step' | 'memo' | 'money') { if (this.read(type, id)) this.store.putAll([this.patch(type, id, { bin: this.now() })]) }
  trash(): BinItem[] {
    return this.cached('trash', ['habit', 'goal', 'task', 'rep', 'entry', 'step', 'memo', 'money'], () => {
      const out: BinItem[] = [], goal = (id: string) => this.read('goal', id)?.title
      for (const type of ['habit', 'goal', 'task', 'rep', 'entry', 'step', 'memo', 'money'] as const) for (const r of this.store.all(type)) {
        const p = r.payload as unknown as { bin?: number; name: string; title: string; texts: { text: string }[]; what: string; text: string; emoji: string; goal: string; day: Day }
        if (!p.bin) continue
        const title = type === 'habit' ? p.name : type === 'goal' ? p.title : type === 'rep' ? p.texts.at(-1)!.text : type === 'money' ? p.what : p.text
        out.push({ id: r.id, type, title, at: p.bin, ...(type === 'goal' ? { emoji: p.emoji } : {}), ...((type === 'entry' || type === 'step') && goal(p.goal) ? { within: goal(p.goal)! } : {}), ...(type === 'task' || type === 'entry' ? { day: p.day } : {}) })
      }
      return out.sort((a, b) => b.at - a.at || (a.id < b.id ? -1 : 1))
    })
  }
  putBack(id: string) {
    const r = this.store.get(id)
    if (!r || r.deleted) return
    const p = { ...r.payload } as { bin?: number; until?: Day; folder?: string }
    delete p.bin
    const drafts = [{ id, type: r.type, payload: p } as unknown as Draft]
    if (r.type === 'rep') {
      const rep = r.payload as Payloads['rep'], until = p.until
      delete p.until
      // Days removed together with the repeat come back with it.
      for (const t of this.store.everything()) {
        const day = t.id.slice(-10)
        if (t.type === 'task' && t.deleted && t.id === occId(id, day) && until && day > until) drafts.push({ id: t.id, type: 'task', payload: { day, kind: 'do', text: textAt(rep.texts, day), ord: rep.ord, rep: id } })
      }
    }
    if (r.type === 'memo' && p.folder && !this.folders().some((f) => f.id === p.folder)) { const f = this.read('folder', p.folder); if (f) drafts.push({ id: p.folder, type: 'folder', payload: { name: f.name, ord: f.ord } }) }
    this.store.putAll(drafts)
  }
  /** Erase for good. Achievements are written down separately first and stay in the jar. */
  erase(ids: readonly string[]) {
    const drafts: Draft[] = [], gone = new Set<string>(), photos: string[] = []
    for (const id of ids) {
      const r = this.store.get(id)
      if (!r || r.deleted) continue
      if (r.type === 'goal') {
        const a = this.goalAward(id, (r as Rec<'goal'>).payload)
        if (a) drafts.push(...this.freeze([a]))
        for (const type of ['entry', 'step', 'photo'] as const) for (const c of this.store.all(type)) if (c.payload.goal === id) { gone.add(c.id); if (type === 'photo') photos.push(c.id) }
      } else if (r.type === 'habit') {
        const x = this.allHabits().find((h) => h.id === id)
        if (x) drafts.push(...this.freeze(this.habitAwards(x, true)))
        for (const m of this.store.all('mark')) if (m.payload.habit === id) gone.add(m.id)
      } else if (r.type === 'entry') for (const p of (r as Rec<'entry'>).payload.photos ?? []) { gone.add(p); photos.push(p) }
      else if (r.type === 'rep') {
        // Past repeats stay in their days, only the way to restore them is erased.
        const p = { ...(r as Rec<'rep'>).payload }
        if (p.until && p.until >= p.from) { delete p.bin; drafts.push({ id, type: 'rep', payload: p }); continue }
      }
      gone.add(id)
    }
    this.store.putAll([...drafts, ...[...gone].map((id) => ({ id, type: this.store.get(id)!.type, payload: {}, deleted: true }) as unknown as Draft)])
    void this.store.backend.dropPhotos(photos).catch(() => {})
  }
}
/** Puts `id` before `before`, or at the end without it. */
function arrange<T extends { id: string }>(list: readonly T[], id: string, before: string | null): T[] {
  const me = list.find((x) => x.id === id), rest = list.filter((x) => x.id !== id), at = before === null ? rest.length : rest.findIndex((x) => x.id === before)
  if (!me || at < 0) return [...list]
  return [...rest.slice(0, at), me, ...rest.slice(at)]
}
const goalAward = (id: string) => `a:${id}`
const prev = (d: Day) => add(d, -1)
export const fitUnit = (u: Unit, f: Freq): Unit => (unitsFor(f).includes(u) ? u : 'times')
export const currentKey = (s: Scope, today: Day) => keyOf(s, today)
