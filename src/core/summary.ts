// Facts about a template variant for the summary page: what is on the map, how it is guarded,
// and whether the players get the same. Everything is derived from the template itself; values
// that depend on the generator (free cells) are estimates, marked as such in the interface.
import type { ContentItem, Template, Variant, Zone } from './types'
import { zoneBiomes } from './model'
import { catalogGroup, gameLists } from './vocab'

export interface PlayerShare {
  /** Spawn zone name, or '' for zones as close to two or more players. */
  zone: string
  player: string
  zones: number
  area: number
  towns: number
  mines: number
  dwellings: number
  value: number
}

export interface RouteFact {
  a: string
  b: string
  /** Fewest zones to cross (passages and portals). */
  hops: number
  /** The weakest total guard on any way through, and the strongest single guard on that way. */
  guardSum: number
  guardMax: number
  /** How many ways that share no zone (besides the two spawns). */
  routes: number
}

export interface ZoneValue { zone: string; guarded: number; unguarded: number; resources: number }

export interface Summary {
  zones: number
  area: number
  links: { passage: number; portal: number; proximity: number; arena: number }
  towns: { spawn: number; city: number; outpost: number }
  mines: { total: number; random: number; byType: [string, number][] }
  dwellings: { total: number; byTier: [number, number][]; other: number }
  /** Mandatory objects by catalogue group (Russian source names). */
  groups: [string, number][]
  roads: { stone: number; dirt: number; other: number; linksWithRoad: number; linksWithout: number }
  guards: { tiers: number[]; min: number; median: number; max: number; count: number }
  values: ZoneValue[]
  biomes: { biome: string; zones: number; area: number }[]
  players: PlayerShare[]
  shared: PlayerShare
  /** Largest relative gap between players over towns, mines, dwellings and value (0 = equal). */
  imbalance: number
  routes: RouteFact[]
}

const asList = (x: string[] | string | undefined) => (Array.isArray(x) ? x : x ? [x] : [])
const isSpawn = (z: Zone) => z.mainObjects?.some(o => o?.type === 'Spawn')

/** Guard strength tiers, the same as the guard chips on the map. */
export function guardTier(v: number): number {
  return v <= 0 ? 0 : v <= 10000 ? 1 : v <= 30000 ? 2 : v <= 80000 ? 3 : v <= 150000 ? 4 : 5
}

/** What a mandatory content item is: a mine (and of which resource), a dwelling (and tier), or another group. */
function classify(item: ContentItem): { group: string; mine?: string; tier?: number; random?: boolean }[] {
  if (item.sid) {
    const sid = item.sid
    const hire = /^random_hire_(\d)$/.exec(sid)
    if (hire) return [{ group: 'Жилища', tier: Number(hire[1]) }]
    if (item.isMine || sid.startsWith('mine_') || sid === 'alchemy_lab') return [{ group: 'Шахты', mine: sid }]
    return [{ group: catalogGroup(sid) ?? 'Прочее' }]
  }
  // A random pick from content lists: classify by the list's members (majority group), or by its name.
  const lists = item.includeLists ?? []
  if (!lists.length) return []
  const votes = new Map<string, number>()
  for (const l of lists) {
    for (const m of gameLists.lists[l] ?? []) {
      const g = /^random_hire_/.test(m.sid) ? 'Жилища' : m.sid.startsWith('mine_') ? 'Шахты' : catalogGroup(m.sid)
      if (g) votes.set(g, (votes.get(g) ?? 0) + 1)
    }
    if (/mine/.test(l)) votes.set('Шахты', (votes.get('Шахты') ?? 0) + 100)
    if (/hire/.test(l)) votes.set('Жилища', (votes.get('Жилища') ?? 0) + 100)
  }
  const group = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'Прочее'
  // Lists of one dwelling tier (basic_content_list_building_random_hires_tier_5) keep their tier.
  const tiers = new Set(lists.map(l => /random_hires_tier_(\d)$/.exec(l)?.[1]))
  const tier = group === 'Жилища' && tiers.size === 1 && [...tiers][0] ? Number([...tiers][0]) : undefined
  return [{ group, mine: group === 'Шахты' ? '' : undefined, tier, random: true }]
}

