import { useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { ACCENTS, hslRgb, rgbHex, type AccentName } from '../app/color'
import { useData, useSync } from '../app/ctx'
import { isIOS, isInstalled } from '../app/platform'
import { setPrefs, usePrefs } from '../app/prefs'
import { play } from '../app/sound'
import { loadCopy, makeCopy, saveFile } from '../data/transfer'
import { getLang, hm, date, t, type Key } from '../i18n'
import type { SyncError } from '../sync/engine'
import { Icon } from '../ui/icons'
import { Btn, Dialog, Field, Form, Head, Main, Seg, Switch, confirm, toast } from '../ui/kit'

const Row = ({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) => <div className="set"><div className="set-l"><span>{label}</span>{hint && <small>{hint}</small>}</div><div className="set-r">{children}</div></div>
const Group = ({ title, children }: { title: string; children: ReactNode }) => <section className="cat"><h2>{title}</h2><div className="box sets">{children}</div></section>
/** Offsets from UTC in minutes, with cities to recognize them by. */
const ZONES: [number, string, string][] = [[-720, '', ''], [-660, 'Паго-Паго', 'Pago Pago'], [-600, 'Гонолулу', 'Honolulu'], [-540, 'Анкоридж', 'Anchorage'], [-480, 'Лос-Анджелес', 'Los Angeles'], [-420, 'Денвер', 'Denver'], [-360, 'Чикаго', 'Chicago'], [-300, 'Нью-Йорк', 'New York'], [-240, 'Сантьяго', 'Santiago'], [-210, 'Сент-Джонс', 'St. John’s'], [-180, 'Буэнос-Айрес', 'Buenos Aires'], [-120, '', ''], [-60, 'Азоры', 'Azores'], [0, 'Лондон', 'London'], [60, 'Берлин', 'Berlin'], [120, 'Хельсинки', 'Helsinki'], [180, 'Москва, Стамбул', 'Moscow, Istanbul'], [210, 'Тегеран', 'Tehran'], [240, 'Дубай, Тбилиси', 'Dubai, Tbilisi'], [270, 'Кабул', 'Kabul'], [300, 'Казахстан, Ташкент', 'Kazakhstan, Tashkent'], [330, 'Дели', 'Delhi'], [345, 'Катманду', 'Kathmandu'], [360, 'Бишкек', 'Bishkek'], [390, 'Янгон', 'Yangon'], [420, 'Бангкок', 'Bangkok'], [480, 'Пекин, Бали', 'Beijing, Bali'], [540, 'Токио, Сеул', 'Tokyo, Seoul'], [570, 'Аделаида', 'Adelaide'], [600, 'Сидней', 'Sydney'], [660, 'Магадан', 'Magadan'], [720, 'Окленд', 'Auckland'], [780, 'Апиа', 'Apia'], [840, 'Киритимати', 'Kiritimati']]
const zoneName = ([m, ru, en]: (typeof ZONES)[number]) => { const a = Math.abs(m), c = getLang() === 'ru' ? ru : en; return `UTC${m < 0 ? '−' : '+'}${Math.floor(a / 60)}${a % 60 ? `:${a % 60}` : ''}${c ? ` · ${c}` : ''}` }

export function Settings({ update }: { update: (() => void) | null }) {
  const d = useData(), p = usePrefs(), file = useRef<HTMLInputElement>(null), [wipe, setWipe] = useState(false), [busy, setBusy] = useState(false)
  const own = rgbHex(hslRgb(...p.own))
  const slider = (i: 0 | 1 | 2, label: Key, max: number) => { const at = (v: number) => rgbHex(hslRgb(...(p.own.map((x, k) => (k === i ? v : x)) as [number, number, number]))); return <label className="slide"><span>{t(label)}</span><input type="range" min={0} max={max} value={p.own[i]} style={{ background: `linear-gradient(90deg, ${Array.from({ length: 13 }, (_, k) => at((k / 12) * max)).join(',')})` }} className="hue" onChange={(e) => { const n = [...p.own] as [number, number, number]; n[i] = +e.target.value; setPrefs({ own: n, accent: 'own' }) }} /></label> }
  const give = async (text: string) => { if (await saveFile(`Tally ${d.today()}.json`, text)) { void play('add'); toast(t('saved')) } }
  const copy = async () => {
    setBusy(true)
    try {
      const text = await makeCopy(d)
      // With many photos the copy takes a while to prepare, and the iPhone asks for one more tap.
      await give(text).catch((e: Error) => { if (e.name !== 'NotAllowedError') throw e; confirm({ title: t('copyReady'), yes: t('save'), run: () => void give(text).catch(() => void play('deny')) }) })
    } catch { void play('deny') } finally { setBusy(false) }
  }
  const load = async (f: File) => { setBusy(true); try { const r = await loadCopy(d, await f.text()); void play(r.ok ? 'add' : 'deny'); toast(r.ok ? (r.count ? t('loaded', { n: r.count }) : t('loadedNone')) : t(r.why)) } finally { setBusy(false) } }
  return (
    <Main keep="settings" more><Head title={t('settings')} />
      {update && <div className="box note-in"><p>{t('update')}</p><Btn kind="pri" onClick={update}>{t('updateGo')}</Btn></div>}
      {isIOS() && !isInstalled() && <div className="box note-in"><p>{t('installT')}</p></div>}
      <Group title={t('sLook')}>
        <Row label={t('lang')}><Seg label={t('lang')} value={p.lang} options={[['ru', 'Русский'], ['en', 'English']]} onChange={(lang) => setPrefs({ lang })} /></Row>
        <Row label={t('theme')}><Seg label={t('theme')} value={p.theme} options={[['dark', t('dark')], ['light', t('light')], ['system', t('system')]]} onChange={(theme) => setPrefs({ theme })} /></Row>
        <Row label={t('accent')} hint={p.accent === 'own' ? t('own') : t(`a_${p.accent}`)}><div className="accs">{(Object.keys(ACCENTS) as AccentName[]).map((a) => <button key={a} type="button" aria-label={t(`a_${a}`)} title={t(`a_${a}`)} aria-pressed={p.accent === a} className={p.accent === a ? 'on' : ''} style={{ background: ACCENTS[a] }} onClick={() => setPrefs({ accent: a })} />)}<button type="button" aria-label={t('own')} title={t('own')} aria-pressed={p.accent === 'own'} className={p.accent === 'own' ? 'on' : ''} style={{ background: own }} onClick={() => setPrefs({ accent: 'own' })}><Icon name="settings" /></button></div></Row>
        {p.accent === 'own' && <div className="slides">{slider(0, 'hue', 360)}{slider(1, 'sat', 100)}{slider(2, 'lum', 100)}</div>}
        <Row label={t('motion')}><Switch label={t('motion')} value={p.motion} onChange={(motion) => setPrefs({ motion })} /></Row>
      </Group>
      <Group title={t('sSound')}>
        <Row label={t('sSet')}><Seg label={t('sSound')} value={p.sound} options={[['familiar', t('sFamiliar')], ['brief', t('sBrief')], ['off', t('sOff')]]} onChange={(sound) => { setPrefs({ sound }); void play('done') }} /></Row>
        {p.sound !== 'off' && <Row label={t('volume')}><input type="range" aria-label={t('volume')} min={0} max={100} step={5} value={p.volume} className="vol" style={{ '--at': `${p.volume}%` } as object} onChange={(e) => setPrefs({ volume: +e.target.value })} onPointerUp={() => void play('done')} onKeyUp={() => void play('done')} /></Row>}
      </Group>
      <Group title={t('sTime')}><Row label={t('zone')} hint={t('zoneT')}><select className="inp" aria-label={t('zone')} value={d.zone()} onChange={(e) => d.setZone(+e.target.value)}>{ZONES.map((z) => <option key={z[0]} value={z[0]}>{zoneName(z)}</option>)}</select></Row></Group>
      <Group title={t('sSections')}><Row label={t('moneyOn')}><Switch label={t('moneyOn')} value={d.moneyOn} onChange={(v) => d.setMoneyOn(v)} /></Row></Group>
      <SyncBox />
      <Group title={t('sCopy')}><Row label={t('copyT')}><div className="acts wrap"><Btn disabled={busy} onClick={() => void copy()}>{t('copySave')}</Btn><Btn disabled={busy} onClick={() => file.current?.click()}>{t('copyLoad')}</Btn></div><input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void load(f) }} /></Row></Group>
      <div className="last"><Btn kind="plain" className="danger" onClick={() => setWipe(true)}>{t('wipe')}</Btn><small>{t('about')}</small></div>
      {wipe && <WipeForm copy={copy} onClose={() => setWipe(false)} />}
    </Main>
  )
}

