// Derived, read-only facts about template objects used by the UI.
import type { Connection, Template, Variant, Zone } from './types'
import { tr, locale } from '../i18n'

export type ZoneRole = 'spawn' | 'center' | 'treasure' | 'supertreasure' | 'side' | 'connector' | 'arena' | 'other'

export const ROLE_LABEL: Record<ZoneRole, string> = {
  spawn: tr("старт игрока"),
  center: tr("центр"),
  treasure: tr("сокровищница"),
  supertreasure: tr("супер-сокровищница"),
  side: tr("боковая"),
  connector: tr("переход"),
  arena: tr("арена"),
  other: tr("зона"),
}

export function zoneRole(z: Zone): ZoneRole {
  if (z.mainObjects?.some(o => o.type === 'Spawn')) return 'spawn'
  if (z.mainObjects?.some(o => o.type === 'GladiatorArena')) return 'arena'
  const n = z.name.toLowerCase()
  if (n.includes('supertreasure') || n.includes('super-treasure')) return 'supertreasure'
  if (n.includes('treasure')) return 'treasure'
  if (n.startsWith('center') || n.includes('middle')) return 'center'
  if (n.includes('connector') || n.includes('bridge')) return 'connector'
  if (n.includes('side')) return 'side'
  return 'other'
}

export function playerIndex(z: Zone): number | null {
  const sp = z.mainObjects?.find(o => o.type === 'Spawn')?.spawn
  const m = sp ? /(\d+)/.exec(sp) : null
  return m ? Number(m[1]) : null
}

export const CONNECTION_TYPES = [
  { value: 'Direct', label: tr("Прямая"), hint: tr("Проход между зонами с охраной на границе") },
  { value: 'Default', label: tr("Обычная"), hint: tr("Проход, который генератор размещает сам") },
  { value: 'Portal', label: tr("Портал"), hint: tr("Пара порталов: зоны не обязаны соприкасаться") },
  { value: 'Proximity', label: tr("Соседство"), hint: tr("Зоны должны граничить, но прохода нет") },
  { value: 'GladiatorArena', label: tr("Арена"), hint: tr("Связь с ареной гладиаторов") },
]

export function connectionStyle(c: Connection) {
  const kind = ({ Direct: 'direct', Default: 'default', Portal: 'portal', Proximity: 'proximity', GladiatorArena: 'arena' } as Record<string, string>)[c.connectionType] ?? 'other'
  return { kind }
}

export const PLAYER_COLORS = ['#b8332e', '#2f5fa8', '#3c8a46', '#c58a1b', '#7a4aa0', '#2c8c8c', '#b85a8a', '#6a6a6a']

export function zoneNames(v: Variant): string[] {
  return v.zones.map(z => z.name)
}

export function uniqueName(base: string, taken: Iterable<string>): string {
  const set = new Set(taken)
  if (!set.has(base)) return base
  const m = /^(.*?)-?(\d+)$/.exec(base)
  const stem = m ? m[1] : base
  let i = m ? Number(m[2]) + 1 : 2
  while (set.has(`${stem}-${i}`)) i++
  return `${stem}-${i}`
}

/** All players referenced by spawnInfos, in order. */
export function players(t: Template): string[] {
  return t.spawnInfos.map(s => s.spawn)
}

export function fmtNum(n: number | undefined): string {
  if (n === undefined) return '—'
  return n.toLocaleString(locale())
}

export function fmtShort(n: number | undefined): string {
  if (n === undefined) return ''
  if (Math.abs(n) >= 1_000_000) return +(n / 1_000_000).toFixed(2) + 'M'
  if (Math.abs(n) >= 1000) return +(n / 1000).toFixed(1) + 'k'
  return String(n)
}

export const BIOMES = [
  { value: 'Grass', label: tr("Трава") },
  { value: 'Sand', label: tr("Песок") },
  { value: 'Dirt', label: tr("Земля") },
  { value: 'Snow', label: tr("Снег") },
  { value: 'Lava', label: tr("Лава") },
  { value: 'Autumn', label: tr("Осень") },
  { value: 'Deathland', label: tr("Мёртвые земли") },
]

