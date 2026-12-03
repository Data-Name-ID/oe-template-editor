// Serialises a template the way the game's own files are written:
// Allman braces, tab indentation, CRLF, short records and primitive lists inline,
// a blank line between top-level sections, and float fields always carrying a decimal point.
import numberKindsJson from '../data/numberKinds.json'

const numberKinds = numberKindsJson as Record<string, 'int' | 'float' | 'mixed'>

/** Extra float paths the editor can create that may not occur in built-ins. */
const EXTRA_FLOAT_PATHS = new Set<string>([])

/** Canonical key order of every object type, as written in the game's own files. */
const ORDER: Record<string, string[]> = {
  '$': ['name', 'description', 'descBlocks', 'displayWinCondition', 'gameMode', 'sizeX', 'sizeZ', 'spawnInfos', 'maxAlliancesCount', 'gameRules', 'globalBans', 'valueOverrides', 'variants', 'zoneLayouts', 'mandatoryContent', 'contentCountLimits', 'contentPools', 'contentLists', 'orientation'],
  '$.gameRules': ['heroCountMin', 'heroCountMax', 'heroCountIncrement', 'heroHireBan', 'factionLawsExpModifier', 'astrologyExpModifier', 'encounterHoles', 'bonuses', 'winConditions', 'tournamentRules', 'globalBans'],
  '$.gameRules.winConditions': ['classic', 'desertion', 'desertionDay', 'desertionValue', 'heroLighting', 'heroLightingDay', 'lostStartHero', 'lostStartCity', 'lostStartCityDay', 'cityHold', 'cityHoldDays', 'isResetColdownCityHold', 'championSelectRule', 'gladiatorArena', 'gladiatorArenaRegistrationStartWork', 'gladiatorArenaRegistrationStartFight', 'gladiatorArenaDaysDelayStart', 'gladiatorArenaCountDay', 'tournament', 'tournamentPointsToWin', 'tournamentSaveArmy', 'tournamentDays', 'tournamentAnnounceDays', 'holdCityWinCon'],
  '$.spawnInfos[]': ['spawn', 'allianceIndex', 'isAllianceLocked'],
  '$.gameRules.bonuses[]': ['sid', 'receiverSide', 'receiverFilter', 'parameters'],
  '$.gameRules.bonuses': ['sid', 'receiverSide', 'receiverFilter', 'parameters'],
  '$.globalBans': ['heroes', 'skills', 'magics', 'items', 'units'],
  '$.valueOverrides[]': ['sid', 'variant', 'guardValue'],
  '$.variants[]': ['orientation', 'border', 'river', 'zones', 'connections'],
  '$.variants[].orientation': ['mode', 'zeroAngleZone', 'baseAngleMin', 'baseAngleMax', 'randomAngleAmplitude', 'randomAngleStep'],
  '$.variants[].border': ['cornerRadius', 'obstaclesWidth', 'obstaclesNoise', 'waterWidth', 'waterNoise', 'waterType'],
  '$.variants[].river': ['createRiverSystem', 'tributarySpacing'],
  '$.variants[].zones[]': ['name', 'size', 'layout', 'zoneBiome', 'contentBiome', 'metaObjectsBiome', 'mainObjects', 'crossroadsPosition', 'roads', 'mandatoryContent', 'contentCountLimits', 'guardedContentPool', 'unguardedContentPool', 'resourcesContentPool', 'guardedContentValue', 'guardedContentValuePerArea', 'unguardedContentValue', 'unguardedContentValuePerArea', 'resourcesValue', 'resourcesValuePerArea', 'randomHireEnableWeeklyUnitIncrement', 'randomHireEnableModificatorWeeklyUnitIncrement', 'randomHireInitialUnitIncrement', 'diplomacyModifier', 'guardReactionDistribution', 'guardMultiplier', 'guardRandomization', 'guardWeeklyIncrement', 'guardCutoffValue', 'encounterHolesSettings'],
  '$.variants[].zones[].encounterHolesSettings': ['affectedEncounters', 'twoHoleEncounters'],
  '$.variants[].zones[].mainObjects[]': ['type', 'spawn', 'owner', 'holdCityWinCon', 'placement', 'placementArgs', 'uniformPlacementAnchors', 'faction', 'buildingsConstructionSid', 'buildingsBanSid', 'initialUnitIncrement', 'enableWeeklyUnitIncrement', 'guardChance', 'guardValue', 'guardWeeklyIncrement', 'guardRandomization', 'removeGuardIfHasOwner', 'isKeyObject'],
  '$.variants[].zones[].mainObjects[].uniformPlacementAnchors[]': ['type', 'weight', 'zoneName'],
  '$.variants[].zones[].roads[]': ['type', 'from', 'to'],
  '$.variants[].connections[]': ['name', 'from', 'to', 'connectionType', 'simTurnSquad', 'portalPlacementRulesFrom', 'portalPlacementRulesTo', 'guardZone', 'guardValue', 'guardWeeklyIncrement', 'guardEscape', 'guardMatchGroup', 'guardRandomization', 'gatePlacement', 'road', 'length'],
  '$.zoneLayouts[]': ['name', 'obstaclesFill', 'obstaclesFillVoid', 'lakesFill', 'minLakeArea', 'elevationClusterScale', 'elevationModes', 'roadClusterArea', 'guardedEncounterResourceFractions', 'ambientPickupDistribution'],
  '$.zoneLayouts[].elevationModes[]': ['weight', 'minElevatedFraction', 'maxElevatedFraction'],
  '$.zoneLayouts[].guardedEncounterResourceFractions': ['countBounds', 'fractions'],
  '$.zoneLayouts[].ambientPickupDistribution': ['repulsion', 'noise', 'roadAttraction', 'obstacleAttraction', 'groupSizeWeights'],
  '$.mandatoryContent[]': ['name', 'content'],
  '$.mandatoryContent[].content[]': ['name', 'owner', 'sid', 'variant', 'includeLists', 'isMine', 'isGuarded', 'soloEncounter', 'designatedEncounter', 'road', 'guardValue', 'content', 'rules'],
  '$.mandatoryContent[].content[].content[]': ['sid', 'variant', 'weight'],
  '$.contentCountLimits[]': ['name', 'limits'],
  '$.contentCountLimits[].limits[]': ['sid', 'variant', 'includeLists', 'content', 'maxCount'],
}
const RULE = ['type', 'args', 'targetMin', 'targetMax', 'target', 'weight']
const SELECTOR = ['type', 'args']
for (const p of ['$.mandatoryContent[].content[].rules[]', '$.mandatoryContent[].content[].rules', '$.variants[].connections[].portalPlacementRulesFrom[]', '$.variants[].connections[].portalPlacementRulesTo[]']) ORDER[p] = RULE
for (const p of ['zoneBiome', 'contentBiome', 'metaObjectsBiome']) ORDER['$.variants[].zones[].' + p] = SELECTOR
ORDER['$.variants[].zones[].mainObjects[].faction'] = SELECTOR
ORDER['$.variants[].zones[].roads[].from'] = SELECTOR
ORDER['$.variants[].zones[].roads[].to'] = SELECTOR

