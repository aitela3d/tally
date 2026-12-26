import { isRec, type Rec } from './types'

export type KV = Record<string, unknown>
export interface Loaded { records: Rec[]; kv: KV; rejected: unknown[] }
/** The only place where the app meets the disk. */
export interface Backend {
  load(): Promise<Loaded>
  /** undefined in kv erases the key. Records and kv are written together. */
  save(records: Rec[], kv: KV): Promise<void>
  /** A copy of all records before anything risky and once a day. */
  backup(label: string): Promise<void>
  /** Erases everything except what is given: records, copies and photos. In one step. */
  clear(keep: Rec[], kv: KV, photos: string[]): Promise<void>
  getPhoto(id: string): Promise<Blob | null>
  putPhoto(id: string, data: Blob): Promise<void>
  dropPhotos(ids: string[]): Promise<void>
  photoIds(): Promise<string[]>
  getToken(): Promise<string | null>
  setToken(token: string | null): Promise<void>
}

/* ---- Browser (iPhone) ---- */
const done = (tx: IDBTransaction) => new Promise<void>((ok, no) => {
  tx.oncomplete = () => ok()
  tx.onerror = () => no(tx.error)
  tx.onabort = () => no(tx.error ?? new Error('aborted'))
})
const result = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
const STORES = ['records', 'kv', 'backups', 'photos', 'secret'] as const

export class IdbBackend implements Backend {
  private db: Promise<IDBDatabase> | null = null
  constructor(private name = 'tally') {}

  private open(): Promise<IDBDatabase> {
    this.db ??= new Promise<IDBDatabase>((ok, no) => {
      const r = indexedDB.open(this.name, 1)
      r.onupgradeneeded = () => { for (const s of STORES) r.result.createObjectStore(s, s === 'records' ? { keyPath: 'id' } : undefined) }
      r.onsuccess = () => {
        const db = r.result
        db.onclose = () => { this.db = null }
        db.onversionchange = () => { db.close(); this.db = null }
        ok(db)
      }
      r.onerror = () => no(r.error)
    }).catch((e) => { this.db = null; throw e })
    return this.db
  }
  /** The iPhone sometimes drops the database connection of a sleeping app: open it again and retry. */
  private async run<T>(job: (db: IDBDatabase) => Promise<T>): Promise<T> {
    try { return await job(await this.open()) } catch {
      this.db = null
      return job(await this.open())
    }
  }
  private write(stores: string[], job: (tx: IDBTransaction) => void) {
    return this.run(async (db) => { const tx = db.transaction(stores, 'readwrite', { durability: 'strict' }); const end = done(tx); job(tx); await end })
  }

  load() {
    return this.run(async (db) => {
      const tx = db.transaction(['records', 'kv']), kvs = tx.objectStore('kv')
      const [all, keys, values] = await Promise.all([result(tx.objectStore('records').getAll()), result(kvs.getAllKeys()), result(kvs.getAll())])
      return { records: all.filter(isRec), kv: Object.fromEntries(keys.map((k, i) => [String(k), values[i]])), rejected: all.filter((r) => !isRec(r)) }
    })
  }
  save(records: Rec[], kv: KV) {
    return this.write(['records', 'kv'], (tx) => {
      for (const r of records) tx.objectStore('records').put(r)
      const ks = tx.objectStore('kv')
      for (const [k, v] of Object.entries(kv)) if (v === undefined) ks.delete(k); else ks.put(v, k)
    })
  }
  backup(label: string) {
    return this.write(['records', 'backups'], (tx) => {
      const all = tx.objectStore('records').getAll(), store = tx.objectStore('backups')
      all.onsuccess = () => { store.put(all.result, `${String(Date.now()).padStart(15, '0')}-${label}`) }
      // Space is tight on a phone: the last seven are enough.
      const keys = store.getAllKeys()
      keys.onsuccess = () => { for (const k of keys.result.slice(0, -6)) store.delete(k) }
    })
  }
  clear(keep: Rec[], kv: KV, photos: string[]) {
    return this.write(['records', 'kv', 'backups', 'photos'], (tx) => {
      for (const s of ['records', 'kv', 'backups']) tx.objectStore(s).clear()
      const ph = tx.objectStore('photos'), keys = ph.getAllKeys()
      keys.onsuccess = () => { for (const k of keys.result) if (!photos.includes(String(k))) ph.delete(k) }
      for (const r of keep) tx.objectStore('records').put(r)
      for (const [k, v] of Object.entries(kv)) if (v !== undefined) tx.objectStore('kv').put(v, k)
    })
  }
  /** Safari stores bytes reliably, a Blob not always. */
  async getPhoto(id: string) {
    const b = await this.run((db) => result(db.transaction('photos').objectStore('photos').get(id) as IDBRequest<ArrayBuffer | undefined>))
    return b ? new Blob([b], { type: 'image/jpeg' }) : null
  }
  async putPhoto(id: string, data: Blob) { const b = await data.arrayBuffer(); await this.write(['photos'], (tx) => { tx.objectStore('photos').put(b, id) }) }
  dropPhotos(ids: string[]) { return ids.length ? this.write(['photos'], (tx) => { for (const id of ids) tx.objectStore('photos').delete(id) }) : Promise.resolve() }
  photoIds() { return this.run(async (db) => (await result(db.transaction('photos').objectStore('photos').getAllKeys())).map(String)) }
  getToken() { return this.run(async (db) => ((await result(db.transaction('secret').objectStore('secret').get('token'))) as string | undefined) ?? null) }
  setToken(token: string | null) { return this.write(['secret'], (tx) => { if (token) tx.objectStore('secret').put(token, 'token'); else tx.objectStore('secret').delete('token') }) }
}

/* ---- Memory: tests and the example ---- */
export class MemoryBackend implements Backend {
  records = new Map<string, Rec>()
  kv: KV = {}
  token: string | null = null
  backups: string[] = []
  photos = new Map<string, Blob>()
  fail = false
  async load() { return { records: structuredClone([...this.records.values()]), kv: structuredClone(this.kv), rejected: [] } }
  async save(records: Rec[], kv: KV) {
    if (this.fail) throw new Error('disk full')
    for (const r of records) this.records.set(r.id, structuredClone(r))
    for (const [k, v] of Object.entries(kv)) if (v === undefined) delete this.kv[k]; else this.kv[k] = structuredClone(v)
  }
  async backup(label: string) { this.backups.push(label) }
  async clear(keep: Rec[], kv: KV, photos: string[]) {
    if (this.fail) throw new Error('disk full')
    this.records = new Map(structuredClone(keep).map((r) => [r.id, r])); this.kv = structuredClone(kv); this.backups = []
    for (const k of [...this.photos.keys()]) if (!photos.includes(k)) this.photos.delete(k)
  }
  async getPhoto(id: string) { return this.photos.get(id) ?? null }
  async putPhoto(id: string, data: Blob) { this.photos.set(id, data) }
  async dropPhotos(ids: string[]) { for (const id of ids) this.photos.delete(id) }
  async photoIds() { return [...this.photos.keys()] }
  async getToken() { return this.token }
  async setToken(t: string | null) { this.token = t }
}
