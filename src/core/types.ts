// Loose structural types for *.rmg.json templates. Every object keeps unknown keys untouched,
// so the editor never drops data it does not understand.

export type Json = null | boolean | number | string | Json[] | { [k: string]: Json }

export interface Rule {
  type: string
  args?: Json[]
  target?: number
  targetMin?: number
  targetMax?: number
  weight?: number
  [k: string]: unknown
}

export interface Selector {
  type: string
  args: string[]
  [k: string]: unknown
}

export interface MainObject {
  type: string
  spawn?: string
  owner?: string
  faction?: Selector
  placement?: string
  placementArgs?: string[]
  guardChance?: number
  guardValue?: number
  guardWeeklyIncrement?: number
  guardRandomization?: number
  removeGuardIfHasOwner?: boolean
  buildingsConstructionSid?: string
  buildingsBanSid?: string
  holdCityWinCon?: boolean
  isKeyObject?: boolean
  enableWeeklyUnitIncrement?: boolean
  initialUnitIncrement?: number
  uniformPlacementAnchors?: { type: string; zoneName?: string; weight?: number }[]
  [k: string]: unknown
}

export interface ZoneRoad {
  type: string
  from: Selector
  to: Selector
  [k: string]: unknown
}

export interface Zone {
  name: string
  size: number
  layout: string
  zoneBiome?: Selector
  contentBiome?: Selector
  metaObjectsBiome?: Selector
  mainObjects: MainObject[]
  crossroadsPosition?: number
  roads?: ZoneRoad[]
  mandatoryContent?: string[] | string
  contentCountLimits?: string[] | string
  guardedContentPool?: string[]
  unguardedContentPool?: string[]
  resourcesContentPool?: string[]
  guardedContentValue?: number
  guardedContentValuePerArea?: number
  unguardedContentValue?: number
  unguardedContentValuePerArea?: number
  resourcesValue?: number
  resourcesValuePerArea?: number
  randomHireEnableWeeklyUnitIncrement?: boolean[]
  randomHireEnableModificatorWeeklyUnitIncrement?: boolean[]
  randomHireInitialUnitIncrement?: number[]
  diplomacyModifier?: number
  guardReactionDistribution?: number[]
  guardMultiplier?: number
  guardRandomization?: number
  guardWeeklyIncrement?: number
  guardCutoffValue?: number
  encounterHolesSettings?: { affectedEncounters: number; twoHoleEncounters: number }
  [k: string]: unknown
}

export interface Connection {
  name: string
  from: string
  to: string
  connectionType: string
  guardValue?: number
  guardWeeklyIncrement?: number
  guardRandomization?: number
  guardEscape?: boolean
  guardMatchGroup?: string
  guardZone?: string
  gatePlacement?: string
  length?: number
  road?: boolean
  simTurnSquad?: boolean
  portalPlacementRulesFrom?: Rule[]
  portalPlacementRulesTo?: Rule[]
  [k: string]: unknown
}

export interface Variant {
  orientation: {
    mode: string
    zeroAngleZone: string
    baseAngleMin: number
    baseAngleMax: number
    randomAngleAmplitude: number
    randomAngleStep: number
    [k: string]: unknown
  }
  border: {
    cornerRadius: number
    obstaclesWidth: number
    obstaclesNoise: { amp: number; freq: number }[]
    waterWidth: number
    waterNoise: { amp: number; freq: number }[]
    waterType: string
    [k: string]: unknown
  }
  river?: { createRiverSystem: boolean; tributarySpacing: number; [k: string]: unknown }
  zones: Zone[]
  connections: Connection[]
  [k: string]: unknown
}

export interface ContentItem {
  sid?: string
  name?: string
  variant?: number
  isMine?: boolean
  isGuarded?: boolean
  soloEncounter?: boolean
  designatedEncounter?: boolean
  guardValue?: number
  owner?: string
  road?: boolean
  includeLists?: string[]
  content?: { sid: string; variant?: number; weight?: number }[]
  rules?: Rule[] | Rule
  [k: string]: unknown
}

export interface MandatoryContentSet {
  name: string
  content: ContentItem[]
  [k: string]: unknown
}

export interface CountLimit {
  sid?: string
  variant?: number
  maxCount: number
  includeLists?: string[]
  content?: { sid: string }[]
  [k: string]: unknown
}

export interface ContentLimitSet {
  name: string
  limits: CountLimit[]
  [k: string]: unknown
}

export interface ZoneLayout {
  name: string
  obstaclesFill: number
  obstaclesFillVoid: number
  lakesFill: number
  minLakeArea: number
  elevationClusterScale: number
  elevationModes: { weight: number; minElevatedFraction: number; maxElevatedFraction: number }[]
  roadClusterArea: number
  ambientPickupDistribution?: Record<string, unknown>
  guardedEncounterResourceFractions?: { countBounds: number[]; fractions: number[] }
  [k: string]: unknown
}

export interface Bonus {
  sid: string
  receiverSide: number
  receiverFilter: string
  parameters: string[]
  [k: string]: unknown
}

export interface Bans {
  heroes: string[]
  skills: string[]
  magics: string[]
  items: string[]
  units: string[]
  [k: string]: unknown
}

export interface Template {
  name: string
  description?: string
  descBlocks?: { blocks: { type: string; p?: string[] }[] }
  displayWinCondition?: string
  gameMode: string
  sizeX: number
  sizeZ: number
  spawnInfos: { spawn: string; allianceIndex: number; isAllianceLocked: boolean }[]
  maxAlliancesCount?: number
  gameRules: Record<string, unknown> & {
    bonuses?: Bonus[] | Bonus
    winConditions?: Record<string, unknown>
  }
  globalBans: Bans
  valueOverrides: { sid: string; variant?: number; guardValue: number }[]
  variants: Variant[]
  zoneLayouts: ZoneLayout[]
  mandatoryContent: MandatoryContentSet[]
  contentCountLimits: ContentLimitSet[]
  contentPools?: Json[]
  contentLists?: Json[]
  [k: string]: unknown
}

/** Zone/connection references are lists in most files but plain strings in a few built-ins. */
export function asList(v: string[] | string | undefined): string[] {
  if (v === undefined) return []
  return Array.isArray(v) ? v : [v]
}

export function asRuleList(v: Rule[] | Rule | undefined): Rule[] {
  if (!v) return []
  return Array.isArray(v) ? v : [v]
}
