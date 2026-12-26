import { useEffect, useRef, useState } from 'react'
import { go, useCommand, useData, useDraft, useLeave, useRoute, useWide } from '../app/ctx'
import { play, playDid, playToggle } from '../app/sound'
import type { DayItem } from '../data/data'
import { WD, date, dayName, monthName, t, weekday } from '../i18n'
import { add, isDay, monday, shift, type Day as D } from '../rules/day'
import type { Every } from '../rules/tasks'
import { useDrag } from '../ui/drag'
import { Icon } from '../ui/icons'
import { Area, Btn, Head, Main, MonthGrid, Seg, Step, Tick, confirm, toast } from '../ui/kit'

export function Day() {
  const d = useData(), wide = useWide(), { id } = useRoute(), today = d.today(), day = isDay(id) ? id : today
  const pick = (x: D) => go('day', x === today ? undefined : x, true)
  const [month, setMonth] = useState(day.slice(0, 7))
  useEffect(() => { setMonth(day.slice(0, 7)) }, [day])
  const title = dayName(day, today), sub = title === weekday(day) ? date(day, today) : `${weekday(day)}, ${date(day, today)}`
  const nav = (n: number) => <Step onMove={(k) => pick(add(day, k * n))}><button type="button" className="todayb" disabled={day === today} onClick={() => pick(today)}>{t('today')}</button></Step>
  if (wide) return (
    <main className="split" data-k="day"><div className="p1" data-scroll><div className="page"><Head title={t('day')} /><Step title={monthName(month)} onMove={(n) => setMonth(shift('month', month, n))} /><MonthGrid month={month} value={day} today={today} dot={(x) => d.missed(x)} onPick={pick} /></div></div>
      <div className="p2" data-scroll><div className="page dayc"><Head title={title} sub={sub}>{nav(1)}</Head><DayList key={day} day={day} /></div></div></main>
  )
  const first = monday(day)
  return (
    <Main><Head title={title} sub={sub}>{nav(7)}</Head>
      <div className="strip">{WD().map((w, i) => { const x = add(first, i); return <button key={x} type="button" className={`${x === day ? 'on' : ''} ${x === today ? 'now' : ''}`} aria-label={date(x)} aria-pressed={x === day} onClick={() => pick(x)}><span>{w}</span><b>{+x.slice(8)}</b><i className={d.missed(x) ? 'miss' : ''} /></button> })}</div>
      <section className="box daybox"><DayList key={day} day={day} /></section></Main>
  )
}

function DayList({ day }: { day: D }) {
  const d = useData(), items = d.day(day), past = day < d.today()
  const [edit, setEdit] = useState<string | null>(null)
  const drag = useDrag((id, before) => d.moveTask(day, id, before))
  const rows = drag.order('day', items, items)
  return (
    <div className="entries" ref={drag.box} data-group="day">
      {rows.map((x) => (edit === x.id ? <EditTask key={x.id} day={day} x={x} past={past} onClose={() => setEdit(null)} /> : (
        <div key={x.id} className={`${x.kind === 'do' ? `task ${x.state}` : 'tx'}`} {...drag.bind(x.id, 'day')}>
          {x.kind === 'do' && <Tick small state={x.state} label={x.text} onClick={() => playToggle(d.toggleTask(day, x.id))} />}
          <span className="tt" role="button" tabIndex={0} onClick={() => setEdit(x.id)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); setEdit(x.id) } }}>{x.text}</span>
          {x.every && <em><Icon name="repeat" />{t(x.every === 'week' ? 'repW' : 'repM')}</em>}
        </div>
      )))}
      {past && !items.length && <p className="muted none">{t('emptyDay')}</p>}
      <NewTask day={day} past={past} />
    </div>
  )
}

function EditTask({ day, x, past, onClose }: { day: D; x: DayItem; past: boolean; onClose: () => void }) {
  const d = useData(), [text, setText] = useState(x.text), box = useRef<HTMLDivElement>(null), ended = useRef(false)
  const save = () => { if (ended.current) return; ended.current = true; if (text.trim() && text.trim() !== x.text) playDid(d.editTask(day, x.id, text)); onClose() }
  useLeave(() => { if (!ended.current && text.trim() && text.trim() !== x.text) d.editTask(day, x.id, text) })
  // Saves itself when something else is pressed.
  const last = useRef(save)
  last.current = save
  useEffect(() => { const f = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node) && !(e.target as Element).closest('dialog')) last.current() }; addEventListener('pointerdown', f, true); return () => removeEventListener('pointerdown', f, true) }, [])
  const gone = (next: boolean) => {
    ended.current = true
    const rep = x.rep
    d.binTask(day, x.id, next)
    void play('undo')
    onClose()
    toast(t('inBin'), { label: t('restore'), run: () => { d.putBack(next ? rep! : x.id); void play('add') } })
  }
  const remove = () => (x.rep && x.every && !past ? confirm({ title: t('delRep'), yes: t('onlyThis'), run: () => gone(false), more: { label: t('andNext'), run: () => gone(true) } }) : gone(false))
  const repeat = (v: Every | 'no') => { if (v === 'no') return; ended.current = true; if (text.trim() && text.trim() !== x.text) d.editTask(day, x.id, text); playDid(d.setRepeat(day, x.id, v)); onClose() }
  return (
    <div className="editing" ref={box} data-nodrag><div className={x.kind === 'do' ? `task ${x.state}` : 'tx'}>
      {x.kind === 'do' && <Tick small state={x.state} label={x.text} onClick={() => playToggle(d.toggleTask(day, x.id))} />}
      <Area className="tt" focus value={text} aria-label={t('edit')} onChange={(e) => setText(e.target.value)} onEnter={save} onEscape={() => { ended.current = true; onClose() }} /></div>
      <div className="tools">{x.kind === 'do' && !past && !x.rep && <Seg label={t('repeat')} value="no" options={[['no', t('repNo')], ['week', t('repWeek')], ['month', t('repMonth')]]} onChange={repeat} />}<span className="grow" /><Btn kind="plain" className="danger" onClick={remove}>{t('del')}</Btn><Btn kind="pri" onClick={save}>{t('save')}</Btn></div>
    </div>
  )
}

function NewTask({ day, past }: { day: D; past: boolean }) {
  const d = useData(), [text, setText] = useDraft('task', ''), [kind, setKind] = useState<'do' | 'text'>('do'), ref = useRef<HTMLDivElement>(null), k = past ? 'text' : kind
  useCommand('new', () => ref.current?.querySelector('textarea')?.focus())
  const save = () => { if (text.trim() && playDid(d.addTask(day, k, text))) setText(undefined) }
  return (
    <div className="new" ref={ref} data-nodrag>
      <button type="button" className="kind" disabled={past} aria-label={t(k === 'do' ? 'asText' : 'asTask')} title={t(k === 'do' ? 'asText' : 'asTask')} onPointerDown={(e) => e.preventDefault()} onClick={() => setKind(kind === 'do' ? 'text' : 'do')}><Icon name={k === 'do' ? 'circle' : 'text'} /></button>
      <Area value={text} placeholder={t(k === 'do' ? 'taskNew' : 'textNew')} aria-label={t(k === 'do' ? 'taskNew' : 'textNew')} enterKeyHint="done" onChange={(e) => setText(e.target.value)} onEnter={save} />
      {text.trim() && <Btn kind="pri" icon="plus" aria-label={t('add')} onPointerDown={(e) => e.preventDefault()} onClick={save} />}
    </div>
  )
}
