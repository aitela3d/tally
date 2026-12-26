/** Bedtime and wake-up time in minutes from midnight. */
export interface Night { bed?: number | undefined; up?: number | undefined }
const DAY = 1440, EVENING = 1080
export const sleptFor = (n: Night): number | null => (n.bed === undefined || n.up === undefined ? null : (((n.up - n.bed) % DAY) + DAY) % DAY)
/** Minutes from 18:00: this way a night does not break at midnight. */
export const fromEvening = (m: number): number => (((m - EVENING) % DAY) + DAY) % DAY
export const toClock = (m: number): number => (((Math.round(m) + EVENING) % DAY) + DAY) % DAY
export function average(nights: readonly Night[]): { bed: number | null; up: number | null; slept: number | null } {
  const mean = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null)
  const bed = mean(nights.flatMap((n) => (n.bed === undefined ? [] : [fromEvening(n.bed)])))
  const up = mean(nights.flatMap((n) => (n.up === undefined ? [] : [fromEvening(n.up)])))
  const slept = mean(nights.flatMap((n) => { const s = sleptFor(n); return s === null ? [] : [s] }))
  return { bed: bed === null ? null : toClock(bed), up: up === null ? null : toClock(up), slept: slept === null ? null : Math.round(slept) }
}
