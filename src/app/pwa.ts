/** A new version on the iPhone waits until it is accepted or the app is closed. */
let install: (() => void) | null = null
const subs = new Set<() => void>()
export const update = { get: () => install, sub: (f: () => void) => { subs.add(f); return () => { subs.delete(f) } } }
if (!__MAC__ && typeof navigator !== 'undefined' && 'serviceWorker' in navigator && import.meta.env.PROD) {
  void import('virtual:pwa-register').then(({ registerSW }) => {
    const go = registerSW({
      onNeedRefresh: () => { install = () => void go(true); subs.forEach((f) => f()) },
      onRegisteredSW: (_url, reg) => {
        let at = Date.now()
        document.addEventListener('visibilitychange', () => { if (!reg || document.visibilityState !== 'visible' || Date.now() - at < 3_600_000) return; at = Date.now(); void reg.update().catch(() => {}) })
      },
    })
  }).catch(() => {})
}
