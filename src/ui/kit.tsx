import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ButtonHTMLAttributes, type KeyboardEvent, type PointerEvent, type ReactNode, type TextareaHTMLAttributes } from 'react'
import { back, useWide } from '../app/ctx'
import { WD, date, fullDate, monthName, t } from '../i18n'
import { add, daysIn, dow, shift, type Day } from '../rules/day'
import { Icon, type IconName } from './icons'

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'pri' | 'did' | 'plain' | 'red'; icon?: IconName }
export function Btn({ kind, icon, children, className, ...rest }: BtnProps) {
  return <button type="button" className={['btn', kind, icon && !children && 'sq', className].filter(Boolean).join(' ')} {...rest}>{icon && <Icon name={icon} />}{children && <span>{children}</span>}</button>
}
export const AddBtn = ({ label, onClick }: { label: string; onClick: () => void }) => <button type="button" className="btn addb" aria-label={label} title={label} onClick={onClick}><Icon name="plus" /><span>{label}</span></button>
export const Tick = ({ state, small, label, onClick }: { state: 'on' | 'miss' | 'open'; small?: boolean; label: string; onClick: () => void }) => (
  <button type="button" className={`tick ${small ? 'sm' : ''} ${state === 'open' ? '' : state}`} role="checkbox" aria-checked={state === 'on'} aria-label={label} onClick={(e) => { e.stopPropagation(); onClick() }}><Icon name="check" /></button>
)
export function Seg<T extends string | number>({ value, options, onChange, label }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label: string }) {
  const move = (e: KeyboardEvent<HTMLDivElement>) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!d) return
    e.preventDefault()
    const i = (options.findIndex((o) => o[0] === value) + d + options.length) % options.length
    onChange(options[i]![0])
    ;(e.currentTarget.children[i] as HTMLElement).focus()
  }
  return <div className="seg" role="radiogroup" aria-label={label} onKeyDown={move}>{options.map(([v, n]) => <button key={v} type="button" role="radio" aria-checked={v === value} tabIndex={v === value ? 0 : -1} className={v === value ? 'on' : ''} onClick={() => v !== value && onChange(v)}>{n}</button>)}</div>
}
export const Switch = ({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) => <button type="button" className="switch" role="switch" aria-checked={value} aria-label={label} onClick={() => onChange(!value)} />
export const Head = ({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) => <header className="head"><div className="head-t"><h1>{title}</h1>{sub && <p className="under">{sub}</p>}</div>{children && <div className="acts">{children}</div>}</header>
const spots = new Map<string, number>()
/** A scrolling page. With `keep` it returns to where it was left. */
/** more: on the iPhone the section is opened from "More" and returns there. */
export function Main({ keep, more, children }: { keep?: string; more?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null), wide = useWide()
  useLayoutEffect(() => { if (keep) ref.current!.scrollTop = spots.get(keep) ?? 0 }, [keep])
  return <main className="main" ref={ref} data-scroll onScroll={keep ? (e) => { spots.set(keep, e.currentTarget.scrollTop) } : undefined}><div className="page">{more && !wide && <Crumb label={t('more')} onClick={() => back('more')} />}{children}</div></main>
}
export const Crumb = ({ label, onClick }: { label: string; onClick: () => void }) => <button type="button" className="crumb" onClick={onClick}><Icon name="back" />{label}</button>
export const Step = ({ title, onMove, children, off }: { title?: string; onMove: (n: number) => void; children?: ReactNode; off?: 'next' | undefined }) => (
  <div className="stepm"><button type="button" aria-label={t('back')} onClick={() => onMove(-1)}><Icon name="back" /></button>{title && <h2>{title}</h2>}{children}<button type="button" aria-label={t('next')} disabled={off === 'next'} onClick={() => onMove(1)}><Icon name="next" /></button></div>
)
export const Empty = ({ icon, children }: { icon: IconName; children: ReactNode }) => <div className="empty"><Icon name={icon} /><p>{children}</p></div>
export const Field = ({ label, children }: { label: string; children: ReactNode }) => <div className="field" role="group" aria-label={label}><span>{label}</span>{children}</div>

/** A number with buttons for less and more. */
export function Num({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (n: number) => void; label: string }) {
  const [s, set] = useState(String(value))
  useEffect(() => { set(String(value)) }, [value])
  const put = (n: number) => onChange(Math.min(max, Math.max(min, n)))
  return (
    <div className="numf"><button type="button" aria-label="−" disabled={value <= min} onClick={() => put(value - 1)}><Icon name="minus" /></button>
      <input inputMode="numeric" aria-label={label} value={s} onFocus={(e) => e.target.select()} onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 5); set(v); if (+v >= min && +v <= max) onChange(+v) }} onBlur={() => { put(+s || min); set(String(Math.min(max, Math.max(min, +s || min)))) }} />
      <button type="button" aria-label="+" disabled={value >= max} onClick={() => put(value + 1)}><Icon name="plus" /></button></div>
  )
}

/** A field that grows with its text. Enter saves, if asked to. */
export function Area({ onEnter, onEscape, focus, value, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { onEnter?: () => void; onEscape?: () => void; focus?: boolean; value: string }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => { const e = ref.current!; e.style.height = '0'; e.style.height = `${e.scrollHeight}px` }, [value])
  useEffect(() => { if (focus) { const e = ref.current!; e.focus({ preventScroll: false }); e.setSelectionRange(e.value.length, e.value.length) } }, [focus])
  return <textarea ref={ref} rows={1} value={value} {...rest} onKeyDown={(e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && onEnter) { e.preventDefault(); onEnter() }
    if (e.key === 'Escape' && onEscape) { e.preventDefault(); e.stopPropagation(); onEscape() }
  }} />
}

