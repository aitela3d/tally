import type { Data } from './data'
import { bridge, fromB64, native, toB64 } from '../store/mac'
import { SCHEMA, fromFile, toFile, type Rec } from '../store/types'

/** A copy of everything: entries and photos in one file. The sync key is never in it. */
export async function makeCopy(d: Data): Promise<string> {
  const photos: Record<string, string> = {}
  for (const r of d.store.all('photo')) { const b = await d.store.backend.getPhoto(r.id); if (b) photos[r.id] = await toB64(b) }
  const records = d.store.everything().filter((r) => !r.deleted && r.type !== 'wipe').map(toFile)
  return JSON.stringify({ app: 'tally', v: SCHEMA, at: new Date(d.now()).toISOString(), records, photos })
}
export type Loaded = { ok: true; count: number } | { ok: false; why: 'badFile' | 'newerFile' }
export async function loadCopy(d: Data, text: string): Promise<Loaded> {
  let x: { app?: unknown; v?: unknown; records?: unknown; photos?: unknown }
  try { x = JSON.parse(text) as typeof x } catch { return { ok: false, why: 'badFile' } }
  if (!x || x.app !== 'tally' || typeof x.v !== 'number' || !Array.isArray(x.records)) return { ok: false, why: 'badFile' }
  if (x.v > SCHEMA) return { ok: false, why: 'newerFile' }
  const records = x.records.map((r) => fromFile(r, 'file')).filter((r): r is Rec => r !== null)
  await d.store.flush()
  await d.store.backend.backup('before-load')
  const have = new Set(await d.store.backend.photoIds()), photos = (x.photos && typeof x.photos === 'object' ? x.photos : {}) as Record<string, unknown>
  const count = d.store.restore(records)
  for (const [id, b] of Object.entries(photos)) if (typeof b === 'string' && !have.has(id) && d.store.get(id)?.type === 'photo') await d.store.backend.putPhoto(id, fromB64(b))
  await d.store.flush()
  return { ok: true, count }
}
/** false if the user changed their mind. */
export async function saveFile(name: string, content: string): Promise<boolean> {
  if (bridge()) return native<boolean>('saveFile', { name, text: content })
  const file = new File([content], name, { type: 'application/json' })
  // An app on the iPhone Home Screen cannot download, but it can share to Files.
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true } catch (e) { if ((e as Error).name === 'AbortError') return false; if ((e as Error).name === 'NotAllowedError') throw e }
  }
  const url = URL.createObjectURL(file), a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return true
}

/** A photo is reduced to 1600 points: the original stays in Photos. */
export async function shrink(file: Blob): Promise<{ blob: Blob; w: number; h: number }> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k))
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const g = c.getContext('2d')!
    g.fillStyle = '#FFF'
    g.fillRect(0, 0, w, h)
    g.drawImage(img, 0, 0, w, h)
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.82))
    if (!blob) throw new Error('photo')
    return { blob, w, h }
  } finally { URL.revokeObjectURL(url) }
}
