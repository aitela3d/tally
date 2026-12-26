import { useRef, useState } from 'react'
import { back, getRoute, go, useCommand, useData, useDraft, useKept, useLeave, useRoute, useWide } from '../app/ctx'
import { play, playDid, playToggle } from '../app/sound'
import type { Data, GoalItem } from '../data/data'
import { shrink } from '../data/transfer'
import { date, monthLow, nDays, named, periodName, t, weekName } from '../i18n'
import { daysAll, daysLeft, endOf, keyOf, shift, startOf, type Day, type Scope } from '../rules/day'
import { SCOPES, canToggle, deadline, lowerKey, nextKey } from '../rules/goals'
import type { Payloads } from '../store/types'
import { uuid } from '../app/platform'
import { useDrag } from '../ui/drag'
import { EmojiPick } from '../ui/emoji'
import { Icon } from '../ui/icons'
import { AddBtn, Area, Btn, Crumb, Dialog, Empty, Field, Form, Head, Main, Seg, Step, Tick, confirm, toast } from '../ui/kit'
import { Photo, Pic, Rich } from '../ui/rich'

const NONE = '-'
function useScope() {
  const d = useData(), today = d.today()
  const [scope, setScope] = useKept<Scope>('g:scope', 'year'), [keys, setKeys] = useKept<Partial<Record<Scope, string>>>('g:keys', {})
  // The chosen period is remembered until it ends by itself: on January 1 the new year opens.
  const now = keyOf(scope, today), saved = keys[scope]?.split('|'), key = saved && saved[1] === now ? saved[0]! : now
  return { d, today, scope, setScope, key, now, setKey: (k: string) => setKeys({ ...keys, [scope]: `${k}|${now}` }) }
}
const leftText = (s: Scope, key: string, today: Day): string => {
  const w = s === 'week'
  if (endOf(s, key) < today) return t(w ? 'overW' : 'over')
  if (startOf(s, key) > today) return t(w ? 'notYetW' : 'notYet')
  const n = daysLeft(s, key, today)
  return s === 'year' ? t('leftYear', { y: key, n: nDays(n), p: Math.round((n / daysAll(s, key)) * 100) }) : t('left', { n: nDays(n) })
}
const nextName = (s: Scope, k: string, today: Day) => (s === 'year' ? k : s === 'month' ? (k.slice(0, 4) === today.slice(0, 4) ? monthLow(k) : `${monthLow(k)} ${k.slice(0, 4)}`) : k === keyOf('week', today) ? t('thisWeek') : weekName(k))

