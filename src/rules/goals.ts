import { endOf, keyOf, shift, type Day, type Scope } from './day'

/** Where the goal stands. It is one and the same goal even in a year, a month and a week at once. */
export interface Places { year?: string; month?: string; week?: string }
export interface GoalRule extends Places { done?: Day }
export const SCOPES: readonly Scope[] = ['year', 'month', 'week']

export const deadline = (g: Places): Day => SCOPES.reduce((m, s) => { const k = g[s]; const e = k ? endOf(s, k) : ''; return e > m ? e : m }, '')
/** It can be marked and unmarked until its latest deadline has passed. */
export const canToggle = (g: GoalRule, today: Day): boolean => deadline(g) >= today
export type GoalState = 'done' | 'open' | 'missed'
export const goalState = (g: GoalRule, s: Scope, today: Day): GoalState => (g.done ? 'done' : endOf(s, g[s]!) < today ? 'missed' : 'open')

/** Where "Move" takes the goal: the next period, but never a past one. */
export const nextKey = (s: Scope, key: string, today: Day): string => { const n = shift(s, key, 1), cur = keyOf(s, today); return n > cur ? n : cur }
export function moveOn(g: Places, s: Scope, today: Day): Places {
  const out: Places = { ...g, [s]: nextKey(s, g[s]!, today) }
  // Shorter periods that are already over belong to the old one: they are gone here.
  for (const x of SCOPES.slice(SCOPES.indexOf(s) + 1)) if (out[x] && endOf(x, out[x]!) < today) delete out[x]
  return out
}
/** The period for "Add to month" and "Add to week": the current one, or the first one of a future year or month. */
export function lowerKey(g: Places, to: 'month' | 'week', today: Day): string {
  const from = to === 'month' ? (g.year ? `${g.year}-01-01` : today) : g.month ? `${g.month}-01` : g.year ? `${g.year}-01-01` : today
  return keyOf(to, from > today ? from : today)
}