/** Known keys in canonical order first, unknown keys after them in their existing order. */
function orderedKeys(obj: Record<string, unknown>, path: string, canonical: boolean): string[] {
  const keys = Object.keys(obj)
  const order = canonical ? ORDER[path] : undefined
  if (!order) return keys
  const rank = new Map(order.map((k, i) => [k, i]))
  const known = keys.filter(k => rank.has(k)).sort((a, b) => rank.get(a)! - rank.get(b)!)
  return [...known, ...keys.filter(k => !rank.has(k))]
}

function isPrimitive(v: unknown): boolean {
  return v === null || typeof v !== 'object'
}

function fmtNumber(v: number, path: string): string {
  if (!Number.isFinite(v)) return '0'
  const kind = numberKinds[path] ?? (EXTRA_FLOAT_PATHS.has(path) ? 'float' : undefined)
  if ((kind === 'float' || kind === 'mixed') && Number.isInteger(v)) return v.toFixed(1)
  // Avoid binary noise such as 0.30000000000000004 produced by UI arithmetic.
  const s = String(v)
  if (/\d{12,}/.test(s.split('.')[1] ?? '')) return String(Number(v.toPrecision(12)))
  return s
}

function fmtPrimitive(v: unknown, path: string): string {
  if (typeof v === 'number') return fmtNumber(v, path)
  return JSON.stringify(v)
}