export function Goals() {
  const { d, today, scope, setScope, key, now, setKey } = useScope(), wide = useWide(), { id } = useRoute(), open = id && d.goal(id) ? id : undefined
  const [form, setForm] = useState<{ cat?: string } | null>(null), [cat, setCat] = useState<string | null>(null)
  useCommand('new', () => setForm({}))
  const list = d.goals(scope, key), late = key === now ? d.goals(scope, shift(scope, key, -1)).filter((x) => x.state === 'missed') : []
  const drag = useDrag((gid, before, group) => d.moveGoal(scope, key, gid, before, scope === 'year' ? (group === NONE ? null : group) : undefined))
  const openOnes = list.filter((x) => x.state !== 'done').map((x) => x.id)
  const tile = (x: GoalItem, group: string) => <Tile key={x.id} x={x} n={openOnes.indexOf(x.id) + 1} scope={scope} chosen={x.id === open} drag={drag.bind(x.id, group)} />
  const sections = () => {
    const cats = d.cats(), known = new Set(cats.map((c) => c.id))
    const parts = [...cats.map((c) => ({ id: c.id, name: named(c), items: list.filter((x) => x.g.cat === c.id) })), { id: NONE, name: t('noCat'), items: list.filter((x) => !x.g.cat || !known.has(x.g.cat)) }]
    return parts.filter((p) => p.items.length || (drag.dragging && p.id !== NONE)).map((p) => (
      <section key={p.id} className="cat"><h2>{p.id === NONE ? p.name : <button type="button" className="catn" title={t('edit')} onClick={() => setCat(p.id)}>{p.name}</button>}<span>{t('nOf', { a: p.items.filter((x) => x.state === 'done').length, b: p.items.length })}</span></h2>
        <div className="goals" data-group={p.id}>{drag.order(p.id, p.items, list).map((x) => tile(x, p.id))}</div></section>
    ))
  }
  const page = (
    <><Head title={t('goals')} sub={leftText(scope, key, today)}><Seg label={t('goals')} value={scope} options={[['year', t('year')], ['month', t('month')], ['week', t('week')]]} onChange={(s) => { setScope(s); if (wide && id) go('goals') }} /><AddBtn label={t('goal')} onClick={() => setForm({})} /></Head>
      <Step title={periodName(scope, key)} onMove={(n) => setKey(shift(scope, key, n))} />
      <div className="stack" ref={drag.box}>
        {scope === 'year' ? sections() : list.length > 0 && <div className="goals" data-group="all">{drag.order('all', list, list).map((x) => tile(x, 'all'))}</div>}
        {!list.length && <Empty icon="goals">{t('noGoals')}</Empty>}
      </div>
      {late.length > 0 && <section className="cat late"><h2>{periodName(scope, shift(scope, key, -1))}<span>{t('missed')}</span></h2><div className="goals">{late.map((x, i) => <Tile key={x.id} x={x} n={i + 1} scope={scope} chosen={x.id === open} />)}</div></section>}
      {form && <GoalForm scope={scope} place={key} cat={form.cat} onClose={() => setForm(null)} />}
      {cat && <NameForm type="cat" id={cat} onClose={() => setCat(null)} />}</>
  )
  if (!wide) return open ? <Main key={open}><Crumb label={t('goals')} onClick={() => back('goals')} /><GoalDetail id={open} /></Main> : <Main key="list" keep="goals">{page}</Main>
  return open
    ? <main className="split" data-k="goal"><div className="p1" data-scroll><div className="page">{page}</div></div><div className="p2" data-scroll><div className="page"><GoalDetail key={open} id={open} /></div></div></main>
    : <Main key="list" keep="goals">{page}</Main>
}

function removeHere(d: Data, id: string, g: Payloads['goal'], scope: Scope) {
  const root = d.isRoot(g, scope)
  confirm({ title: t(root ? 'delForever' : 'leave'), text: t(root ? 'delGoalT' : 'leaveT'), yes: t('del'), red: root, run: () => { if (root) { d.erase([id]); if (getRoute().id === id) go('goals') } else d.leave(id, scope); void play('undo') } })
}
function Tile({ x, n, scope, chosen, drag }: { x: GoalItem; n: number; scope: Scope; chosen: boolean; drag?: object }) {
  const d = useData(), wide = useWide(), { g } = x, today = d.today(), from = scope === 'year' ? '' : g.year ? t('fromYear') : scope === 'week' && g.month ? t('fromMonth') : ''
  return (
    <div className={`goal ${x.state === 'done' ? 'on' : x.state === 'missed' ? 'miss' : ''} ${chosen ? 'sel' : ''}`} {...drag} role="button" tabIndex={0} aria-label={g.title} onClick={() => go('goals', x.id, wide)} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) go('goals', x.id, wide) }}>
      <div className="g-top"><span className="g-n">{x.state === 'done' ? <Icon name="check" /> : n}</span><span className="g-e">{g.emoji}</span></div><p>{g.title}</p>
      {g.done ? <small>{date(g.done, today)}</small> : from && <small>{from}</small>}
      {x.state === 'missed' && <div className="g-act"><button type="button" onClick={(e) => { e.stopPropagation(); d.moveGoalOn(x.id, scope) }}>{t('moveTo', { k: nextName(scope, nextKey(scope, g[scope]!, today), today) })}</button><button type="button" onClick={(e) => { e.stopPropagation(); removeHere(d, x.id, g, scope) }}>{t('del')}</button></div>}
    </div>
  )
}

