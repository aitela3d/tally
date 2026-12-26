// The emoji set with names in both languages, for the picker and its search.
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
const need = createRequire(import.meta.url)
const ru = need('emojibase-data/ru/data.json'), en = new Map(need('emojibase-data/en/data.json').map((e) => [e.hexcode, e]))
const words = (e) => [...new Set([e.label, ...(e.tags ?? [])].join(' ').toLowerCase().replace(/ё/g, 'е').split(/[\s,:«»()]+/))].filter((w) => w.length > 1).join(' ')
const groups = {}
// Group 2 holds parts of emoji. Anything newer than version 16 is missing on some iPhones.
for (const e of ru) if (e.group !== undefined && e.group !== 2 && e.version <= 16) (groups[e.group] ??= []).push([e.order, e.emoji, words(e), words(en.get(e.hexcode) ?? e)])
const out = [6, 5, 7, 4, 3, 1, 0, 8, 9].map((g) => groups[g].sort((a, b) => a[0] - b[0]).map((x) => x.slice(1)))
writeFileSync(new URL('../src/ui/emoji.json', import.meta.url), JSON.stringify(out))
console.log(out.map((g) => g.length).join(' '), 'emoji')
