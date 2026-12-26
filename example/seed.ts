import { Data } from '../src/data/data'
import { add, addMonths, dow, type Day } from '../src/rules/day'
import type { Freq, Unit } from '../src/rules/habits'
import { MemoryBackend } from '../src/store/backend'
import { Store } from '../src/store/store'
import type { Draft } from '../src/store/store'
import { EN } from './en'

/** An invented year. It lives in the memory of this page only and cannot reach real entries. */
export const NOW = Date.parse('2027-11-17T10:20:00Z')
type H = [name: string, f: Freq, from: Day, run: Day | null, today: boolean, rate: number, unit?: Unit, goal?: number]
const HABITS: H[] = [
  ['Читать 20 страниц', { k: 'day' }, '2026-11-01', '2026-11-01', true, 1], ['Тренировка', { k: 'week', n: 4 }, '2027-01-01', '2027-01-04', false, 1, 'weeks'], ['Английский', { k: 'day' }, '2027-01-01', '2027-07-13', true, 0.985],
  ['Вода, 2 литра', { k: 'day' }, '2027-01-01', '2027-09-15', true, 0.98], ['Шахматы, 3 партии', { k: 'alt' }, '2027-02-01', '2027-09-27', false, 0.7], ['Холодный душ', { k: 'day' }, '2027-09-20', '2027-10-08', true, 0.9, 'times', 100],
  ['Растяжка', { k: 'week', n: 3 }, '2027-03-01', '2027-09-13', true, 0.8, 'weeks'], ['Кубик, 10 сборок', { k: 'day' }, '2027-01-01', '2027-10-26', true, 0.96], ['10 000 шагов', { k: 'day' }, '2027-04-01', '2027-11-01', false, 0.93],
  ['Без кофе', { k: 'day' }, '2027-08-22', '2027-08-22', true, 1, 'times', 30], ['Позвонить родителям', { k: 'week', n: 1 }, '2027-01-01', '2027-04-12', false, 0.8, 'weeks'], ['Лечь до полуночи', { k: 'day' }, '2027-01-01', '2027-11-14', false, 0.9], ['Утро без телефона', { k: 'day' }, '2027-05-01', null, false, 0.92],
]
const YEAR: [string, [string, string, Day?][]][] = [
  ['cat:sport', [['🏋️', 'Жим лёжа 100 кг'], ['🏃', 'Пробежать полумарафон'], ['⚖️', 'Вес 78 кг'], ['🏊', 'Научиться плавать кролем', '2027-06-12'], ['🤸', '50 отжиманий подряд', '2027-03-03']]],
  ['cat:career', [['💼', 'Повысить ставку в полтора раза'], ['🎤', 'Выступить на конференции'], ['🤝', 'Три постоянных клиента', '2027-08-28'], ['📁', 'Портфолио из 10 проектов', '2027-05-19']]],
  ['cat:self', [['📚', 'Прочитать 24 книги'], ['🇬🇧', 'Английский до C1'], ['✍️', 'Вести дневник весь год'], ['🚗', 'Получить права', '2027-04-07']]],
  ['cat:hobby', [['♟️', 'Рейтинг 1600 в шахматах'], ['🧊', 'Кубик за 20 секунд'], ['🎸', 'Пять песен на гитаре', '2027-10-01']]],
]
const TEXT = ['name', 'title', 'text', 'what'] as const
function english(x: Draft): Draft {
  const p = { ...x.payload } as Record<string, unknown> & { texts?: { from: Day; text: string }[] }
  for (const k of TEXT) if (typeof p[k] === 'string') p[k] = EN[p[k] as string] ?? p[k]
  if (p.texts) p.texts = p.texts.map((t) => ({ ...t, text: EN[t.text] ?? t.text }))
  return { ...x, payload: p } as unknown as Draft
}
export async function example(lang: 'ru' | 'en' = 'ru', now = NOW, from = Date.now()): Promise<Data> {
  let ms = Date.parse('2026-10-31T07:00:00Z'), live = false, seed = 7, n = 0
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, clock = () => (live ? now + Date.now() - from : ms++)
  const store = new Store(new MemoryBackend(), clock), d = new Data(store, clock)
  await store.init()
  const T = '2027-11-17', drafts: Draft[] = [], put = (x: Draft) => { drafts.push(x) }, id = () => `x${n++}`
  HABITS.forEach(([name, f, start, run, today, rate, unit, goal], i) => {
    const h = id()
    put({ id: h, type: 'habit', payload: { name, from: start, unit: unit ?? 'times', terms: [{ from: start, f, ...(goal ? { goal } : {}) }], created: i } })
    const slots = f.k === 'week' ? ({ 4: [0, 1, 3, 5], 3: [0, 1, 4], 1: [6] } as Record<number, number[]>)[f.n]! : []
    for (let day = start, k = 0; day <= T; day = add(day, 1), k++) {
      const going = run !== null && day >= run
      const on = day === T ? today && (f.k !== 'week' || slots.length < 4) : f.k === 'week' ? slots.includes(dow(day)) && (going || rnd() < rate) : f.k === 'alt' ? k % 2 === 0 && (going || rnd() < rate) : going || (rnd() < rate && !(run && add(day, 1) === run) && !(run === null && add(day, 1) === T))
      if (on) put({ id: `m:${h}:${day}`, type: 'mark', payload: { habit: h, day, on: true } })
    }
  })
  let ord = 0
  for (const [cat, list] of YEAR) for (const [emoji, title, done] of list) { const half = title.includes('полумарафон'); put({ id: half ? 'half' : id(), type: 'goal', payload: { title, emoji, cat, year: '2027', ord: { year: ++ord, ...(half ? { month: 1 } : {}) }, created: ord, ...(done ? { done } : {}), ...(half ? { month: '2027-11' } : {}) } }) }
  const goal = (emoji: string, title: string, at: { month?: string; week?: string }, done?: Day) => put({ id: id(), type: 'goal', payload: { title, emoji, ...at, ord: { month: ++ord, week: ord }, created: ord, ...(done ? { done } : {}) } })
  goal('📚', 'Дочитать две книги', { month: '2027-11' }); goal('🧊', 'Кубик быстрее 24 секунд', { month: '2027-11' }); goal('🧾', 'Закрыть все счета за осень', { month: '2027-11' }); goal('♟️', 'Выучить один дебют за чёрных', { month: '2027-11' }, '2027-11-11'); goal('🦷', 'Сходить к врачам', { month: '2027-11' }, '2027-11-06')
  goal('🎤', 'Подать заявку на конференцию', { month: '2027-10' }); goal('🧹', 'Разобрать балкон', { month: '2027-10' }); goal('🧳', 'Отпуск без ноутбука', { month: '2027-07' }, '2027-07-31'); goal('📷', 'Снять 28 кадров за месяц', { month: '2027-02' }, '2027-02-28')
  goal('🏃', 'Длинная пробежка 18 км', { week: '2027-11-15' }); goal('📁', 'Первый экран портфолио', { week: '2027-11-15' }); goal('📖', 'Дочитать «Мастера и Маргариту»', { week: '2027-11-15' }); goal('🧾', 'Отправить счёт за октябрь', { week: '2027-11-15' }, '2027-11-16'); goal('🚗', 'Продлить страховку', { week: '2027-11-08' })
  const entry = (day: Day, text: string, photos?: string[]) => put({ id: id(), type: 'entry', payload: { goal: 'half', text, day, at: Date.parse(day), ...(photos ? { photos } : {}) } })
  entry('2027-11-14', 'Пробежал 17 км за 1 час 48 минут. Колено спокойно, темп держал ровный. В следующий раз взять воду.'); entry('2027-11-02', 'План на ноябрь: три пробежки в неделю, длинная в воскресенье.\nhttps://example.com/plan-21-km'); entry('2027-10-21', 'Новый маршрут, 12 км. Подъём в середине, дальше ровно.', ['pic1']); entry('2027-09-05', 'Первые 10 км без остановки.')
  put({ id: 'pic1', type: 'photo', payload: { goal: 'half', w: 900, h: 600 } })
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = 900; c.height = 600
  const sky = g.createLinearGradient(0, 0, 0, 600); sky.addColorStop(0, '#5B7A86'); sky.addColorStop(0.55, '#D9B88F'); sky.addColorStop(1, '#3B4A3C'); g.fillStyle = sky; g.fillRect(0, 0, 900, 600)
  for (let k = 0; k < 3; k++) { g.fillStyle = ['#55685F', '#3A4B42', '#24302A'][k]!; g.beginPath(); g.moveTo(0, 600); for (let x = 0; x <= 900; x += 10) g.lineTo(x, 330 + k * 75 + Math.sin(x / (90 + k * 40) + k * 2) * (34 - k * 6)); g.lineTo(900, 600); g.fill() }
  await store.backend.putPhoto('pic1', await new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), 'image/jpeg', 0.85)))
  ;['Купить беговые кроссовки', 'Пробежать 5 км без остановки', 'Пробежать 10 км', 'Найти забег и записаться', 'Пробежать 15 км', 'Пробежать 18 км', 'Проверить питание на длинной', 'Неделя отдыха перед стартом'].forEach((text, i) => put({ id: id(), type: 'step', payload: { goal: 'half', text, done: i < 5, ord: i } }))
  const task = (day: Day, kind: 'do' | 'text', text: string, done = false) => put({ id: id(), type: 'task', payload: { day, kind, text, ord: ++ord, ...(done ? { done } : {}) } })
  const rep = (text: string, every: 'week' | 'month', start: Day, skip: Day[]) => { const r = id(); put({ id: r, type: 'rep', payload: { texts: [{ from: start, text }], every, from: start, ord: ++ord } }); for (let day = start; day < T; day = every === 'week' ? add(day, 7) : addMonths(day, 1)) if (!skip.includes(day)) put({ id: `r:${r}:${day}`, type: 'task', payload: { day, kind: 'do', text, done: true, ord, rep: r } }) }
  rep('Полить цветы', 'week', '2027-09-01', ['2027-10-27']); rep('Разобрать стол', 'week', '2027-09-07', ['2027-10-05']); rep('Оплатить интернет', 'month', '2027-01-15', [])
  task('2027-11-15', 'do', 'Отправить макеты на согласование', true); task('2027-11-15', 'text', 'Новый зал на Абая открыт до 23:00, вечером почти пусто.')
  task('2027-11-16', 'do', 'Забрать куртку из химчистки', true); task('2027-11-16', 'do', 'Продлить страховку на машину'); task('2027-11-16', 'text', 'Встреча прошла хорошо. Смету попросили прислать до пятницы, без скидок.')
  task(T, 'do', 'Отправить счёт за октябрь', true); task(T, 'do', 'Купить билеты в Алматы на 3 декабря', true); task(T, 'text', 'Созвон перенесли на четверг, 15:00. Взять с собой смету и два варианта сроков.'); task(T, 'do', 'Записаться к стоматологу'); task(T, 'do', 'Доделать первый экран портфолио')
  task('2027-11-18', 'do', 'Созвон по смете, 15:00'); task('2027-11-18', 'do', 'Забрать посылку'); task('2027-11-19', 'do', 'Отправить смету'); task('2027-11-21', 'do', 'Длинная пробежка, 18 км'); task('2027-11-05', 'do', 'Позвонить в банк')
  const memo = (folder: string, day: Day, text: string) => put({ id: id(), type: 'memo', payload: { folder, text, day, at: Date.parse(day) } })
  memo('f:thoughts', '2027-11-16', 'Если задача лежит три дня, дело не во времени. Она просто слишком большая: надо разрезать.'); memo('f:thoughts', '2027-11-09', 'Утром без телефона голова ясная часа на два дольше. Проверил уже раз десять.'); memo('f:thoughts', '2027-10-30', 'Лучше взять меньше и сделать дорого, чем много и средне.'); memo('f:thoughts', '2027-10-12', 'Скучно не тогда, когда мало дел, а когда они все одинаковые.')
  memo('f:quotes', '2027-11-11', 'Делай что должно, и будь что будет.'); memo('f:quotes', '2027-10-03', 'Тише едешь, дальше будешь.'); memo('f:ideas', '2027-11-08', 'Серия рендеров часовых механизмов крупным планом, свет только сбоку.'); memo('f:ideas', '2027-10-22', 'Записать разбор одной работы от эскиза до финала.')
  for (let day = '2027-01-01'; day <= T; day = add(day, 1)) { const late = dow(day) >= 5 ? 55 : 0, r = (a: number) => (Math.round((a + 1080) / 5) * 5) % 1440; if (day !== '2027-11-14') put({ id: `s:${day}`, type: 'sleep', payload: { day, bed: r(335 + late + (rnd() - 0.5) * 90), up: r(795 + late * 1.2 + (rnd() - 0.5) * 60) } }) }
  const cash = (kind: 'in' | 'out' | 'owe' | 'lent', cur: 'KZT' | 'USD', sum: number, what: string, day: Day) => put({ id: id(), type: 'money', payload: { kind, cur, sum, what, day, at: ++ord } })
  cash('in', 'KZT', 450000, 'Проект, первая часть', '2027-11-10'); cash('in', 'USD', 320, 'Рендеры', '2027-11-12'); cash('out', 'KZT', 28900, 'Кроссовки', '2027-11-08'); cash('out', 'KZT', 6490, 'Интернет', '2027-11-15'); cash('owe', 'KZT', 40000, 'Марату', '2027-11-03'); cash('lent', 'USD', 50, 'Дане', '2027-10-20')
  put({ id: 'set:money', type: 'setting', payload: { key: 'money', value: true } })
  store.putAll(lang === 'en' ? drafts.map(english) : drafts)
  d.bin(d.memos('f:ideas')[1]!.id, 'memo')
  live = true
  return d
}
