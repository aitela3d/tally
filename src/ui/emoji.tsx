import { useEffect, useMemo, useState } from 'react'
import { noteEmoji, usePrefs } from '../app/prefs'
import { t } from '../i18n'

type Row = [string, string, string]
let all: Row[][] | null = null
const FIRST = ['🏃', '💪', '🏊', '🚴', '🧘', '♟️', '🧩', '📚', '🎓', '🧠', '💼', '💻', '💰', '✍️', '🎸', '🎨', '📷', '🌍', '✈️', '🏔️', '🏠', '🚗', '❤️', '👨‍👩‍👧', '🥗', '😴', '🚭', '🦷', '🌱', '⭐']
/** A large set with search in both languages. The ones used most come first. */
export function EmojiPick({ onPick }: { onPick: (e: string) => void }) {
  const p = usePrefs(), [rows, setRows] = useState(all), [q, setQ] = useState('')
  useEffect(() => { if (!all) void import('./emoji.json').then((m) => { all = m.default as Row[][]; setRows(all) }) }, [])
  const found = useMemo(() => { const w = q.trim().toLowerCase().replace(/ё/g, 'е').split(/\s+/).filter(Boolean); return w.length && rows ? rows.flat().filter((r) => w.every((x) => ` ${r[1]} ${r[2]}`.includes(` ${x}`))).map((r) => r[0]) : null }, [q, rows])
  const often = [...p.emoji, ...FIRST.filter((e) => !p.emoji.includes(e))].slice(0, 30)
  const grid = (list: readonly string[], key: string | number) => <div key={key} className="eg">{list.map((e) => <button key={e} type="button" onClick={() => { noteEmoji(e); onPick(e) }}>{e}</button>)}</div>
  return <div className="emo"><input className="inp" type="search" value={q} placeholder={t('find')} aria-label={t('find')} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault() }} /><div className="ebox" data-scroll>{found ? grid(found, 'q') : <><small>{t('often')}</small>{grid(often, 'often')}{rows?.map((g, i) => grid(g.map((r) => r[0]), i))}</>}</div></div>
}
