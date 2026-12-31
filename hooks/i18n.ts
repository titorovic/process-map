// The interface's language: the words come from the tables in ./locales, one per language, English the source.
// Every language the map speaks has a table with every key (the type `Dict` checks it).
// Adding a language takes: its table in ./locales (`export const xx: Dict = { ... }`, translated from en.ts, every
// key, with the plural forms the language has); its import below; its code in `Lang` and in `LANGS`; its table in
// `DICTS`; its plural rule in `pluralCategory` where it is not English's; its names in `NAMES`, as people write it in
// Claude Code's `language` setting; and its code in the `language` option's `options` in .claude-plugin/plugin.json
// (there `auto` and English come first, the others in the alphabetical order of their English names).
import { en } from './locales/en'
import { ru } from './locales/ru'
import { uk } from './locales/uk'
import { cs } from './locales/cs'
import { de } from './locales/de'
import { fr } from './locales/fr'
import { es } from './locales/es'
import { pt } from './locales/pt'
import { ja } from './locales/ja'
import { zh } from './locales/zh'
import { ko } from './locales/ko'

export type Lang = 'en' | 'ru' | 'uk' | 'cs' | 'de' | 'fr' | 'es' | 'pt' | 'ja' | 'zh' | 'ko'

/** Every language the map speaks, English first; the `language` option offers the same codes (in another order). */
export const LANGS: readonly Lang[] = ['en', 'ru', 'uk', 'cs', 'de', 'fr', 'es', 'pt', 'ja', 'zh', 'ko']

/** The forms of a word that changes with a number: `other` always, the rest as the language needs. */
export type Plural = { zero?: string; one?: string; two?: string; few?: string; many?: string; other: string }

type En = typeof en
/** The keys whose entry is one text. */
export type TextKey = { [K in keyof En]: En[K] extends string ? K : never }[keyof En]
/** The keys whose entry changes with a number. */
export type PluralKey = Exclude<keyof En, TextKey>

/** A language's table: every key of the English one, a text where English has a text, forms where it has forms. */
export type Dict = { [K in keyof En]: En[K] extends string ? string : Plural }

/** The English table read as a Dict: a malformed entry in it fails here. */
const EN: Dict = en

/** Every language's table. A table may not lack a key; were one to, English would stand in for it. */
const DICTS: Partial<Record<Lang, Partial<Dict>>> = { en: EN, ru, uk, cs, de, fr, es, pt, ja, zh, ko }

let current: Lang = 'en'

export const setLang = (lang: Lang): void => {
  current = lang
}

const isLang = (x: unknown): x is Lang => typeof x === 'string' && (LANGS as readonly string[]).includes(x)

/** The plural form a number takes in a language (CLDR's rules for integers, cut down to what the map shows). */
export function pluralCategory(lang: Lang, n: number): 'one' | 'few' | 'many' | 'other' {
  const i = Math.abs(n)
  if (!Number.isInteger(i)) return 'other'
  switch (lang) {
    case 'ru':
    case 'uk': {
      const m10 = i % 10
      const m100 = i % 100
      if (m10 === 1 && m100 !== 11) return 'one'
      if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'few'
      return 'many'
    }
    case 'cs':
      return i === 1 ? 'one' : i >= 2 && i <= 4 ? 'few' : 'other'
    case 'fr':
      return i === 0 || i === 1 ? 'one' : 'other'
    case 'ja':
    case 'zh':
    case 'ko':
      return 'other'
    default:
      return i === 1 ? 'one' : 'other'
  }
}

const fill = (text: string, vars?: Record<string, string | number>): string =>
  vars ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : text

/** The entry for a key in the current language, else in English, with the language it came from. */
function entry<K extends keyof Dict>(key: K): { value: Dict[K]; lang: Lang } {
  const own = DICTS[current]?.[key]
  if (own !== undefined) return { value: own as Dict[K], lang: current }
  return { value: EN[key], lang: 'en' }
}

/** A text of the interface, its `{name}` places filled in. */
export function t(key: TextKey, vars?: Record<string, string | number>): string {
  const { value } = entry(key)
  return fill(typeof value === 'string' ? value : (value as Plural).other, vars)
}

/** A text that changes with the number `n`, which also fills its `{n}`. */
export function tn(key: PluralKey, n: number, vars?: Record<string, string | number>): string {
  const { value, lang } = entry(key)
  const forms = (typeof value === 'string' ? { other: value } : value) as Plural
  const text = forms[pluralCategory(lang, n)] ?? forms.other
  return fill(text, { n, ...vars })
}

/** Names of languages as people write them in Claude Code's `language` setting, in English and in their own. */
const NAMES: Record<string, Lang> = {
  english: 'en',
  russian: 'ru',
  русский: 'ru',
  ukrainian: 'uk',
  українська: 'uk',
  czech: 'cs',
  čeština: 'cs',
  cestina: 'cs',
  česky: 'cs',
  german: 'de',
  deutsch: 'de',
  french: 'fr',
  français: 'fr',
  francais: 'fr',
  spanish: 'es',
  español: 'es',
  espanol: 'es',
  castellano: 'es',
  portuguese: 'pt',
  português: 'pt',
  portugues: 'pt',
  japanese: 'ja',
  日本語: 'ja',
  chinese: 'zh',
  mandarin: 'zh',
  中文: 'zh',
  汉语: 'zh',
  korean: 'ko',
  한국어: 'ko',
}

/** A language named in free text: "Russian", "Brazilian Portuguese", "pt-BR", "zh_CN"… */
function langOfText(x: unknown): Lang | undefined {
  if (typeof x !== 'string') return undefined
  const s = x.trim().toLowerCase()
  if (!s) return undefined
  const byName = NAMES[s]
  if (byName) return byName
  // A code such as `ru`, `pt-BR`, `zh_Hans_CN`.
  const code = /^([a-z]{2,3})(?:[-_][a-z0-9]+)*$/.exec(s)
  if (code && isLang(code[1])) return code[1]
  // A name among other words: "Brazilian Portuguese", "简体中文".
  for (const word of s.split(/[^\p{L}]+/u)) {
    const hit = NAMES[word]
    if (hit) return hit
  }
  for (const [name, lang] of Object.entries(NAMES)) if (/[^\p{Script=Latin}\p{Script=Cyrillic}]/u.test(name) && s.includes(name)) return lang
  return undefined
}

/**
 * The language of the interface: the mod's own option unless it is `auto`; else the language named in Claude Code's
 * `language` setting; else the system's locale; else English.
 */
export function resolveLang(option: unknown, settingsLanguage: unknown, systemLocale: unknown): Lang {
  if (option !== 'auto' && isLang(option)) return option
  return langOfText(settingsLanguage) ?? langOfText(systemLocale) ?? 'en'
}

/** The system's locale, such as `ru-RU`, where the environment can tell it. */
export function systemLocale(): string | undefined {
  try {
    return typeof Intl === 'undefined' ? undefined : Intl.DateTimeFormat().resolvedOptions().locale
  } catch {
    return undefined
  }
}
