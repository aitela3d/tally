import { uuid } from '../app/platform'
import type { Backend, KV } from './backend'
import { REC_TYPES, SCHEMA, isRec, monthOf, newer, wiped, type Payloads, type Rec, type RecType } from './types'

/** Step N turns records of version N into version N+1. A copy is made before the first step. */
export const MIGRATIONS: Record<number, (records: Rec[]) => Rec[]> = {}
export class NewerDataError extends Error {}

const DIRTY = 'dirty:'
/** A cheap checksum of all records: if it does not match after loading, some of them were rolled back or lost. */
const stamp = (r: Rec) => (r.updatedAt % 2147483647) + 1

/** All records in memory, every change goes to the disk at once. The local copy is always the main one. */
export class Store {
  private recs = new Map<string, Rec>()
  private sum = 0
  private kv: KV = {}
  private revs: Partial<Record<RecType | 'kv', number>> = {}
  private subs = new Set<() => void>()
  private pendingRecs = new Map<string, Rec>()
  private pendingKv: KV = {}
  /** The disk has to be rewritten as a whole: after "Delete everything". */
  private clearing = false
  private writing: Promise<void> | null = null
  private retry: ReturnType<typeof setTimeout> | undefined
  private channel: BroadcastChannel | null = null
  deviceId = ''
  ready = false
  saveError = false
  rev = 0
  /** Sees every record that enters the memory. */
  onHold: ((r: Rec, old: Rec | undefined) => void) | null = null
  onReset: (() => void) | null = null
  /** The user changed something (not a merge during sync). */
  onLocalChange: (() => void) | null = null

  constructor(readonly backend: Backend, private now: () => number = Date.now) {}

  async init(channelName?: string): Promise<void> {
    const loaded = await this.backend.load()
    this.kv = loaded.kv
    let records = loaded.records
    const version = typeof this.kv.schema === 'number' ? this.kv.schema : records.length ? 1 : SCHEMA
    if (version > SCHEMA) throw new NewerDataError()
    if (version < SCHEMA) {
      await this.backend.backup(`before-v${SCHEMA}`)
      for (let v = version; v < SCHEMA; v++) records = MIGRATIONS[v]?.(records) ?? records
      await this.backend.save(records, { schema: SCHEMA })
    } else if (loaded.rejected.length) await this.backend.backup('damaged')
    this.recs = new Map(records.map((r) => [r.id, r]))
    this.recount()
    // Records were rolled back: everything sync "has already read" must be read again,
    // or an incomplete local file would replace the complete one in the storage.
    if (typeof this.kv.sum === 'number' && this.kv.sum !== this.sum) this.setKv({ sum: this.sum, ...this.rereadSync() })
    this.deviceId = typeof this.kv.deviceId === 'string' ? this.kv.deviceId : ''
    if (!this.deviceId || this.kv.schema !== SCHEMA) {
      this.deviceId ||= uuid()
      this.setKv({ deviceId: this.deviceId, schema: SCHEMA })
    }
    if (channelName && typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(channelName)
      this.channel.onmessage = (e) => this.fromOtherTab(e.data)
    }
    this.ready = true
    this.bump()
  }
  private recount() {
    this.sum = 0
    this.onReset?.()
    for (const r of this.recs.values()) { this.sum += stamp(r); this.onHold?.(r, undefined) }
    for (const t of REC_TYPES) this.revs[t] = (this.revs[t] ?? 0) + 1
  }

