// Derived game-rule facts: win-condition label, tournament dates, and the lobby info card (descBlocks).
import type { Template } from './types'
import { tr } from '../i18n'

export const WIN_CONDITIONS = [
  { value: 'win_condition_1', label: tr("Классика") },
  { value: 'win_condition_2', label: tr("Захват столицы (команды)") },
  { value: 'win_condition_3', label: tr("Удержание столицы") },
  { value: 'win_condition_4', label: tr("Финальная битва") },
  { value: 'win_condition_5', label: tr("Удержание города") },
  { value: 'win_condition_6', label: tr("Турнир") },
  { value: 'win_condition_7', label: tr("win_condition_7 (не используется)") },
  { value: 'win_condition_8', label: tr("Гибель хранителя") },
]

/** Precedence reproducing the built-in labels (63 of 66 files). */
export function suggestWinCondition(t: Template): string {
  const w = (t.gameRules.winConditions ?? {}) as Record<string, unknown>
  const teams = t.spawnInfos.some(s => s.allianceIndex >= 1)
  if (w.tournament) return 'win_condition_6'
  if (w.gladiatorArena) return 'win_condition_4'
  if (w.cityHold) return teams ? 'win_condition_2' : 'win_condition_5'
  if (w.lostStartCity) return 'win_condition_3'
  if (w.lostStartHero && t.spawnInfos.length === 2) return 'win_condition_8'
  return 'win_condition_1'
}

/** Game calendar: 7-day weeks, 4-week months. Returns "MWD" (e.g. 123 = month 1, week 2, day 3). */
export function mwd(day: number): string {
  const d = Math.max(1, day) - 1
  return `${Math.floor(d / 28) + 1}${Math.floor((d % 28) / 7) + 1}${(d % 7) + 1}`
}

export function battleDates(announce: number[], days: number[]) {
  return announce.map((a, i) => {
    const day = a + (days[i] ?? 0)
    const c = mwd(day)
    return { day, code: c, label: tr("месяц {0}, неделя {1}, день {2}", [c[0], c[1], c[2]]) }
  })
}

const SIZE_BUCKETS: [number, number][] = [[80, 0], [112, 1], [144, 2], [176, 3], [208, 4], [Infinity, 5]]

export type CardBlock = { type: string; p?: string[] }

// ---- vocabulary of the card (what the game's card keys mean) ----

export const WIN_ICONS = [
  { value: 'winCondition_Classic', label: tr("классика") },
  { value: 'winCondition_StartingCapital', label: tr("столица") },
  { value: 'winCondition_StartingCity', label: tr("стартовый город") },
  { value: 'winCondition_StartingHero', label: tr("стартовый герой") },
  { value: 'winCondition_FinalBattle', label: tr("финальная битва") },
  { value: 'winCondition_Tournament', label: tr("турнир") },
]
/** Card text of a victory: win_condition_sum_N, named like the picker label N. */
export const WIN_SUMS = WIN_CONDITIONS.map(w => ({ value: w.value.replace('win_condition_', 'win_condition_sum_'), label: w.label }))

export const COUNT_KINDS = [
  { value: 'template_map_desc_capture_days_0', label: tr("Дней удержания") },
  { value: 'template_map_desc_battle_count_0', label: tr("Побед для турнира") },
  { value: 'template_map_desc_date_after_3_alt', label: tr("Финальная битва через, дней") },
]

export const HERO_KINDS = [
  { value: 'template_map_desc_hero_start', label: tr("Героев в начале") },
  { value: 'template_map_desc_hero_max', label: tr("Героев максимум") },
  { value: 'template_map_desc_hero_plus', label: tr("Прибавка героев") },
]

export const TIME_PRESETS: [number, number][] = [[60, 120], [90, 150], [90, 180], [120, 180], [120, 240]]

/** Player/team icon combinations seen in the built-ins; others may show no icon. */
export const PLAYER_ICONS = new Set(['2_2', '3_3', '4_4', '5_5', '6_6', '8_8', '3_1', '3_2', '4_2', '5_2', '6_2', '8_2', '6_3', '7_2', '8_4'])

