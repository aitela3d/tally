import { useState } from 'react'
import { back, go, useCommand, useData, useKept, useRoute, useWide } from '../app/ctx'
import { play, playToggle } from '../app/sound'
import { fitUnit, type HabitItem } from '../data/data'
import { WD, date, dayName, freqText, fullDate, mon3, monthName, t, unitWord } from '../i18n'
import { add, daysIn, dow, shift, type Day } from '../rules/day'
import { defaultUnit, sameFreq, unitsFor, type Freq, type HabitView, type Unit } from '../rules/habits'
import { Badge } from '../ui/icons'
import { AddBtn, Btn, Crumb, DateField, Dialog, Empty, Field, Form, Head, Main, Num, Seg, Step, Tick, toast } from '../ui/kit'

const sub = (x: HabitItem, today: Day): string => {
  const { v } = x, f = v.term.f
  if (v.waits) return t('waits', { d: date(x.h.from, today) })
  if (v.passed) return t('passedOn', { d: date(v.passed, today) })
  if (v.period) return t(f.k === 'week' ? 'perWeek' : 'perMonth', { a: v.period.done, b: v.period.need })
  if (v.term.goal) return t('ofDays', { a: v.count, b: `${v.term.goal} ${unitWord(v.term.goal, 'times', true)}` })
  return f.k === 'alt' ? (v.free ? t('free') : t('fAlt').toLowerCase()) : ''
}
function useMark() {
  const d = useData()
  return (id: string) => { const r = d.toggleMark(id); playToggle(r, r === 'on' && d.habit(id)?.v.passed ? 'goal' : 'done') }
}
const ticked = (v: HabitView, today: Day) => v.state(today) === 'on'

export function Habits() {
  const d = useData(), wide = useWide(), { id } = useRoute(), today = d.today(), list = d.habits(), mark = useMark()
  const [form, setForm] = useState(false)
  useCommand('new', () => setForm(true))
  const chosen = id && d.habit(id) ? id : wide ? list[0]?.id : undefined
  const due = list.filter((x) => !x.v.waits)
  const all = (
    <>
      <Head title={t('habits')} sub={`${dayName(today, add(today, 9))}, ${date(today)}${due.length ? ` · ${t('doneOf', { a: due.filter((x) => ticked(x.v, today)).length, b: due.length })}` : ''}`}><AddBtn label={t('habit')} onClick={() => setForm(true)} /></Head>
      {list.length ? <div className="habits">{list.map((x) => (
        <div key={x.id} className={['habit', wide && x.id === chosen && 'sel', x.v.waits && 'waits'].filter(Boolean).join(' ')} onClick={() => go('habits', x.id, wide)}>
          <Badge days={x.v.days} size={wide ? 36 : 40} />
          <div className="hr-t"><button type="button" className="hc-name">{x.h.name}</button>{sub(x, today) && <div className="hc-sub">{sub(x, today)}</div>}</div>
          <span className="cnt"><b>{x.v.count}</b></span>
          <Tick state={ticked(x.v, today) ? 'on' : 'open'} label={`${x.h.name}: ${t('mark')}`} onClick={() => mark(x.id)} />
        </div>
      ))}</div> : <Empty icon="habits">{t('noHabits')}</Empty>}
      {form && <HabitForm onClose={() => setForm(false)} />}
    </>
  )
  if (!wide) return chosen ? <Main key={chosen}><Crumb label={t('habits')} onClick={() => back('habits')} /><HabitDetail id={chosen} /></Main> : <Main key="list" keep="habits">{all}</Main>
  return <main className="split" data-k="habits"><div className="p1" data-scroll><div className="page">{all}</div></div><div className="p2" data-scroll><div className="page">{chosen && <HabitDetail key={chosen} id={chosen} />}</div></div></main>
}

export function HabitDetail({ id }: { id: string }) {
  const d = useData(), wide = useWide(), x = d.habit(id), today = d.today(), mark = useMark()
  const [edit, setEdit] = useState(false)
  if (!x) return null
  const { h, v } = x, on = ticked(v, today), daily = v.term.f.k === 'day' || !!v.term.goal, unit: Unit = v.term.goal ? 'times' : fitUnit(h.unit, v.term.f)
  const over = !!v.passed && v.passed < today
  const btn = !v.waits && !over && <Btn kind={on ? 'did' : 'pri'} icon="check" className="mark" onClick={() => mark(id)}>{on ? t('done') : t('mark')}</Btn>
  return (
    <div className="hd">
      <div className="hd-top"><Badge days={v.days} size={wide ? 72 : 60} /><div className="hd-t"><h1>{h.name}</h1><p className="under">{freqText(v.term.f, v.term.goal)} · {v.waits ? t('waits', { d: fullDate(h.from) }) : v.passed ? t('passedOn', { d: fullDate(v.passed) }) : t('starts', { d: fullDate(h.from) })}</p></div>
        <div className="acts">{wide && btn}<Btn icon="edit" aria-label={t('edit')} onClick={() => setEdit(true)} /></div></div>
      <section className="box nums"><div className="num"><span>{t('streak')}</span><p><b>{v.count}</b> {unitWord(v.count, unit, daily)}</p></div><div className="num"><span>{t('record')}</span><p><b>{v.record}</b> {unitWord(v.record, unit, daily)}</p></div></section>
      {!wide && btn}
      <Calendar x={x} today={today} />
      {edit && <HabitForm item={x} onClose={() => setEdit(false)} />}
    </div>
  )
}

