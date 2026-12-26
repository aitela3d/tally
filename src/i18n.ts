import { add, diff, dow, type Day, type Scope } from './rules/day'
import type { Freq, Unit } from './rules/habits'

export type Lang = 'ru' | 'en'
const ru = {
  habits: 'Привычки', day: 'День', goals: 'Цели', notes: 'Заметки', sleep: 'Сон', jar: 'Банка печенья', jarS: 'Банка', money: 'Деньги', bin: 'Корзина', settings: 'Настройки', more: 'Ещё',
  back: 'Назад', next: 'Вперёд', today: 'Сегодня', yesterday: 'Вчера', tomorrow: 'Завтра', save: 'Сохранить', cancel: 'Отмена', add: 'Добавить', del: 'Удалить', edit: 'Изменить', close: 'Закрыть', done: 'Сделано', mark: 'Отметить', restore: 'Вернуть', inBin: 'В корзине',
  year: 'Год', month: 'Месяц', week: 'Неделя', all: 'Всё время',
  habit: 'Привычка', newHabit: 'Новая привычка', name: 'Название', freq: 'Как часто', fDay: 'Каждый день', fAlt: 'Через день', fWeek: 'В неделю', fMonth: 'В месяц', start: 'Начало', term: 'Срок', termNone: 'Без срока', termDays: 'Дней подряд', unit: 'Считать серию', uTimes: 'В разах', uDays: 'В днях', uWeeks: 'В неделях', uMonths: 'В месяцах',
  streak: 'Серия', record: 'Рекорд', restart: 'Серия начнётся заново. Рекорд останется.', noHabits: 'Привычек пока нет', doneOf: 'сделано {a} из {b}', starts: 'с {d}', waits: 'начнётся {d}', free: 'сегодня можно пропустить', perWeek: '{a} из {b} на неделе', perMonth: '{a} из {b} в месяце', ofDays: '{a} из {b}', passedOn: 'пройдена {d}',
  taskNew: 'Дело', textNew: 'Текст', asText: 'Сделать текстом', asTask: 'Сделать делом', repeat: 'Повтор', repNo: 'Нет', repWeek: 'Каждую неделю', repMonth: 'Каждый месяц', repW: 'каждую неделю', repM: 'каждый месяц', onlyThis: 'Только это', andNext: 'И все следующие', emptyDay: 'Пусто', delRep: 'Удалить повтор?',
  goal: 'Цель', newGoal: 'Новая цель', category: 'Категория', noCat: 'Без категории', newCat: 'Новая категория', newFolder: 'Новый раздел', delCat: 'Цели останутся, но без категории.', delFolder: 'Заметки из раздела уйдут в корзину.', left: 'Осталось {n}', leftYear: 'До конца {y} года {n}, {p}%', notYet: 'Ещё не начался', notYetW: 'Ещё не началась', over: 'Прошёл', overW: 'Прошла', nOf: '{a} из {b}', missed: 'не выполнено', moveTo: 'Перенести на {k}', thisWeek: 'эту неделю', delForever: 'Удалить навсегда?', delGoalT: 'Цель, её заметки, шаги и фото сотрутся навсегда.', leaveT: 'В большем сроке цель останется.', leave: 'Убрать отсюда', toMonth: 'В {k}', toWeek: 'В неделю', noGoals: 'Целей пока нет', steps: 'Шаги', step: 'Шаг', entry: 'Новая запись', photo: 'Фото', didG: 'Выполнено', markG: 'Выполнить', emoji: 'Эмодзи', find: 'Найти', often: 'Частые', fromYear: 'цель года', fromMonth: 'цель месяца', wk: 'неделя {k}',
  'cat:sport': 'Спорт', 'cat:career': 'Карьера', 'cat:self': 'Самореализация', 'cat:hobby': 'Хобби', 'f:thoughts': 'Мысли', 'f:quotes': 'Цитаты', 'f:ideas': 'Идеи',
  note: 'Новая заметка', noNotes: 'Пока пусто', section: 'Раздел',
  bed: 'Лёг', up: 'Встал', slept: 'Сон', avgWeek: 'В среднем за неделю', avgMonth: 'В среднем за месяц', avgYear: 'В среднем за год', night: 'День', earlier: 'Раньше', noSleep: 'Записей за это время нет', h: 'ч', m: 'мин', badTime: 'Время не подходит',
  longest: 'Самые длинные серии', yearGoals: 'Цели года', achievements: 'Все достижения', kYear: 'цель года', kMonth: 'цель месяца', kPassed: 'пройдена', kRun: 'серия', noJar: 'Здесь появятся выполненные цели года и месяца, пройденные привычки и серии от 30 дней.', noneYet: 'За это время ничего', best: 'рекорд', going: 'идёт сейчас',
  mIn: 'Получено', mOut: 'Потрачено', mOwe: 'Я должен', mLent: 'Мне должны', mDebts: 'Долги', mNew: 'Новая запись', sum: 'Сумма', what: 'За что', who: 'Кому или кто', when: 'Когда', paid: 'Возвращён', pay: 'Вернули', noMoney: 'Записей пока нет', kIn: 'Доход', kOut: 'Расход', kOwe: 'Я должен', kLent: 'Мне должны', cur: 'Валюта',
  binEmpty: 'Корзина пуста', binClear: 'Очистить', erase: 'Стереть', eraseT: 'Стереть навсегда?', eraseB: 'Вернуть это будет нельзя. Достижения в банке останутся.', erase1: 'Стереть навсегда', tHabit: 'привычка', tGoal: 'цель', tTask: 'дело', tRep: 'повтор', tEntry: 'запись', tStep: 'шаг', tMemo: 'заметка', tMoney: 'деньги',
  sLook: 'Вид', lang: 'Язык', theme: 'Тема', dark: 'Тёмная', light: 'Светлая', system: 'Как в системе', accent: 'Акцент', own: 'Свой', hue: 'Тон', sat: 'Насыщенность', lum: 'Яркость', motion: 'Анимации',
  a_emerald: 'Изумрудный', a_navy: 'Тёмно-синий', a_pink: 'Бледно-розовый', a_violet: 'Фиолетовый', a_purple: 'Пурпурный', a_burgundy: 'Бордовый',
  sSound: 'Звуки', sSet: 'Набор', sFamiliar: 'Знакомый', sBrief: 'Короткий', sOff: 'Без звука', volume: 'Громкость', sTime: 'Время', zone: 'Часовой пояс', zoneT: 'Новый пояс начнёт действовать завтра.', sSections: 'Разделы', moneyOn: 'Раздел «Деньги»',
  sCopy: 'Копия', copyReady: 'Копия готова', copySave: 'Сохранить в файл', copyLoad: 'Загрузить из файла', copyT: 'Все записи и фото в одном файле', saved: 'Копия сохранена', loaded: 'Загружено: {n}', loadedNone: 'Нового в файле нет', badFile: 'Это не копия Tally', newerFile: 'Копия сделана более новой версией Tally',
  wipe: 'Удалить всё', wipeT: 'Сотрутся все записи, фото и достижения на всех твоих устройствах и в хранилище. Настройки останутся. Вернуть будет нельзя.', wipeWord: 'удалить', wipeType: 'Напечатай «{w}»', wipeCopy: 'Сначала сохранить копию', wiped: 'Всё удалено', wipeFail: 'Не получилось стереть с диска. Попробую ещё раз сам.',
  sSync: 'Синхронизация', syncT: 'Записи хранятся в твоём закрытом хранилище на GitHub.', syncKey: 'Ключ', syncRepo: 'Хранилище', syncMake: 'Создать ключ', syncHow: 'Ключ нужен только к одному хранилищу, tally-data.', syncOn: 'Подключить', syncOff: 'Отключить', syncOffT: 'Записи на этом устройстве и в хранилище останутся.', syncNow: 'Синхронизировать', syncing: 'Синхронизирую…', syncAt: 'Последний раз: {t}', syncNever: 'Ещё не было', syncWait: 'Ждёт отправки', syncOk: 'Всё на месте',
  e_offline: 'Нет интернета. Догонит само.', e_auth: 'Ключ не подходит или закончился. Создай новый.', e_missing: 'Хранилище не найдено или у ключа нет к нему доступа.', e_public: 'Это хранилище открытое. Нужно закрытое.', e_rights: 'У ключа нет права записи.', e_limit: 'GitHub просит подождать. Продолжит само.', e_newer: 'На другом устройстве более новая версия Tally. Обнови эту.', e_disk: 'Не получилось записать на диск. Повторит само.', e_other: 'GitHub не ответил. Повторит само.',
  saveError: 'Не получается записать на диск. Освободи место: записи пока держатся в памяти.', update: 'Есть новая версия', updateGo: 'Обновить', installT: 'Чтобы Tally открывалась как приложение: кнопка «Поделиться» внизу Safari, затем «На экран „Домой“».', about: 'Звуки: Material Design Sound, © Google, CC BY 4.0',
  damaged: 'Не получилось открыть записи', damagedT: 'Они не стёрты. Закрой Tally и открой снова.', newerData: 'Записи сделаны более новой версией', newerDataT: 'Обнови Tally на этом устройстве.', reload: 'Открыть снова', bigPhoto: 'Это фото не открывается', noStore: 'Safari не даёт хранить записи. Закрой частный доступ и открой Tally снова.',
}
export type Key = keyof typeof ru
const en: Record<Key, string> = {
  habits: 'Habits', day: 'Day', goals: 'Goals', notes: 'Notes', sleep: 'Sleep', jar: 'Cookie Jar', jarS: 'Jar', money: 'Money', bin: 'Trash', settings: 'Settings', more: 'More',
  back: 'Back', next: 'Forward', today: 'Today', yesterday: 'Yesterday', tomorrow: 'Tomorrow', save: 'Save', cancel: 'Cancel', add: 'Add', del: 'Delete', edit: 'Edit', close: 'Close', done: 'Done', mark: 'Mark done', restore: 'Restore', inBin: 'Moved to Trash',
  year: 'Year', month: 'Month', week: 'Week', all: 'All time',
  habit: 'Habit', newHabit: 'New habit', name: 'Name', freq: 'How often', fDay: 'Every day', fAlt: 'Every other day', fWeek: 'Per week', fMonth: 'Per month', start: 'Start', term: 'Length', termNone: 'No limit', termDays: 'Days in a row', unit: 'Count streak', uTimes: 'In times', uDays: 'In days', uWeeks: 'In weeks', uMonths: 'In months',
  streak: 'Streak', record: 'Record', restart: 'The streak will start over. The record stays.', noHabits: 'No habits yet', doneOf: '{a} of {b} done', starts: 'since {d}', waits: 'starts {d}', free: 'you can skip today', perWeek: '{a} of {b} this week', perMonth: '{a} of {b} this month', ofDays: '{a} of {b}', passedOn: 'completed {d}',
  taskNew: 'To-do', textNew: 'Text', asText: 'Make it text', asTask: 'Make it a to-do', repeat: 'Repeat', repNo: 'No', repWeek: 'Every week', repMonth: 'Every month', repW: 'every week', repM: 'every month', onlyThis: 'Only this one', andNext: 'And all that follow', emptyDay: 'Nothing here', delRep: 'Delete the repeat?',
  goal: 'Goal', newGoal: 'New goal', category: 'Category', noCat: 'No category', newCat: 'New category', newFolder: 'New section', delCat: 'The goals stay, without a category.', delFolder: 'Its notes will move to Trash.', left: '{n} left', leftYear: '{n} left in {y}, {p}%', notYet: 'Not started yet', notYetW: 'Not started yet', over: 'Over', overW: 'Over', nOf: '{a} of {b}', missed: 'not done', moveTo: 'Move to {k}', thisWeek: 'this week', delForever: 'Delete forever?', delGoalT: 'The goal with its notes, steps and photos will be erased forever.', leaveT: 'The goal stays in the longer period.', leave: 'Remove from here', toMonth: '{k}', toWeek: 'This week', noGoals: 'No goals yet', steps: 'Steps', step: 'Step', entry: 'New entry', photo: 'Photo', didG: 'Done', markG: 'Mark done', emoji: 'Emoji', find: 'Search', often: 'Frequent', fromYear: 'year goal', fromMonth: 'month goal', wk: 'week of {k}',
  'cat:sport': 'Sport', 'cat:career': 'Career', 'cat:self': 'Self-fulfilment', 'cat:hobby': 'Hobby', 'f:thoughts': 'Thoughts', 'f:quotes': 'Quotes', 'f:ideas': 'Ideas',
  note: 'New note', noNotes: 'Nothing here yet', section: 'Section',
  bed: 'To bed', up: 'Woke up', slept: 'Sleep', avgWeek: 'Average for the week', avgMonth: 'Average for the month', avgYear: 'Average for the year', night: 'Day', earlier: 'Earlier', noSleep: 'No entries for this time', h: 'h', m: 'min', badTime: 'This time does not fit',
  longest: 'Longest streaks', yearGoals: 'Year goals', achievements: 'All achievements', kYear: 'year goal', kMonth: 'month goal', kPassed: 'completed', kRun: 'streak', noJar: 'Completed year and month goals, completed habits and streaks of 30 days or more will appear here.', noneYet: 'Nothing for this time', best: 'record', going: 'still going',
  mIn: 'Received', mOut: 'Spent', mOwe: 'I owe', mLent: 'Owed to me', mDebts: 'Debts', mNew: 'New entry', sum: 'Amount', what: 'What for', who: 'Who', when: 'When', paid: 'Settled', pay: 'Settle', noMoney: 'No entries yet', kIn: 'Income', kOut: 'Expense', kOwe: 'I owe', kLent: 'Owed to me', cur: 'Currency',
  binEmpty: 'Trash is empty', binClear: 'Empty Trash', erase: 'Erase', eraseT: 'Erase forever?', eraseB: 'This cannot be undone. Achievements stay in the jar.', erase1: 'Erase forever', tHabit: 'habit', tGoal: 'goal', tTask: 'to-do', tRep: 'repeat', tEntry: 'entry', tStep: 'step', tMemo: 'note', tMoney: 'money',
  sLook: 'Look', lang: 'Language', theme: 'Theme', dark: 'Dark', light: 'Light', system: 'As in system', accent: 'Accent', own: 'Custom', hue: 'Hue', sat: 'Saturation', lum: 'Brightness', motion: 'Animations',
  a_emerald: 'Emerald', a_navy: 'Navy', a_pink: 'Pale pink', a_violet: 'Violet', a_purple: 'Purple', a_burgundy: 'Burgundy',
  sSound: 'Sounds', sSet: 'Set', sFamiliar: 'Familiar', sBrief: 'Brief', sOff: 'No sound', volume: 'Volume', sTime: 'Time', zone: 'Time zone', zoneT: 'The new time zone takes effect tomorrow.', sSections: 'Sections', moneyOn: 'Money section',
  sCopy: 'Copy', copyReady: 'The copy is ready', copySave: 'Save to a file', copyLoad: 'Load from a file', copyT: 'All entries and photos in one file', saved: 'Copy saved', loaded: 'Loaded: {n}', loadedNone: 'Nothing new in the file', badFile: 'This is not a Tally copy', newerFile: 'The copy was made by a newer version of Tally',
  wipe: 'Delete everything', wipeT: 'All entries, photos and achievements will be erased on all your devices and in the storage. Settings stay. This cannot be undone.', wipeWord: 'delete', wipeType: 'Type “{w}”', wipeCopy: 'Save a copy first', wiped: 'Everything is deleted', wipeFail: 'Could not erase from the disk. It will be tried again.',
  sSync: 'Sync', syncT: 'Entries are kept in your private storage on GitHub.', syncKey: 'Key', syncRepo: 'Storage', syncMake: 'Create a key', syncHow: 'The key needs access to one storage only, tally-data.', syncOn: 'Connect', syncOff: 'Disconnect', syncOffT: 'Entries on this device and in the storage stay.', syncNow: 'Sync now', syncing: 'Syncing…', syncAt: 'Last time: {t}', syncNever: 'Not yet', syncWait: 'Waiting to be sent', syncOk: 'Everything is in place',
  e_offline: 'No internet. It will catch up by itself.', e_auth: 'The key is wrong or has expired. Create a new one.', e_missing: 'The storage was not found, or the key has no access to it.', e_public: 'This storage is public. A private one is needed.', e_rights: 'The key is not allowed to write.', e_limit: 'GitHub asks to wait. It will continue by itself.', e_newer: 'Another device has a newer version of Tally. Update this one.', e_disk: 'Could not write to the disk. It will be tried again.', e_other: 'GitHub did not answer. It will be tried again.',
  saveError: 'Cannot write to the disk. Free some space: the entries are kept in memory for now.', update: 'A new version is ready', updateGo: 'Update', installT: 'To open Tally as an app: the Share button at the bottom of Safari, then “Add to Home Screen”.', about: 'Sounds: Material Design Sound, © Google, CC BY 4.0',
  damaged: 'The entries could not be opened', damagedT: 'They are not erased. Close Tally and open it again.', newerData: 'The entries were made by a newer version', newerDataT: 'Update Tally on this device.', reload: 'Open again', bigPhoto: 'This photo cannot be opened', noStore: 'Safari does not allow storing entries. Leave private browsing and open Tally again.',
}
const DICT = { ru, en }
let lang: Lang = 'ru'
export const setLang = (l: Lang) => { lang = l }
export const getLang = (): Lang => lang
export const t = (k: Key, v?: Record<string, string | number>): string => { const s = DICT[lang][k]; return v ? s.replace(/\{(\w+)\}/g, (_, n: string) => String(v[n] ?? '')) : s }
export const DICTS: Record<Lang, Record<Key, string>> = DICT
/** Имя встроенной категории или своё. */
export const named = (x: { id: string; name: string }): string => x.name || (x.id in ru ? t(x.id as Key) : '')