/** Map tags by meaning. 14/15/16 follow the rules exactly, the rest are descriptive. */
export const TAG_GROUPS = {
  versus: [{ n: 1, label: tr("против компьютера") }, { n: 2, label: tr("против людей") }],
  length: [{ n: 3, label: tr("короткая") }, { n: 4, label: tr("средняя") }, { n: 5, label: tr("длинная") }],
  economy: [{ n: 7, label: tr("метка 7") }, { n: 8, label: tr("метка 8") }],
  special: [{ n: 11, label: tr("особая победа") }],
  derived: [{ n: 14, label: tr("один герой") }, { n: 15, label: tr("классика") }, { n: 16, label: tr("команды") }],
  unknown: [6, 9, 10, 12, 13].map(n => ({ n, label: String(n) })),
}

export const parseTags = (s: string | undefined) => new Set((s ?? '').split(',').map(x => Number(x.trim().replace('map_tags_', ''))).filter(Boolean))
export const joinTags = (tags: Iterable<number>) => [...new Set(tags)].sort((a, b) => a - b).map(n => `map_tags_${n}`).join(',')

/** Tags that follow from the rules: 14 single hero or 15 classic, 16 fixed teams. */
export function derivedTags(t: Template): number[] {
  const out = [t.gameMode === 'SingleHero' ? 14 : 15]
  if (t.spawnInfos.some(s => s.allianceIndex >= 1)) out.push(16)
  return out
}

/** User-chosen tags with the rule-derived ones (14/15/16) brought up to date. */
export function syncTags(t: Template, tags: string): string {
  const s = parseTags(tags)
  for (const n of [14, 15, 16]) s.delete(n)
  return joinTags([...s, ...derivedTags(t)])
}

// ---- blocks that follow from the rules ----

const winBlock = (t: Template): CardBlock => {
  const w = (t.gameRules.winConditions ?? {}) as Record<string, unknown>
  const n = (t.displayWinCondition ?? suggestWinCondition(t)).replace('win_condition_', '')
  const icon = w.tournament ? 'winCondition_Tournament' : w.gladiatorArena ? 'winCondition_FinalBattle'
    : w.cityHold || w.lostStartCity ? 'winCondition_StartingCapital' : w.lostStartHero && n === '8' ? 'winCondition_StartingHero' : 'winCondition_Classic'
  return { type: 'win_con', p: [icon, `win_condition_sum_${n}`] }
}

const datesBlock = (t: Template): CardBlock => {
  const w = (t.gameRules.winConditions ?? {}) as Record<string, unknown>
  const dates = battleDates((w.tournamentAnnounceDays as number[]) ?? [], (w.tournamentDays as number[]) ?? [])
  return { type: 'dates', p: ['template_map_desc_date_header', 'template_map_desc_date_0', dates.map(d => d.code).join(',')] }
}

/** The number a text_count line shows, by the rules (undefined when the rules do not say). */
function countFromRules(t: Template, key: string): string | undefined {
  const w = (t.gameRules.winConditions ?? {}) as Record<string, unknown>
  if (key === 'template_map_desc_battle_count_0') return w.tournament ? String(w.tournamentPointsToWin ?? 2) : undefined
  if (key === 'template_map_desc_capture_days_0') return w.cityHold ? String(w.cityHoldDays ?? 3) : w.lostStartCity ? String(w.lostStartCityDay ?? 3) : undefined
  return undefined
}

const sizeBlock = (t: Template): CardBlock => {
  const bucket = SIZE_BUCKETS.find(([max]) => t.sizeX <= max)![1]
  return { type: 'size', p: [`size_${bucket}`, `template_map_desc_size_${bucket + 1}`, String(t.sizeX), String(t.sizeZ)] }
}

