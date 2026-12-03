// Symmetries of the zone graph, found from the structure alone (zone names are not needed).
// A symmetry is a permutation of zones that keeps every link and every zone role: what the
// template author drew as "the same thing for every player". The layout uses them to draw
// rotations (Shamrock, Symphony) and mirrors (Jebus Cross, Syndicate) exactly.
//
// Method: individualization–refinement, as in graph-isomorphism tools. Small graphs
// (≤ ~80 zones) and a work budget keep it fast.
import type { Variant } from './types'

export interface ZoneGraph {
  n: number
  /** Coarse zone role: spawn, town, other. */
  role: number[]
  /** lab[i][j]: links between i and j, as a sorted code string ('' when not linked). */
  lab: string[][]
  nb: number[][]
  /** Small integer per link label, for hashing. */
  code: number[][]
  spawns: number[]
}

/** coarse: portals count as ordinary links and Proximity hints are left out (the game's previews draw it so). */
export function zoneGraph(v: Variant, coarse = false): ZoneGraph {
  const n = v.zones.length
  const idx = new Map(v.zones.map((z, i) => [z.name, i]))
  const codes: string[][][] = Array.from({ length: n }, () => Array.from({ length: n }, () => [] as string[]))
  for (const c of v.connections) {
    const a = idx.get(c.from), b = idx.get(c.to)
    if (a === undefined || b === undefined || a === b) continue
    if (coarse && c.connectionType === 'Proximity') continue
    const t = c.connectionType === 'Proximity' ? 'X' : c.connectionType === 'Portal' && !coarse ? 'O' : 'P'
    codes[a][b].push(t); codes[b][a].push(t)
  }
  const lab = codes.map(r => r.map(l => l.sort().join('')))
  const nb = lab.map(r => r.map((l, j) => (l ? j : -1)).filter(j => j >= 0))
  const role = v.zones.map(z => {
    const types = (z.mainObjects ?? []).map(o => o?.type)
    return types.includes('Spawn') ? 0 : types.some(t => t === 'City' || t === 'AbandonedOutpost') ? 1 : 2
  })
  const spawns = role.map((r, i) => (r === 0 ? i : -1)).filter(i => i >= 0)
  const labels = new Map<string, number>()
  const code = lab.map(r => r.map(l => { let k = labels.get(l); if (k === undefined) { k = labels.size; labels.set(l, k) } return k }))
  return { n, role, lab, nb, code, spawns }
}

/** Colour refinement of two colourings of the same graph at once (shared colour names). */
function refine(g: ZoneGraph, c1: number[], c2: number[]): [number[], number[]] | null {
  let a = c1, b = c2
  let count = new Set(a).size
  const code = g.code
  const buf: number[] = []
  // Signature of a zone: its colour and the multiset of (neighbour colour, link kind), hashed.
  const sig = (c: number[], i: number) => {
    buf.length = 0
    for (const j of g.nb[i]) buf.push(c[j] * 64 + code[i][j])
    buf.sort((p, q) => p - q)
    let h1 = c[i] | 0, h2 = (c[i] * 2654435761) | 0
    for (const x of buf) { h1 = Math.imul(h1 ^ x, 16777619); h2 = Math.imul(h2 + x, 2246822519) ^ (h2 >>> 13) }
    return h1 + ':' + h2
  }
  for (let round = 0; round < g.n; round++) {
    const dict = new Map<string, number>()
    const na = a.map((_, i) => { const s = sig(a, i); let id = dict.get(s); if (id === undefined) { id = dict.size; dict.set(s, id) } return id })
    const nbb: number[] = []
    for (let i = 0; i < g.n; i++) { const id = dict.get(sig(b, i)); if (id === undefined) return null; nbb.push(id) }
    if (!sameHistogram(na, nbb)) return null
    a = na; b = nbb
    const nc = new Set(a).size
    if (nc === count) break
    count = nc
  }
  return [a, b]
}

function sameHistogram(a: number[], b: number[]): boolean {
  const h = new Map<number, number>()
  for (const x of a) h.set(x, (h.get(x) ?? 0) + 1)
  for (const x of b) { const k = h.get(x); if (!k) return false; h.set(x, k - 1) }
  return true
}

function isAutomorphism(g: ZoneGraph, m: number[]): boolean {
  for (let i = 0; i < g.n; i++) {
    if (g.role[i] !== g.role[m[i]]) return false
    for (const j of g.nb[i]) if (g.lab[i][j] !== g.lab[m[i]][m[j]]) return false
    if (g.nb[i].length !== g.nb[m[i]].length) return false
  }
  return true
}

/**
 * Automorphisms that extend the given partial map (zone → zone): up to `limit` of them, trying
 * images that move a zone before images that keep it in place.
 */
export function extendAll(g: ZoneGraph, partial: Map<number, number>, limit: number, budget = { left: 4000 }): number[][] {
  let fresh = 1000
  const found: number[][] = []
  const c1 = g.role.slice(), c2 = g.role.slice()
  for (const [a, b] of partial) { c1[a] = fresh; c2[b] = fresh; fresh++ }
  const go = (a: number[], b: number[]) => {
    if (--budget.left < 0 || found.length >= limit) return
    const r = refine(g, a, b)
    if (!r) return
    const [ra, rb] = r
    const size = new Map<number, number>()
    for (const x of ra) size.set(x, (size.get(x) ?? 0) + 1)
    let cell = -1, best = Infinity
    for (const [col, s] of size) if (s > 1 && s < best) { best = s; cell = col }
    if (cell < 0) {
      const where = new Map(rb.map((col, i) => [col, i]))
      const m = ra.map(col => where.get(col)!)
      if (isAutomorphism(g, m)) found.push(m)
      return
    }
    const u = ra.indexOf(cell)
    const targets: number[] = []
    for (let v = 0; v < g.n; v++) if (rb[v] === cell && v !== u) targets.push(v)
    if (rb[u] === cell) targets.push(u)
    for (const v of targets) {
      const a2 = ra.slice(), b2 = rb.slice()
      a2[u] = fresh; b2[v] = fresh; fresh++
      go(a2, b2)
      if (budget.left < 0 || found.length >= limit) return
    }
  }
  go(c1, c2)
  return found
}

