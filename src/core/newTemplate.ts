// Creates a complete, valid starting template from a few choices. Values follow the
// most common settings of the built-in templates.
import type { Connection, MainObject, MandatoryContentSet, Template, Variant, Zone } from './types'
import { BASE_LIMITS, LAYOUT_PRESETS } from './presets'
import { buildDescBlocks } from './rules'
import type { Point } from './store'

export type Topology = 'duel' | 'ring' | 'hub' | 'blank'

export interface NewOptions {
  name: string
  players: number
  size: number
  mode: 'Classic' | 'SingleHero'
  topology: Topology
  treasuresPerPlayer: number
  /** Plain text for the card. Custom templates cannot add localisation keys, so the game shows it as is. */
  description?: string
}

const LETTERS = 'ABCDEFGH'

function spawnObj(player: string): MainObject {
  return { type: 'Spawn', spawn: player, placement: 'Uniform', placementArgs: ['true', '0.7', '0'], buildingsConstructionSid: 'default_buildings_construction', guardChance: 0.5, guardValue: 3000, guardWeeklyIncrement: 0.1, removeGuardIfHasOwner: true }
}
function cityObj(center: boolean, differentFrom?: string): MainObject {
  return {
    type: 'City', placement: center ? 'Center' : 'Uniform', ...(center ? {} : { placementArgs: ['false', '-0.4', '3'] }),
    faction: { type: 'FromList', args: differentFrom ? [`differentFrom: 0 ${differentFrom}`] : [] },
    buildingsConstructionSid: center ? 'rich_buildings_construction' : 'poor_buildings_construction',
    guardChance: 1.0, guardValue: center ? 25000 : 10000, guardWeeklyIncrement: 0.1,
  }
}

function zone(name: string, role: 'spawn' | 'treasure' | 'center', o: Partial<Zone> = {}): Zone {
  const common = {
    crossroadsPosition: 0,
    roads: [],
    randomHireEnableWeeklyUnitIncrement: Array(7).fill(true),
    randomHireEnableModificatorWeeklyUnitIncrement: Array(7).fill(true),
    randomHireInitialUnitIncrement: Array(7).fill(1),
    diplomacyModifier: -0.5,
    guardRandomization: 0.05,
    encounterHolesSettings: { affectedEncounters: 0.0, twoHoleEncounters: 0.0 },
  }
  const byRole = {
    spawn: {
      size: 1.0, layout: 'zone_layout_spawn', mandatoryContent: ['mandatory_content_spawn'], contentCountLimits: ['content_limits_spawn'],
      guardedContentPool: ['classic_template_pool_random_t1_base'], unguardedContentPool: ['classic_template_pool_random_unguarded_t1_base'],
      resourcesContentPool: ['content_pool_general_resources_start_zone_medium'],
      guardedContentValue: 250000, guardedContentValuePerArea: 0, unguardedContentValue: 35000, unguardedContentValuePerArea: 0, resourcesValue: 20000, resourcesValuePerArea: 0,
      guardReactionDistribution: [2, 2, 1, 1, 0, 0], guardMultiplier: 1.0, guardWeeklyIncrement: 0.15, guardCutoffValue: 1500,
    },
    treasure: {
      size: 1.0, layout: 'zone_layout_side', mandatoryContent: ['mandatory_content_treasure'], contentCountLimits: ['content_limits_treasure'],
      guardedContentPool: ['classic_template_pool_random_t3_item', 'classic_template_pool_random_t3_pandora', 'classic_template_pool_random_t3_hire', 'classic_template_pool_random_t3_unit_bank', 'classic_template_pool_random_t3_res_bank', 'classic_template_pool_random_t3_stat', 'classic_template_pool_random_t3_magic'],
      unguardedContentPool: ['classic_template_pool_random_unguarded_t3_item', 'classic_template_pool_random_unguarded_t3_pandora', 'classic_template_pool_random_unguarded_t3_hire', 'classic_template_pool_random_unguarded_t3_unit_bank', 'classic_template_pool_random_unguarded_t3_res_bank', 'classic_template_pool_random_unguarded_t3_stat', 'classic_template_pool_random_unguarded_t3_magic'],
      resourcesContentPool: ['content_pool_general_resources_treasure_zone_poor'],
      guardedContentValue: 500000, guardedContentValuePerArea: 0, unguardedContentValue: 30000, unguardedContentValuePerArea: 0, resourcesValue: 15000, resourcesValuePerArea: 0,
      guardReactionDistribution: [3, 2, 0, 0, 0, 0], guardMultiplier: 1.5, guardWeeklyIncrement: 0.15, guardCutoffValue: 1500,
    },
    center: {
      size: 1.5, layout: 'zone_layout_center', mandatoryContent: ['mandatory_content_center'], contentCountLimits: ['content_limits_center'],
      guardedContentPool: ['classic_template_pool_random_t5_item', 'classic_template_pool_random_t5_pandora', 'classic_template_pool_random_t5_hire', 'classic_template_pool_random_t5_unit_bank', 'classic_template_pool_random_t5_res_bank', 'classic_template_pool_random_t5_stat', 'classic_template_pool_random_t5_magic'],
      unguardedContentPool: ['classic_template_pool_random_unguarded_t5_item', 'classic_template_pool_random_unguarded_t5_pandora', 'classic_template_pool_random_unguarded_t5_hire', 'classic_template_pool_random_unguarded_t5_unit_bank', 'classic_template_pool_random_unguarded_t5_res_bank', 'classic_template_pool_random_unguarded_t5_stat', 'classic_template_pool_random_unguarded_t5_magic'],
      resourcesContentPool: ['content_pool_general_resources_treasure_zone_rich'],
      guardedContentValue: 1000000, guardedContentValuePerArea: 0, unguardedContentValue: 0, unguardedContentValuePerArea: 0, resourcesValue: 0, resourcesValuePerArea: 0,
      guardReactionDistribution: [3, 2, 0, 0, 0, 0], guardMultiplier: 1.6, guardWeeklyIncrement: 0.2, guardCutoffValue: 2500,
    },
  }[role]
  const biome = role === 'treasure' ? { type: 'FromList', args: [] as string[] } : { type: 'MatchMainObject', args: ['0'] }
  return {
    name, ...byRole, zoneBiome: structuredClone(biome), contentBiome: structuredClone(biome), metaObjectsBiome: structuredClone(biome),
    mainObjects: [], ...common, ...o,
  } as Zone
}