function GoalDetail({ id }: { id: string }) {
  const d = useData(), wide = useWide(), g = d.goal(id), today = d.today(), [tab, setTab] = useState<'notes' | 'steps'>('notes'), [edit, setEdit] = useState(false)
  if (!g) return null
  const steps = d.steps(id), cat = d.cats().find((c) => c.id === g.cat), miss = !g.done && deadline(g) < today, can = canToggle(g, today)
  const place = (s: Scope) => (s === 'year' ? g.year! : s === 'month' ? `${monthLow(g.month!)}${g.month!.slice(0, 4) !== (g.year ?? today.slice(0, 4)) ? ` ${g.month!.slice(0, 4)}` : ''}` : weekName(g.week!))
  const month = lowerKey(g, 'month', today)
  const acts = <>{d.canAdd(g, 'month') && <Btn icon="plus" onClick={() => { d.addTo(id, 'month'); void play('add') }}>{t('toMonth', { k: monthLow(month) })}</Btn>}{d.canAdd(g, 'week') && <Btn icon="plus" onClick={() => { d.addTo(id, 'week'); void play('add') }}>{t('toWeek')}</Btn>}{(can || g.done) && <Btn kind={g.done ? 'did' : 'pri'} icon="check" disabled={!can} onClick={() => playToggle(d.toggleGoal(id), 'goal')}>{g.done ? t('didG') : t('markG')}</Btn>}</>
  return (
    <div className="gd">
      <div className="gd-top">{g.emoji && <span className="gd-e">{g.emoji}</span>}<div className="hd-t"><h1>{g.title}</h1><p className="under">{cat && `${named(cat)} · `}{miss && <span className="red">{t('missed')} · </span>}{SCOPES.filter((s) => g[s]).map((s) => <span key={s} className="place">{place(s)}{!d.isRoot(g, s) && <button type="button" aria-label={t('leave')} title={t('leave')} onClick={() => removeHere(d, id, g, s)}><Icon name="close" /></button>}</span>)}{g.done && ` · ${date(g.done, today)}`}</p></div>
        <div className="acts">{wide && acts}<Btn icon="edit" aria-label={t('edit')} onClick={() => setEdit(true)} /></div></div>
      {!wide && <div className="acts two">{acts}</div>}
      <div className="gd-tabs"><Seg label={t('goal')} value={tab} options={[['notes', t('notes')], ['steps', steps.length ? `${t('steps')} ${t('nOf', { a: steps.filter((s) => s.done).length, b: steps.length })}` : t('steps')]]} onChange={setTab} /></div>
      <section className="box gd-body">{tab === 'notes' ? <Feed goal={id} /> : <Steps goal={id} />}</section>
      {edit && <GoalForm id={id} scope="year" place="" onClose={() => setEdit(false)} />}
    </div>
  )
}