/** BFS hop distances from one zone over passages and portals. */
function hops(v: Variant, from: string): Map<string, number> {
  const nb = new Map<string, string[]>()
  for (const c of v.connections) {
    if (c.connectionType === 'Proximity') continue
    nb.set(c.from, [...(nb.get(c.from) ?? []), c.to]); nb.set(c.to, [...(nb.get(c.to) ?? []), c.from])
  }
  const d = new Map([[from, 0]])
  const q = [from]
  for (let k = 0; k < q.length; k++) for (const w of nb.get(q[k]) ?? []) if (!d.has(w)) { d.set(w, d.get(q[k])! + 1); q.push(w) }
  return d
}

/** The way between two zones with the least total guard (Dijkstra over connection guards). */
function weakestWay(v: Variant, a: string, b: string): { sum: number; max: number } {
  const edges = new Map<string, { to: string; g: number }[]>()
  for (const c of v.connections) {
    if (c.connectionType === 'Proximity') continue
    const g = Math.max(0, c.guardValue ?? 0)
    edges.set(c.from, [...(edges.get(c.from) ?? []), { to: c.to, g }]); edges.set(c.to, [...(edges.get(c.to) ?? []), { to: c.from, g }])
  }
  const dist = new Map([[a, 0]]), maxOn = new Map([[a, 0]]), done = new Set<string>()
  while (true) {
    let u: string | undefined, best = Infinity
    for (const [z, d] of dist) if (!done.has(z) && d < best) { best = d; u = z }
    if (u === undefined) return { sum: Infinity, max: Infinity }
    if (u === b) return { sum: best, max: maxOn.get(u)! }
    done.add(u)
    for (const e of edges.get(u) ?? []) {
      const nd = best + e.g
      if (nd < (dist.get(e.to) ?? Infinity)) { dist.set(e.to, nd); maxOn.set(e.to, Math.max(maxOn.get(u)!, e.g)) }
    }
  }
}

/** Number of ways from a to b that share no zone (max flow with unit zone capacities). */
function separateWays(v: Variant, a: string, b: string): number {
  // Split every zone z into z_in → z_out with capacity 1 (a and b unlimited); links are both ways.
  const cap = new Map<string, Map<string, number>>()
  const add = (u: string, w: string, c: number) => {
    if (!cap.has(u)) cap.set(u, new Map())
    if (!cap.has(w)) cap.set(w, new Map())
    cap.get(u)!.set(w, (cap.get(u)!.get(w) ?? 0) + c)
    if (!cap.get(w)!.has(u)) cap.get(w)!.set(u, 0)
  }
  for (const z of v.zones) add(z.name + '>in', z.name + '>out', z.name === a || z.name === b ? 99 : 1)
  for (const c of v.connections) {
    if (c.connectionType === 'Proximity' || c.from === c.to) continue
    add(c.from + '>out', c.to + '>in', 1); add(c.to + '>out', c.from + '>in', 1)
  }
  const s = a + '>out', t = b + '>in'
  let flow = 0
  while (flow < 20) {
    const prev = new Map<string, string>([[s, '']])
    const q = [s]
    for (let k = 0; k < q.length && !prev.has(t); k++) for (const [w, c] of cap.get(q[k]) ?? []) if (c > 0 && !prev.has(w)) { prev.set(w, q[k]); q.push(w) }
    if (!prev.has(t)) break
    for (let w = t; w !== s; w = prev.get(w)!) { const u = prev.get(w)!; cap.get(u)!.set(w, cap.get(u)!.get(w)! - 1); cap.get(w)!.set(u, cap.get(w)!.get(u)! + 1) }
    flow++
  }
  return flow
}

