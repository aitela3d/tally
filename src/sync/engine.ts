import type { Data } from '../data/data'
import { toB64 } from '../store/mac'
import type { Store } from '../store/store'
import { SCHEMA, fromFile, toFile } from '../store/types'

export const REPO = 'tally-data'
export const API = 'https://api.github.com'
export type SyncError = 'offline' | 'auth' | 'missing' | 'public' | 'rights' | 'limit' | 'newer' | 'disk' | 'other'
export interface SyncView { on: boolean; repo: string; busy: boolean; last: number | null; error: SyncError | null; waiting: boolean }
export interface Sync {
  subscribe(f: () => void): () => void
  view(): SyncView
  connect(key: string): Promise<SyncError | null>
  disconnect(): Promise<void>
  now(): Promise<void>
}
class Fail extends Error { constructor(readonly code: SyncError | 'conflict', readonly retryAt = 0) { super(code) } }
/** Sync was turned off or got a new key during an exchange: that exchange writes nothing more. */
class Stale extends Error {}
/** These pass by themselves. The others wait for the user. */
export const PASSING: readonly SyncError[] = ['offline', 'limit', 'other', 'disk']

/** `shas`: versions of files already read or written, `photos`: photos present in the storage. */
interface Meta { repo: string; branch: string; etag: string | null; shas: Record<string, string>; photos: Record<string, string>; last: number | null }
interface DeviceFile { v: number; device: string; month: string; records: unknown[] }
const HOUR = 3_600_000
const FILE = /^devices\/([\w-]{1,64})\/(\d{4}-\d{2})\.json$/, PHOTO = /^photos\/([\w-]{1,64})\.jpg$/
const text64 = (s: string) => toB64(new Blob([s]))

/**
 * Every device writes only its own files devices/<device>/<month>.json and reads all of them.
 * The key goes only into the request header: it is never in addresses, messages or records.
 */
export class SyncEngine implements Sync {
  private key: string | null = null
  private running: Promise<boolean> | null = null
  private subs = new Set<() => void>()
  private epoch = 0
  private fails = 0
  private checked = -Infinity
  private busy = false
  private error: SyncError | null = null
  private shown: SyncView = { on: false, repo: '', busy: false, last: null, error: null, waiting: false }
  retryAt = 0

