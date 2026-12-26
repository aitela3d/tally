/** The accent: one color gives the fill, the text on it, the color of labels and the tint. Contrast is computed, not judged by eye. */
export type Rgb = [number, number, number]
export const hexRgb = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb
export const rgbHex = (c: Rgb) => '#' + c.map((x) => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, '0')).join('').toUpperCase()
export function hslRgb(h: number, s: number, l: number): Rgb {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100)
  return [0, 8, 4].map((n) => { const k = (n + h / 30) % 12; return 255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) }) as Rgb
}
export function rgbHsl([r, g, b]: Rgb): [number, number, number] {
  const a = [r / 255, g / 255, b / 255], mx = Math.max(...a), mn = Math.min(...a), l = (mx + mn) / 2, d = mx - mn
  if (!d) return [0, 0, l * 100]
  const h = mx === a[0] ? ((a[1]! - a[2]!) / d + 6) % 6 : mx === a[1] ? (a[2]! - a[0]!) / d + 2 : (a[0]! - a[1]!) / d + 4
  return [h * 60, (d / (1 - Math.abs(2 * l - 1))) * 100, l * 100]
}
const lum = (c: Rgb) => { const [r, g, b] = c.map((x) => { const v = x / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }) as Rgb; return 0.2126 * r + 0.7152 * g + 0.0722 * b }
export const contrast = (a: Rgb, b: Rgb) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
/** Changes only the lightness until the color is readable on the background. */
function until(c: Rgb, bg: Rgb, min: number, up: boolean): Rgb {
  let [h, s, l] = rgbHsl(c)
  let out = c
  while (contrast(out, bg) < min && l > 0 && l < 100) { l = Math.min(100, Math.max(0, l + (up ? 1 : -1))); out = hslRgb(h, s, l) }
  return out
}
export const ACCENTS = { emerald: '#0B5C40', navy: '#1F3A7A', pink: '#E9B9C2', violet: '#5B3FA0', purple: '#8A2B7E', burgundy: '#7A1F33' } as const
export type AccentName = keyof typeof ACCENTS
/** The hardest background to read on in each theme: a second-level card. */
const BG = { dark: ['#0A0D0C', '#1E2524'], light: ['#FFFFFF', '#E6EAE7'] } as const
export interface AccentVars { acc: string; acct: string; onacc: string; tint: string }
export function accentVars(base: string, dark: boolean): AccentVars {
  // Emerald was chosen together with the design and keeps the values of the mock-up.
  if (base === ACCENTS.emerald) return dark ? { acc: '#16805A', acct: '#5AB592', onacc: '#FFFFFF', tint: 'rgb(22 128 90/.22)' } : { acc: '#0B5C40', acct: '#0B5C40', onacc: '#FFFFFF', tint: 'rgb(11 92 64/.1)' }
  const c = hexRgb(base), [far, near] = BG[dark ? 'dark' : 'light'].map(hexRgb) as [Rgb, Rgb]
  const acc = until(until(c, near, dark ? 2 : 1.45, dark), far, dark ? 2 : 1.6, dark)
  const white: Rgb = [255, 255, 255], ink: Rgb = [18, 24, 21]
  const onacc = contrast(acc, white) >= 4.5 || contrast(acc, white) >= contrast(acc, ink) ? white : ink
  const acct = until(until(c, near, 4.6, dark), far, 4.6, dark)
  return { acc: rgbHex(acc), acct: rgbHex(acct), onacc: rgbHex(onacc), tint: `rgb(${acc.map(Math.round).join(' ')}/${dark ? 0.24 : 0.13})` }
}
