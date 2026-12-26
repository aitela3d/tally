import { useEffect, useRef, useState } from 'react'
import { useData, useKept, useWide } from '../app/ctx'
import { play } from '../app/sound'
import { date, dayName, hm, mon3, monthName, t, wd, weekday } from '../i18n'
import { add, keyOf, shift } from '../rules/day'
import { average, fromEvening, sleptFor, toClock, type Night } from '../rules/sleep'
import { Btn, Empty, Head, Main, Seg } from '../ui/kit'

type Range = 'week' | 'month' | 'year'
const dur = (m: number) => `${Math.floor(m / 60)} ${t('h')}${m % 60 ? ` ${m % 60} ${t('m')}` : ''}`
interface Bar { key: string; label: string; tip: string; from: number | null; to: number | null; slept: number | null }

export function Sleep() {
  const d = useData(), wide = useWide(), today = d.today(), [range, setRange] = useKept<Range>('s:range', 'week'), [rows, setRows] = useState(7)
  const span = range === 'week' ? 7 : range === 'month' ? 30 : 0
  const days = span ? Array.from({ length: span }, (_, i) => add(today, i - span + 1)) : []
  const months = Array.from({ length: 12 }, (_, i) => shift('month', keyOf('month', today), i - 11))
  const inMonth = (m: string) => Array.from({ length: 31 }, (_, i) => `${m}-${String(i + 1).padStart(2, '0')}`).map((x) => d.night(x))
  const nights: Night[] = span ? days.map((x) => d.night(x)) : months.flatMap(inMonth)
  const bar = (key: string, label: string, name: string, n: Night, slept: number | null): Bar => {
    const from = n.bed === undefined ? null : fromEvening(n.bed), up = n.up === undefined ? null : fromEvening(n.up), whole = from !== null && up !== null
    return { key, label, tip: `${name}: ${n.bed === undefined ? '—' : hm(n.bed)} – ${n.up === undefined ? '—' : hm(n.up)}${slept === null ? '' : `, ${dur(slept)}`}`, from: whole ? from : null, to: whole ? from + sleptFor(n)! : null, slept }
  }
  const bars = span
    ? days.map((x, i) => { const n = d.night(x); return bar(x, range === 'week' ? wd(x) : i % 5 === 4 ? String(+x.slice(8)) : '', date(x), n, sleptFor(n)) })
    : months.map((m, i) => { const a = average(inMonth(m)); return bar(m, wide || i % 2 ? mon3(+m.slice(5) - 1) : '', monthName(m), { bed: a.bed ?? undefined, up: a.up ?? undefined }, a.slept) })
  const a = average(nights)
  return (
    <Main more><Head title={t('sleep')} sub={t(range === 'week' ? 'avgWeek' : range === 'month' ? 'avgMonth' : 'avgYear')}><Seg label={t('sleep')} value={range} options={[['week', t('week')], ['month', t('month')], ['year', t('year')]]} onChange={setRange} /></Head>
      <section className="box nums three"><div className="num"><span>{t('bed')}</span><p><b>{a.bed === null ? '—' : hm(a.bed)}</b></p></div><div className="num"><span>{t('up')}</span><p><b>{a.up === null ? '—' : hm(a.up)}</b></p></div><div className="num"><span>{t('slept')}</span><p>{a.slept === null ? <b>—</b> : <b>{Math.floor(a.slept / 60)}<i>{t('h')}</i>{a.slept % 60}<i>{t('m')}</i></b>}</p></div></section>
      <section className="box chart">{bars.some((b) => b.from !== null) ? <Chart bars={bars} wide={wide} thin={range === 'month'} /> : <Empty icon="sleep">{t('noSleep')}</Empty>}</section>
      <section className="box sleep"><div className="sl h"><span>{t('night')}</span><b>{t('bed')}</b><b>{t('up')}</b><i>{t('slept')}</i></div>
        {Array.from({ length: rows }, (_, i) => add(today, -i)).map((x) => { const n = d.night(x), s = sleptFor(n); return <div key={x} className="sl"><span>{dayName(x, today) === weekday(x) ? `${wd(x)}, ${date(x, today)}` : dayName(x, today)}</span><TimeField label={`${date(x)}: ${t('bed')}`} value={n.bed} onChange={(v) => { d.setNight(x, { bed: v, up: n.up }); void play('add') }} /><TimeField label={`${date(x)}: ${t('up')}`} value={n.up} onChange={(v) => { d.setNight(x, { bed: n.bed, up: v }); void play('add') }} /><i>{s === null ? '' : dur(s)}</i></div> })}
        <Btn kind="plain" onClick={() => setRows(rows + 14)}>{t('earlier')}</Btn></section></Main>
  )
}