interface Shot { id: string; w: number; h: number }
function Feed({ goal }: { goal: string }) {
  const d = useData(), today = d.today(), [text, setText] = useDraft(`entry:${goal}`, ''), [pics, setPics] = useDraft<Shot[]>(`pics:${goal}`, []), now = useRef(pics), [edit, setEdit] = useState<string | null>(null), file = useRef<HTMLInputElement>(null)
  const take = async (files: Iterable<File>) => {
    for (const f of files) if (!f.type || f.type.startsWith('image/')) try { const p = await shrink(f), id = uuid(); await d.store.backend.putPhoto(id, p.blob); now.current = [...now.current, { id, w: p.w, h: p.h }]; setPics(now.current) } catch { void play('deny'); toast(t('bigPhoto')) }
  }
  const drop = (id: string) => { now.current = now.current.filter((p) => p.id !== id); setPics(now.current.length ? now.current : undefined); void d.store.backend.dropPhotos([id]).catch(() => {}) }
  const save = () => { if (playDid(d.addEntry(goal, text, pics))) { setText(undefined); now.current = []; setPics(undefined) } }
  const some = !!text.trim() || pics.length > 0
  return (
    <><div className="compose"><Area value={text} placeholder={t('entry')} aria-label={t('entry')} onChange={(e) => setText(e.target.value)} onKeyUp={(e) => { if (e.key === 'Enter' && e.metaKey) save() }} onPaste={(e) => { const f = [...e.clipboardData.files]; if (f.length) { e.preventDefault(); void take(f) } }} />
      <button type="button" className="ib" aria-label={t('photo')} title={t('photo')} onClick={() => file.current?.click()}><Icon name="photo" /></button>{some && <Btn kind="pri" onClick={save}>{t('save')}</Btn>}
      <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; void take(f) }} />
      {pics.length > 0 && <div className="pics">{pics.map((p) => <button key={p.id} type="button" aria-label={t('del')} onClick={() => drop(p.id)}><Pic id={p.id} /><Icon name="close" /></button>)}</div>}</div>
    <div className="feed">{d.entries(goal).map((e) => (
      <article key={e.id}><time>{date(e.day, today)}</time>{edit === e.id ? <EditText value={e.text} save={(s) => d.editEntry(e.id, s)} onClose={() => setEdit(null)} onDelete={() => { d.bin(e.id, 'entry'); void play('undo'); setEdit(null); toast(t('inBin'), { label: t('restore'), run: () => { d.putBack(e.id); void play('add') } }) }} />
        : <div className="ftext" onClick={() => { if (!String(getSelection())) setEdit(e.id) }}>{e.text && <p><Rich text={e.text} /></p>}{e.photos && <div className="phs" onClick={(v) => v.stopPropagation()}>{e.photos.map((p) => <Photo key={p} id={p} />)}</div>}</div>}</article>
    ))}</div></>
  )
}
export function EditText({ value, save, onClose, onDelete }: { value: string; save: (s: string) => 'ok' | 'deny'; onClose: () => void; onDelete: () => void }) {
  const [s, set] = useState(value), ended = useRef(false)
  useLeave(() => { if (!ended.current && s !== value) save(s) })
  const end = (f: () => void) => { ended.current = true; f() }
  const onSave = () => { if (s === value || playDid(save(s))) end(onClose) }
  return <div className="editing" onClick={(e) => e.stopPropagation()}><Area focus value={s} aria-label={t('edit')} onChange={(e) => set(e.target.value)} onEscape={() => end(onClose)} onKeyUp={(e) => { if (e.key === 'Enter' && e.metaKey) onSave() }} /><div className="tools"><Btn kind="plain" className="danger" onClick={() => end(onDelete)}>{t('del')}</Btn><span className="grow" /><Btn onClick={() => end(onClose)}>{t('cancel')}</Btn><Btn kind="pri" onClick={onSave}>{t('save')}</Btn></div></div>
}

function Steps({ goal }: { goal: string }) {
  const d = useData(), list = d.steps(goal), [text, setText] = useDraft(`step:${goal}`, ''), [edit, setEdit] = useState<string | null>(null), drag = useDrag((id, before) => d.moveStep(goal, id, before))
  const add = () => { if (text.trim() && playDid(d.addStep(goal, text))) setText(undefined) }
  return (
    <div className="entries steps" ref={drag.box} data-group="steps">
      {drag.order('steps', list, list).map((s) => (edit === s.id ? <EditText key={s.id} value={s.text} save={(v) => d.editStep(s.id, v)} onClose={() => setEdit(null)} onDelete={() => { d.bin(s.id, 'step'); void play('undo'); setEdit(null); toast(t('inBin'), { label: t('restore'), run: () => { d.putBack(s.id); void play('add') } }) }} />
        : <div key={s.id} className={`task ${s.done ? 'on' : ''}`} {...drag.bind(s.id, 'steps')}><Tick small state={s.done ? 'on' : 'open'} label={s.text} onClick={() => playToggle(d.toggleStep(s.id), 'goal')} /><span className="tt" role="button" tabIndex={0} onClick={() => setEdit(s.id)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); setEdit(s.id) } }}>{s.text}</span></div>))}
      <div className="new" data-nodrag><Icon name="plus" /><Area value={text} placeholder={t('step')} aria-label={t('step')} enterKeyHint="done" onChange={(e) => setText(e.target.value)} onEnter={add} />{text.trim() && <Btn kind="pri" icon="plus" aria-label={t('add')} onPointerDown={(e) => e.preventDefault()} onClick={add} />}</div>
    </div>
  )
}

