const GAP = 16
/** The iPhone does not shrink the page for the keyboard, it pushes the top off the screen. So the height is managed here: everything fits above the keyboard. */
export function watchKeyboard() {
  const v = window.visualViewport, root = document.documentElement
  if (__MAC__ || !v) return
  let open = false
  // scrollIntoView also moves the page under a dialog, so only the parent of the field is scrolled.
  const show = () => {
    const el = document.activeElement, box = el?.closest<HTMLElement>('dialog, .main')
    if (!open || !el || !box || el === box) return
    const r = el.getBoundingClientRect(), b = box.getBoundingClientRect(), top = b.top + GAP, end = Math.min(b.bottom, v.height) - GAP
    if (r.height > end - top) return // the field is taller than the screen: the iPhone follows the caret itself
    if (r.bottom > end) box.scrollTop += r.bottom - end
    else if (r.top < top) box.scrollTop -= top - r.top
  }
  const fit = () => {
    if (Math.abs(v.scale - 1) > 0.01) return // the page is pinch-zoomed
    const now = root.clientHeight - v.height > 120, was = open
    open = now
    if (now) { root.dataset.kb = ''; root.style.setProperty('--vh', `${Math.round(v.height)}px`) }
    else if (was) { delete root.dataset.kb; root.style.removeProperty('--vh') }
    if (window.scrollY !== 0 || v.offsetTop > 0) window.scrollTo(0, 0)
    if (now && !was) requestAnimationFrame(show)
  }
  v.addEventListener('resize', fit)
  v.addEventListener('scroll', fit)
  document.addEventListener('focusin', () => requestAnimationFrame(show))
  // A to-do was added and the list grew: the field must not slip under the keyboard.
  for (const e of ['keyup', 'input', 'click']) document.addEventListener(e, () => { if (open) requestAnimationFrame(show) })
}
