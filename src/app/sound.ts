import { getPrefs } from './prefs'

/** Five sounds with one meaning each. Navigation, switches and reordering are silent. */
export type Sound = 'done' | 'goal' | 'add' | 'undo' | 'deny'
const SOUNDS: readonly Sound[] = ['done', 'goal', 'add', 'undo', 'deny']
let ctx: AudioContext | null = null
let out: GainNode | null = null
const buffers = new Map<string, AudioBuffer>()
const url = (set: string, s: Sound) => `${import.meta.env.BASE_URL}sounds/${set}-${s}.wav`

async function load(set: string) {
  await Promise.all(SOUNDS.map(async (s) => {
    const key = `${set}-${s}`
    if (buffers.has(key) || !ctx) return
    try { buffers.set(key, await ctx.decodeAudioData(await (await fetch(url(set, s))).arrayBuffer())) } catch { /* sound is optional */ }
  }))
}
/** The files are 12 dB louder to keep noise down; at 70% the level is the one they were chosen at. */
const gain = (v: number) => 0.25 * (v / 70) ** 2
/** Safari allows sound only after the first touch. */
export function wakeSound() {
  const wake = () => {
    if (getPrefs().sound === 'off') return
    if (!ctx) { ctx = new AudioContext({ latencyHint: 'interactive' }); out = ctx.createGain(); out.connect(ctx.destination); void load(getPrefs().sound) }
    if (ctx.state !== 'running') void ctx.resume().catch(() => {})
  }
  for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, wake, { capture: true, passive: true })
}
export async function play(s: Sound) {
  const { sound, volume } = getPrefs()
  if (sound === 'off' || !volume || !ctx || !out) return
  if (!buffers.has(`${sound}-${s}`)) await load(sound)
  const b = buffers.get(`${sound}-${s}`)
  if (!b) return
  if (ctx.state !== 'running') await ctx.resume().catch(() => {})
  out.gain.value = gain(volume)
  const n = ctx.createBufferSource()
  n.buffer = b
  n.connect(out)
  n.start()
}
/** Marking, unmarking and a refusal sound the same in every section. */
export const playToggle = (r: 'on' | 'off' | 'deny', on: Sound = 'done') => void play(r === 'on' ? on : r === 'off' ? 'undo' : 'deny')
export const playDid = (r: 'ok' | 'deny') => { void play(r === 'ok' ? 'add' : 'deny'); return r === 'ok' }
