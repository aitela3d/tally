import { useEffect, useState, type ReactNode } from 'react'
import { useData } from '../app/ctx'
import { t } from '../i18n'
import { Icon } from './icons'
import { Dialog } from './kit'

/** Links in the text can be opened. A period or a bracket at the end of a sentence is not part of the link. */
export function Rich({ text }: { text: string }) {
  const out: ReactNode[] = []
  let from = 0
  for (const m of text.matchAll(/(?:https?:\/\/|www\.)[^\s<>"«»]+/gi)) {
    const url = m[0].replace(/[.,;:!?)\]}'…]+$/, '')
    out.push(text.slice(from, m.index), <a key={m.index} href={/^www/i.test(url) ? `https://${url}` : url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>{url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '')}</a>)
    from = m.index + url.length
  }
  out.push(text.slice(from))
  return <>{out}</>
}

const urls = new Map<string, string>()
function useSrc(id: string) {
  const d = useData(), [src, setSrc] = useState(urls.get(id)), rev = src ? 0 : d.store.rev
  useEffect(() => {
    if (src) return
    let off = false
    void d.store.backend.getPhoto(id).then((b) => { if (!b) return; const u = urls.get(id) ?? URL.createObjectURL(b); urls.set(id, u); if (!off) setSrc(u) }).catch(() => {})
    return () => { off = true }
  }, [d, id, src, rev])
  return src
}
export const Pic = ({ id }: { id: string }) => { const src = useSrc(id); return src ? <img src={src} alt="" /> : null }
export function Photo({ id }: { id: string }) {
  const d = useData(), p = d.store.get<'photo'>(id), src = useSrc(id), [open, setOpen] = useState(false)
  const size = p && !p.deleted ? p.payload : { w: 3, h: 2 }
  return (
    <><button type="button" className="ph" aria-label={t('photo')} style={{ aspectRatio: `${size.w} / ${size.h}` }} onClick={() => src && setOpen(true)}>{src ? <img src={src} alt="" /> : <Icon name="photo" />}</button>
      {open && src && <Dialog wide label={t('photo')} onClose={() => setOpen(false)}><img className="full" src={src} alt="" onClick={() => setOpen(false)} /></Dialog>}</>
  )
}
