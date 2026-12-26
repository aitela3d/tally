import { createRoot } from 'react-dom/client'
import { App } from '../src/app/App'
import { loadPrefs, setPrefs, type Prefs } from '../src/app/prefs'
import { wakeSound } from '../src/app/sound'
import '../src/ui/styles.css'
import { example } from './seed'

const q = new URLSearchParams(location.search)
const lang = q.get('lang') === 'en' ? 'en' : 'ru', data = await example(lang)
loadPrefs(data.store)
setPrefs({ lang, theme: (q.get('theme') ?? 'dark') as Prefs['theme'], ...(q.get('accent') ? { accent: q.get('accent') as Prefs['accent'] } : {}) })
wakeSound()
Object.assign(window, { data, setPrefs })
createRoot(document.getElementById('root')!).render(<App world={{ data, sync: null }} update={{ get: () => null, sub: () => () => {} }} />)