const playersBlock = (t: Template): CardBlock => {
  const P = t.spawnInfos.length
  const teams = new Set(t.spawnInfos.map(s => s.allianceIndex).filter(a => a >= 1)).size
  return teams
    ? { type: 'players', p: [`playersAndCommands_${P}_${teams}`, 'template_map_desc_players_0_teams', String(P), String(teams)] }
    : { type: 'players', p: [`playersAndCommands_${P}_${P}`, 'template_map_desc_players_0', String(P)] }
}

function heroValue(t: Template, key: string): string | undefined {
  const g = t.gameRules as Record<string, unknown>
  const min = Number(g.heroCountMin ?? 1), max = Number(g.heroCountMax ?? 1), inc = Number(g.heroCountIncrement ?? 0)
  if (key === 'template_map_desc_hero_max') return String(max)
  if (key === 'template_map_desc_hero_start') return String(Math.min(min + inc, max))
  if (key === 'template_map_desc_hero_plus') return String(inc)
  return undefined
}

const heroBlock = (t: Template, key: string): CardBlock =>
  ({ type: 'players', p: [key === 'template_map_desc_hero_plus' || (key === 'template_map_desc_hero_max' && (t.gameMode === 'SingleHero' || heroValue(t, key) === '1')) ? 'type_OneHero' : 'type_Classic', key, heroValue(t, key)!] })

/** What a card line looks like to an author. */
export type CardKind = 'spacer' | 'text' | 'win' | 'count' | 'dates' | 'size' | 'players' | 'hero' | 'difficulty' | 'time' | 'tags' | 'unknown'

export function cardKind(b: CardBlock): CardKind {
  switch (b.type) {
    case 'spacer': case 'text': case 'dates': case 'size': case 'difficulty': case 'time': case 'tags': return b.type
    case 'win_con': return 'win'
    case 'text_count': return 'count'
    case 'players': return b.p?.[1]?.includes('hero') ? 'hero' : 'players'
    default: return 'unknown'
  }
}

/**
 * The line as the rules would write it, for lines whose numbers follow from the rules
 * (size, players, tournament dates, day and win counts, hero counts, victory); otherwise undefined.
 */
export function expectedBlock(t: Template, b: CardBlock): CardBlock | undefined {
  switch (cardKind(b)) {
    case 'size': return sizeBlock(t)
    case 'players': return playersBlock(t)
    case 'dates': return datesBlock(t)
    case 'win': return winBlock(t)
    case 'hero': return HERO_KINDS.some(k => k.value === b.p?.[1]) ? heroBlock(t, b.p![1]) : undefined
    case 'count': { const v = countFromRules(t, b.p?.[0] ?? ''); return v === undefined ? undefined : { type: 'text_count', p: [b.p![0], v] } }
    default: return undefined
  }
}

export const sameBlock = (a: CardBlock | undefined, b: CardBlock | undefined) => JSON.stringify(a?.p ?? []) === JSON.stringify(b?.p ?? []) && a?.type === b?.type

/** Kinds of lines an author can add, each filled from the rules. */
export const NEW_LINES = [
  { value: 'text', label: tr("Текст") },
  { value: 'win', label: tr("Условие победы") },
  { value: 'capture', label: tr("Дней удержания") },
  { value: 'battles', label: tr("Побед для турнира") },
  { value: 'dates', label: tr("Даты турнира") },
  { value: 'size', label: tr("Размер карты") },
  { value: 'players', label: tr("Игроки и команды") },
  { value: 'hero_start', label: tr("Героев в начале") },
  { value: 'hero_max', label: tr("Героев максимум") },
  { value: 'hero_plus', label: tr("Прибавка героев") },
  { value: 'difficulty', label: tr("Сложность") },
  { value: 'time', label: tr("Время партии") },
  { value: 'tags', label: tr("Метки") },
  { value: 'spacer', label: tr("Отступ") },
]