/* ---- Числа ---- */
type Forms = [string, string, string]
export function plural(n: number, r: Forms, e: [string, string]): string {
  if (lang === 'en') return n === 1 ? e[0] : e[1]
  const a = Math.abs(n) % 10, b = Math.abs(n) % 100
  return a === 1 && b !== 11 ? r[0] : a >= 2 && a <= 4 && (b < 12 || b > 14) ? r[1] : r[2]
}
export const wDays = (n: number) => plural(n, ['день', 'дня', 'дней'], ['day', 'days'])
export const nDays = (n: number) => `${n} ${wDays(n)}`
const wTimes = (n: number) => plural(n, ['раз', 'раза', 'раз'], ['time', 'times'])
/** Слово к числу серии. У ежедневной привычки раз и день одно и то же. */
export const unitWord = (n: number, u: Unit, daily: boolean) => (u === 'weeks' ? plural(n, ['неделя', 'недели', 'недель'], ['week', 'weeks']) : u === 'months' ? plural(n, ['месяц', 'месяца', 'месяцев'], ['month', 'months']) : daily ? wDays(n) : wTimes(n))
export const group = (n: number) => { const [a, b] = (Math.round(n * 100) / 100).toString().split('.'); return a!.replace(/\B(?=(\d{3})+$)/g, lang === 'ru' ? '\u00a0' : ',') + (b ? (lang === 'ru' ? ',' : '.') + b.padEnd(2, '0') : '') }