function GoalForm({ id, scope, place, cat: first, onClose }: { id?: string; scope: Scope; place: string; cat?: string | undefined; onClose: () => void }) {
  const d = useData(), wide = useWide(), g = id ? d.goal(id) : null, year = g ? !!g.year : scope === 'year'
  const [title, setTitle] = useState(g?.title ?? ''), [emoji, setEmoji] = useState(g?.emoji ?? ''), [cat, setCat] = useState(g ? g.cat : first ?? d.cats()[0]?.id), [pick, setPick] = useState(false), [fresh, setFresh] = useState(false)
  const save = () => {
    if (!title.trim()) { void play('deny'); return }
    const p = { title, emoji, cat: year ? cat : g?.cat }
    if (id) d.editGoal(id, p); else d.addGoal(p, scope, place)
    void play('add')
    onClose()
  }
  const remove = () => { d.binGoal(id!); void play('undo'); onClose(); go('goals'); toast(t('inBin'), { label: t('restore'), run: () => { d.putBack(id!); void play('add') } }) }
  return (
    <Dialog label={id ? t('edit') : t('newGoal')} onClose={onClose}>
      <Form title={id ? t('edit') : t('newGoal')} onSubmit={save} foot={<>{id && <Btn kind="plain" className="danger" onClick={remove}>{t('del')}</Btn>}<span className="grow" /><Btn onClick={onClose}>{t('cancel')}</Btn><Btn kind="pri" type="submit">{t('save')}</Btn></>}>
        <Field label={`${t('goal')}${id ? '' : `, ${periodName(scope, place)}`}`}><div className="line pair"><button type="button" className={`inp eb ${emoji ? '' : 'nil'}`} aria-label={t('emoji')} aria-expanded={pick} onClick={() => setPick(!pick)}>{emoji || <Icon name="plus" />}</button><Area className="inp" data-focus={id || !wide && pick ? undefined : ''} value={title} maxLength={300} aria-label={t('name')} onChange={(e) => setTitle(e.target.value.replace(/\n/g, ' '))} onEnter={save} /></div></Field>
        {pick && <EmojiPick onPick={(e) => { setEmoji(e === emoji ? '' : e); setPick(false) }} />}
        {year && <Field label={t('category')}><div className="opts">{d.cats().map((c) => <button key={c.id} type="button" aria-pressed={cat === c.id} className={`opt ${cat === c.id ? 'on' : ''}`} onClick={() => setCat(cat === c.id ? undefined : c.id)}>{named(c)}</button>)}<button type="button" className="opt" aria-label={t('newCat')} title={t('newCat')} onClick={() => setFresh(true)}><Icon name="plus" /></button></div></Field>}
      </Form>
      {fresh && <NameForm type="cat" onClose={() => setFresh(false)} onSaved={setCat} />}
    </Dialog>
  )
}
/** The name of a goal category or a note section. */
export function NameForm({ type, id, onClose, onSaved }: { type: 'cat' | 'folder'; id?: string; onClose: () => void; onSaved?: (id: string) => void }) {
  const d = useData(), old = (type === 'cat' ? d.cats() : d.folders()).find((c) => c.id === id), [name, setName] = useState(old ? named(old) : ''), title = id ? t(type === 'cat' ? 'category' : 'section') : t(type === 'cat' ? 'newCat' : 'newFolder')
  const save = () => {
    if (!name.trim()) { void play('deny'); return }
    if (!old || name.trim() !== named(old)) { const k = d.saveNamed(type, name, id); onSaved?.(k) }
    void play('add')
    onClose()
  }
  const remove = () => { onClose(); confirm({ title: `${t('del')}: ${named(old!)}?`, text: t(type === 'cat' ? 'delCat' : 'delFolder'), yes: t('del'), red: true, run: () => { d.dropNamed(type, id!); void play('undo') } }) }
  return <Dialog label={title} onClose={onClose}><Form title={title} onSubmit={save} foot={<>{id && <Btn kind="plain" className="danger" onClick={remove}>{t('del')}</Btn>}<span className="grow" /><Btn onClick={onClose}>{t('cancel')}</Btn><Btn kind="pri" type="submit">{t('save')}</Btn></>}><Field label={t('name')}><input className="inp" data-focus="" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /></Field></Form></Dialog>
}