export function newCardLine(t: Template, kind: string): CardBlock {
  switch (kind) {
    case 'win': return winBlock(t)
    case 'capture': return { type: 'text_count', p: ['template_map_desc_capture_days_0', countFromRules(t, 'template_map_desc_capture_days_0') ?? '3'] }
    case 'battles': return { type: 'text_count', p: ['template_map_desc_battle_count_0', countFromRules(t, 'template_map_desc_battle_count_0') ?? '2'] }
    case 'dates': return datesBlock(t)
    case 'size': return sizeBlock(t)
    case 'players': return playersBlock(t)
    case 'hero_start': case 'hero_max': case 'hero_plus': return heroBlock(t, `template_map_desc_${kind}`)
    case 'difficulty': return { type: 'difficulty', p: ['difficulty_3', 'template_map_desc_diff_4'] }
    case 'time': return { type: 'time', p: ['other_2', 'template_map_desc_game_time_0', '90', '180'] }
    case 'tags': return { type: 'tags', p: [autoTags(t)] }
    case 'spacer': return { type: 'spacer' }
    default: return { type: 'text', p: [''] }
  }
}

/**
 * Builds the lobby info card from the real rules, in the order the built-ins use.
 * Text keys (description, detailed description), difficulty, time and tags are kept from the existing card;
 * tags 14/15/16 follow the rules.
 */
export function buildDescBlocks(t: Template, prev?: CardBlock[]) {
  const w = (t.gameRules.winConditions ?? {}) as Record<string, unknown>
  const g = t.gameRules as Record<string, unknown>
  const blocks: CardBlock[] = []
  const sp = () => blocks.push({ type: 'spacer' })
  const old = prev ?? []
  const texts = old.filter(b => b.type === 'text').map(b => b.p?.[0] ?? '')
  const desc = t.description || texts[0] || ''
  // A second text: the card's own longer text, or for a game key its "detailed" twin. Plain text has no twin.
  const detailed = texts.find(x => x.includes('detailed')) ?? texts.find((x, i) => i > 0 && x && x !== desc)
    ?? (/^templates_(pve_)?description_/.test(desc) ? desc.replace('description_', 'detailed_description_') : undefined)
  const tags = old.find(b => b.type === 'tags')?.p?.[0]
  const diff = old.find(b => b.type === 'difficulty')?.p ?? ['difficulty_3', 'template_map_desc_diff_4']
  const time = old.find(b => b.type === 'time')?.p ?? ['other_2', 'template_map_desc_game_time_0', '60', '120']

  blocks.push({ type: 'text', p: [desc] })
  sp()
  blocks.push(winBlock(t))
  if (w.tournament) {
    blocks.push(datesBlock(t))
    blocks.push({ type: 'text_count', p: ['template_map_desc_battle_count_0', countFromRules(t, 'template_map_desc_battle_count_0')!] })
  } else if (w.cityHold || w.lostStartCity) {
    blocks.push({ type: 'text_count', p: ['template_map_desc_capture_days_0', countFromRules(t, 'template_map_desc_capture_days_0')!] })
  }
  sp()
  blocks.push(sizeBlock(t))
  sp()
  blocks.push(playersBlock(t))
  sp()
  blocks.push({ type: 'difficulty', p: diff })
  sp()
  blocks.push({ type: 'time', p: time })
  sp()
  const min = Number(g.heroCountMin ?? 1), max = Number(g.heroCountMax ?? 1), inc = Number(g.heroCountIncrement ?? 0)
  if (t.gameMode === 'SingleHero' || max === 1) {
    blocks.push({ type: 'players', p: ['type_OneHero', 'template_map_desc_hero_max', '1'] })
  } else {
    blocks.push({ type: 'players', p: ['type_Classic', 'template_map_desc_hero_start', String(Math.min(min + inc, max))] })
    blocks.push({ type: 'players', p: ['type_Classic', 'template_map_desc_hero_max', String(max)] })
    if (inc && min !== max) blocks.push({ type: 'players', p: ['type_OneHero', 'template_map_desc_hero_plus', String(inc)] })
  }
  sp()
  if (detailed) { blocks.push({ type: 'text', p: [detailed] }); sp() }
  blocks.push({ type: 'tags', p: [tags === undefined ? autoTags(t) : syncTags(t, tags)] })
  return blocks
}

