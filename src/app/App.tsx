import { useEffect, useState, useSyncExternalStore } from 'react'
import { t, type Key } from '../i18n'
import { Icon, type IconName } from '../ui/icons'
import { Head, Main, Overlays } from '../ui/kit'
import { Bin } from '../screens/Bin'
import { Day } from '../screens/Day'
import { Goals } from '../screens/Goals'
import { Habits } from '../screens/Habits'
import { Jar } from '../screens/Jar'
import { Money } from '../screens/Money'
import { Notes } from '../screens/Notes'
import { Settings } from '../screens/Settings'
import { Sleep } from '../screens/Sleep'
import { errText } from '../screens/Settings'
import { bridge, native } from '../store/mac'
import { PASSING } from '../sync/engine'
import { Ctx, SECTIONS, go, run, useData, useRoute, useSync, useWide, type SectionId, type World } from './ctx'

const LABEL = { habits: 'habits', day: 'day', goals: 'goals', notes: 'notes', sleep: 'sleep', jar: 'jarS', money: 'money', bin: 'bin', settings: 'settings', more: 'more' } as const satisfies Record<SectionId, Key>
const item = (s: SectionId, on: boolean) => <button key={s} type="button" className={on ? 'on' : ''} aria-current={on ? 'page' : undefined} onClick={() => go(s)}><Icon name={s as IconName} /><span>{t(LABEL[s])}</span></button>

export function App({ world, update }: { world: World; update: { get: () => (() => void) | null; sub: (f: () => void) => () => void } }) {
  return <Ctx value={world}><Shell update={useSyncExternalStore(update.sub, update.get)} /></Ctx>
}
function Shell({ update }: { update: (() => void) | null }) {
  const d = useData(), wide = useWide(), r = useRoute(), today = d.today()
  useEffect(() => { document.documentElement.dataset.d = wide ? 'mac' : 'phone' }, [wide])
  // At midnight the screen moves to the new day by itself, even if the app was never closed.
  useEffect(() => {
    let was = d.today()
    const look = () => { const now = d.today(); if (now !== was) { was = now; d.store.touch() } void backupToday(d) }
    look()
    const id = setInterval(look, 5000)
    document.addEventListener('visibilitychange', look)
    addEventListener('focus', look)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', look); removeEventListener('focus', look) }
  }, [d])
  useEffect(() => { (window as unknown as { tally: (c: string) => void }).tally = (c) => { if (c === 'money' && !d.moneyOn) return; if (SECTIONS.includes(c as SectionId)) go(c as SectionId); else run(c) } }, [d])
  useEffect(() => { if (bridge()) void native('money', { on: d.moneyOn }).catch(() => {}) }, [d.moneyOn])
  const s: SectionId = r.s === 'more' && wide ? 'settings' : r.s === 'money' && !d.moneyOn ? 'habits' : r.s
  const screen = { habits: <Habits />, day: <Day key={today} />, goals: <Goals />, notes: <Notes />, sleep: <Sleep />, jar: <Jar />, money: <Money />, bin: <Bin />, settings: <Settings update={update} />, more: <More money={d.moneyOn} /> }[s]
  const main = ['habits', 'day', 'goals', 'notes', 'sleep', 'jar', ...(d.moneyOn ? ['money'] : [])] as SectionId[]
  return (
    <div className="app">
      {wide && <aside className="side"><div className="lights" /><nav>{main.map((x) => item(x, x === s))}</nav><nav className="low">{item('bin', s === 'bin')}{item('settings', s === 'settings')}</nav></aside>}
      {!wide && <div className="strip-t" aria-hidden="true" />}
      <div className="body"><Alarm />{screen}</div>
      {!wide && <nav className="tabs">{(['habits', 'day', 'goals', 'jar', 'more'] as SectionId[]).map((x) => item(x, x === s || (x === 'more' && !['habits', 'day', 'goals', 'jar'].includes(s))))}</nav>}
      <Overlays />
    </div>
  )
}
/** Shows only what needs an action: the disk does not write or the key no longer fits. */
function Alarm() {
  const d = useData(), sync = useSync(), v = useSyncExternalStore((f) => sync?.subscribe(f) ?? (() => {}), () => sync?.view() ?? null)
  if (d.store.saveError) return <p className="alarm" role="alert">{t('saveError')}</p>
  if (v?.on && v.error && !PASSING.includes(v.error)) return <p className="alarm" role="alert">{errText(v.error)}</p>
  return null
}
function More({ money }: { money: boolean }) {
  return <Main><Head title={t('more')} /><div className="box morel">{(['notes', 'sleep', ...(money ? ['money'] : []), 'bin', 'settings'] as SectionId[]).map((x) => <button key={x} type="button" onClick={() => go(x, undefined, false)}><Icon name={x as IconName} /><span>{t(LABEL[x])}</span><Icon name="next" /></button>)}</div></Main>
}

let copying = false
async function backupToday(d: World['data']) {
  const day = d.today()
  if (copying || d.store.getKv('at:backup') === day) return
  copying = true
  try { await d.store.flush(); await d.store.backend.backup('day'); d.store.setKv({ 'at:backup': day }) } catch { /* it will be tried again */ } finally { copying = false }
}
export function Trouble({ newer, noStore }: { newer: boolean; noStore?: boolean }) {
  const [busy, set] = useState(false)
  return <div className="trouble"><Icon name="habits" /><h1>{noStore ? 'Tally' : t(newer ? 'newerData' : 'damaged')}</h1><p>{t(noStore ? 'noStore' : newer ? 'newerDataT' : 'damagedT')}</p><button type="button" className="btn pri" disabled={busy} onClick={() => { set(true); location.reload() }}>{t('reload')}</button></div>
}