export function summarize(t: Template, vi: number): Summary {
  const v = t.variants[vi]
  const zones = v.zones
  const sizeSum = zones.reduce((s, z) => s + (z.size ?? 1), 0) || 1
  const cellsOf = (z: Zone) => (t.sizeX * t.sizeZ * (z.size ?? 1)) / sizeSum
  const free = (z: Zone) => cellsOf(z) * (1 - (t.zoneLayouts.find(l => l.name === z.layout)?.obstaclesFill ?? 0.4))
  const est = (z: Zone, a?: number, per?: number) => (a ?? 0) + Math.round(free(z) * (per ?? 0) * 0.1)

  // Links.
  const links = { passage: 0, portal: 0, proximity: 0, arena: 0 }
  for (const c of v.connections) {
    if (c.connectionType === 'Portal') links.portal++
    else if (c.connectionType === 'Proximity') links.proximity++
    else if (c.connectionType === 'GladiatorArena') links.arena++
    else links.passage++
  }

  // Main objects.
  const towns = { spawn: 0, city: 0, outpost: 0 }
  const townsIn = (z: Zone) => (z.mainObjects ?? []).filter(o => o?.type === 'Spawn' || o?.type === 'City' || o?.type === 'AbandonedOutpost').length
  for (const z of zones) for (const o of z.mainObjects ?? []) {
    if (o?.type === 'Spawn') towns.spawn++
    else if (o?.type === 'City') towns.city++
    else if (o?.type === 'AbandonedOutpost') towns.outpost++
  }

  // Mandatory content, counted once per zone that uses the set.
  const sets = new Map(t.mandatoryContent.map(s => [s.name, s]))
  const perZone = new Map<string, { mines: number; dwellings: number }>()
  const groups = new Map<string, number>(), mineTypes = new Map<string, number>(), tiers = new Map<number, number>()
  let mineTotal = 0, mineRandom = 0, dwellTotal = 0, dwellOther = 0
  for (const z of zones) {
    const acc = { mines: 0, dwellings: 0 }
    for (const name of asList(z.mandatoryContent)) {
      for (const item of sets.get(name)?.content ?? []) {
        for (const k of classify(item)) {
          groups.set(k.group, (groups.get(k.group) ?? 0) + 1)
          if (k.group === 'Шахты') {
            mineTotal++; acc.mines++
            if (k.random || !k.mine) mineRandom++
            else mineTypes.set(k.mine, (mineTypes.get(k.mine) ?? 0) + 1)
          }
          if (k.group === 'Жилища') {
            dwellTotal++; acc.dwellings++
            if (k.tier) tiers.set(k.tier, (tiers.get(k.tier) ?? 0) + 1)
            else dwellOther++
          }
        }
      }
    }
    perZone.set(z.name, acc)
  }

  // Roads inside zones and on links.
  const roads = { stone: 0, dirt: 0, other: 0, linksWithRoad: 0, linksWithout: 0 }
  for (const z of zones) for (const r of z.roads ?? []) {
    if (r.type === 'Stone') roads.stone++
    else if (r.type === 'Dirt') roads.dirt++
    else roads.other++
  }
  for (const c of v.connections) {
    if (c.connectionType === 'Proximity' || c.connectionType === 'Portal') continue
    if (c.road === false) roads.linksWithout++; else roads.linksWithRoad++
  }

  // Guards on links.
  const gv = v.connections.filter(c => c.connectionType !== 'Proximity').map(c => Math.max(0, c.guardValue ?? 0)).sort((a, b) => a - b)
  const guardTiers = [0, 0, 0, 0, 0, 0]
  for (const g of gv) guardTiers[guardTier(g)]++
  const guards = { tiers: guardTiers, min: gv[0] ?? 0, median: gv.length ? gv[Math.floor(gv.length / 2)] : 0, max: gv[gv.length - 1] ?? 0, count: gv.length }

  // Content value per zone (estimate: fixed value + per-area share of free cells).
  const values: ZoneValue[] = zones.map(z => ({
    zone: z.name,
    guarded: est(z, z.guardedContentValue, z.guardedContentValuePerArea),
    unguarded: est(z, z.unguardedContentValue, z.unguardedContentValuePerArea),
    resources: est(z, z.resourcesValue, z.resourcesValuePerArea),
  }))
  const valueOf = new Map(values.map(x => [x.zone, x.guarded + x.unguarded + x.resources]))

  // Biomes: a fixed biome, or "by faction" for zones that take the biome of their town.
  const fixed = zoneBiomes(v)
  const biomeMap = new Map<string, { zones: number; area: number }>()
  for (const z of zones) {
    const b = fixed.get(z.name) ?? (z.zoneBiome?.type === 'MatchMainObject' || z.zoneBiome?.type === 'MatchZone' ? 'faction' : 'random')
    const e = biomeMap.get(b) ?? { zones: 0, area: 0 }
    e.zones++; e.area += z.size ?? 1
    biomeMap.set(b, e)
  }
  const biomes = [...biomeMap].map(([biome, e]) => ({ biome, ...e })).sort((a, b) => b.area - a.area)

  // Territory: every zone goes to the nearest spawn; ties are shared.
  const spawnZones = zones.filter(isSpawn)
  const dist = new Map(spawnZones.map(s => [s.name, hops(v, s.name)]))
  const blank = (zone: string, player: string): PlayerShare => ({ zone, player, zones: 0, area: 0, towns: 0, mines: 0, dwellings: 0, value: 0 })
  const shares = new Map(spawnZones.map(s => [s.name, blank(s.name, s.mainObjects.find(o => o?.type === 'Spawn')?.spawn ?? '')]))
  const shared = blank('', '')
  for (const z of zones) {
    let best = Infinity, owners: string[] = []
    for (const s of spawnZones) {
      const d = dist.get(s.name)!.get(z.name) ?? Infinity
      if (d < best) { best = d; owners = [s.name] } else if (d === best) owners.push(s.name)
    }
    const target = owners.length === 1 ? shares.get(owners[0])! : shared
    const pz = perZone.get(z.name)!
    target.zones++; target.area += z.size ?? 1; target.towns += townsIn(z); target.mines += pz.mines; target.dwellings += pz.dwellings; target.value += valueOf.get(z.name) ?? 0
  }
  const players = [...shares.values()].sort((a, b) => a.player.localeCompare(b.player, undefined, { numeric: true }))
  const gap = (key: keyof Pick<PlayerShare, 'towns' | 'mines' | 'dwellings' | 'value'>) => {
    const xs = players.map(p => p[key])
    const hi = Math.max(...xs), lo = Math.min(...xs)
    return hi > 0 ? (hi - lo) / hi : 0
  }
  const imbalance = players.length > 1 ? Math.max(gap('towns'), gap('mines'), gap('dwellings'), gap('value')) : 0

  // Ways between players: every pair for up to four players, otherwise each spawn to its nearest rival.
  const routes: RouteFact[] = []
  const pairs: [string, string][] = []
  if (spawnZones.length <= 4) { for (let i = 0; i < spawnZones.length; i++) for (let j = i + 1; j < spawnZones.length; j++) pairs.push([spawnZones[i].name, spawnZones[j].name]) }
  else for (const s of spawnZones) {
    const d = dist.get(s.name)!
    const near = spawnZones.filter(o => o !== s).sort((x, y) => (d.get(x.name) ?? 99) - (d.get(y.name) ?? 99))[0]
    if (near && !pairs.some(([p, q]) => (p === near.name && q === s.name) || (p === s.name && q === near.name))) pairs.push([s.name, near.name])
  }
  for (const [a, b] of pairs) {
    const w = weakestWay(v, a, b)
    routes.push({ a, b, hops: dist.get(a)!.get(b) ?? Infinity, guardSum: w.sum, guardMax: w.max, routes: separateWays(v, a, b) })
  }

  return {
    zones: zones.length,
    area: sizeSum,
    links,
    towns,
    mines: { total: mineTotal, random: mineRandom, byType: [...mineTypes].sort((a, b) => b[1] - a[1]) },
    dwellings: { total: dwellTotal, byTier: [...tiers].sort((a, b) => a[0] - b[0]), other: dwellOther },
    groups: [...groups].sort((a, b) => b[1] - a[1]),
    roads,
    guards,
    values,
    biomes,
    players,
    shared,
    imbalance,
    routes,
  }
}