/** One automorphism that extends the given partial map, or null. */
export function extend(g: ZoneGraph, partial: Map<number, number>, budget = { left: 4000 }): number[] | null {
  return extendAll(g, partial, 1, budget)[0] ?? null
}

export interface Symmetries {
  /** Automorphisms whose action on the spawns is a product of equal cycles of length ≥ 3. */
  rotations: { perm: number[]; order: number; spawnOrder: number }[]
  /** Automorphisms of order two. */
  involutions: number[][]
}

/** Hop distances over all links (used only to prune spawn permutations). */
function hops(g: ZoneGraph): number[][] {
  return Array.from({ length: g.n }, (_, s) => {
    const d = new Array(g.n).fill(Infinity)
    d[s] = 0
    const q = [s]
    for (let k = 0; k < q.length; k++) for (const w of g.nb[q[k]]) if (d[w] === Infinity) { d[w] = d[q[k]] + 1; q.push(w) }
    return d
  })
}

const cycles = (p: number[], on: number[]) => {
  const seen = new Set<number>(), out: number[] = []
  for (const s of on) {
    if (seen.has(s)) continue
    let len = 0, t = s
    do { seen.add(t); t = p[t]; len++ } while (t !== s && len <= on.length)
    out.push(len)
  }
  return out
}

export function findSymmetries(g: ZoneGraph): Symmetries {
  const S = g.spawns
  const k = S.length
  const out: Symmetries = { rotations: [], involutions: [] }
  if (k < 2 || g.n > 120) return out
  const D = hops(g)
  // Spawn permutations that keep spawn-to-spawn distances.
  const perms: number[][] = []
  const img: number[] = []
  const used = new Set<number>()
  const dfs = (i: number) => {
    if (perms.length > 6000) return
    if (i === k) { perms.push(img.slice()); return }
    for (const t of S) {
      if (used.has(t) || g.role[S[i]] !== g.role[t]) continue
      let ok = true
      for (let j = 0; j < i && ok; j++) ok = D[S[i]][S[j]] === D[t][img[j]]
      if (!ok) continue
      used.add(t); img.push(t)
      dfs(i + 1)
      used.delete(t); img.pop()
    }
  }
  dfs(0)
  // Classify by how the spawns move, best candidates first, and extend only a few of each kind.
  const ring = (map: Map<number, number>) => S.reduce((t, s) => t + D[s][map.get(s)!], 0)
  const kinds = perms.map(p => {
    const map = new Map(S.map((s, i) => [s, p[i]]))
    const full = new Array(g.n).fill(0).map((_, i) => map.get(i) ?? i)
    const cyc = cycles(full, S)
    const moving = cyc.filter(c => c > 1)
    const rotation = moving.length > 0 && moving.every(c => c === moving[0]) && moving[0] >= 3
    const involution = moving.length > 0 && cyc.every(c => c <= 2)
    return { map, rotation, involution, len: moving[0] ?? 1, moved: moving.reduce((t, c) => t + c, 0), ring: ring(map) }
  }).filter(k => k.rotation || k.involution)
  kinds.sort((a, b) => Number(b.rotation) - Number(a.rotation) || b.len - a.len || a.ring - b.ring || b.moved - a.moved)
  const budget = { left: 6000 }
  const seen = new Set<string>()
  // Mirrors that keep every spawn in place and swap other zones (the two sides of Jebus Cross).
  for (const m of extendAll(g, new Map(S.map(s => [s, s])), 8, budget)) {
    if (m.every((t, i) => t === i) || order(m) !== 2) continue
    const key = m.join(',')
    if (!seen.has(key)) { seen.add(key); out.involutions.push(m) }
  }
  const perOrder = new Map<number, number>()
  for (const k of kinds) {
    if (budget.left < 0) break
    if (k.rotation && (perOrder.get(k.len) ?? 0) >= 4) continue
    if (k.involution && out.involutions.length >= 10) continue
    // Interchangeable zones (three leaves on one centre) can be kept or permuted; prefer the
    // extension of the right order that keeps the fewest zones in place.
    const want = k.rotation ? k.len : 2
    const fixed = (q: number[]) => q.filter((t, i) => t === i).length
    const m = extendAll(g, k.map, 8, budget).filter(q => order(q) === want).sort((p1, p2) => fixed(p1) - fixed(p2))[0]
    if (!m) continue
    const key = m.join(',')
    if (seen.has(key)) continue
    seen.add(key)
    if (k.rotation) { out.rotations.push({ perm: m, order: want, spawnOrder: k.len }); perOrder.set(k.len, (perOrder.get(k.len) ?? 0) + 1) }
    else out.involutions.push(m)
  }
  return out
}

export function order(p: number[]): number {
  let q = p.slice(), k = 1
  while (!q.every((t, i) => t === i) && k < 64) { q = q.map(t => p[t]); k++ }
  return k
}