const conn = (from: string, to: string, guardValue: number, type = 'Direct'): Connection =>
  ({ name: `${from}-${to}`, from, to, connectionType: type, guardValue, guardWeeklyIncrement: 0.2, road: true })

function mandatorySets(): MandatoryContentSet[] {
  const near = (idx: string, min: number, max: number, w = 1) => ({ type: 'MainObject', args: [idx], targetMin: min, targetMax: max, weight: w })
  const road = (min: number, max: number, w = 1) => ({ type: 'Road', args: [], targetMin: min, targetMax: max, weight: w })
  return [
    { name: 'mandatory_content_spawn', content: [
      { name: 'name_mine_wood', sid: 'mine_wood', isMine: true, isGuarded: false, rules: [near('0', 0.1, 0.25, 2), road(0.0, 0.05)] },
      { name: 'name_mine_ore', sid: 'mine_ore', isMine: true, isGuarded: false, rules: [near('0', 0.1, 0.25, 2), road(0.0, 0.05)] },
      { name: 'name_mine_gold', sid: 'mine_gold', isMine: true, isGuarded: true, rules: [near('0', 0.3, 0.5), road(0.0, 0.1)] },
      { name: 'name_mine_by_biome', includeLists: ['basic_content_list_rare_mines_by_biome'], isMine: true, rules: [near('0', 0.3, 0.6), road(0.0, 0.1)] },
      { sid: 'watchtower', isMine: false, isGuarded: false, rules: [near('0', 0.15, 0.3)] },
      // Two low-tier dwellings (tiers 1–4): a single any-tier roll could give one player a tier 7 at the start.
      { includeLists: ['content_list_building_random_hires_low_tier'] },
      { includeLists: ['content_list_building_random_hires_low_tier'] },
      { includeLists: ['basic_content_list_building_hero_buff_tier_1'] },
    ] },
    { name: 'mandatory_content_treasure', content: [
      { sid: 'mine_crystals', isMine: true, isGuarded: true, rules: [road(0.0, 0.1)] },
      { sid: 'mine_mercury', isMine: true, isGuarded: true, rules: [road(0.0, 0.1)] },
      { sid: 'mine_gemstones', isMine: true, isGuarded: true, rules: [road(0.0, 0.1)] },
      { sid: 'mana_well', isGuarded: false, rules: [road(0.0, 0.15)] },
      { includeLists: ['basic_content_list_building_guarded_resource_banks_tier_2'] },
      { sid: 'random_item_epic' },
    ] },
    { name: 'mandatory_content_center', content: [
      { sid: 'dragon_utopia', rules: [{ type: 'Sid', args: ['dragon_utopia'], targetMin: 0.5, targetMax: 0.5, weight: 1 }] },
      { sid: 'random_hire_7' },
      { sid: 'random_item_legendary' },
      { sid: 'random_item_legendary' },
      { sid: 'mana_well', isGuarded: false },
    ] },
  ]
}