function WipeForm({ copy, onClose }: { copy: () => Promise<void>; onClose: () => void }) {
  const d = useData(), sync = useSync(), [word, setWord] = useState(''), [busy, setBusy] = useState(false), ok = ['удалить', 'delete'].includes(word.trim().toLowerCase())
  const run = async () => {
    if (!ok || busy) { void play('deny'); return }
    setBusy(true)
    const done = await d.store.wipeAll()
    void play('undo')
    onClose()
    toast(t(done ? 'wiped' : 'wipeFail'))
    void sync?.now()
  }
  return <Dialog label={t('wipe')} onClose={onClose}><Form title={t('wipe')} onSubmit={() => void run()} foot={<><span className="grow" /><Btn onClick={onClose}>{t('cancel')}</Btn><Btn kind="red" type="submit" disabled={!ok || busy}>{t('del')}</Btn></>}><p className="muted">{t('wipeT')}</p><Btn onClick={() => void copy()}>{t('wipeCopy')}</Btn><Field label={t('wipeType', { w: t('wipeWord') })}><input className="inp" value={word} autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={(e) => setWord(e.target.value)} /></Field></Form></Dialog>
}

/** A new key is needed: its field is open at once, there is no need to turn sync off. */
const KEYED: readonly SyncError[] = ['auth', 'missing', 'public', 'rights']
const MAKE = 'https://github.com/settings/personal-access-tokens/new?name=Tally&description=Tally&expires_in=365&contents=write'
export const errText = (e: SyncError) => t(`e_${e}`)
function SyncBox() {
  const d = useData(), sync = useSync(), v = useSyncExternalStore((f) => sync?.subscribe(f) ?? (() => {}), () => sync?.view() ?? null), [key, setKey] = useState(''), [err, setErr] = useState<SyncError | null>(null), [busy, setBusy] = useState(false)
  if (!sync || !v) return null
  const on = async () => { setBusy(true); const e = await sync.connect(key); setBusy(false); setErr(e); void play(e ? 'deny' : 'add'); if (!e) setKey('') }
  const when = (ms: number) => { const day = d.dayOf(ms), off = d.zone(); return `${day === d.today() ? t('today').toLowerCase() : date(day, d.today())}, ${hm((((Math.floor(ms / 60_000) + off) % 1440) + 1440) % 1440)}` }
  const form = <form className="form in" onSubmit={(e) => { e.preventDefault(); void on() }}>{!v.on && <p className="muted">{t('syncT')} {t('syncHow')}</p>}
    <Field label={t('syncKey')}><input className="inp" type="password" autoComplete="off" value={key} placeholder="github_pat_…" onChange={(e) => setKey(e.target.value)} /></Field>
    {err && <p className="red">{errText(err)}</p>}
    <div className="foot"><a className="btn" href={MAKE} target="_blank" rel="noopener noreferrer">{t('syncMake')}</a><span className="grow" /><Btn kind="pri" type="submit" disabled={busy || !key.trim()}>{t('syncOn')}</Btn></div></form>
  if (v.on) return (
    <Group title={t('sSync')}><Row label={v.busy ? t('syncing') : v.error ? errText(v.error) : v.waiting ? t('syncWait') : t('syncOk')} hint={v.last ? t('syncAt', { t: when(v.last) }) : t('syncNever')}><Btn disabled={v.busy} onClick={() => void sync.now()}>{t('syncNow')}</Btn></Row>
      <Row label={t('syncRepo')} hint={v.repo}><Btn kind="plain" onClick={() => confirm({ title: `${t('syncOff')}?`, text: t('syncOffT'), yes: t('syncOff'), run: () => void sync.disconnect() })}>{t('syncOff')}</Btn></Row>{v.error && KEYED.includes(v.error) && form}</Group>
  )
  return <Group title={t('sSync')}>{form}</Group>
}