/** "2340" and "23:40" mean the same. An empty field erases the time. */
export function parseTime(s: string): number | null {
  const m = /^(\d{1,2})[:.\s-]?(\d{2})$/.exec(s.trim()) ?? /^(\d{1,2})()$/.exec(s.trim())
  if (!m) return null
  const h = +m[1]!, k = +(m[2] || 0)
  return h < 24 && k < 60 ? h * 60 + k : null
}
function TimeField({ value, onChange, label }: { value: number | undefined; onChange: (v: number | undefined) => void; label: string }) {
  const shown = value === undefined ? '' : hm(value), [s, set] = useState(shown), [bad, setBad] = useState(false)
  useEffect(() => { set(shown); setBad(false) }, [shown])
  const save = () => {
    if (s.trim() === shown) { setBad(false); return }
    const v = s.trim() ? parseTime(s) : undefined
    if (v === null) { setBad(true); void play('deny'); return }
    setBad(false)
    if (v === value) set(shown); else onChange(v)
  }
  return <input className={`time ${bad ? 'bad' : ''}`} inputMode="numeric" enterKeyHint="next" placeholder="—" aria-label={label} aria-invalid={bad} title={bad ? t('badTime') : undefined} value={s} maxLength={5} onFocus={(e) => e.target.select()} onBlur={save}
    onChange={(e) => { const v = e.target.value, digits = v.replace(/\D/g, ''); setBad(false); set(v.length > s.length && /^\d{3,4}$/.test(v) ? (digits.length === 4 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : +digits.slice(0, 2) > 23 ? `${digits[0]}:${digits.slice(1)}` : v) : v) }}
    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); const all = [...document.querySelectorAll<HTMLInputElement>('input.time')], n = all[all.indexOf(e.currentTarget) + 1]; if (n) n.focus(); else e.currentTarget.blur() } if (e.key === 'Escape') set(shown) }} />
}

function Chart({ bars, wide, thin }: { bars: Bar[]; wide: boolean; thin: boolean }) {
  const box = useRef<HTMLDivElement>(null), [W, setW] = useState(wide ? 860 : 326), [over, setOver] = useState<string | null>(null)
  useEffect(() => { const o = new ResizeObserver(([e]) => { if (e!.contentRect.width > 0) setW(Math.round(e!.contentRect.width)) }); o.observe(box.current!); return () => o.disconnect() }, [])
  const H = wide ? 280 : 230, L = 44, T = 10, B = 26, ok = bars.filter((b) => b.from !== null)
  const step = 120, lo = Math.floor(Math.min(...ok.map((b) => b.from!)) / step) * step, hi = Math.max(lo + 2 * step, Math.ceil(Math.max(...ok.map((b) => b.to!)) / step) * step), gap = hi - lo > 6 * step ? step * 2 : step
  const y = (m: number) => T + ((m - lo) / (hi - lo)) * (H - T - B), w = (W - L) / bars.length, bw = Math.min(thin ? 12 : 22, w * 0.56), lines: number[] = []
  for (let m = lo; m <= hi; m += gap) lines.push(m)
  const tip = bars.find((b) => b.key === over) ?? [...ok].at(-1)!
  return (
    <div ref={box} onPointerLeave={() => setOver(null)}><p className="tip">{tip.tip}</p>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={t('sleep')}>
        {lines.map((m) => <g key={m}><line className="gr" x1={L} x2={W} y1={y(m)} y2={y(m)} /><text className="ax" x="0" y={y(m) + 4}>{hm(toClock(m))}</text></g>)}
        {bars.map((b, i) => { const cx = L + w * (i + 0.5); return <g key={b.key} className={`sb ${over === b.key ? 'over' : ''}`} onPointerEnter={() => setOver(b.key)} onPointerDown={() => setOver(b.key)}><rect className="hit" x={cx - w / 2} y={T} width={w} height={H - T - B} />{b.from !== null && <rect className="bar" x={cx - bw / 2} y={y(b.from)} width={bw} height={Math.max(2, y(b.to!) - y(b.from))} rx={Math.min(4, bw / 2)} />}{b.label && <text className="ax c" x={cx} y={H - 4}>{b.label}</text>}</g> })}
      </svg></div>
  )
}