export const FACTIONS = [
  { value: 'human', label: tr("Храм") },
  { value: 'undead', label: tr("Некрополь") },
  { value: 'nature', label: tr("Роща") },
  { value: 'dungeon', label: tr("Подземелье") },
  { value: 'demon', label: tr("Улей") },
  { value: 'unfrozen', label: tr("Раскол") },
]

export const MAIN_OBJECT_TYPES = [
  { value: 'Spawn', label: tr("Старт игрока"), hint: tr("Стартовый город игрока") },
  { value: 'City', label: tr("Город"), hint: tr("Нейтральный или принадлежащий игроку город") },
  { value: 'AbandonedOutpost', label: tr("Заброшенный аванпост"), hint: tr("Захватываемые руины без фракции") },
  { value: 'GladiatorArena', label: tr("Арена гладиаторов"), hint: tr("Для условия победы «Финальная битва»") },
]

export const PLACEMENTS = [
  { value: 'Uniform', label: tr("Свободно"), hint: tr("Случайная точка в зоне (можно сместить параметрами)") },
  { value: 'Center', label: tr("В центре"), hint: tr("В центре зоны") },
  { value: 'Connection', label: tr("У прохода"), hint: tr("Рядом с воротами указанной связи") },
  { value: 'NearZone', label: tr("У зоны"), hint: tr("Рядом с границей указанной соседней зоны") },
]

/** Guard reaction levels, index 0..5 (ESquadReactionType, per community reverse-engineering). */
export const REACTIONS = [tr("Агрессивная"), tr("Враждебная"), tr("Обычная"), tr("Дружелюбная"), tr("Мирная"), tr("Покорная")]

export const PLAYER_IDS = ['Player1', 'Player2', 'Player3', 'Player4', 'Player5', 'Player6', 'Player7', 'Player8']

export const ROAD_TYPES = [
  { value: 'Stone', label: tr("Мощёная") },
  { value: 'Dirt', label: tr("Грунтовая") },
]

export const ENDPOINT_TYPES = [
  { value: 'MainObject', label: tr("Главный объект") },
  { value: 'Connection', label: tr("Проход (связь)") },
  { value: 'Crossroads', label: tr("Перекрёсток зоны") },
  { value: 'MandatoryContent', label: tr("Объект наполнения") },
]

export const RULE_TYPES = [
  { value: 'Road', label: tr("Расстояние до дороги"), args: 'none' },
  { value: 'Crossroads', label: tr("До перекрёстка"), args: 'none' },
  { value: 'MainObject', label: tr("До главного объекта"), args: 'index' },
  { value: 'Sid', label: tr("До объекта по sid"), args: 'sid' },
  { value: 'Connection', label: tr("До прохода"), args: 'connection' },
  { value: 'MandatoryContent', label: tr("До объекта наполнения"), args: 'content' },
] as const

export const PLAYER_LABEL = (p: string) => p.replace(/^Player(\d+)$/, tr("Игрок $1"))

/** Biome a zone will get when it is fixed by the template (single literal, or copied from such a zone). */
export function zoneBiomes(v: Variant): Map<string, string> {
  const byName = new Map(v.zones.map(z => [z.name, z]))
  const out = new Map<string, string>()
  const resolve = (name: string, depth = 0): string | undefined => {
    const z = byName.get(name)
    const b = z?.zoneBiome
    if (!b || depth > 6) return undefined
    if (b.type === 'FromList') { const lit = b.args.filter(a => !a.startsWith('differentFrom')); return lit.length === 1 ? lit[0] : undefined }
    if (b.type === 'MatchZone' && b.args[0]) return resolve(b.args[0], depth + 1)
    return undefined
  }
  for (const z of v.zones) { const b = resolve(z.name); if (b) out.set(z.name, b) }
  return out
}