function Calendar({ x, today }: { x: HabitItem; today: Day }) {
  const [mode, setMode] = useKept<'month' | 'year'>('cal', 'month'), end = x.v.passed ?? today
  const [at, setAt] = useState(end < x.h.from ? x.h.from : end)
  const y = at.slice(0, 4), m = at.slice(0, 7)
  const move = (n: number) => setAt(mode === 'month' ? `${shift('month', m, n)}-01` : `${shift('year', y, n)}-01-01`)
  const cls = (d: Day) => `${x.v.state(d)}${d === today ? ' now' : ''}`
  return (
    <section className="box calbox"><div className="boxh"><Step title={mode === 'month' ? monthName(m) : y} onMove={move} /><Seg label={t('month')} value={mode} options={[['month', t('month')], ['year', t('year')]]} onChange={setMode} /></div>
      {mode === 'month'
        ? <div className="cal">{WD().map((w) => <span key={w} className="wd">{w}</span>)}{Array.from({ length: daysIn(+y, +m.slice(5)) }, (_, i) => { const d = add(`${m}-01`, i); return <span key={d} className={`cd ${cls(d)}`} style={i ? undefined : { gridColumnStart: dow(d) + 1 }}><b>{i + 1}</b></span> })}</div>
        : <div className="year">{Array.from({ length: 12 }, (_, k) => <div key={k} className="yr"><span className="ym">{mon3(k)}</span>{Array.from({ length: daysIn(+y, k + 1) }, (_, i) => { const d = add(`${y}-${String(k + 1).padStart(2, '0')}-01`, i); return <i key={d} className={`yc ${cls(d)}`} title={date(d)} /> })}</div>)}</div>}
    </section>
  )
}

function HabitForm({ item, onClose }: { item?: HabitItem; onClose: () => void }) {
  const d = useData(), today = d.today(), h = item?.h, term = item?.v.term
  const [name, setName] = useState(h?.name ?? ''), [k, setK] = useState<Freq['k']>(term?.f.k ?? 'day')
  const [n, setN] = useState({ week: term?.f.k === 'week' ? term.f.n : 3, month: term?.f.k === 'month' ? term.f.n : 10 })
  const [goal, setGoal] = useState(term?.goal ?? 0), [from, setFrom] = useState(h?.from ?? today), [unit, setUnit] = useState<Unit>(h?.unit ?? 'times')
  const f: Freq = k === 'week' || k === 'month' ? { k, n: n[k] } : { k }
  const changed = !!item && !item.v.waits && (!sameFreq(f, term!.f) || (goal || undefined) !== term!.goal)
  const save = () => {
    if (!name.trim()) { void play('deny'); return }
    const p = { name, from, unit: fitUnit(unit, f), f, goal: goal || undefined }
    if (item) d.editHabit(item.id, p); else go('habits', d.addHabit(p), !matchMedia('(max-width: 819px)').matches)
    void play('add')
    onClose()
  }
  const remove = () => { d.bin(item!.id, 'habit'); void play('undo'); onClose(); go('habits'); toast(t('inBin'), { label: t('restore'), run: () => { d.putBack(item!.id); void play('add') } }) }
  const pick = (v: Freq['k']) => { setK(v); if (!item) setUnit(defaultUnit(v === 'week' || v === 'month' ? { k: v, n: 1 } : { k: v })) }
  const uName = (u: Unit) => t(u === 'weeks' ? 'uWeeks' : u === 'months' ? 'uMonths' : k === 'day' ? 'uDays' : 'uTimes')
  return (
    <Dialog label={item ? t('edit') : t('newHabit')} onClose={onClose}>
      <Form title={item ? t('edit') : t('newHabit')} onSubmit={save} foot={<>{item && <Btn kind="plain" className="danger" onClick={remove}>{t('del')}</Btn>}<span className="grow" /><Btn onClick={onClose}>{t('cancel')}</Btn><Btn kind="pri" type="submit">{t('save')}</Btn></>}>
        <Field label={t('name')}><input className="inp" data-focus={item ? undefined : ''} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} /></Field>
        {!item?.v.passed && <>
          <Field label={t('freq')}><div className="opts four">{([['day', 'fDay'], ['alt', 'fAlt'], ['week', 'fWeek'], ['month', 'fMonth']] as const).map(([v, l]) => <button key={v} type="button" aria-pressed={k === v} className={`opt ${k === v ? 'on' : ''}`} onClick={() => pick(v)}>{t(l)}</button>)}</div>
            {(k === 'week' || k === 'month') && <div className="line"><Num label={t(k === 'week' ? 'fWeek' : 'fMonth')} value={n[k]} min={1} max={k === 'week' ? 6 : 31} onChange={(v) => setN({ ...n, [k]: v })} /><span className="muted">{freqText({ k, n: n[k] }).replace(/^\d+ /, '')}</span></div>}</Field>
          <Field label={t('term')}><Seg label={t('term')} value={goal ? 1 : 0} options={[[0, t('termNone')], [1, t('termDays')]]} onChange={(v) => setGoal(v ? 30 : 0)} />{goal > 0 && <div className="line"><Num label={t('termDays')} value={goal} min={2} max={3650} onChange={setGoal} />{[30, 100].map((v) => <button key={v} type="button" className={`opt ${goal === v ? 'on' : ''}`} onClick={() => setGoal(v)}>{v}</button>)}</div>}</Field>
          {!goal && <Field label={t('unit')}><Seg label={t('unit')} value={fitUnit(unit, f)} options={unitsFor(f).map((u) => [u, uName(u)] as const)} onChange={setUnit} /></Field>}
          {(!item || item.v.waits) && <Field label={t('start')}><DateField label={t('start')} value={from} today={today} min={today} onChange={setFrom} /></Field>}
          {changed && <p className="muted">{t('restart')}</p>}
        </>}
      </Form>
    </Dialog>
  )
}
