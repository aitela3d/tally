import { daysIn, dow, type Day } from './day'

export type Every = 'week' | 'month'
/** A repeating to-do: every week or every month from the day `from` to `until`, both included. */
export interface Repeat { every: Every; from: Day; until?: Day }
export function occurs(r: Repeat, d: Day): boolean {
  if (d < r.from || (r.until && d > r.until)) return false
  if (r.every === 'week') return dow(d) === dow(r.from)
  // The 31st falls on the last day of a shorter month.
  return +d.slice(8) === Math.min(+r.from.slice(8), daysIn(+d.slice(0, 4), +d.slice(5, 7)))
}
export type TaskState = 'on' | 'miss' | 'open'
export const taskState = (done: boolean, day: Day, today: Day): TaskState => (done ? 'on' : day < today ? 'miss' : 'open')
/** It can be marked and unmarked until the end of the day it belongs to. */
export const canTick = (day: Day, today: Day): boolean => day >= today
/** The text of the repeat on this day: the latest one already in effect. */
export const textAt = (texts: readonly { from: Day; text: string }[], d: Day): string => texts.reduce((b, t) => (t.from <= d && t.from >= b.from ? t : b), texts[0]!).text
