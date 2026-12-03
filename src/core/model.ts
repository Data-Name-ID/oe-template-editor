// Derived, read-only facts about template objects used by the UI.
import type { Connection, Template, Variant, Zone } from './types'

export type ZoneRole = 'spawn' | 'center' | 'treasure' | 'supertreasure' | 'side' | 'connector' | 'arena' | 'other'

export const ROLE_LABEL: Record<ZoneRole, string> = {
  spawn: 'старт игрока',
  center: 'центр',
  treasure: 'сокровищница',
  supertreasure: 'супер-сокровищница',
  side: 'боковая',
  connector: 'переход',
  arena: 'арена',
  other: 'зона',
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
  { value: 'Direct', label: 'Прямая', hint: 'Проход между зонами с охраной на границе' },
  { value: 'Default', label: 'Обычная', hint: 'Проход, который генератор размещает сам' },
  { value: 'Portal', label: 'Портал', hint: 'Пара порталов: зоны не обязаны соприкасаться' },
  { value: 'Proximity', label: 'Соседство', hint: 'Зоны должны граничить, но прохода нет' },
  { value: 'GladiatorArena', label: 'Арена', hint: 'Связь с ареной гладиаторов' },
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
  return n.toLocaleString('ru-RU')
}

export function fmtShort(n: number | undefined): string {
  if (n === undefined) return ''
  if (Math.abs(n) >= 1_000_000) return +(n / 1_000_000).toFixed(2) + 'M'
  if (Math.abs(n) >= 1000) return +(n / 1000).toFixed(1) + 'k'
  return String(n)
}

export const BIOMES = [
  { value: 'Grass', label: 'Трава' },
  { value: 'Sand', label: 'Песок' },
  { value: 'Dirt', label: 'Земля' },
  { value: 'Snow', label: 'Снег' },
  { value: 'Lava', label: 'Лава' },
  { value: 'Autumn', label: 'Осень' },
  { value: 'Deathland', label: 'Мёртвые земли' },
]

export const FACTIONS = [
  { value: 'human', label: 'Храм' },
  { value: 'undead', label: 'Некрополь' },
  { value: 'nature', label: 'Роща' },
  { value: 'dungeon', label: 'Подземелье' },
  { value: 'demon', label: 'Улей' },
  { value: 'unfrozen', label: 'Раскол' },
]

export const MAIN_OBJECT_TYPES = [
  { value: 'Spawn', label: 'Старт игрока', hint: 'Стартовый город игрока' },
  { value: 'City', label: 'Город', hint: 'Нейтральный или принадлежащий игроку город' },
  { value: 'AbandonedOutpost', label: 'Заброшенный аванпост', hint: 'Захватываемые руины без фракции' },
  { value: 'GladiatorArena', label: 'Арена гладиаторов', hint: 'Для условия победы «Финальная битва»' },
]

export const PLACEMENTS = [
  { value: 'Uniform', label: 'Свободно', hint: 'Случайная точка в зоне (можно сместить параметрами)' },
  { value: 'Center', label: 'В центре', hint: 'В центре зоны' },
  { value: 'Connection', label: 'У прохода', hint: 'Рядом с воротами указанной связи' },
  { value: 'NearZone', label: 'У зоны', hint: 'Рядом с границей указанной соседней зоны' },
]

/** Guard reaction levels, index 0..5 (ESquadReactionType, per community reverse-engineering). */
export const REACTIONS = ['Агрессивная', 'Враждебная', 'Обычная', 'Дружелюбная', 'Мирная', 'Покорная']

export const PLAYER_IDS = ['Player1', 'Player2', 'Player3', 'Player4', 'Player5', 'Player6', 'Player7', 'Player8']

export const ROAD_TYPES = [
  { value: 'Stone', label: 'Мощёная' },
  { value: 'Dirt', label: 'Грунтовая' },
]

export const ENDPOINT_TYPES = [
  { value: 'MainObject', label: 'Главный объект' },
  { value: 'Connection', label: 'Проход (связь)' },
  { value: 'Crossroads', label: 'Перекрёсток зоны' },
  { value: 'MandatoryContent', label: 'Объект наполнения' },
]

export const RULE_TYPES = [
  { value: 'Road', label: 'Расстояние до дороги', args: 'none' },
  { value: 'Crossroads', label: 'До перекрёстка', args: 'none' },
  { value: 'MainObject', label: 'До главного объекта', args: 'index' },
  { value: 'Sid', label: 'До объекта по sid', args: 'sid' },
  { value: 'Connection', label: 'До прохода', args: 'connection' },
  { value: 'MandatoryContent', label: 'До объекта наполнения', args: 'content' },
] as const

export const PLAYER_LABEL = (p: string) => p.replace(/^Player(\d+)$/, 'Игрок $1')
