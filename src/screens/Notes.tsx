import { useRef, useState } from 'react'
import { useCommand, useData, useDraft, useKept } from '../app/ctx'
import { play, playDid } from '../app/sound'
import { date, named, t } from '../i18n'
import { Icon } from '../ui/icons'
import { Area, Btn, Empty, Head, Main, Seg, toast } from '../ui/kit'
import { Rich } from '../ui/rich'
import { EditText, NameForm } from './Goals'

export function Notes() {
  const d = useData(), today = d.today(), folders = d.folders(), [saved, setAt] = useKept('n:at', ''), at = folders.some((f) => f.id === saved) ? saved : folders[0]?.id
  const [text, setText] = useDraft('memo', ''), [edit, setEdit] = useState<string | null>(null), [form, setForm] = useState<{ id?: string } | null>(null), box = useRef<HTMLDivElement>(null)
  useCommand('new', () => box.current?.querySelector('textarea')?.focus())
  const save = () => { if (at && playDid(d.saveMemo(at, text))) setText(undefined) }
  const list = at ? d.memos(at) : []
  return (
    <Main more><Head title={t('notes')} />
      <div className="nt-tabs">{at && <Seg label={t('notes')} value={at} options={folders.map((f) => [f.id, named(f)] as const)} onChange={(v) => { setAt(v); setEdit(null) }} />}{at && <button type="button" className="ib" aria-label={t('edit')} title={t('edit')} onClick={() => setForm({ id: at })}><Icon name="edit" /></button>}<button type="button" className="ib" aria-label={t('newFolder')} title={t('newFolder')} onClick={() => setForm({})}><Icon name="plus" /></button></div>
      {at && <div className="box compose solo" ref={box}><Area value={text} placeholder={t('note')} aria-label={t('note')} onChange={(e) => setText(e.target.value)} onKeyUp={(e) => { if (e.key === 'Enter' && e.metaKey) save() }} />{text.trim() && <Btn kind="pri" onClick={save}>{t('save')}</Btn>}</div>}
      {list.length ? <div className="notes">{list.map((n) => (
        <article key={n.id} className="note" onClick={() => { if (!String(getSelection())) setEdit(n.id) }}>{edit === n.id ? <EditText value={n.text} save={(s) => d.saveMemo(n.folder, s, n.id)} onClose={() => setEdit(null)} onDelete={() => { d.bin(n.id, 'memo'); void play('undo'); setEdit(null); toast(t('inBin'), { label: t('restore'), run: () => { d.putBack(n.id); void play('add') } }) }} /> : <p><Rich text={n.text} /></p>}<time>{date(n.day, today)}</time></article>
      ))}</div> : <Empty icon="notes">{t('noNotes')}</Empty>}
      {form && <NameForm type="folder" {...form} onClose={() => setForm(null)} onSaved={setAt} />}</Main>
  )
}
