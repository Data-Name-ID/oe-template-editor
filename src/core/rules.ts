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

/**
 * Builds the lobby info card from the real rules, in the order the built-ins use.
 * Text keys (description, detailed description, tags) are kept from the existing card.
 */
export function buildDescBlocks(t: Template, prev?: { type: string; p?: string[] }[]) {
  const w = (t.gameRules.winConditions ?? {}) as Record<string, unknown>
  const g = t.gameRules as Record<string, unknown>
  const blocks: { type: string; p?: string[] }[] = []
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
  const wcId = t.displayWinCondition ?? suggestWinCondition(t)
  const n = wcId.replace('win_condition_', '')
  const icon = w.tournament ? 'winCondition_Tournament' : w.gladiatorArena ? 'winCondition_FinalBattle'
    : w.cityHold || w.lostStartCity ? 'winCondition_StartingCapital' : w.lostStartHero && n === '8' ? 'winCondition_StartingHero' : 'winCondition_Classic'
  blocks.push({ type: 'win_con', p: [icon, `win_condition_sum_${n}`] })
  if (w.tournament) {
    const dates = battleDates((w.tournamentAnnounceDays as number[]) ?? [], (w.tournamentDays as number[]) ?? [])
    blocks.push({ type: 'dates', p: ['template_map_desc_date_header', 'template_map_desc_date_0', dates.map(d => d.code).join(',')] })
    blocks.push({ type: 'text_count', p: ['template_map_desc_battle_count_0', String(w.tournamentPointsToWin ?? 2)] })
  } else if (w.cityHold) {
    blocks.push({ type: 'text_count', p: ['template_map_desc_capture_days_0', String(w.cityHoldDays ?? 3)] })
  } else if (w.lostStartCity) {
    blocks.push({ type: 'text_count', p: ['template_map_desc_capture_days_0', String(w.lostStartCityDay ?? 3)] })
  }
  sp()
  const bucket = SIZE_BUCKETS.find(([max]) => t.sizeX <= max)![1]
  blocks.push({ type: 'size', p: [`size_${bucket}`, `template_map_desc_size_${bucket + 1}`, String(t.sizeX), String(t.sizeZ)] })
  sp()
  const P = t.spawnInfos.length
  const teams = new Set(t.spawnInfos.map(s => s.allianceIndex).filter(a => a >= 1)).size
  if (teams) blocks.push({ type: 'players', p: [`playersAndCommands_${P}_${teams}`, 'template_map_desc_players_0_teams', String(P), String(teams)] })
  else blocks.push({ type: 'players', p: [`playersAndCommands_${P}_${P}`, 'template_map_desc_players_0', String(P)] })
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
  blocks.push({ type: 'tags', p: [tags ?? autoTags(t)] })
  return blocks
}

/** Tags with known meaning: 14 = single hero, 15 = classic, 16 = fixed teams, 3/4/5 ≈ small/medium/large. */
export function autoTags(t: Template): string {
  const tags = new Set<number>([1])
  tags.add(t.sizeX <= 128 ? 3 : t.sizeX <= 176 ? 4 : 5)
  tags.add(t.gameMode === 'SingleHero' ? 14 : 15)
  if (t.spawnInfos.some(s => s.allianceIndex >= 1)) tags.add(16)
  return [...tags].sort((a, b) => a - b).map(n => `map_tags_${n}`).join(',')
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
  if (blocks[0]?.p?.[0] && blocks[0].p[0] !== t.description) out.push(tr("Первый текст карточки не совпадает с ключом описания шаблона"))
  return out
}