/** A month of cells: pick a day. */
export function MonthGrid({ month, value, today, min, max, dot, onPick }: { month: string; value: Day; today: Day; min?: Day | undefined; max?: Day | undefined; dot?: (d: Day) => boolean; onPick: (d: Day) => void }) {
  const first = `${month}-01`, n = daysIn(+month.slice(0, 4), +month.slice(5, 7))
  return (
    <div className="mini">{WD().map((w) => <span key={w} className="wd">{w}</span>)}
      {Array.from({ length: n }, (_, i) => { const d = add(first, i); return <button key={d} type="button" style={i ? undefined : { gridColumnStart: dow(d) + 1 }} disabled={(min !== undefined && d < min) || (max !== undefined && d > max)} aria-label={fullDate(d)} aria-pressed={d === value} className={['md', d === value && 'on', d === today && 'now', d > today && 'later'].filter(Boolean).join(' ')} onClick={() => onPick(d)}>{i + 1}{dot?.(d) && <i />}</button> })}
    </div>
  )
}
export function DateField({ value, today, min, max, onChange, label }: { value: Day; today: Day; min?: Day; max?: Day; onChange: (d: Day) => void; label: string }) {
  const [open, set] = useState(false), [m, setM] = useState(value.slice(0, 7))
  return (
    <div className="datef"><button type="button" className="inp" aria-label={label} aria-expanded={open} onClick={() => { setM(value.slice(0, 7)); set(!open) }}><Icon name="day" />{value === today ? `${t('today')}, ${date(value, today)}` : fullDate(value)}</button>
      {open && <div className="datep"><Step title={monthName(m)} onMove={(n) => setM(shift('month', m, n))} /><MonthGrid month={m} value={value} today={today} min={min} max={max} onPick={(d) => { onChange(d); set(false) }} /></div>}</div>
  )
}

/** A dialog over the page: in the middle on the Mac, at the bottom on the iPhone, where it can be pulled down. */
export function Dialog({ onClose, label, wide, children }: { onClose: () => void; label: string; wide?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), from = useRef<number | null>(null), down = useRef(false)
  useEffect(() => { const d = ref.current!; d.setAttribute('autofocus', ''); d.showModal(); d.querySelector<HTMLElement>('[data-focus]')?.focus(); return () => d.close() }, [])
  const drop = (e: PointerEvent) => {
    if (from.current === null) return
    const far = e.type === 'pointerup' && e.clientY - from.current > 80
    from.current = null
    ref.current!.style.transform = ''
    if (far) onClose()
  }
  return (
    <dialog ref={ref} tabIndex={-1} className={wide ? 'wide' : ''} aria-label={label} onCancel={(e) => { e.preventDefault(); onClose() }} onPointerDown={(e) => { down.current = e.target === ref.current }} onClick={(e) => { if (e.target === ref.current && down.current) onClose() }}>
      <div className="grip" onPointerDown={(e) => { from.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId) }} onPointerMove={(e) => { if (from.current !== null) ref.current!.style.transform = `translateY(${Math.max(e.clientY - from.current, 0)}px)` }} onPointerUp={drop} onPointerCancel={drop}><span /></div>
      <div className="dlg">{children}</div>
    </dialog>
  )
}
export const Form = ({ title, onSubmit, children, foot }: { title: string; onSubmit: () => void; children: ReactNode; foot: ReactNode }) => (
  <form className="form" onSubmit={(e) => { e.preventDefault(); onSubmit() }}><h2>{title}</h2>{children}<div className="foot">{foot}</div></form>
)

/* ---- A question with an answer ---- */
interface Ask { title: string; text?: string; yes: string; red?: boolean; more?: { label: string; run: () => void }; run: () => void }
let ask: Ask | null = null
/* ---- A short message ---- */
interface Msg { text: string; act?: { label: string; run: () => void } }
let msg: Msg | null = null
let timer: ReturnType<typeof setTimeout> | undefined
const subs = new Set<() => void>()
const tell = () => subs.forEach((f) => f())
const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
export function confirm(a: Ask) { ask = a; tell() }
export function toast(text: string, act?: Msg['act'], seconds = act ? 6 : 3) {
  clearTimeout(timer)
  timer = setTimeout(() => { msg = null; tell() }, seconds * 1000)
  msg = act ? { text, act } : { text }
  tell()
}
export function Overlays() {
  const a = useSyncExternalStore(sub, () => ask), m = useSyncExternalStore(sub, () => msg)
  const shut = () => { ask = null; tell() }
  return (
    <>
      {a && <Dialog label={a.title} onClose={shut}><div className="form"><h2>{a.title}</h2>{a.text && <p className="muted">{a.text}</p>}<div className="foot"><Btn onClick={shut}>{t('cancel')}</Btn><span className="grow" />{a.more && <Btn onClick={() => { shut(); a.more!.run() }}>{a.more.label}</Btn>}<Btn kind={a.red ? 'red' : 'pri'} onClick={() => { shut(); a.run() }}>{a.yes}</Btn></div></div></Dialog>}
      <div role="status" aria-live="polite">{m && <div className="toast" key={m.text}><span>{m.text}</span>{m.act && <button type="button" onClick={() => { const { run } = m.act!; msg = null; tell(); run() }}>{m.act.label}</button>}</div>}</div>
    </>
  )
}
