import { useData } from '../app/ctx'
import { play } from '../app/sound'
import type { BinItem } from '../data/data'
import { date, t, type Key } from '../i18n'
import { Btn, Empty, Head, Main, confirm } from '../ui/kit'

const KIND: Partial<Record<BinItem['type'], Key>> = { habit: 'tHabit', goal: 'tGoal', task: 'tTask', rep: 'tRep', entry: 'tEntry', step: 'tStep', memo: 'tMemo', money: 'tMoney' }
export function Bin() {
  const d = useData(), today = d.today(), list = d.trash()
  const erase = (ids: string[]) => confirm({ title: t('eraseT'), text: t('eraseB'), yes: t('erase1'), red: true, run: () => { d.erase(ids); void play('undo') } })
  return (
    <Main keep="bin" more><Head title={t('bin')}>{list.length > 0 && <Btn onClick={() => erase(list.map((x) => x.id))}>{t('binClear')}</Btn>}</Head>
      {list.length ? <div className="box log">{list.map((x) => (
        <div key={x.id} className="lg bi"><div><p className="lg-t">{x.emoji ? `${x.emoji} ` : ''}{x.title || t('photo')}</p><p className="lg-k">{t(KIND[x.type]!)}{x.within ? ` · ${x.within}` : ''}{x.day ? ` · ${date(x.day, today)}` : ''}</p></div><Btn onClick={() => { d.putBack(x.id); void play('add') }}>{t('restore')}</Btn><Btn kind="plain" className="danger" onClick={() => erase([x.id])}>{t('erase')}</Btn></div>
      ))}</div> : <Empty icon="bin">{t('binEmpty')}</Empty>}</Main>
  )
}
