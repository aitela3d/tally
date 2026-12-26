export const KEY = 'test-key-0000000000000000'
const hash = (s: string) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return `s${h.toString(16)}-${s.length}` }
/** A stand-in for the GitHub calls the app makes. No network. Content is kept as bytes in a string. */
export class FakeHub {
  files = new Map<string, string>()
  /** All past versions that can still be reached. */
  history: Map<string, string>[] = []
  log: string[] = []
  key = KEY
  private = true
  exists = true
  offline = false
  next: { status: number; headers?: Record<string, string>; times?: number; on?: RegExp } | null = null
  before: ((what: string) => void) | null = null
  private trees = new Map<string, Map<string, string>>()
  private commits = new Map<string, { tree: string; parents: string[] }>()
  private n = 0
  private save() { this.history.push(new Map(this.files)) }
  json(path: string) { return JSON.parse(new TextDecoder().decode(Uint8Array.from(this.files.get(path)!, (c) => c.charCodeAt(0)))) as { records: { id: string; type: string }[] } }
  fetch = (async (url: string, init: RequestInit) => {
    const path = url.replace('https://api.github.com', ''), h = init.headers as Record<string, string>, what = `${init.method} ${path}`
    this.log.push(what)
    if (url.includes(KEY) || String(init.body ?? '').includes(KEY)) throw new Error('the key got into a request')
    if (this.offline) throw new TypeError('network')
    const reply = (status: number, body: unknown = {}, headers: Record<string, string> = {}) => new Response(status === 304 ? null : body instanceof Uint8Array ? new Blob([body as BlobPart]) : JSON.stringify(body), { status, headers })
    if (this.next && (!this.next.on || this.next.on.test(what))) { const n = this.next; if (!n.times || --n.times <= 0) this.next = null; return reply(n.status, {}, n.headers) }
    if (h.Authorization !== `Bearer ${this.key}`) return reply(401)
    if (path === '/user') return reply(200, { login: 'me' })
    if (!this.exists) return reply(404)
    const R = '/repos/me/tally-data'
    if (path === R) return reply(200, { full_name: 'me/tally-data', private: this.private, default_branch: 'main' })
    const body = init.body ? (JSON.parse(init.body as string) as Record<string, unknown>) : {}
    const list = (m: Map<string, string>) => [...m].map(([p, c]) => ({ path: p, type: 'blob', sha: hash(c) }))
    if (path === `${R}/git/trees/main?recursive=1`) {
      if (!this.history.length) return reply(409)
      const tree = list(this.files), etag = `"${hash(JSON.stringify(tree))}"`
      return h['If-None-Match'] === etag ? reply(304) : reply(200, { tree }, { etag })
    }
    if (path === `${R}/git/ref/heads/main`) return this.history.length ? reply(200, { object: { sha: 'head' } }) : reply(409)
    if (what === `POST ${R}/git/trees`) { const id = `t${++this.n}`; this.trees.set(id, new Map((body.tree as { path: string; content: string }[]).map((f) => [f.path, String.fromCharCode(...new TextEncoder().encode(f.content))]))); return reply(201, { sha: id }) }
    if (what === `POST ${R}/git/commits`) { const id = `c${++this.n}`; this.commits.set(id, { tree: body.tree as string, parents: body.parents as string[] }); return reply(201, { sha: id }) }
    if (what === `PATCH ${R}/git/refs/heads/main`) { this.before?.(what); const c = this.commits.get(body.sha as string)!; if (body.force !== true) return reply(422); this.files = new Map(this.trees.get(c.tree)); if (!c.parents.length) this.history = []; this.save(); return reply(200) }
    const ct = /git\/trees\/(c\d+)\?recursive=1$/.exec(path)
    if (ct) return reply(200, { tree: list(this.trees.get(this.commits.get(ct[1]!)!.tree)!) })
    const blob = /git\/blobs\/(.+)$/.exec(path)
    if (blob) { const c = [...this.files.values()].find((x) => hash(x) === blob[1]); return c === undefined ? reply(404) : reply(200, Uint8Array.from(c, (x) => x.charCodeAt(0))) }
    const put = /contents\/(.+)$/.exec(path)
    if (put) {
      this.before?.(what)
      const cur = this.files.get(put[1]!)
      if (init.method === 'PUT') {
        if (cur !== undefined && !body.sha) return reply(422)
        if (body.sha && (cur === undefined || body.sha !== hash(cur))) return reply(409)
        const c = atob(body.content as string)
        this.files.set(put[1]!, c); this.save()
        return reply(cur === undefined ? 201 : 200, { content: { sha: hash(c) } })
      }
      if (cur === undefined) return reply(404)
      if (body.sha !== hash(cur)) return reply(409)
      this.files.delete(put[1]!); this.save()
      return reply(200)
    }
    throw new Error('unknown request ' + what)
  }) as typeof fetch
}
