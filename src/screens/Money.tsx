import { useState } from 'react'
import { useCommand, useData, useKept } from '../app/ctx'
import { play, playDid, playToggle } from '../app/sound'
import { date, getLang, group, monthName, t, type Key } from '../i18n'
import { keyOf, shift } from '../rules/day'
import { CURRENCIES, type Currency, type MoneyKind } from '../store/types'
import { AddBtn, Btn, DateField, Dialog, Empty, Field, Form, Head, Main, Seg, Step, Tick, toast } from '../ui/kit'

const SIGN: Record<Currency, string> = { KZT: '₸', USD: '$', EUR: '€' }
const NAME: Record<MoneyKind, Key> = { in: 'kIn', out: 'kOut', owe: 'kOwe', lent: 'kLent' }
const cash = (n: number, c: Currency) => (getLang() === 'en' && c !== 'KZT' ? `${SIGN[c]}${group(n)}` : `${group(n)}\u00a0${SIGN[c]}`)

export function Money() {
  const d = useData(), today = d.today(), all = d.money(), [month, setMonth] = useKept(`m:at:${keyOf('month', today)}`, keyOf('month', today)), [form, setForm] = useState<{ id?: string } | null>(null)
  useCommand('new', () => setForm({}))
  const debts = all.filter((x) => x.kind === 'owe' || x.kind === 'lent'), flow = all.filter((x) => (x.kind === 'in' || x.kind === 'out') && x.day.slice(0, 7) === month)
  const sums = (list: typeof all, kind: MoneyKind) => CURRENCIES.flatMap((c) => { const a = list.filter((x) => x.cur === c && x.kind === kind && !x.paid); return a.length ? [cash(a.reduce((s, x) => s + x.sum, 0), c)] : [] })
  const total = (list: typeof all, kind: MoneyKind, k: Key) => { const s = sums(list, kind); return <div className="num"><span>{t(k)}</span>{s.length ? s.map((x) => <p key={x}><b>{x}</b></p>) : <p><b>0</b></p>}</div> }
  const row = (x: (typeof all)[number]) => {
    const debt = x.kind === 'owe' || x.kind === 'lent'
    return <div key={x.id} className={`lg mo ${debt ? 'debt' : ''} ${x.paid ? 'paid' : ''}`} onClick={() => setForm({ id: x.id })}>{debt && <Tick small state={x.paid ? 'on' : 'open'} label={t('pay')} onClick={() => playToggle(d.togglePaid(x.id))} />}<button type="button" className="lg-t">{x.what || t(NAME[x.kind])}</button><span className="lg-k">{debt ? t(NAME[x.kind]) : date(x.day, today)}</span><b className={x.kind}>{x.kind === 'in' || x.kind === 'lent' ? '+' : '−'}{cash(x.sum, x.cur)}</b></div>
  }
  return (
    <Main keep="money" more><Head title={t('money')}><AddBtn label={t('mNew')} onClick={() => setForm({})} /></Head>
      <Step title={monthName(month)} onMove={(n) => setMonth(shift('month', month, n))} />
      <section className="box nums two2">{total(flow, 'in', 'mIn')}{total(flow, 'out', 'mOut')}</section>
      {flow.length ? <div className="box log">{flow.map(row)}</div> : <Empty icon="money">{t('noMoney')}</Empty>}
      {debts.length > 0 && <section className="cat"><h2>{t('mDebts')}</h2><section className="box nums two2">{total(debts, 'owe', 'mOwe')}{total(debts, 'lent', 'mLent')}</section><div className="box log">{[...debts].sort((a, b) => +!!a.paid - +!!b.paid).map(row)}</div></section>}
      {form && <MoneyForm {...form} onClose={() => setForm(null)} />}
    </Main>
  )
}
function MoneyForm({ id, onClose }: { id?: string; onClose: () => void }) {
  const d = useData(), today = d.today(), all = d.money(), x = all.find((i) => i.id === id)
  const [kind, setKind] = useState<MoneyKind>(x?.kind ?? 'out'), [cur, setCur] = useState<Currency>(x?.cur ?? all[0]?.cur ?? 'KZT'), [sum, setSum] = useState(x ? String(x.sum).replace('.', ',') : ''), [what, setWhat] = useState(x?.what ?? ''), [day, setDay] = useState(x?.day ?? today)
  const save = () => { const n = Number(sum.replace(/[\s\u00a0]/g, '').replace(',', '.')); if (playDid(Number.isFinite(n) ? d.saveMoney({ kind, cur, sum: Math.round(n * 100) / 100, what, day }, id) : 'deny')) onClose() }
  const remove = () => { d.bin(id!, 'money'); void play('undo'); onClose(); toast(t('inBin'), { label: t('restore'), run: () => { d.putBack(id!); void play('add') } }) }
  const debt = kind === 'owe' || kind === 'lent'
  return (
    <Dialog label={t('mNew')} onClose={onClose}><Form title={id ? t('edit') : t('mNew')} onSubmit={save} foot={<>{id && <Btn kind="plain" className="danger" onClick={remove}>{t('del')}</Btn>}<span className="grow" /><Btn onClick={onClose}>{t('cancel')}</Btn><Btn kind="pri" type="submit">{t('save')}</Btn></>}>
      <div className="opts four">{(['out', 'in', 'owe', 'lent'] as const).map((k) => <button key={k} type="button" aria-pressed={k === kind} className={`opt ${k === kind ? 'on' : ''}`} onClick={() => setKind(k)}>{t(NAME[k])}</button>)}</div>
      <Field label={t('sum')}><div className="line pair"><input className="inp" data-focus={id ? undefined : ''} inputMode="decimal" value={sum} aria-label={t('sum')} onChange={(e) => setSum(e.target.value.replace(/[^\d.,\s]/g, '').slice(0, 16))} /><Seg label={t('cur')} value={cur} options={CURRENCIES.map((c) => [c, SIGN[c]] as const)} onChange={setCur} /></div></Field>
      <Field label={t(debt ? 'who' : 'what')}><input className="inp" value={what} maxLength={120} aria-label={t(debt ? 'who' : 'what')} onChange={(e) => setWhat(e.target.value)} /></Field>
      <Field label={t('when')}><DateField label={t('when')} value={day} today={today} max={today} onChange={setDay} /></Field>
    </Form></Dialog>
  )
}
