import { go, useData, useKept, useWide } from '../app/ctx'
import type { JarItem } from '../data/data'
import { date, t, unitWord } from '../i18n'
import { Badge, Icon } from '../ui/icons'
import { Empty, Head, Main, Seg } from '../ui/kit'

type Span = 'month' | 'year' | 'all'
const daily = (x: JarItem) => x.kind === 'passed' || (x.unit === 'times' && x.days === x.count)
const num = (x: JarItem) => (x.kind === 'passed' ? x.days! : x.count!)
const word = (x: JarItem) => unitWord(num(x), x.kind === 'passed' ? 'times' : x.unit!, daily(x))

export function Jar() {
  const d = useData(), wide = useWide(), today = d.today(), [span, setSpan] = useKept<Span>('j:span', 'month'), all = d.jar(), top = d.best().slice(0, 3), years = all.filter((x) => x.kind === 'year')
  const list = all.filter((x) => span === 'all' || x.day.slice(0, span === 'year' ? 4 : 7) === today.slice(0, span === 'year' ? 4 : 7))
  const open = (x: JarItem) => { if (x.open) go(x.kind === 'year' || x.kind === 'month' ? 'goals' : 'habits', x.src) }
  const act = (x: JarItem) => (x.open ? { role: 'button', tabIndex: 0, onClick: () => open(x), onKeyDown: (e: { key: string }) => { if (e.key === 'Enter') open(x) } } : {})
  const kind = (x: JarItem) => (x.kind === 'year' ? t('kYear') : x.kind === 'month' ? t('kMonth') : x.kind === 'passed' ? `${t('kPassed')}, ${num(x)} ${word(x)}` : `${t('kRun')} ${num(x)} ${word(x)}`)
  return (
    <Main keep="jar"><Head title={t('jar')} />
      {!all.length && <Empty icon="jar">{t('noJar')}</Empty>}
      {top.length > 0 && <section className="cat"><h2>{t('longest')}</h2><div className="tops">{top.map((x) => <div key={x.key} className={`top ${x.open ? '' : 'shut'}`} {...act(x)}><Badge days={x.days!} size={wide ? 64 : 52} /><div><p className="big"><b>{num(x)}</b> <i>{word(x)}</i></p><p className="nm">{x.title}</p><small>{x.live ? t('going') : date(x.day, today)}</small></div></div>)}</div></section>}
      {years.length > 0 && <section className="cat"><h2>{t('yearGoals')}<span>{years.length}</span></h2><div className="goals">{years.map((x) => <div key={x.key} className={`goal on ${x.open ? '' : 'shut'}`} {...act(x)}><div className="g-top"><span className="g-n"><Icon name="check" /></span><span className="g-e">{x.emoji}</span></div><p>{x.title}</p><small>{date(x.day, today)}</small></div>)}</div></section>}
      {all.length > 0 && <section className="cat"><div className="boxh"><h2>{t('achievements')}</h2><Seg label={t('achievements')} value={span} options={[['month', t('month')], ['year', t('year')], ['all', t('all')]]} onChange={setSpan} /></div>
        <div className="box log">{list.length ? list.map((x) => <div key={x.key} className={`lg ${x.open ? '' : 'shut'}`} {...act(x)}><span className="lg-i">{x.days ? <Badge days={x.days} size={26} /> : x.emoji || <Icon name="check" />}</span><span className="lg-t">{x.title}</span><span className="lg-k">{kind(x)}</span><time>{x.live ? t('going') : date(x.day, today)}</time></div>) : <p className="muted none">{t('noneYet')}</p>}</div></section>}
    </Main>
  )
}
