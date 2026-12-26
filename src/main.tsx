import { createRoot } from 'react-dom/client'
import { App, Trouble } from './app/App'
import { leaving } from './app/ctx'
import { loadPrefs, setOnLook } from './app/prefs'
import { wakeSound } from './app/sound'
import { Data } from './data/data'
import { IdbBackend } from './store/backend'
import { MacBackend, bridge, native } from './store/mac'
import { NewerDataError, Store } from './store/store'
import { makeSync, type SyncEngine } from './sync/engine'
import { update } from './app/pwa'
import { watchKeyboard } from './ui/keyboard'
import './ui/styles.css'

watchKeyboard()
const root = createRoot(document.getElementById('root')!)
async function start() {
  const mac = bridge() !== null
  const store = new Store(mac ? new MacBackend() : new IdbBackend()), data = new Data(store)
  try { await store.init(mac ? undefined : 'tally') } catch (e) {
    console.error(e)
    root.render(<Trouble newer={e instanceof NewerDataError} noStore={!mac && typeof indexedDB === 'undefined'} />)
    return
  }
  loadPrefs(store)
  let sync: SyncEngine | null = null
  if (mac) {
    setOnLook((dark, lang) => { void native('look', { dark, lang }).catch(() => {}) })
    // The app closes only after everything is on the disk.
    ;(window as unknown as { tallyFlush: () => Promise<boolean> }).tallyFlush = async () => { leaving(); const ok = await store.flush(); if (ok && sync?.view().waiting) await Promise.race([sync.sync({ pushOnly: true, force: true }), new Promise((r) => setTimeout(r, 4000))]); return ok }
    addEventListener('mousedown', (e) => { if (e.button === 0 && e.clientY < 40 && !(e.target as Element).closest('button, a, input, textarea, select, [data-sid], dialog')) void native('drag', { twice: e.detail === 2 }) })
  } else void navigator.storage?.persist?.().catch(() => {})
  wakeSound()
  sync = await makeSync(data)
  for (const e of ['pagehide', 'visibilitychange']) addEventListener(e, () => { if (document.visibilityState === 'hidden' || e === 'pagehide') leaving(); void store.flush() })
  // A long press and the right button do not show the browser menu, except in fields and on selected text.
  addEventListener('contextmenu', (e) => { if (!(e.target as Element).closest('input, textarea, a') && !String(getSelection())) e.preventDefault() })
  root.render(<App world={{ data, sync }} update={update} />)
}
void start()