const TR: Record<string, string> = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' }
export function slug(s: string): string {
  return [...s.toLowerCase()].map(c => TR[c] ?? c).join('').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
}

export function createTemplate(o: NewOptions): { doc: Template; positions: Record<string, Point> } {
  const players = Array.from({ length: o.players }, (_, i) => `Player${i + 1}`)
  const zones: Zone[] = []
  const conns: Connection[] = []
  const pos: Record<string, Point> = {}
  const C = 500
  const ring = (i: number, n: number, r: number): Point => {
    const a = -Math.PI + (2 * Math.PI * i) / n
    return { x: Math.round(C + Math.cos(a) * r), y: Math.round(C + Math.sin(a) * r) }
  }
  const spawnName = (i: number) => `Spawn-${LETTERS[i]}`
  const withCenter = o.topology !== 'blank' && o.topology !== 'ring'

  players.forEach((p, i) => {
    const name = spawnName(i)
    zones.push(zone(name, 'spawn', { mainObjects: [spawnObj(p)] }))
    pos[name] = ring(i, players.length, 400)
  })
  if (withCenter || o.topology === 'ring') {
    zones.push(zone('Center', 'center', { mainObjects: [cityObj(true)], size: 1.5 }))
    pos.Center = { x: C, y: C }
  }

  if (o.topology === 'duel' || o.topology === 'ring') {
    players.forEach((_, i) => {
      for (let t = 0; t < o.treasuresPerPlayer; t++) {
        const name = `Treasure-${LETTERS[i]}${o.treasuresPerPlayer > 1 ? '-' + (t + 1) : ''}`
        zones.push(zone(name, 'treasure'))
        const base = ring(i, players.length, 400)
        const ang = Math.atan2(base.y - C, base.x - C), off = (t - (o.treasuresPerPlayer - 1) / 2) * 130
        pos[name] = o.topology === 'ring'
          ? ring(i + (t + 1) / (o.treasuresPerPlayer + 1), players.length, 380)
          : { x: Math.round(base.x + (C - base.x) * 0.5 - off * Math.sin(ang)), y: Math.round(base.y + (C - base.y) * 0.5 + off * Math.cos(ang)) }
        conns.push(conn(spawnName(i), name, 6000))
        if (o.topology === 'duel') conns.push(conn(name, 'Center', 45000))
        if (o.topology === 'ring') {
          const next = spawnName((i + 1) % players.length)
          if (t === o.treasuresPerPlayer - 1) conns.push(conn(name, next, 30000))
          else conns.push(conn(name, `Treasure-${LETTERS[i]}-${t + 2}`, 15000))
        }
      }
    })
    if (o.topology === 'ring') players.forEach((_, i) => conns.push(conn(spawnName(i), 'Center', 60000)))
    if (o.topology === 'duel' && o.treasuresPerPlayer === 0) players.forEach((_, i) => conns.push(conn(spawnName(i), 'Center', 45000)))
  } else if (o.topology === 'hub') {
    players.forEach((_, i) => conns.push(conn('Center', spawnName(i), 45000)))
  } else {
    players.forEach((_, i) => { if (i > 0) conns.push(conn(spawnName(i - 1), spawnName(i), 30000)) })
  }

  // Standard roads: town → each passable exit; pass-through zones join exits at the crossroads.
  for (const z of zones) {
    const exits = conns.filter(c => c.from === z.name || c.to === z.name)
    z.roads = z.mainObjects.length
      ? exits.map(c => ({ type: 'Stone', from: { type: 'MainObject', args: ['0'] }, to: { type: 'Connection', args: [c.name] } }))
      : exits.map(c => ({ type: 'Stone', from: { type: 'Crossroads' } as never, to: { type: 'Connection', args: [c.name] } }))
    if (!z.mainObjects.length) delete z.crossroadsPosition
  }

  const variant: Variant = {
    orientation: { mode: 'BoundingCircle', zeroAngleZone: 'Spawn-A', baseAngleMin: 45, baseAngleMax: 45, randomAngleAmplitude: 360, randomAngleStep: 90 },
    border: { cornerRadius: 0.0, obstaclesWidth: 3, obstaclesNoise: [{ amp: 0.5, freq: 6 }], waterWidth: 0, waterNoise: [{ amp: 1, freq: 12 }], waterType: 'water grass' },
    river: { createRiverSystem: true, tributarySpacing: 25 },
    zones,
    connections: conns,
  }
  const single = o.mode === 'SingleHero'
  const doc: Template = {
    name: o.name,
    description: o.description?.trim() || o.name,
    descBlocks: { blocks: [] },
    displayWinCondition: single && o.players === 2 ? 'win_condition_8' : 'win_condition_1',
    gameMode: o.mode,
    sizeX: o.size,
    sizeZ: o.size,
    spawnInfos: players.map(p => ({ spawn: p, allianceIndex: -1, isAllianceLocked: false })),
    gameRules: {
      heroCountMin: single ? 1 : 3, heroCountMax: single ? 1 : 8, heroCountIncrement: 1, heroHireBan: single,
      factionLawsExpModifier: 1.0, astrologyExpModifier: 1.0, encounterHoles: false, bonuses: [],
      winConditions: {
        classic: true, desertion: true, desertionDay: 3, desertionValue: 3000, heroLighting: true, heroLightingDay: 1,
        lostStartHero: single, lostStartCity: false, lostStartCityDay: 3, cityHold: false, cityHoldDays: 3, isResetColdownCityHold: false,
        championSelectRule: 'StartHero', gladiatorArena: false, gladiatorArenaRegistrationStartWork: false, gladiatorArenaRegistrationStartFight: true,
        gladiatorArenaDaysDelayStart: 21, gladiatorArenaCountDay: 8, tournament: false, tournamentPointsToWin: 2, tournamentSaveArmy: true,
        tournamentDays: [3, 3, 3], tournamentAnnounceDays: [6, 13, 20],
      },
    },
    globalBans: { heroes: [], skills: [], magics: [], items: [], units: [] },
    valueOverrides: [],
    variants: [variant],
    zoneLayouts: [
      { name: 'zone_layout_spawn', ...structuredClone(LAYOUT_PRESETS[0].layout) },
      { name: 'zone_layout_side', ...structuredClone(LAYOUT_PRESETS[1].layout) },
      { name: 'zone_layout_center', ...structuredClone(LAYOUT_PRESETS[1].layout), obstaclesFill: 0.36, obstaclesFillVoid: 0.6 },
    ],
    mandatoryContent: mandatorySets(),
    // Start zones get no top-tier Pandora boxes (variant 50) and at most one of tier 48, as in the game's templates.
    contentCountLimits: ['spawn', 'treasure', 'center'].map(r => ({
      name: `content_limits_${r}`,
      limits: structuredClone(BASE_LIMITS).map(l => (r === 'spawn' && l.sid === 'pandora_box' && (l.variant === 50 || l.variant === 48) ? { ...l, maxCount: l.variant === 50 ? 0 : 1 } : l)),
    })),
    contentPools: [],
    contentLists: [],
  }
  // Drop library entries the chosen topology does not use.
  const used = new Set(zones.flatMap(z => [z.layout, ...(z.mandatoryContent as string[]), ...(z.contentCountLimits as string[])]))
  doc.zoneLayouts = doc.zoneLayouts.filter(l => used.has(l.name))
  doc.mandatoryContent = doc.mandatoryContent.filter(m => used.has(m.name))
  doc.contentCountLimits = doc.contentCountLimits.filter(m => used.has(m.name))
  doc.descBlocks = { blocks: buildDescBlocks(doc) }
  return { doc, positions: pos }
}