/* ---- Даты ---- */
const N = {
  ru: { m: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'], g: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'], s: ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'], d: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'], w: ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'] },
  en: { m: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], g: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], s: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], d: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], w: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] },
}
const mi = (d: string) => +d.slice(5, 7) - 1
export const WD = () => N[lang].d
export const mon3 = (m: number) => N[lang].s[m]!
export const weekday = (d: Day) => N[lang].w[dow(d)]!
export const wd = (d: Day) => N[lang].d[dow(d)]!
export const date = (d: Day, now?: Day): string => { const s = lang === 'ru' ? `${+d.slice(8)} ${N.ru.g[mi(d)]}` : `${N.en.g[mi(d)]} ${+d.slice(8)}`; return now && now.slice(0, 4) !== d.slice(0, 4) ? (lang === 'ru' ? `${s} ${+d.slice(0, 4)}` : `${s}, ${+d.slice(0, 4)}`) : s }
export const fullDate = (d: Day) => date(d, '0000')
export const monthName = (key: string, withYear = true) => `${N[lang].m[mi(key)]}${withYear ? ` ${+key.slice(0, 4)}` : ''}`
/** «перенести на ноябрь». */
export const monthLow = (key: string) => (lang === 'ru' ? N.ru.m[mi(key)]!.toLowerCase() : N.en.m[mi(key)]!)
export const dayName = (d: Day, today: Day) => { const n = diff(today, d); return n === 0 ? t('today') : n === -1 ? t('yesterday') : n === 1 ? t('tomorrow') : weekday(d) }
export const weekName = (key: Day): string => { const e = add(key, 6), same = key.slice(0, 7) === e.slice(0, 7); return lang === 'ru' ? `${+key.slice(8)}${same ? '' : ` ${N.ru.g[mi(key)]}`}${same ? '–' : ' – '}${date(e)}` : `${date(key)}${same ? '–' : ' – '}${same ? +e.slice(8) : date(e)}` }
export const periodName = (s: Scope, key: string) => (s === 'year' ? key : s === 'month' ? monthName(key) : weekName(key))
export const hm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`

/* ---- Привычка словами ---- */
export function freqText(f: Freq, goal?: number): string {
  const n = 'n' in f ? f.n : 0
  const s = f.k === 'day' ? t('fDay') : f.k === 'alt' ? t('fAlt') : lang === 'ru' ? `${n} ${wTimes(n)} в ${f.k === 'week' ? 'неделю' : 'месяц'}` : `${n} ${wTimes(n)} a ${f.k}`
  if (!goal) return s
  return f.k === 'day' ? (lang === 'ru' ? `${nDays(goal)} подряд` : `${nDays(goal)} in a row`) : `${s}, ${nDays(goal)}`
}