  constructor(private store: Store, private net: typeof fetch = (...a) => fetch(...a), private clock: () => number = Date.now, private pause: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms))) {
    store.subscribe(() => this.tell())
  }

  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f) } }
  view = () => this.shown
  private tell() {
    const m = this.meta, v: SyncView = { on: !!m, repo: m?.repo ?? '', busy: this.busy, last: m?.last ?? null, error: this.error, waiting: this.store.dirtyMonths().length > 0 || this.store.getKv('purge') === true }
    if ((Object.keys(v) as (keyof SyncView)[]).every((k) => v[k] === this.shown[k])) return
    this.shown = v
    this.subs.forEach((f) => f())
  }
  private get meta(): Meta | undefined { return this.store.getKv<Meta>('sync') }
  private saveMeta(p: Partial<Meta>) { this.store.setKv({ sync: { ...this.meta!, ...p } }) }
  get connected() { return this.key !== null && !!this.meta }

  async init(): Promise<void> {
    if (!this.meta) return
    const epoch = this.epoch
    let key: string | null = null
    try { key = await this.store.backend.getToken() } catch { /* below: no key */ }
    if (epoch !== this.epoch) return
    this.key = key
    this.error = key ? null : 'auth'
    this.tell()
  }

  /** Checks the key and finds the private storage of its owner. */
  async connect(raw: string): Promise<SyncError | null> {
    const key = raw.trim()
    if (!/^[\x21-\x7e]{20,300}$/.test(key)) return 'auth'
    try {
      const user = (await (await this.call('GET', '/user', { key })).json()) as { login: string }
      const repo = (await (await this.call('GET', `/repos/${encodeURIComponent(user.login)}/${REPO}`, { key })).json()) as { full_name: string; private: boolean; default_branch: string }
      if (repo.private !== true) return 'public'
      // A copy of everything here before anything comes from outside.
      try { if (!(await this.store.flush())) return 'disk'; await this.store.backend.backup('before-sync'); await this.store.backend.setToken(key) } catch { return 'disk' }
      this.restart()
      this.key = key
      if (this.meta?.repo === repo.full_name) this.saveMeta({ branch: repo.default_branch, etag: null })
      else {
        this.store.setKv({ sync: { repo: repo.full_name, branch: repo.default_branch, etag: null, shas: {}, photos: {}, last: null } satisfies Meta })
        this.store.markAllDirty()
      }
      this.error = null
      this.tell()
      return null
    } catch (e) { return e instanceof Fail && e.code !== 'conflict' ? e.code : 'other' }
  }
  private restart() { this.epoch++; this.running = null; this.busy = false; this.retryAt = 0; this.fails = 0; this.checked = -Infinity }
  async disconnect(): Promise<void> {
    this.restart()
    this.key = null
    this.error = null
    await this.store.backend.setToken(null).catch(() => {})
    this.store.setKv({ sync: undefined })
    this.tell()
  }
  async now() { await this.sync({ force: true }) }

  /** Read what others wrote, then send our own. Send only: when the app is being closed. */
  sync(o: { pushOnly?: boolean; force?: boolean } = {}): Promise<boolean> {
    if (this.running) return this.running
    if (!this.connected || (!o.force && this.clock() < this.retryAt)) return Promise.resolve(false)
    const run: Promise<boolean> = this.run(!!o.pushOnly).finally(() => { if (this.running === run) this.running = null })
    this.running = run
    return run
  }
  private async run(pushOnly: boolean): Promise<boolean> {
    const epoch = this.epoch, alive = () => { if (epoch !== this.epoch) throw new Stale() }
    this.busy = true
    this.tell()
    try {
      await this.stillPrivate(alive)
      if (this.store.getKv('purge') === true) await this.purge(alive)
      if (!pushOnly) await this.pull(alive)
      for (let n = 0; ; n++) {
        try { await this.push(alive); break } catch (e) {
          if (!(e instanceof Fail) || e.code !== 'conflict' || n >= 4) throw e
          // Another device wrote in the same second: read again and retry. Its files are not ours, so nothing is lost.
          await this.pause(300 * 2 ** n)
          alive()
          await this.pull(alive, true)
        }
      }
      if (!pushOnly) await this.fetchPhotos(alive)
      this.saveMeta({ last: this.clock() })
      this.retryAt = 0
      this.fails = 0
      this.error = null
      return true
    } catch (e) {
      if (epoch !== this.epoch) return false
      const f = e instanceof Fail ? e : new Fail('other'), code = f.code === 'conflict' ? 'other' : f.code
      // 2, 4, 8… minutes, half an hour at most.
      this.retryAt = f.retryAt || this.clock() + (code === 'offline' ? 15_000 : Math.min(1_800_000, 120_000 * 2 ** this.fails++))
      this.error = code
      return false
    } finally { if (epoch === this.epoch) { this.busy = false; this.tell() } }
  }
  /** The storage may have been made public after it was connected: then nothing is sent there. */
  private async stillPrivate(alive: () => void) {
    if (this.clock() - this.checked <= HOUR) return
    const repo = (await (await this.call('GET', `/repos/${this.meta!.repo}`)).json()) as { private: boolean }
    alive()
    if (repo.private !== true) throw new Fail('public')
    this.checked = this.clock()
  }

  private async pull(alive: () => void, fresh = false): Promise<void> {
    const m = this.meta!
    const res = await this.call('GET', `/repos/${m.repo}/git/trees/${encodeURIComponent(m.branch)}?recursive=1`, { headers: m.etag && !fresh ? { 'If-None-Match': m.etag } : {}, allow: [304, 404, 409] })
    alive()
    if (res.status === 304) return
    if (!res.ok) {
      // A storage without a single file answers the same way as a missing one. Check that it is there.
      await this.call('GET', `/repos/${m.repo}`)
      alive()
      this.forgetGone(new Set())
      this.saveMeta({ photos: {} })
      return
    }
    const tree = (await res.json()) as { truncated?: boolean; tree: { path: string; type: string; sha: string }[] }
    alive()
    if (!tree.truncated) this.forgetGone(new Set(tree.tree.map((f) => f.path)))
    const photos: Record<string, string> = {}
    let newer = false
    for (const f of tree.tree) {
      const p = PHOTO.exec(f.path)
      if (p) photos[p[1]!] = f.sha
      const name = FILE.exec(f.path)
      if (f.type !== 'blob' || !name || this.meta!.shas[f.path] === f.sha) continue
      const blob = await this.call('GET', `/repos/${m.repo}/git/blobs/${f.sha}`, { headers: { Accept: 'application/vnd.github.raw+json' } })
      let data: DeviceFile
      try { data = JSON.parse(await blob.text()) as DeviceFile } catch { continue } // one damaged file does not stop the others
      alive()
      if (typeof data?.v !== 'number' || !Array.isArray(data.records)) continue
      if (data.v > SCHEMA) { newer = true; continue }
      const [, dev, month] = name as unknown as [string, string, string]
      this.store.merge(data.records.map((x) => fromFile(x, dev)))
      // A file counts as read only after its records are on the disk.
      if (!(await this.store.flush())) throw new Fail('disk')
      alive()
      this.saveMeta({ shas: { ...this.meta!.shas, [f.path]: f.sha } })
      // Our own file that no longer holds what is here: for example, all of it was erased by "Delete everything".
      if (dev === this.store.deviceId && this.store.ownRecords(month).length !== data.records.length) this.store.markDirty(month)
    }
    this.saveMeta({ photos })
    if (newer) throw new Fail('newer')
    this.saveMeta({ etag: res.headers.get('etag') })
  }
  /** Files that are gone from the storage. Our own are sent again. */
  private forgetGone(present: ReadonlySet<string>) {
    const shas = { ...this.meta!.shas }
    let changed = false
    for (const path of Object.keys(shas)) {
      if (present.has(path)) continue
      delete shas[path]
      changed = true
      const [, dev, month] = FILE.exec(path) ?? []
      if (dev === this.store.deviceId && month) this.store.markDirty(month)
    }
    if (changed) this.saveMeta({ shas })
  }
  private file(month: string): string { return JSON.stringify({ v: SCHEMA, device: this.store.deviceId, month, records: this.store.ownRecords(month).map(toFile) } satisfies DeviceFile) }

  private async push(alive: () => void): Promise<void> {
    await this.sendPhotos(alive)
    const base = `/repos/${this.meta!.repo}/contents/`
    for (const { month, mark } of this.store.dirtyMonths()) {
      const path = `devices/${this.store.deviceId}/${month}.json`, sha = this.meta!.shas[path], some = this.store.ownRecords(month).length > 0
      if (!some && !sha) { this.store.clearDirty(month, mark); continue }
      const res = some
        ? await this.call('PUT', base + path, { body: JSON.stringify({ message: 'sync', content: await text64(this.file(month)), ...(sha ? { sha } : {}) }), allow: [409, 422] })
        : await this.call('DELETE', base + path, { body: JSON.stringify({ message: 'sync', sha }), allow: [404, 409, 422] })
      alive()
      if (!res.ok) throw new Fail('conflict')
      const shas = { ...this.meta!.shas }
      if (some) shas[path] = ((await res.json()) as { content: { sha: string } }).content.sha; else delete shas[path]
      alive()
      this.saveMeta({ shas })
      this.store.clearDirty(month, mark)
    }
  }

  /** Photos are separate files: the device that added them sends them and removes the erased ones. */
  private async sendPhotos(alive: () => void) {
    const base = `/repos/${this.meta!.repo}/contents/photos/`, mine = this.store.everything().filter((r) => r.type === 'photo' && r.dev === this.store.deviceId)
    for (const r of mine) {
      const there = this.meta!.photos[r.id]
      if (r.deleted ? !there : there) continue
      const b = r.deleted ? null : await this.store.backend.getPhoto(r.id)
      if (!r.deleted && !b) continue
      const res = b
        ? await this.call('PUT', `${base}${r.id}.jpg`, { body: JSON.stringify({ message: 'sync', content: await toB64(b) }), allow: [409, 422] })
        : await this.call('DELETE', `${base}${r.id}.jpg`, { body: JSON.stringify({ message: 'sync', sha: there }), allow: [404, 409, 422] })
      alive()
      if (!res.ok && res.status !== 404) throw new Fail('conflict')
      const photos = { ...this.meta!.photos }
      if (b) photos[r.id] = ((await res.json()) as { content: { sha: string } }).content.sha; else delete photos[r.id]
      alive()
      this.saveMeta({ photos })
    }
  }
  private async fetchPhotos(alive: () => void) {
    const want = this.store.all('photo').filter((r) => this.meta!.photos[r.id])
    if (!want.length) return
    const have = new Set(await this.store.backend.photoIds())
    for (const r of want) {
      if (have.has(r.id)) continue
      const res = await this.call('GET', `/repos/${this.meta!.repo}/git/blobs/${this.meta!.photos[r.id]}`, { headers: { Accept: 'application/vnd.github.raw+json' }, allow: [404] })
      alive()
      if (!res.ok) continue
      await this.store.backend.putPhoto(r.id, new Blob([await res.arrayBuffer()], { type: 'image/jpeg' }))
      alive()
      this.store.touch()
    }
  }

  /**
   * After "Delete everything": the storage starts over with a single new commit that has no past.
   * Only the files of this device stay in it, with the mark about the erasing.
   */
  private async purge(alive: () => void): Promise<void> {
    const m = this.meta!, git = `/repos/${m.repo}/git`, marks = this.store.dirtyMonths(), months = this.store.ownMonths(), at = this.store.wipeAt
    const files = months.map((month) => ({ path: `devices/${this.store.deviceId}/${month}.json`, mode: '100644', type: 'blob', content: this.file(month) }))
    const head = await this.call('GET', `${git}/ref/heads/${encodeURIComponent(m.branch)}`, { allow: [404, 409] })
    alive()
    // An empty storage has nothing to clean.
    if (head.ok) {
      const tree = (await (await this.call('POST', `${git}/trees`, { body: JSON.stringify({ tree: files }) })).json()) as { sha: string }
      const commit = (await (await this.call('POST', `${git}/commits`, { body: JSON.stringify({ message: 'start', tree: tree.sha, parents: [] }) })).json()) as { sha: string }
      alive()
      await this.call('PATCH', `${git}/refs/heads/${encodeURIComponent(m.branch)}`, { body: JSON.stringify({ sha: commit.sha, force: true }) })
      alive()
      this.saveMeta({ etag: null, shas: {}, photos: {} })
      // The versions of the new files are learned by the read that follows.
      const seen = (await (await this.call('GET', `${git}/trees/${commit.sha}?recursive=1`)).json()) as { tree: { path: string; sha: string }[] }
      alive()
      this.saveMeta({ shas: Object.fromEntries(seen.tree.filter((f) => files.some((x) => x.path === f.path)).map((f) => [f.path, f.sha])) })
      for (const { month, mark } of marks) this.store.clearDirty(month, mark)
    }
    if (this.store.wipeAt === at) this.store.setKv({ purge: undefined })
  }

  private async call(method: string, path: string, o: { headers?: Record<string, string>; body?: string; allow?: number[]; key?: string } = {}): Promise<Response> {
    let res: Response
    try {
      res = await this.net(API + path, {
        method, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
        // A small request makes it out even while the page is closing.
        keepalive: !!o.body && o.body.length < 60_000,
        headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${o.key ?? this.key}`, 'X-GitHub-Api-Version': '2022-11-28', ...o.headers },
        ...(o.body ? { body: o.body } : {}),
      })
    } catch { throw new Fail('offline') }
    if (res.ok) return res
    if (res.status === 401) throw new Fail('auth')
    const wait = Number(res.headers.get('retry-after'))
    if (res.status === 429 || (res.status === 403 && (res.headers.get('x-ratelimit-remaining') === '0' || wait > 0))) {
      const reset = Number(res.headers.get('x-ratelimit-reset')) * 1000
      throw new Fail('limit', wait > 0 ? this.clock() + wait * 1000 : reset > this.clock() ? reset : this.clock() + 60_000)
    }
    if (o.allow?.includes(res.status)) return res
    if (res.status === 403) throw new Fail(method === 'GET' ? 'missing' : 'rights')
    if (res.status === 404) throw new Fail(method === 'GET' ? 'missing' : 'rights')
    throw new Fail('other')
  }
}

const QUIET = 8_000, REREAD = 15_000, WHILE_OPEN = 120_000
/** The schedule: soon after an edit, on return, when the network is back and while the app is open. */
export async function makeSync(d: Data): Promise<SyncEngine> {
  const s = new SyncEngine(d.store)
  let idle: ReturnType<typeof setTimeout> | undefined, retry: ReturnType<typeof setTimeout> | undefined, last = 0
  // Two tabs never send one file at the same time.
  const locked = async (job: () => Promise<unknown>) => { if (!navigator.locks) { await job(); return true } return navigator.locks.request('tally-sync', { ifAvailable: true }, async (l) => { if (l) await job(); return !!l }) }
  const plan = () => { clearTimeout(retry); const e = s.view().error; if (s.connected && e && PASSING.includes(e)) retry = setTimeout(() => void full(), Math.max(1000, s.retryAt - Date.now() + 500)) }
  const full = async (force = false) => { last = Date.now(); if (!(await locked(() => s.sync({ force }))) && s.view().waiting) soon(); plan() }
  const soon = () => { clearTimeout(idle); idle = setTimeout(() => void full(), QUIET) }
  await s.init()
  d.store.onLocalChange = soon
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { clearTimeout(idle); if (s.view().waiting) void locked(() => s.sync({ pushOnly: true })).then(plan) } else if (Date.now() - last > REREAD) void full()
  })
  addEventListener('focus', () => { if (Date.now() - last > REREAD) void full() })
  addEventListener('online', () => void full(true))
  setInterval(() => { const e = s.view().error; if (document.visibilityState === 'visible' && (!e || PASSING.includes(e))) void full() }, WHILE_OPEN)
  void full()
  return s
}