function inlineArray(arr: unknown[], path: string): string {
  if (arr.length === 0) return '[ ]'
  return '[ ' + arr.map(v => fmtPrimitive(v, path + '[]')).join(', ') + ' ]'
}

/** One-line form for flat records (primitive values or primitive lists only). */
function tryInlineObject(obj: Record<string, unknown>, path: string, max: number, canonical: boolean): string | null {
  const parts: string[] = []
  for (const k of orderedKeys(obj, path, canonical)) {
    const v = obj[k]
    if (isPrimitive(v)) parts.push(`${JSON.stringify(k)}: ${fmtPrimitive(v, path + '.' + k)}`)
    else if (Array.isArray(v) && v.every(isPrimitive)) parts.push(`${JSON.stringify(k)}: ${inlineArray(v, path + '.' + k)}`)
    else return null
  }
  const s = parts.length ? '{ ' + parts.join(', ') + ' }' : '{ }'
  return s.length <= max ? s : null
}

function write(v: unknown, path: string, depth: number, canonical: boolean): string {
  const ind = '\t'.repeat(depth)
  if (isPrimitive(v)) return fmtPrimitive(v, path)
  if (Array.isArray(v)) {
    if (v.every(isPrimitive)) return inlineArray(v, path)
    const items = v.map(item => {
      const child = path + '[]'
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        const inl = tryInlineObject(item as Record<string, unknown>, child, 160, canonical)
        if (inl) return ind + '\t' + inl
      }
      return ind + '\t' + write(item, child, depth + 1, canonical)
    })
    return '[\r\n' + items.join(',\r\n') + '\r\n' + ind + ']'
  }
  const obj = v as Record<string, unknown>
  const keys = orderedKeys(obj, path, canonical)
  if (keys.length === 0) return '{ }'
  const lines = keys.map(k => {
    const val = obj[k]
    const child = path + '.' + k
    const head = ind + '\t' + JSON.stringify(k) + ':'
    if (isPrimitive(val) || (Array.isArray(val) && val.every(isPrimitive))) return head + ' ' + write(val, child, depth + 1, canonical)
    // Allman: the opening bracket goes on its own line.
    return head + '\r\n' + ind + '\t' + write(val, child, depth + 1, canonical)
  })
  const sep = depth === 0 ? ',\r\n\r\n' : ',\r\n'
  return '{\r\n' + lines.join(sep) + '\r\n' + ind + '}'
}

/** `canonical` (default) writes known keys in the game's order; false keeps the in-memory order. */
export function serializeTemplate(t: unknown, canonical = true): string {
  return write(t, '$', 0, canonical) + '\r\n'
}

/** Strict parse; strips a UTF-8 BOM and reports the line/column of syntax errors. */
export function parseTemplateText(text: string): unknown {
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  try {
    return JSON.parse(clean)
  } catch (e) {
    const msg = (e as Error).message
    const m = /position (\d+)/.exec(msg)
    if (m) {
      const pos = Number(m[1])
      const before = clean.slice(0, pos)
      const line = before.split('\n').length
      const col = pos - before.lastIndexOf('\n')
      throw new Error(`JSON syntax error at line ${line}, column ${col}: ${msg}`)
    }
    throw e
  }
}
