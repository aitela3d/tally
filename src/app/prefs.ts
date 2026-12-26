import { useSyncExternalStore } from 'react'
import { setLang, type Lang } from '../i18n'
import type { Store } from '../store/store'
import { ACCENTS, accentVars, hslRgb, rgbHex, type AccentName } from './color'

export type Theme = 'dark' | 'light' | 'system'
export type SoundSet = 'familiar' | 'brief' | 'off'
/** Look and sounds belong to each device. "Delete everything" leaves them alone. */
export interface Prefs { lang: Lang; theme: Theme; accent: AccentName | 'own'; own: [number, number, number]; motion: boolean; sound: SoundSet; volume: number; emoji: string[] }
/** The language of the device until one is chosen in the settings. */
const deviceLang = (): Lang => (typeof navigator !== 'undefined' && !/^ru\b/i.test(navigator.language ?? 'ru') ? 'en' : 'ru')
export const DEFAULTS: Prefs = { lang: deviceLang(), theme: 'dark', accent: 'emerald', own: [200, 60, 40], motion: true, sound: 'familiar', volume: 70, emoji: [] }
const KEY = 'tally.look'
const within = (x: unknown, a: number, b: number, d: number) => (typeof x === 'number' && x >= a && x <= b ? x : d)

export function cleanPrefs(x: unknown): Prefs {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>, p: Prefs = { ...DEFAULTS }
  if (o.lang === 'en' || o.lang === 'ru') p.lang = o.lang
  if (o.theme === 'light' || o.theme === 'system') p.theme = o.theme
  if (o.accent === 'own' || (typeof o.accent === 'string' && o.accent in ACCENTS)) p.accent = o.accent as Prefs['accent']
  if (Array.isArray(o.own)) p.own = [within(o.own[0], 0, 360, 200), within(o.own[1], 0, 100, 60), within(o.own[2], 0, 100, 40)]
  if (o.motion === false) p.motion = false
  if (o.sound === 'brief' || o.sound === 'off') p.sound = o.sound
  p.volume = within(o.volume, 0, 100, 70)
  if (Array.isArray(o.emoji)) p.emoji = o.emoji.filter((e): e is string => typeof e === 'string').slice(0, 24)
  return p
}

let prefs = DEFAULTS
let store: Store | null = null
const subs = new Set<() => void>()
export const getPrefs = () => prefs
export const usePrefs = () => useSyncExternalStore((f) => (subs.add(f), () => { subs.delete(f) }), getPrefs)
export function loadPrefs(s: Store) { store = s; prefs = cleanPrefs(s.getKv('prefs')); apply(); subs.forEach((f) => f()) }
export function setPrefs(p: Partial<Prefs>) { prefs = cleanPrefs({ ...prefs, ...p }); store?.setPref({ prefs }); apply(); subs.forEach((f) => f()) }
export const noteEmoji = (e: string) => setPrefs({ emoji: [e, ...prefs.emoji.filter((x) => x !== e)] })

const media = (q: string) => (typeof matchMedia === 'function' ? matchMedia(q) : null)
export const isDark = () => prefs.theme === 'dark' || (prefs.theme === 'system' && !!media('(prefers-color-scheme: dark)')?.matches)
export const accentHex = (p = prefs) => (p.accent === 'own' ? rgbHex(hslRgb(...p.own)) : ACCENTS[p.accent])
export const motionOn = () => prefs.motion && !media('(prefers-reduced-motion: reduce)')?.matches
/** The Mac app paints the window frame in the same color. */
export let onLook: ((dark: boolean, lang: Lang) => void) | null = null
export const setOnLook = (f: typeof onLook) => { onLook = f; apply() }
export function apply() {
  setLang(prefs.lang)
  if (typeof document === 'undefined') return
  const d = document.documentElement, dark = isDark(), v = accentVars(accentHex(), dark)
  d.dataset.theme = dark ? 'dark' : 'light'
  d.dataset.motion = motionOn() ? 'on' : 'off'
  d.lang = prefs.lang
  for (const [k, x] of Object.entries(v)) d.style.setProperty(`--${k}`, x)
  const bg = dark ? '#0F1312' : '#F3F5F3'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg)
  try { localStorage.setItem(KEY, JSON.stringify({ dark, theme: prefs.theme, lang: prefs.lang })) } catch { /* private browsing */ }
  onLook?.(dark, prefs.lang)
}
if (typeof matchMedia === 'function') { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', apply); matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', apply) }
