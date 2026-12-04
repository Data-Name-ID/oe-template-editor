// Identifier dictionaries for autocomplete:
//  - vocab.json: every string seen at a JSON path in the 66 built-in templates (scripts/gen-vocab.mjs)
//  - catalog.json: ids with in-game names (community data-mined tables, see docs/research)
//  - gameLists.json: the generator's content lists (with members) and pools (community copy of game data)
// Users can always type an identifier that is not in a list.
import vocabJson from '../data/vocab.json'
import catalogJson from '../data/catalog.json'
import gameListsJson from '../data/gameLists.json'
import type { Opt } from '../ui/fields'
import { ruIdLabel } from './ru'
import { tr, language } from '../i18n'

const vocab = vocabJson as Record<string, string[]>
interface CatEntry { id: string; label: string; group?: string; en?: string; tier?: number }
const catalog = catalogJson as Record<'objects' | 'skills' | 'heroes' | 'spells' | 'artifacts' | 'units', CatEntry[]>
export const gameLists = gameListsJson as { lists: Record<string, { sid: string; weight?: number; biome?: string; variant?: number }[]>; pools: Record<string, string[]> }

const cache = new Map<string, Opt[]>()
// Game names: Russian ones in the Russian interface, the game's English names in every other
// language (we have no official translations of game content for the others).
const gameName = (e: CatEntry) => (language().code === 'ru' ? e.label : e.en ?? e.label)

function seen(...paths: string[]): string[] {
  const s = new Set<string>()
  for (const p of paths) for (const v of vocab[p] ?? []) s.add(v)
  return [...s]
}

/** Merges catalog entries (with names) and raw ids, sorted by group then label; ids not in the catalog go last. */
function build(key: string, entries: CatEntry[], ids: string[]): Opt[] {
  let r = cache.get(key)
  if (r) return r
  const byId = new Map(entries.map(e => [e.id, e]))
  const out: Opt[] = entries.map(e => ({ value: e.id, label: gameName(e) + (e.group ? ` · ${tr(e.group)}` : '') }))
  for (const id of [...new Set(ids)].sort()) if (!byId.has(id)) { const l = ruIdLabel(id); out.push(l ? { value: id, label: l } : { value: id }) }
  cache.set(key, (r = out))
  return r
}

const GROUP: Record<string, string> = {}
for (const e of catalog.objects) if (e.group) GROUP[e.id] = e.group
/** Catalogue group of a map object (Russian source text, as in catalog.json), if known. */
export function catalogGroup(sid: string): string | undefined {
  return GROUP[sid]
}

const NAME: Record<string, string> = {}
for (const list of Object.values(catalog)) for (const e of list) NAME[e.id] = gameName(e)
/** Human-readable name of an id, if known. */
export function nameOf(id: string): string | undefined {
  return NAME[id] ?? ruIdLabel(id)
}

export function listMembers(id: string) {
  return gameLists.lists[id]
}

export const V = {
  contentSid: () => build('sid', catalog.objects, seen(
    '$.mandatoryContent[].content[].sid', '$.mandatoryContent[].content[].content[].sid',
    '$.contentCountLimits[].limits[].sid', '$.contentCountLimits[].limits[].content[].sid', '$.valueOverrides[].sid')),
  contentLists: () => build('lists', [], [...seen('$.mandatoryContent[].content[].includeLists[]', '$.contentCountLimits[].limits[].includeLists[]'), ...Object.keys(gameLists.lists)]),
  guardedPools: () => build('gp', [], [...seen('$.variants[].zones[].guardedContentPool[]'), ...Object.keys(gameLists.pools).filter(p => !/resources/.test(p))]),
  unguardedPools: () => build('up', [], [...seen('$.variants[].zones[].unguardedContentPool[]'), ...Object.keys(gameLists.pools).filter(p => !/resources/.test(p))]),
  resourcePools: () => build('rp', [], [...seen('$.variants[].zones[].resourcesContentPool[]'), ...Object.keys(gameLists.pools).filter(p => /resources/.test(p))]),
  construction: () => build('bc', [], seen('$.variants[].zones[].mainObjects[].buildingsConstructionSid')),
  buildingsBan: () => build('bb', [], seen('$.variants[].zones[].mainObjects[].buildingsBanSid')),
  heroes: () => build('heroes', catalog.heroes, seen('$.globalBans.heroes[]')),
  skills: () => build('skills', catalog.skills, seen('$.globalBans.skills[]')),
  magics: () => build('magics', catalog.spells, seen('$.globalBans.magics[]', '$.gameRules.globalBans.magics[]', '$.gameRules.bonuses[].parameters[]').filter(s => /magic/.test(s))),
  items: () => build('items', catalog.artifacts, seen('$.globalBans.items[]', '$.gameRules.globalBans.items[]', '$.gameRules.bonuses[].parameters[]', '$.gameRules.bonuses.parameters[]').filter(s => /artifact/.test(s))),
  units: () => build('units', catalog.units, seen('$.globalBans.units[]')),
  guardMatchGroups: () => build('gmg', [], seen('$.variants[].connections[].guardMatchGroup')),
  descKeys: () => build('desc', [], seen('$.descBlocks.blocks[].p[]')),
  contentNames: () => build('cn', [], seen('$.mandatoryContent[].content[].name')),
}

/** Tooltip text: what a pool or content list contains (from the community copy of generator data). */
export function compositionHint(id: string): string | undefined {
  const pool = gameLists.pools[id]
  if (pool) return tr("Списки пула: {0}", [pool.join(', ')])
  const list = gameLists.lists[id]
  if (list) return tr("Состав: {0}{1}", [list.slice(0, 40).map(m => nameOf(m.sid) ?? m.sid).join(', '), (list.length > 40 ? '…' : '')])
  return undefined
}

let known: { sid: Set<string>; list: Set<string>; pool: Set<string> } | null = null
/** Identifiers known from the built-ins, the catalogue and the generator data (for typo hints). */
export function knownIds() {
  if (known) return known
  known = {
    sid: new Set([...V.contentSid().map(o => o.value), ...catalog.objects.map(o => o.id)]),
    list: new Set(V.contentLists().map(o => o.value)),
    pool: new Set([...V.guardedPools(), ...V.unguardedPools(), ...V.resourcePools()].map(o => o.value)),
  }
  return known
}
