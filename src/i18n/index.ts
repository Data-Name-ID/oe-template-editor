// Interface language. The editor is written in Russian; every UI string goes through tr(), which
// looks the Russian text up in the chosen language's dictionary (src/i18n/locales/<code>.json,
// Russian text → translation). Missing entries fall back to English, then to the Russian source.
// Placeholders: {0}, {1}… are filled from the values array.
import { createElement, Fragment, type ReactNode } from 'react'

export interface Language { code: string; name: string; locale: string; official?: boolean }

/** The game's own interface languages (Unfrozen, 2025) first, then other widely used ones. */
export const LANGUAGES: Language[] = [
  { code: 'en', name: 'English', locale: 'en-GB', official: true },
  { code: 'ru', name: 'Русский', locale: 'ru-RU', official: true },
  { code: 'de', name: 'Deutsch', locale: 'de-DE', official: true },
  { code: 'fr', name: 'Français', locale: 'fr-FR', official: true },
  { code: 'es', name: 'Español', locale: 'es-ES', official: true },
  { code: 'pl', name: 'Polski', locale: 'pl-PL', official: true },
  { code: 'cs', name: 'Čeština', locale: 'cs-CZ', official: true },
  { code: 'hu', name: 'Magyar', locale: 'hu-HU', official: true },
  { code: 'ko', name: '한국어', locale: 'ko-KR', official: true },
  { code: 'zh-Hans', name: '简体中文', locale: 'zh-CN', official: true },
  { code: 'zh-Hant', name: '繁體中文', locale: 'zh-TW', official: true },
  { code: 'ja', name: '日本語', locale: 'ja-JP' },
  { code: 'pt-BR', name: 'Português (Brasil)', locale: 'pt-BR' },
  { code: 'it', name: 'Italiano', locale: 'it-IT' },
  { code: 'uk', name: 'Українська', locale: 'uk-UA' },
  { code: 'tr', name: 'Türkçe', locale: 'tr-TR' },
]

const KEY = 'oe-lang'
type Dict = Record<string, string>
let dict: Dict | null = null
let fallback: Dict | null = null
let current = 'ru'

function detect(): string {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved && LANGUAGES.some(l => l.code === saved)) return saved
  } catch { /* no storage */ }
  const nav = (typeof navigator !== 'undefined' ? navigator.languages ?? [navigator.language] : []).map(s => s.toLowerCase())
  for (const n of nav) {
    if (n.startsWith('zh')) return /tw|hk|mo|hant/.test(n) ? 'zh-Hant' : 'zh-Hans'
    if (n.startsWith('pt')) return 'pt-BR'
    const l = LANGUAGES.find(x => x.code === n.split('-')[0])
    if (l) return l.code
  }
  return 'en'
}

const loaders = import.meta.glob<{ default: Dict }>('./locales/*.json')

/** Loads the dictionary of the saved or browser language. Call before the UI modules are imported. */
export async function loadLanguage(): Promise<void> {
  current = detect()
  document.documentElement.lang = current
  if (current === 'ru') return
  const load = async (code: string) => (await loaders[`./locales/${code}.json`]?.())?.default ?? null
  dict = await load(current)
  if (current !== 'en') fallback = await load('en')
}

export function language(): Language { return LANGUAGES.find(l => l.code === current) ?? LANGUAGES[1] }

/** Switches the interface language (the page reloads so every label is built afresh). */
export function setLanguage(code: string) {
  try { localStorage.setItem(KEY, code) } catch { /* ignore */ }
  location.reload()
}

/** Number / date formatting in the interface language. */
export function locale(): string { return language().locale }

function lookup(src: string): string {
  if (!dict && !fallback) return src
  return dict?.[src] ?? fallback?.[src] ?? src
}

/** Translated text; {0}, {1}… are replaced by the values. */
export function tr(src: string, vals?: readonly unknown[]): string {
  const s = lookup(src)
  return vals ? s.replace(/\{(\d+)\}/g, (m, i) => (Number(i) < vals.length ? String(vals[Number(i)] ?? '') : m)) : s
}

/** Like tr(), but the values may be React elements (inline markup inside a sentence). */
export function trn(src: string, vals: readonly ReactNode[]): ReactNode {
  const s = lookup(src)
  if (vals.every(v => typeof v === 'string' || typeof v === 'number' || v == null || typeof v === 'boolean')) return tr(src, vals)
  const parts: ReactNode[] = []
  let last = 0
  for (const m of s.matchAll(/\{(\d+)\}/g)) {
    parts.push(s.slice(last, m.index))
    parts.push(vals[Number(m[1])])
    last = m.index! + m[0].length
  }
  parts.push(s.slice(last))
  return createElement(Fragment, null, ...parts)
}
