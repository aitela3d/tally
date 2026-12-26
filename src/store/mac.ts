import type { Backend, KV } from './backend'
import { isRec, type Rec } from './types'

/** The bridge to the Mac app: a database in Application Support, photos as files, the key in the Keychain. */
type Bridge = { postMessage(m: unknown): Promise<unknown> }
export const bridge = (): Bridge | null => (window as unknown as { webkit?: { messageHandlers?: { tally?: Bridge } } }).webkit?.messageHandlers?.tally ?? null
export async function native<T = unknown>(op: string, args: Record<string, unknown> = {}): Promise<T> {
  const b = bridge()
  if (!b) throw new Error('no bridge')
  return (await b.postMessage({ op, ...args })) as T
}

export async function toB64(b: Blob): Promise<string> {
  const a = new Uint8Array(await b.arrayBuffer())
  let s = ''
  for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000))
  return btoa(s)
}
export const fromB64 = (s: string, type = 'image/jpeg'): Blob => new Blob([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))], { type })

export class MacBackend implements Backend {
  async load() {
    const r = await native<{ records: string; kv: string }>('load')
    const all = JSON.parse(r.records) as unknown[]
    return { records: all.filter(isRec), kv: JSON.parse(r.kv) as KV, rejected: all.filter((x) => !isRec(x)) }
  }
  private pack(records: Rec[], kv: KV) {
    return { records: records.map((r) => ({ id: r.id, json: JSON.stringify(r) })), kv: Object.entries(kv).map(([k, v]) => (v === undefined ? { k } : { k, json: JSON.stringify(v) })) }
  }
  async save(records: Rec[], kv: KV) { await native('save', this.pack(records, kv)) }
  async backup(label: string) { await native('backup', { label }) }
  async clear(keep: Rec[], kv: KV, photos: string[]) { await native('clear', { ...this.pack(keep, kv), photos }) }
  async getPhoto(id: string) { const s = await native<string | null>('getPhoto', { id }); return s ? fromB64(s) : null }
  async putPhoto(id: string, data: Blob) { await native('putPhoto', { id, data: await toB64(data) }) }
  async dropPhotos(ids: string[]) { if (ids.length) await native('dropPhotos', { ids }) }
  photoIds() { return native<string[]>('photoIds') }
  async getToken() { return (await native<string | null>('getToken')) ?? null }
  async setToken(token: string | null) { await native('setToken', { token: token ?? '' }) }
}