/** True when the card is exactly what the rules produce, so it can follow rule changes by itself. */
export function cardInSync(t: Template): boolean {
  const blocks = t.descBlocks?.blocks
  if (!blocks?.length) return false
  return JSON.stringify(blocks) === JSON.stringify(buildDescBlocks(t, blocks))
}

/** Tags with known meaning: 14 = single hero, 15 = classic, 16 = fixed teams, 3/4/5 ≈ small/medium/large. */
export function autoTags(t: Template): string {
  const tags = new Set<number>([1])
  tags.add(t.sizeX <= 128 ? 3 : t.sizeX <= 176 ? 4 : 5)
  for (const n of derivedTags(t)) tags.add(n)
  return joinTags(tags)
}

/** Mismatches between the info card and the real rules (the built-ins often drift). */
export function descDrift(t: Template, blocks: { type: string; p?: string[] }[]): string[] {
  const out: string[] = []
  const size = blocks.find(b => b.type === 'size')
  if (size && (size.p?.[2] !== String(t.sizeX) || size.p?.[3] !== String(t.sizeZ))) out.push(tr("Размер в карточке {0}×{1}, а на самом деле {2}×{3}", [size.p?.[2], size.p?.[3], t.sizeX, t.sizeZ]))
  const pl = blocks.find(b => b.type === 'players' && b.p?.[0]?.startsWith('playersAndCommands'))
  if (pl && pl.p?.[2] !== String(t.spawnInfos.length)) out.push(tr("Игроков в карточке {0}, а в шаблоне {1}", [pl.p?.[2], t.spawnInfos.length]))
  const w = (t.gameRules.winConditions ?? {}) as Record<string, unknown>
  const dates = blocks.find(b => b.type === 'dates')
  if (w.tournament) {
    const calc = battleDates((w.tournamentAnnounceDays as number[]) ?? [], (w.tournamentDays as number[]) ?? []).map(d => d.code).join(',')
    if (dates && dates.p?.[2] !== calc) out.push(tr("Даты турнира в карточке {0}, по правилам {1}", [dates.p?.[2], calc]))
    if (!dates) out.push(tr("Включён турнир, но в карточке нет дат"))
  }
  const hm = blocks.find(b => b.p?.[1] === 'template_map_desc_hero_max')
  if (hm && hm.p?.[2] !== String(t.gameRules.heroCountMax)) out.push(tr("Макс. героев в карточке {0}, в правилах {1}", [hm.p?.[2], t.gameRules.heroCountMax]))
  const tags = blocks.find(b => b.type === 'tags')?.p?.[0]
  if (tags !== undefined && syncTags(t, tags) !== joinTags(parseTags(tags))) out.push(tr("Метки режима и команд (14–16) в карточке не совпадают с правилами"))
  if (blocks[0]?.p?.[0] && blocks[0].p[0] !== t.description) out.push(tr("Первый текст карточки не совпадает с ключом описания шаблона"))
  return out
}


/**
 * Keeps the card in step with an edit that did not touch the card itself: a card that matched the
 * rules is rebuilt from the new rules; otherwise a first text that showed the description follows it.
 */
export function followRules(prev: Template, next: Template): Template {
  if (next.descBlocks !== prev.descBlocks || !next.descBlocks?.blocks?.length) return next
  const blocks = next.descBlocks.blocks
  if (cardInSync(prev)) {
    const rebuilt = buildDescBlocks(next, blocks)
    return JSON.stringify(rebuilt) === JSON.stringify(blocks) ? next : { ...next, descBlocks: { ...next.descBlocks, blocks: rebuilt } }
  }
  if (next.description !== prev.description && blocks[0]?.type === 'text' && blocks[0].p?.[0] === prev.description) {
    return { ...next, descBlocks: { ...next.descBlocks, blocks: [{ ...blocks[0], p: [next.description ?? ''] }, ...blocks.slice(1)] } }
  }
  return next
}