  /* ---- Reading ---- */

  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f) } }
  revOf(...types: (RecType | 'kv')[]): string { return types.map((t) => this.revs[t] ?? 0).join('.') }
  get<T extends RecType>(id: string): Rec<T> | undefined { return this.recs.get(id) as Rec<T> | undefined }
  all<T extends RecType>(type: T): Rec<T>[] {
    const out: Rec<T>[] = []
    for (const r of this.recs.values()) if (r.type === type && !r.deleted) out.push(r as Rec<T>)
    return out
  }
  everything(): Rec[] { return [...this.recs.values()] }
  getKv<T>(key: string): T | undefined { return this.kv[key] as T | undefined }
  kvKeys(prefix: string): string[] { return Object.keys(this.kv).filter((k) => k.startsWith(prefix)) }
  /** The moment of the last "Delete everything". */
  get wipeAt(): number { const r = this.recs.get('wipe') as Rec<'wipe'> | undefined; return r ? r.payload.at : 0 }

  /* ---- Writing ---- */

  put<T extends RecType>(type: T, payload: Payloads[T], id: string = uuid()): Rec<T> { return this.putAll([{ type, payload, id } as Draft])[0] as unknown as Rec<T> }
  /** Erase for good: only an empty mark stays, so that the entry does not return from another device. */
  erase(ids: readonly string[]): void {
    this.putAll(ids.flatMap((id) => { const r = this.recs.get(id); return r && !r.deleted ? [{ id, type: r.type, payload: {}, deleted: true } as unknown as Draft] : [] }))
  }
  /** Related changes reach the disk in one step: all of them or none. */
  putAll(drafts: readonly Draft[]): Rec[] {
    if (!drafts.length) return []
    const dirty: KV = {}, out: Rec[] = []
    for (const d of drafts) {
      const old = this.recs.get(d.id)
      // Always later than the version it replaces, even if the clock of the other device runs fast.
      const updatedAt = Math.max(this.now(), (old?.updatedAt ?? 0) + 1, this.wipeAt + 1)
      const clean = JSON.parse(JSON.stringify(d.payload)) as Rec['payload']
      const rec: Rec = { id: d.id, type: d.type, updatedAt, deleted: d.deleted ?? false, dev: this.deviceId, payload: clean }
      if (!isRec(rec)) throw new Error(`bad record: ${d.type}`)
      dirty[DIRTY + monthOf(updatedAt)] ??= uuid()
      // The previous version leaves the file of its month.
      if (old && old.dev === this.deviceId && monthOf(old.updatedAt) !== monthOf(updatedAt)) dirty[DIRTY + monthOf(old.updatedAt)] ??= uuid()
      out.push(rec)
    }
    this.commit(out, dirty)
    this.bump()
    this.onLocalChange?.()
    return out
  }

  private hold(r: Rec) {
    const old = this.recs.get(r.id)
    this.sum += stamp(r) - (old ? stamp(old) : 0)
    this.recs.set(r.id, r)
    this.onHold?.(r, old)
    this.revs[r.type] = (this.revs[r.type] ?? 0) + 1
  }
  private commit(records: Rec[], kv: KV = {}) {
    for (const r of records) { this.hold(r); this.pendingRecs.set(r.id, r) }
    this.channel?.postMessage({ records })
    this.setKv({ ...kv, sum: this.sum })
  }
  private rereadSync(): KV {
    const m = this.kv.sync
    return m && typeof m === 'object' ? { sync: { ...m, shas: {}, etag: null } } : {}
  }

  /** Records from another device. Returns how many of them were new. */
  merge(incoming: readonly unknown[]): number {
    const good = incoming.filter(isRec)
    const wipe = good.filter((r) => r.type === 'wipe' && !r.deleted).reduce((m, r) => Math.max(m, (r as Rec<'wipe'>).payload.at), this.wipeAt)
    const seen = new Map<string, Rec>()
    for (const x of good) {
      if (wiped(x, wipe)) continue
      const old = seen.get(x.id) ?? this.recs.get(x.id)
      if (old && newer(old, x) === old) continue
      seen.set(x.id, x)
    }
    if (!seen.size) return 0
    const before = this.wipeAt
    this.commit([...seen.values()])
    if (wipe > before) this.dropOld(wipe)
    this.bump()
    return seen.size
  }

  /**
   * A copy from a file. Anything newer that is already here is not replaced, but entries erased for good
   * or by "Delete everything" come back: that is what a copy is loaded for.
   */
  restore(incoming: readonly unknown[]): number {
    const drafts: Draft[] = []
    for (const x of incoming) {
      if (!isRec(x) || x.deleted || x.type === 'wipe') continue
      const old = this.recs.get(x.id)
      if (old && !old.deleted && old.updatedAt >= x.updatedAt) continue
      if (old && !old.deleted && JSON.stringify(old.payload) === JSON.stringify(x.payload)) continue
      drafts.push({ id: x.id, type: x.type, payload: x.payload } as Draft)
    }
    this.putAll(drafts)
    return drafts.length
  }

  setKv(kv: KV) {
    for (const [k, v] of Object.entries(kv)) {
      if (v === undefined) delete this.kv[k]; else this.kv[k] = v
      this.pendingKv[k] = v
    }
    this.revs.kv = (this.revs.kv ?? 0) + 1
    this.schedule()
  }
  /** For the settings of this device: save and redraw. */
  setPref(kv: KV) { this.setKv(kv); this.bump() }
  /** The day has changed: count and draw again. */
  touch() { this.bump() }
  private bump() { this.rev++; this.subs.forEach((f) => f()) }

  /* ---- "Delete everything" ---- */

  /** Erases all entries here and leaves the mark that makes other devices erase them too. */
  async wipeAll(): Promise<boolean> {
    let at = Math.max(this.now(), this.wipeAt + 1)
    for (const r of this.recs.values()) if (r.type !== 'setting') at = Math.max(at, r.updatedAt)
    const keep = [...this.recs.values()].filter((r) => r.type === 'setting').map((r) => ({ ...r, dev: this.deviceId }))
    this.commit([...keep, { id: 'wipe', type: 'wipe', updatedAt: at, deleted: false, dev: this.deviceId, payload: { at } }])
    this.setKv({ purge: true })
    this.dropOld(at)
    this.bump()
    this.onLocalChange?.()
    return this.flush()
  }
  private dropOld(at: number) {
    for (const r of [...this.recs.values()]) if (wiped(r, at)) this.recs.delete(r.id)
    this.recount()
    for (const k of this.kvKeys(DIRTY)) delete this.kv[k]
    for (const k of [...this.kvKeys('at:'), ...this.kvKeys('draft:')]) delete this.kv[k]
    this.clearing = true
    this.setKv({ sum: this.sum, ...this.rereadSync() })
    this.markAllDirty()
  }

  /* ---- Disk: writes at once, retries a failure, never throws ---- */

  private get pending() { return this.clearing || this.pendingRecs.size > 0 || Object.keys(this.pendingKv).length > 0 }
  private schedule() {
    if (this.writing || !this.pending) return
    this.writing = this.drain().then((ok) => {
      this.writing = null
      if (ok) this.schedule()
    })
  }
  private async drain(): Promise<boolean> {
    while (this.pending) {
      const recs = this.pendingRecs, kv = this.pendingKv, clearing = this.clearing
      this.pendingRecs = new Map()
      this.pendingKv = {}
      this.clearing = false
      try {
        if (clearing) {
          await this.backend.clear([...this.recs.values()], { ...this.kv }, this.all('photo').map((r) => r.id))
          this.channel?.postMessage({ reload: true })
        } else await this.backend.save([...recs.values()], kv)
        if (this.saveError) { this.saveError = false; this.bump() }
      } catch {
        // Whatever changed in the meantime matters more than what failed.
        this.pendingRecs = new Map([...recs, ...this.pendingRecs])
        this.pendingKv = { ...kv, ...this.pendingKv }
        this.clearing ||= clearing
        this.saveError = true
        this.bump()
        clearTimeout(this.retry)
        this.retry = setTimeout(() => this.schedule(), 3000)
        return false
      }
    }
    return true
  }
  /** Waits until everything is on the disk. */
  async flush(): Promise<boolean> {
    for (let i = 0; i < 2 && this.pending || this.writing; i++) {
      this.schedule()
      while (this.writing) await this.writing
    }
    return !this.pending
  }

  private fromOtherTab(m: { records?: unknown[]; reload?: boolean }) {
    if (m.reload) { location.reload(); return }
    const kv: KV = {}
    for (const r of m.records ?? []) {
      if (!isRec(r) || wiped(r, this.wipeAt)) continue
      const old = this.recs.get(r.id)
      if (old && newer(old, r) === old) continue
      this.hold(r)
      // A new mark, so that an upload already on its way does not clear it.
      if (r.dev === this.deviceId) kv[DIRTY + monthOf(r.updatedAt)] ??= uuid()
    }
    if (Object.keys(kv).length) this.setKv(kv)
    this.bump()
  }

  /* ---- For sync ---- */

  dirtyMonths(): { month: string; mark: unknown }[] {
    return this.kvKeys(DIRTY).map((k) => ({ month: k.slice(DIRTY.length), mark: this.kv[k] })).sort((a, b) => (a.month < b.month ? 1 : -1))
  }
  /** Clears the mark only if nothing has changed since. */
  clearDirty(month: string, mark: unknown) { if (this.kv[DIRTY + month] === mark) this.setKv({ [DIRTY + month]: undefined }) }
  markDirty(month: string) { this.setKv({ [DIRTY + month]: uuid() }) }
  markAllDirty() {
    const kv: KV = {}
    for (const r of this.recs.values()) if (r.dev === this.deviceId) kv[DIRTY + monthOf(r.updatedAt)] ??= uuid()
    this.setKv(kv)
  }
  ownMonths(): string[] { return [...new Set([...this.recs.values()].filter((r) => r.dev === this.deviceId).map((r) => monthOf(r.updatedAt)))].sort() }
  ownRecords(month: string): Rec[] {
    const out: Rec[] = []
    for (const r of this.recs.values()) if (r.dev === this.deviceId && monthOf(r.updatedAt) === month) out.push(r)
    return out.sort((a, b) => a.updatedAt - b.updatedAt || (a.id < b.id ? -1 : 1))
  }
}
export type Draft = { [T in RecType]: { id: string; type: T; payload: Payloads[T]; deleted?: boolean } }[RecType]
