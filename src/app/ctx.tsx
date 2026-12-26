import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { Data } from '../data/data'
import type { Sync } from '../sync/engine'
import { usePrefs } from './prefs'

export interface World { data: Data; sync: Sync | null }
export const Ctx = createContext<World | null>(null)
/** Entries and actions. A screen is drawn again after every change and at midnight. */
export function useData(): Data {
  const w = useContext(Ctx)!
  useSyncExternalStore(w.data.store.subscribe, () => w.data.store.rev)
  usePrefs()
  return w.data
}
export const useSync = () => useContext(Ctx)!.sync

const WIDE = '(min-width: 820px)'
/** Two panes on the Mac, one screen at a time on the iPhone. */
export function useWide(): boolean {
  const [w, set] = useState(() => matchMedia(WIDE).matches)
  useEffect(() => { const m = matchMedia(WIDE), f = () => set(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, [])
  return w
}

/* ---- Where we are ---- */
export const SECTIONS = ['habits', 'day', 'goals', 'notes', 'sleep', 'jar', 'money', 'bin', 'settings', 'more'] as const
export type SectionId = (typeof SECTIONS)[number]
export interface Route { s: SectionId; id?: string }
const parse = (): Route => { const [, s, id] = location.hash.split('/'); return SECTIONS.includes(s as SectionId) ? { s: s as SectionId, ...(id ? { id: decodeURIComponent(id) } : {}) } : { s: 'habits' } }
let route: Route = typeof location === 'undefined' ? { s: 'habits' } : parse()
let depth = 0
const subs = new Set<() => void>()
const tell = () => subs.forEach((f) => f())
if (typeof window !== 'undefined') addEventListener('popstate', () => { depth = (history.state as { depth?: number } | null)?.depth ?? 0; route = parse(); tell() })
export const useRoute = () => useSyncExternalStore((f) => (subs.add(f), () => { subs.delete(f) }), () => route)
export const getRoute = () => route
/** Sections change in place; an entry can be opened and left with the back gesture. */
export function go(s: SectionId, id?: string, replace = !id) {
  const url = `#/${s}${id ? `/${encodeURIComponent(id)}` : ''}`
  if (location.hash === url) return
  if (replace) history.replaceState({ depth }, '', url); else history.pushState({ depth: ++depth }, '', url)
  route = parse()
  tell()
}
export function back(to: SectionId) { if (depth > 0) history.back(); else go(to) }

/** Commands from the Mac menu: "New Entry" and others. */
const cmds = new Map<string, () => void>()
export function useCommand(name: string, f: () => void) { useEffect(() => { cmds.set(name, f); return () => { if (cmds.get(name) === f) cmds.delete(name) } }) }
export const run = (name: string) => cmds.get(name)?.()
/** Unfinished text: survives a move to another section, midnight and quitting. */
export function useDraft<T>(key: string, first: T): [T, (v: T | undefined) => void] {
  const { store } = useContext(Ctx)!.data, k = `draft:${key}`, [v, set] = useState<T>(() => store.getKv<T>(k) ?? first)
  return [v, (x) => { set(x ?? first); store.setKv({ [k]: x }) }]
}
/** An edit saves itself if the screen was closed or the app was hidden without pressing "Save". */
export function useLeave(save: () => void) {
  const f = useRef(save)
  f.current = save
  useEffect(() => { const go = () => f.current(); addEventListener(LEAVE, go); return () => { removeEventListener(LEAVE, go); go() } }, [])
}
const LEAVE = 'tally:leave'
export const leaving = () => { dispatchEvent(new Event(LEAVE)) }
/** A value that lives while the app is open: the chosen month, a tab. */
const kept = new Map<string, unknown>()
export function useKept<T>(key: string, first: T): [T, (v: T) => void] {
  const [v, set] = useState<T>(() => (kept.has(key) ? (kept.get(key) as T) : first))
  return [v, (x) => { kept.set(key, x); set(x) }]
}
