import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { motionOn } from '../app/prefs'

const HOLD = 260, SLOP = 6
/**
 * Reordering with a mouse and a finger: lists and tiles, within a group or between groups.
 * The mouse drags at once, a finger after a short hold, so that scrolling still works.
 */
export function useDrag(onDrop: (id: string, before: string | null, group: string) => void) {
  const [at, setAt] = useState<{ id: string; group: string; before: string | null } | null>(null)
  const live = useRef(at), box = useRef<HTMLDivElement>(null), blocked = useRef(0), drop = useRef(onDrop)
  drop.current = onDrop
  live.current = at
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => () => stop.current?.(), [])

  // Neighbors make room smoothly.
  const rects = useRef(new Map<string, DOMRect>())
  useLayoutEffect(() => {
    const next = new Map<string, DOMRect>()
    box.current?.querySelectorAll<HTMLElement>('[data-sid]').forEach((e) => {
      const r = e.getBoundingClientRect(), old = rects.current.get(e.dataset.sid!)
      next.set(e.dataset.sid!, r)
      if (at && old && motionOn() && (Math.abs(old.left - r.left) > 1 || Math.abs(old.top - r.top) > 1)) e.animate([{ transform: `translate(${old.left - r.left}px, ${old.top - r.top}px)` }, { transform: 'none' }], { duration: 170, easing: 'cubic-bezier(.2,.7,.3,1)' })
    })
    rects.current = at ? next : new Map()
  }, [at])

  const begin = (id: string, group: string, el: HTMLElement, sx: number, sy: number) => {
    const r = el.getBoundingClientRect(), ghost = el.cloneNode(true) as HTMLElement
    ghost.removeAttribute('data-sid')
    ghost.classList.add('ghost')
    Object.assign(ghost.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` })
    ;(el.closest('dialog') ?? document.body).append(ghost)
    const ids = siblings(group)
    setAt({ id, group, before: ids[ids.indexOf(id) + 1] ?? null })
    const pane = scroller(el)
    let y = sy, x = sx, raf = 0
    const place = () => {
      ghost.style.transform = `translate(${x - sx}px, ${y - sy}px)`
      const over = document.elementFromPoint(x, y), item = over?.closest<HTMLElement>('[data-sid]'), g = over?.closest<HTMLElement>('[data-group]'), cur = live.current
      if (!cur || !g || !box.current?.contains(g)) return
      const to = g.dataset.group!
      if (!item) { if (to !== cur.group) setAt({ id, group: to, before: null }); return }
      const target = item.dataset.sid!
      // A neighbor is still on its way: wait, or it would yield twice and everything would jump back.
      if (target === id || item.getAnimations().length) return
      const list = siblings(to), a = list.indexOf(id), b = list.indexOf(target)
      const r = item.getBoundingClientRect(), half = r.top + r.height / 2
      // In a list the place changes past the middle of the neighbor: rows differ in height.
      if (a !== -1 && r.width > g.clientWidth * 0.6 && (a < b ? y < half : y > half)) return
      const before = a !== -1 && a < b ? list[b + 1] ?? null : target
      if (before !== cur.before || to !== cur.group) setAt({ id, group: to, before })
    }
    const roll = () => {
      const p = pane.getBoundingClientRect(), v = y < p.top + 56 ? y - p.top - 56 : y > p.bottom - 56 ? y - p.bottom + 56 : 0
      if (v) pane.scrollTop += v / 5
      place()
      raf = requestAnimationFrame(roll)
    }
    raf = requestAnimationFrame(roll)
    return { move: (nx: number, ny: number) => { x = nx; y = ny; place() }, end: (ok: boolean) => { cancelAnimationFrame(raf); ghost.remove(); blocked.current = Date.now(); const c = live.current; setAt(null); if (ok && c) drop.current(c.id, c.before, c.group) } }
  }
  const siblings = (group: string) => [...(box.current?.querySelectorAll<HTMLElement>(`[data-group="${CSS.escape(group)}"] [data-sid]`) ?? [])].map((e) => e.dataset.sid!)

  const onPointerDown = (id: string, group: string) => (e: RPointerEvent<HTMLElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button, a, input, textarea, [data-nodrag]')) return
    const el = e.currentTarget, sx = e.clientX, sy = e.clientY, touch = e.pointerType !== 'mouse', pid = e.pointerId
    let d: ReturnType<typeof begin> | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    const start = (x: number, y: number) => { d = begin(id, group, el, sx, sy); d.move(x, y) }
    const move = (v: PointerEvent) => {
      if (v.pointerId !== pid) return
      if (d) { d.move(v.clientX, v.clientY); return }
      if (Math.hypot(v.clientX - sx, v.clientY - sy) > SLOP) { if (touch) finish(false); else start(v.clientX, v.clientY) }
    }
    const up = (v: PointerEvent) => { if (v.pointerId === pid) finish(true) }
    const cancel = (v: PointerEvent) => { if (v.pointerId === pid) finish(false) }
    const key = (v: KeyboardEvent) => { if (v.key === 'Escape' && d) { v.stopPropagation(); finish(false) } }
    // The page does not scroll while something is in hand.
    const still = (v: TouchEvent) => { if (d) v.preventDefault() }
    const finish = (ok: boolean) => {
      clearTimeout(timer)
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel); removeEventListener('keydown', key, true); removeEventListener('touchmove', still)
      stop.current = null
      const x = d
      d = null
      x?.end(ok)
    }
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', cancel); addEventListener('keydown', key, true); addEventListener('touchmove', still, { passive: false })
    stop.current = () => finish(false)
    if (touch) timer = setTimeout(() => start(sx, sy), HOLD)
  }
  return {
    box,
    /** The order as it will be if released now. */
    order: <T extends { id: string }>(group: string, items: readonly T[], all: readonly T[]): T[] => {
      if (!at) return [...items]
      const rest = items.filter((x) => x.id !== at.id), me = all.find((x) => x.id === at.id)
      if (at.group !== group || !me) return rest
      const i = at.before === null ? rest.length : rest.findIndex((x) => x.id === at.before)
      rest.splice(i < 0 ? rest.length : i, 0, me)
      return rest
    },
    bind: (id: string, group: string) => ({ 'data-sid': id, 'data-held': at?.id === id || undefined, onPointerDown: onPointerDown(id, group), onClickCapture: (e: { stopPropagation(): void; preventDefault(): void }) => { if (Date.now() - blocked.current < 250) { e.stopPropagation(); e.preventDefault() } } }),
    dragging: at !== null,
  }
}
const scroller = (el: HTMLElement): HTMLElement => el.closest<HTMLElement>('[data-scroll]') ?? document.documentElement
