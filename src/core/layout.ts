// Deterministic layout for the zone graph. Templates carry no coordinates, so the editor
// computes one that reflects the template's structure, the way template authors draw it:
//  1. graph distances (passages; portals and Proximity links only where passages leave gaps);
//  2. the graph's own symmetries (automorph.ts): a rotation by 360°/k when k players are
//     treated alike (Shamrock, Symphony, King of the Hill), mirrors for two sides (Jebus Cross,
//     Syndicate), or none;
//  3. stress majorization (Graphviz neato) kept exactly symmetric at every step, from several
//     starting shapes; the drawing with the fewest crossings and links through discs wins;
//  4. overlap removal that leaves room for the discs and guard chips;
//  5. the result is turned to sit square on screen, wider than tall, player 1 at the top left.
import type { Variant } from './types'
import type { Point } from './store'
import { mirrorName } from './symmetry'
import { findSymmetries, zoneGraph, type ZoneGraph } from './automorph'

export const CANVAS = 1000
const STEP = 165

/** What the last full layout chose (symmetry label and group size); shown in tests and debugging. */
export let lastLayoutChoice = ''
/** Search effort (tests and experiments): random starts per symmetry, finalists, untangling sweeps. */
export const effort = { starts: 0, finalists: 4, sweeps: 3 }
let debugScores: string[] | null = null
let debugParts = ''
/** Collects the score of every tried layout (for the layout sheet). */
export function traceScores(on: boolean): string[] { debugScores = on ? [] : null; return debugScores ?? [] }
export function tracedScores(): string[] { return debugScores ?? [] }

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return (h >>> 0) / 4294967295
}

function rng(seed: number) {
  let a = Math.floor(seed * 4294967295) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const radius = (size: number | undefined) => 44 + 18 * Math.sqrt(Math.max(0.2, size ?? 1))

/** All-pairs shortest paths with small integer weights (Dijkstra is overkill: weights are 1 or 2). */
function distances(n: number, adj: [number, number][][]): number[][] {
  const D: number[][] = []
  for (let s = 0; s < n; s++) {
    const d = new Array(n).fill(Infinity)
    d[s] = 0
    const buckets: number[][] = [[s]]
    for (let k = 0; k < buckets.length; k++) {
      for (const u of buckets[k] ?? []) {
        if (d[u] !== k) continue
        for (const [w, c] of adj[u]) if (d[u] + c < d[w]) { d[w] = d[u] + c; (buckets[d[w]] ??= []).push(w) }
      }
    }
    D.push(d)
  }
  return D
}

/** Classical MDS: top-2 eigenvectors of the double-centred squared distance matrix (power iteration). */
function classicalMds(D: number[][]): [number[], number[]] {
  const n = D.length
  const B = D.map(r => r.map(x => -0.5 * x * x))
  const rowMean = B.map(r => r.reduce((a, b) => a + b, 0) / n)
  const all = rowMean.reduce((a, b) => a + b, 0) / n
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) B[i][j] = B[i][j] - rowMean[i] - rowMean[j] + all
  const vecs: number[][] = [], vals: number[] = []
  for (let k = 0; k < 2; k++) {
    let v = Array.from({ length: n }, (_, i) => Math.sin(i * 1.7 + k * 2.3) + 0.01)
    let lambda = 0
    for (let it = 0; it < 120; it++) {
      const w = B.map(r => r.reduce((a, b, j) => a + b * v[j], 0))
      for (const u of vecs) { const dot = w.reduce((a, b, i) => a + b * u[i], 0); for (let i = 0; i < n; i++) w[i] -= dot * u[i] }
      const norm = Math.hypot(...w) || 1
      lambda = norm
      v = w.map(x => x / norm)
    }
    vecs.push(v)
    vals.push(lambda)
  }
  return [vecs[0].map(x => x * Math.sqrt(vals[0])), vecs[1].map(x => x * Math.sqrt(vals[1]))]
}

// ---------------------------------------------------------------------------------------------
// Symmetry groups realised in the plane: each element pairs a zone permutation p with an
// orthogonal matrix m = [a, b, c, d] (rows), so a symmetric layout has pos[p[i]] = m · pos[i].

type M2 = [number, number, number, number]
interface El { p: number[]; m: M2 }
interface Group { els: El[]; free: boolean[]; label: string }

const I2: M2 = [1, 0, 0, 1]
const FLIP: M2 = [1, 0, 0, -1]
const FLIP_X: M2 = [-1, 0, 0, 1]
const HALF: M2 = [-1, 0, 0, -1]
const rotM = (a: number): M2 => [Math.cos(a), -Math.sin(a), Math.sin(a), Math.cos(a)]
const mul = (A: M2, B: M2): M2 => [A[0] * B[0] + A[1] * B[2], A[0] * B[1] + A[1] * B[3], A[2] * B[0] + A[3] * B[2], A[2] * B[1] + A[3] * B[3]]

/** Closes the generators under composition; null if the permutations and matrices disagree. */
function closure(n: number, gens: El[]): El[] | null {
  const id = Array.from({ length: n }, (_, i) => i)
  const els: El[] = [{ p: id, m: I2 }]
  const seen = new Map<string, M2>([[id.join(','), I2]])
  for (let k = 0; k < els.length; k++) {
    for (const g of gens) {
      const p = els[k].p.map(t => g.p[t])
      const m = mul(g.m, els[k].m)
      const key = p.join(',')
      const old = seen.get(key)
      if (old) { if (old.some((x, i) => Math.abs(x - m[i]) > 1e-6)) return null; continue }
      seen.set(key, m)
      els.push({ p, m })
      if (els.length > 48) return null
    }
  }
  return els
}

/** Replaces the layout with its average over the group: the nearest exactly symmetric layout. */
function project(G: Group, x: Float64Array, y: Float64Array) {
  const n = x.length, k = G.els.length
  if (k === 1) return
  const nx = new Float64Array(n), ny = new Float64Array(n)
  for (const { p, m } of G.els) {
    for (let i = 0; i < n; i++) {
      const px = x[p[i]], py = y[p[i]]
      nx[i] += m[0] * px + m[2] * py
      ny[i] += m[1] * px + m[3] * py
    }
  }
  for (let i = 0; i < n; i++) if (!G.free[i]) { x[i] = nx[i] / k; y[i] = ny[i] / k }
}

/** Zone pairs mirrored by name (Spawn-A ↔ Spawn-B), extended through the graph (Rift-West ↔ Rift-East). */
function namePairs(names: string[], nb: number[][]): Map<number, number> {
  const n = names.length
  const idx = new Map(names.map((nm, i) => [nm, i]))
  const perm = new Map<number, number>()
  names.forEach((nm, i) => {
    const m = mirrorName(nm)
    const j = m ? idx.get(m) : undefined
    if (j !== undefined && j !== i) { perm.set(i, j); perm.set(j, i) }
  })
  if (perm.size < 4) return new Map()
  const same = (s1: Set<number>, s2: Set<number>) => s1.size === s2.size && [...s1].every(e => s2.has(e))
  const nbs = nb.map(r => new Set(r))
  for (let round = 0; round < 6; round++) {
    let changed = false
    for (let k = 0; k < n; k++) {
      if (perm.has(k)) continue
      const img = new Set<number>()
      let ok = true
      for (const e of nbs[k]) { const pe = perm.get(e); if (pe === undefined) { ok = false; break } img.add(pe) }
      if (!ok || !img.size) continue
      const cands = [...Array(n).keys()].filter(c => !perm.has(c) && same(nbs[c], img))
      if (cands.includes(k)) { perm.set(k, k); changed = true }
      else if (cands.length === 1) { perm.set(k, cands[0]); perm.set(cands[0], k); changed = true }
    }
    if (!changed) break
  }
  // Only a consistent involution can be drawn as a mirror.
  for (const [a, b] of perm) if (perm.get(b) !== a) return new Map()
  return perm
}

function candidateGroups(v: Variant, names: string[], g: ZoneGraph, hop: number[][]): Group[] {
  const n = g.n
  const none = names.map(() => false)
  const out: Group[] = [{ els: [{ p: names.map((_, i) => i), m: I2 }], free: none, label: 'none' }]
  const add = (gens: El[], label: string, free = none) => {
    const els = closure(n, gens)
    if (els) out.push({ els, free, label })
  }
  const sym = findSymmetries(g)
  // Also with portals counted as ordinary links, as the game's previews draw them (Three of a Kind).
  if (g.lab.some(r => r.some(l => /[OX]/.test(l)))) {
    const loose = findSymmetries(zoneGraph(v, true))
    const known = new Set(sym.rotations.map(r => r.perm.join(',')))
    sym.rotations.push(...loose.rotations.filter(r => !known.has(r.perm.join(','))))
    if (!sym.involutions.length) sym.involutions.push(...loose.involutions)
  }
  // Rotations: the highest order whose spawn cycles match the permutation's order, nearest players adjacent.
  const rots = sym.rotations.filter(r => r.order === r.spawnOrder)
  const ring = (p: number[]) => g.spawns.reduce((s, a) => s + hop[a][p[a]], 0)
  for (const ord of [...new Set(rots.map(r => r.order))].sort((a, b) => b - a).slice(0, 2)) {
    const keys = new Set<string>()
    for (const r of rots.filter(q => q.order === ord).sort((a, b) => ring(a.perm) - ring(b.perm))) {
      const inv = r.perm.map((_, i) => r.perm.indexOf(i))
      const key = [r.perm.join(','), inv.join(',')].sort()[0]
      if (keys.has(key)) continue
      keys.add(key)
      if (keys.size > 2) break
      const R: El = { p: r.perm, m: rotM((2 * Math.PI) / r.order) }
      add([R], 'C' + r.order)
      const tau = sym.involutions.find(t => r.perm.every((_, i) => t[r.perm[t[i]]] === inv[i]))
      if (tau) add([R, { p: tau, m: FLIP }], 'D' + r.order)
    }
  }
  // Mirrors and half turns: the involutions that move the most zones, alone and in commuting pairs.
  // A mirror that moves few zones can be the right one (Syndicate: four spawns and the middle column
  // stay on the axis), so small templates try more of them.
  const moved = (p: number[]) => p.filter((t, i) => t !== i).length
  const many = n <= 30
  const invs = sym.involutions.slice().sort((a, b) => moved(b) - moved(a)).slice(0, many ? 8 : 6)
  invs.slice(0, many ? 6 : 2).forEach((t, k) => { add([{ p: t, m: FLIP }], 'mirror'); if (k < 2) add([{ p: t, m: HALF }], 'half') })
  let pairs = 0
  const maxPairs = many ? 3 : 1
  for (let a = 0; a < invs.length && pairs < maxPairs; a++) for (let b = a + 1; b < invs.length && pairs < maxPairs; b++) {
    const s = invs[a], t = invs[b]
    if (!s.every((_, i) => s[t[i]] === t[s[i]])) continue
    pairs++
    add([{ p: s, m: FLIP }, { p: t, m: FLIP_X }], 'klein')
    add([{ p: s, m: FLIP }, { p: t, m: HALF }], 'klein')
    add([{ p: s, m: HALF }, { p: t, m: FLIP }], 'klein')
  }
  // Templates that are only nearly symmetric: mirror pairs taken from the names (A-… ↔ B-…). Only
  // without an exact symmetry: zones without a pair in their name would be left free and drift.
  if (out.length === 1) {
    const pm = namePairs(names, g.nb)
    if (pm.size >= Math.max(4, n * 0.5)) {
      const p = names.map((_, i) => pm.get(i) ?? i)
      const free = names.map((_, i) => !pm.has(i))
      add([{ p, m: FLIP }], 'names-mirror', free)
      add([{ p, m: HALF }], 'names-half', free)
    }
  }
  return out
}

// ---------------------------------------------------------------------------------------------

interface Edge { a: number; b: number; w: number }

/** Lower is better: crossings, links through other discs, discs on top of each other, distortion. */
function score(x: Float64Array, y: Float64Array, edges: Edge[], r: number[], T: number[][], W: number[][]) {
  const n = x.length
  let cross = 0
  for (let e = 0; e < edges.length; e++) for (let f = e + 1; f < edges.length; f++) {
    const A = edges[e], B = edges[f]
    if (A.a === B.a || A.a === B.b || A.b === B.a || A.b === B.b) continue
    if (segCross(x[A.a], y[A.a], x[A.b], y[A.b], x[B.a], y[B.a], x[B.b], y[B.b])) cross += A.w * B.w
  }
  let hits = 0
  for (const E of edges) for (let c = 0; c < n; c++) {
    if (c === E.a || c === E.b) continue
    if (segDist(x[c], y[c], x[E.a], y[E.a], x[E.b], y[E.b]) < r[c] * 0.8) hits += E.w
  }
  let close = 0, sn = 0, sd = 0
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const d = Math.hypot(x[i] - x[j], y[i] - y[j])
    if (d < (r[i] + r[j]) * 0.9) close++
    sn += W[i][j] * (d - T[i][j]) ** 2
    sd += W[i][j] * T[i][j] ** 2
  }
  if (debugScores) debugParts = `x${cross.toFixed(1)} h${hits.toFixed(1)} c${close} s${(sd ? sn / sd : 0).toFixed(2)}`
  return cross + 1.5 * hits + close + 6 * (sd ? sn / sd : 0)
}

/** Score of a finished drawing: crossings, links through discs, and uneven link lengths. */
function shownScore(x: Float64Array, y: Float64Array, edges: Edge[], r: number[]) {
  let hits = 0
  for (const E of edges) for (let c = 0; c < x.length; c++) {
    if (c === E.a || c === E.b) continue
    if (segDist(x[c], y[c], x[E.a], y[E.a], x[E.b], y[E.b]) < r[c]) hits += E.w
  }
  const L = edges.filter(e => e.w === 1).map(e => Math.hypot(x[e.a] - x[e.b], y[e.a] - y[e.b]))
  const mean = L.reduce((a, b) => a + b, 0) / (L.length || 1)
  const sd = Math.sqrt(L.reduce((a, b) => a + (b - mean) ** 2, 0) / (L.length || 1))
  let cross = 0
  for (let e = 0; e < edges.length; e++) for (let f = e + 1; f < edges.length; f++) {
    const A = edges[e], B = edges[f]
    if (A.a === B.a || A.a === B.b || A.b === B.a || A.b === B.b) continue
    if (segCross(x[A.a], y[A.a], x[A.b], y[A.b], x[B.a], y[B.a], x[B.b], y[B.b])) cross += A.w * B.w
  }
  // Very flat drawings waste the screen and read as a line.
  let x1 = Infinity, x2 = -Infinity, y1 = Infinity, y2 = -Infinity
  for (let i = 0; i < x.length; i++) { x1 = Math.min(x1, x[i]); x2 = Math.max(x2, x[i]); y1 = Math.min(y1, y[i]); y2 = Math.max(y2, y[i]) }
  const aspect = Math.min(x2 - x1, y2 - y1) / (Math.max(x2 - x1, y2 - y1) || 1)
  return cross + 3 * hits + 3 * (mean ? sd / mean : 0) + 4 * Math.max(0, 0.35 - aspect)
}

function segCross(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number) {
  const o = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) => (qx - px) * (ry - py) - (qy - py) * (rx - px)
  const d1 = o(cx, cy, dx, dy, ax, ay), d2 = o(cx, cy, dx, dy, bx, by), d3 = o(ax, ay, bx, by, cx, cy), d4 = o(ax, ay, bx, by, dx, dy)
  return d1 * d2 < 0 && d3 * d4 < 0
}

function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const vx = bx - ax, vy = by - ay
  const L = vx * vx + vy * vy || 1
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / L))
  return Math.hypot(px - ax - t * vx, py - ay - t * vy)
}

/** Stress majorization, localized (neato): x_i = Σ w_ij (x_j + t_ij (x_i − x_j)/|x_i − x_j|) / Σ w_ij. */
function stress(x: Float64Array, y: Float64Array, T: number[][], W: number[][], iters: number, pinned: boolean[] | null, G: Group | null) {
  const n = x.length
  for (let it = 0; it < iters; it++) {
    let move = 0
    for (let i = 0; i < n; i++) {
      if (pinned?.[i]) continue
      let sx = 0, sy = 0, sw = 0
      for (let j = 0; j < n; j++) {
        if (i === j) continue
        const dx = x[i] - x[j], dy = y[i] - y[j]
        const dist = Math.hypot(dx, dy) || 1e-3
        const w = W[i][j]
        sx += w * (x[j] + (T[i][j] * dx) / dist)
        sy += w * (y[j] + (T[i][j] * dy) / dist)
        sw += w
      }
      if (sw) { const nx = sx / sw, ny = sy / sw; move = Math.max(move, Math.abs(nx - x[i]) + Math.abs(ny - y[i])); x[i] = nx; y[i] = ny }
    }
    if (G) project(G, x, y)
    if (move < 0.3) break
  }
}

/**
 * Local search against crossings: each zone (with its symmetric copies) tries spots around the
 * centre of its neighbours and on the far side of it; a move is kept when the score drops.
 */
/**
 * Crossing search for small templates: each zone, with its symmetric copies, tries every point of a
 * grid over the drawing and moves where its own links cross least, pass through fewest discs and
 * crowd nothing. Costs are counted only for the moved links, so a full sweep stays cheap.
 */
function gridSearch(x: Float64Array, y: Float64Array, G: Group, edges: Edge[], r: number[]) {
  const n = x.length
  const touch: number[][] = Array.from({ length: n }, () => [])
  edges.forEach((e, k) => { touch[e.a].push(k); touch[e.b].push(k) })
  const orbitOf = (i: number) => [...new Set(G.els.map(e => e.p[i]))]
  let problem = 0
  const cost = (S: number[]) => {
    problem = 0
    const inS = new Set(S)
    const moved = new Set<number>()
    for (const z of S) for (const k of touch[z]) moved.add(k)
    let c = 0
    for (const k of moved) {
      const A = edges[k]
      for (let f = 0; f < edges.length; f++) {
        if (moved.has(f) && f <= k) continue
        const B = edges[f]
        if (A.a === B.a || A.a === B.b || A.b === B.a || A.b === B.b) continue
        if (segCross(x[A.a], y[A.a], x[A.b], y[A.b], x[B.a], y[B.a], x[B.b], y[B.b])) { c += A.w * B.w; problem++ }
      }
      for (let z = 0; z < n; z++) if (z !== A.a && z !== A.b && segDist(x[z], y[z], x[A.a], y[A.a], x[A.b], y[A.b]) < r[z] * 0.9) { c += 1.5 * A.w; problem++ }
      c += (Math.hypot(x[A.a] - x[A.b], y[A.a] - y[A.b]) / STEP) * 0.08
    }
    for (const z of S) {
      for (let f = 0; f < edges.length; f++) {
        const B = edges[f]
        if (moved.has(f) || B.a === z || B.b === z) continue
        if (segDist(x[z], y[z], x[B.a], y[B.a], x[B.b], y[B.b]) < r[z] * 0.9) { c += 1.5 * B.w; problem++ }
      }
      for (let j = 0; j < n; j++) {
        if (j === z || (inS.has(j) && j < z)) continue
        const d = Math.hypot(x[z] - x[j], y[z] - y[j]), need = (r[z] + r[j]) * 1.3
        if (d < need) c += 3 * (1 - d / need)
      }
    }
    return c
  }
  const place = (i: number, px: number, py: number) => {
    for (const { p, m } of G.els) { const j = p[i]; x[j] = m[0] * px + m[1] * py; y[j] = m[2] * px + m[3] * py }
    project(G, x, y)
  }
  for (let sweep = 0; sweep < 4; sweep++) {
    let x1 = Infinity, x2 = -Infinity, y1 = Infinity, y2 = -Infinity
    for (let i = 0; i < n; i++) { x1 = Math.min(x1, x[i]); x2 = Math.max(x2, x[i]); y1 = Math.min(y1, y[i]); y2 = Math.max(y2, y[i]) }
    x1 -= STEP; x2 += STEP; y1 -= STEP; y2 += STEP
    const stepG = Math.max(STEP * 0.4, Math.sqrt(((x2 - x1) * (y2 - y1)) / 260))
    let improved = false
    const done = new Set<number>()
    for (let i = 0; i < n; i++) {
      if (G.free[i] || done.has(i)) continue
      const S = orbitOf(i)
      S.forEach(z => done.add(z))
      const base = cost(S)
      if (!problem) continue
      const sx = x.slice(), sy = y.slice()
      let best = base - 0.05, bx = NaN, by = NaN
      for (let gx = x1; gx <= x2; gx += stepG) for (let gy = y1; gy <= y2; gy += stepG) {
        place(i, gx, gy)
        const c = cost(S)
        if (c < best) { best = c; bx = gx; by = gy }
        x.set(sx); y.set(sy)
      }
      if (!Number.isNaN(bx)) { place(i, bx, by); improved = true }
    }
    if (!improved) break
  }
}

function untangle(x: Float64Array, y: Float64Array, G: Group, edges: Edge[], r: number[], T: number[][], W: number[][], nb: number[][]): number {
  const n = x.length
  let cur = score(x, y, edges, r, T, W)
  const place = (i: number, px: number, py: number) => {
    for (const { p, m } of G.els) { const j = p[i]; x[j] = m[0] * px + m[1] * py; y[j] = m[2] * px + m[3] * py }
    project(G, x, y)
  }
  for (let sweep = 0; sweep < effort.sweeps; sweep++) {
    let improved = false
    // Only zones on a crossing link or under a link are worth moving.
    const hot = new Set<number>()
    for (let e = 0; e < edges.length; e++) for (let f = e + 1; f < edges.length; f++) {
      const A = edges[e], B = edges[f]
      if (A.a === B.a || A.a === B.b || A.b === B.a || A.b === B.b) continue
      if (segCross(x[A.a], y[A.a], x[A.b], y[A.b], x[B.a], y[B.a], x[B.b], y[B.b])) { hot.add(A.a); hot.add(A.b); hot.add(B.a); hot.add(B.b) }
    }
    for (const E of edges) for (let c = 0; c < n; c++) if (c !== E.a && c !== E.b && segDist(x[c], y[c], x[E.a], y[E.a], x[E.b], y[E.b]) < r[c] * 0.8) hot.add(c)
    if (!hot.size) break
    for (let i = 0; i < n; i++) {
      if (G.free[i] || !nb[i].length || !hot.has(i)) continue
      let bx = 0, by = 0
      for (const j of nb[i]) { bx += x[j]; by += y[j] }
      bx /= nb[i].length; by /= nb[i].length
      const ox = x[i], oy = y[i]
      const cands: [number, number][] = [[bx, by], [2 * bx - ox, 2 * by - oy]]
      for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; cands.push([bx + Math.cos(a) * STEP * 0.8, by + Math.sin(a) * STEP * 0.8]) }
      const saveX = x.slice(), saveY = y.slice()
      for (const [px, py] of cands) {
        place(i, px, py)
        const s = score(x, y, edges, r, T, W)
        if (s < cur - 0.05) { cur = s; saveX.set(x); saveY.set(y); improved = true }
        else { x.set(saveX); y.set(saveY) }
      }
      x.set(saveX); y.set(saveY)
    }
    if (!improved) break
  }
  // A short symmetric relaxation smooths the moved zones without undoing the untangling.
  const sx = x.slice(), sy = y.slice()
  stress(x, y, T, W, 20, null, G)
  const after = score(x, y, edges, r, T, W)
  if (after > cur) { x.set(sx); y.set(sy); return cur }
  return after
}

/** Proper crossings between drawn links (for guarding relaxation steps). */
function crossings(x: Float64Array, y: Float64Array, edges: Edge[]): number {
  let c = 0
  for (let e = 0; e < edges.length; e++) for (let f = e + 1; f < edges.length; f++) {
    const A = edges[e], B = edges[f]
    if (A.a === B.a || A.a === B.b || A.b === B.a || A.b === B.b) continue
    if (segCross(x[A.a], y[A.a], x[A.b], y[A.b], x[B.a], y[B.a], x[B.b], y[B.b])) c++
  }
  return c
}

/**
 * Tutte's barycentric drawing: the outer ring of zones goes on a circle, every inner zone sits at
 * the centre of its neighbours. For a planar template with the right outer ring this has no
 * crossings at all (Spider). The ring is read off the current drawing's convex hull; hanging
 * branches are taken off first and put back outwards. Returns false when no ring is found.
 */
function tutte(x: Float64Array, y: Float64Array, G: Group, adj: number[][], edges: Edge[], T: number[][], W: number[][]): boolean {
  const n = x.length
  const deg = adj.map(a => a.length)
  const gone = new Array(n).fill(false)
  const stripped: number[] = []
  for (let changed = true; changed;) {
    changed = false
    for (let i = 0; i < n; i++) if (!gone[i] && deg[i] <= 1) { gone[i] = true; stripped.push(i); changed = true; for (const j of adj[i]) deg[j]-- }
  }
  const core = [...Array(n).keys()].filter(i => !gone[i])
  if (core.length < 4) return false
  // Convex hull of the core (monotone chain), counter-clockwise.
  const pts = core.slice().sort((a, b) => x[a] - x[b] || y[a] - y[b])
  const cr = (o: number, a: number, b: number) => (x[a] - x[o]) * (y[b] - y[o]) - (y[a] - y[o]) * (x[b] - x[o])
  const lower: number[] = [], upper: number[] = []
  for (const p of pts) { while (lower.length >= 2 && cr(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p) }
  for (const p of pts.slice().reverse()) { while (upper.length >= 2 && cr(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p) }
  const hull = lower.slice(0, -1).concat(upper.slice(0, -1))
  if (hull.length < 3) return false
  // Outer ring: shortest core paths between consecutive hull zones, never reusing a zone. The greedy
  // walk can block its own way back, so every hull zone is tried as the starting point.
  const walk = (start: number): number[] | null => {
    const hs = hull.slice(start).concat(hull.slice(0, start))
    const used = new Set<number>([hs[0]])
    const ring: number[] = [hs[0]]
    for (let h = 0; h < hs.length; h++) {
      const from = ring[ring.length - 1], to = hs[(h + 1) % hs.length]
      if (to !== hs[0] && used.has(to)) continue
      const prev = new Map<number, number>([[from, -1]])
      const q = [from]
      for (let k = 0; k < q.length && !prev.has(to); k++) for (const w of adj[q[k]]) {
        if (gone[w] || prev.has(w) || (used.has(w) && w !== to)) continue
        prev.set(w, q[k]); q.push(w)
      }
      if (!prev.has(to)) return null
      const path: number[] = []
      for (let t = to; t !== from; t = prev.get(t)!) path.push(t)
      path.reverse()
      for (const t of path) { if (t === hs[0]) break; ring.push(t); used.add(t) }
    }
    return ring
  }
  let ring: number[] | null = null
  for (let st = 0; st < hull.length && !ring; st++) ring = walk(st)
  if (!ring) return false
  if (ring.length < 3) return false
  let cx = 0, cy = 0
  for (const i of core) { cx += x[i]; cy += y[i] }
  cx /= core.length; cy /= core.length
  const R = Math.max(STEP, (ring.length * STEP) / (2 * Math.PI))
  const a0 = Math.atan2(y[ring[0]] - cy, x[ring[0]] - cx)
  ring.forEach((z, k) => { const a = a0 + (2 * Math.PI * k) / ring.length; x[z] = Math.cos(a) * R; y[z] = Math.sin(a) * R })
  const onRing = new Set(ring)
  const inner = core.filter(i => !onRing.has(i))
  for (const i of inner) { x[i] = (x[i] - cx) * 0.5; y[i] = (y[i] - cy) * 0.5 }
  for (let it = 0; it < 400; it++) {
    for (const i of inner) {
      let sx = 0, sy = 0, k = 0
      for (const j of adj[i]) if (!gone[j]) { sx += x[j]; sy += y[j]; k++ }
      if (k) { x[i] = sx / k; y[i] = sy / k }
    }
  }
  // Hanging branches, nearest the core first, point away from their anchor's other neighbours.
  const placed = new Array(n).fill(false)
  for (const i of core) placed[i] = true
  for (const leaf of stripped.slice().reverse()) {
    const anchor = adj[leaf].find(j => placed[j])
    if (anchor === undefined) { placed[leaf] = true; continue }
    let bx = 0, by = 0, k = 0
    for (const j of adj[anchor]) if (placed[j] && j !== leaf) { bx += x[j]; by += y[j]; k++ }
    let dx = k ? x[anchor] - bx / k : x[anchor], dy = k ? y[anchor] - by / k : y[anchor]
    const len = Math.hypot(dx, dy) || 1
    dx /= len; dy /= len
    const sib = adj[anchor].filter(j => gone[j] && placed[j]).length
    const turn = (sib % 2 ? 1 : -1) * Math.ceil(sib / 2) * 0.55
    const c = Math.cos(turn), s2 = Math.sin(turn)
    x[leaf] = x[anchor] + (dx * c - dy * s2) * STEP * 0.85
    y[leaf] = y[anchor] + (dx * s2 + dy * c) * STEP * 0.85
    placed[leaf] = true
  }
  project(G, x, y)
  // Relax towards graph distances while that adds no crossings.
  let best = crossings(x, y, edges)
  for (let round = 0; round < 12; round++) {
    const sx = x.slice(), sy = y.slice()
    stress(x, y, T, W, 5, null, G)
    const c = crossings(x, y, edges)
    if (c > best) { x.set(sx); y.set(sy); break }
    best = c
  }
  return true
}

export function autoLayout(v: Variant, keep: Record<string, Point> = {}): Record<string, Point> {
  const names = v.zones.map(z => z.name)
  const n = names.length
  if (!n) return {}
  if (n === 1) return { [names[0]]: keep[names[0]] ?? { x: CANVAS / 2, y: CANVAS / 2 } }
  const idx = new Map(names.map((nm, i) => [nm, i]))
  // Passages define the geography. Portals are teleports and Proximity links are layout hints,
  // so they only matter where passages leave zones unconnected, and Proximity `length` is a target distance.
  const main: [number, number][][] = names.map(() => [])
  const all: [number, number][][] = names.map(() => [])
  const prox: [number, number, number | undefined][] = []
  const edgeKeys = new Map<string, Edge>()
  for (const c of v.connections) {
    const a = idx.get(c.from), b = idx.get(c.to)
    if (a === undefined || b === undefined || a === b) continue
    if (c.connectionType === 'Proximity') { prox.push([a, b, typeof c.length === 'number' ? c.length : undefined]); all[a].push([b, 1]); all[b].push([a, 1]); continue }
    const w = c.connectionType === 'Portal' ? 2 : 1
    all[a].push([b, w]); all[b].push([a, w])
    if (c.connectionType !== 'Portal') { main[a].push([b, 1]); main[b].push([a, 1]) }
    const key = Math.min(a, b) + ':' + Math.max(a, b)
    const ew = c.connectionType === 'Portal' ? 0.35 : 1
    const old = edgeKeys.get(key)
    if (!old || old.w < ew) edgeKeys.set(key, { a, b, w: ew })
  }
  const edges = [...edgeKeys.values()]
  const Dm = distances(n, main), Da = distances(n, all)
  let maxD = 0
  for (const row of Da) for (const d of row) if (d !== Infinity) maxD = Math.max(maxD, d)
  const D = Dm.map((row, i) => row.map((d, j) => (d !== Infinity ? d : Da[i][j] !== Infinity ? Da[i][j] : maxD + 2)))
  for (const [a, b, len] of prox) {
    if (len === undefined) continue
    // A Proximity length can only push zones apart: passages already say how close they are.
    D[a][b] = D[b][a] = Math.max(D[a][b], len)
  }
  const T = D.map(r => r.map(d => d * STEP))
  // Zones with no passage between them (separate halves joined only by a portal or a hint) pull weakly,
  // so the parts sit side by side instead of interleaving.
  const W = D.map((r, i) => r.map((d, j) => (d > 0 ? (Dm[i][j] === Infinity ? 0.25 : 1) / (d * d) : 0)))
  const [mx, my] = classicalMds(D)
  const x = Float64Array.from(mx, (val, i) => val * STEP + (hash(names[i]) - 0.5) * 2)
  const y = Float64Array.from(my, (val, i) => val * STEP + (hash(names[i] + '#') - 0.5) * 2)
  const pinned = names.map(nm => !!keep[nm])

  if (pinned.some(Boolean)) {
    // Adding zones to a laid-out map: keep everything that has a place, fit the rest around it.
    names.forEach((nm, i) => { if (keep[nm]) { x[i] = keep[nm].x; y[i] = keep[nm].y } })
    if (!pinned.every(Boolean)) {
      stress(x, y, T, W, 300, pinned, null)
      removeOverlaps(v, names, x, y, pinned)
    }
    return Object.fromEntries(names.map((nm, i) => [nm, { x: Math.round(x[i]), y: Math.round(y[i]) }]))
  }

  const r = v.zones.map(z => radius(z.size))
  const g = zoneGraph(v)
  const groups = candidateGroups(v, names, g, D)
  let mcx = 0, mcy = 0
  for (let i = 0; i < n; i++) { mcx += x[i]; mcy += y[i] }
  mcx /= n; mcy /= n
  const tried: { x: Float64Array; y: Float64Array; s: number; G: Group; planar?: boolean }[] = []
  const spanR = Math.sqrt(n) * STEP * 0.8
  // Each symmetry draws its random starts from its own seed, so trying more symmetries never changes the others.
  const randomStart = (rand: () => number): [Float64Array, Float64Array] => [Float64Array.from({ length: n }, () => (rand() - 0.5) * 2 * spanR), Float64Array.from({ length: n }, () => (rand() - 0.5) * 2 * spanR)]
  const run = (G: Group, sx: Float64Array, sy: Float64Array) => {
    // Symmetric starts can put several fixed zones on the same spot; a tiny deterministic nudge separates them.
    for (let i = 0; i < n; i++) { sx[i] += (hash(names[i] + 'x') - 0.5) * 4; sy[i] += (hash(names[i] + 'y') - 0.5) * 4 }
    project(G, sx, sy)
    stress(sx, sy, T, W, 120, null, G)
    const s = score(sx, sy, edges, r, T, W) - 0.4 * Math.log2(G.els.length)
    if (debugScores) debugScores.push(G.label + ':' + G.els.length + '=' + s.toFixed(2) + '=' + debugParts)
    tried.push({ x: sx, y: sy, s, G })
  }
  for (const G of groups) {
    const starts: [Float64Array, Float64Array][] = []
    // The MDS shape, turned (and possibly mirrored) to sit closest to this symmetry.
    let fit: [Float64Array, Float64Array] | null = null, fitLoss = Infinity
    for (const flip of [1, -1]) for (let k = 0; k < 24; k++) {
      const a = (k * Math.PI) / 12, c = Math.cos(a), s = Math.sin(a)
      const sx = new Float64Array(n), sy = new Float64Array(n)
      for (let i = 0; i < n; i++) { const px = x[i] - mcx, py = (y[i] - mcy) * flip; sx[i] = px * c - py * s; sy[i] = px * s + py * c }
      const px = sx.slice(), py = sy.slice()
      project(G, px, py)
      let loss = 0
      for (let i = 0; i < n; i++) loss += (px[i] - sx[i]) ** 2 + (py[i] - sy[i]) ** 2
      if (loss < fitLoss) { fitLoss = loss; fit = [sx, sy] }
      if (G.els.length === 1) break
    }
    starts.push(fit!)
    const extra = effort.starts || (n <= 16 ? 8 : G.els.length === 1 ? 5 : 3)
    const rand = rng(hash(names.join('|') + G.label + G.els.map(e => e.p.join(',')).join(';')))
    for (let s = 0; s < extra; s++) starts.push(randomStart(rand))
    // Game previews put the players round the edge: one more start with the spawns on a circle,
    // in the order that keeps neighbouring players close.
    if (G.els.length === 1 && g.spawns.length >= 3) {
      const S = g.spawns, order = [S[0]], left = new Set(S.slice(1))
      while (left.size) { const last = order[order.length - 1]; let bestS = -1; for (const c of left) if (bestS < 0 || D[last][c] < D[last][bestS]) bestS = c; order.push(bestS); left.delete(bestS) }
      const R = spanR * 0.9
      const sx = new Float64Array(n), sy = new Float64Array(n)
      const pin = names.map(() => false)
      order.forEach((z, k) => { sx[z] = Math.cos((2 * Math.PI * k) / order.length) * R; sy[z] = Math.sin((2 * Math.PI * k) / order.length) * R; pin[z] = true })
      for (let i = 0; i < n; i++) if (!pin[i]) { sx[i] = (hash(names[i] + 'r') - 0.5) * R; sy[i] = (hash(names[i] + 's') - 0.5) * R }
      stress(sx, sy, T, W, 60, pin, null)
      run(G, sx, sy)
    }
    for (const [sx, sy] of starts) run(G, sx, sy)
  }
  // The best drawing of each symmetry also gets a Tutte (barycentric)
  // variant: planar templates come out crossing-free (Spider).
  const adj: number[][] = names.map(() => [])
  for (const e of edges) { adj[e.a].push(e.b); adj[e.b].push(e.a) }
  tried.sort((a, b) => a.s - b.s)
  const leaders: typeof tried = []
  for (const t of tried) if (!leaders.some(l => l.G === t.G)) leaders.push(t)
  for (const own of leaders) {
    const tx = own.x.slice(), ty = own.y.slice()
    if (!tutte(tx, ty, own.G, adj, edges, T, W)) continue
    const s = score(tx, ty, edges, r, T, W) - 0.4 * Math.log2(own.G.els.length)
    if (debugScores) debugScores.push(own.G.label + '+t:' + own.G.els.length + '=' + s.toFixed(2) + '=' + debugParts)
    // A crossing-free Tutte drawing always reaches the final round: its crowded middle is fixed there.
    const planar = crossings(tx, ty, edges) === 0
    tried.push({ x: tx, y: ty, s, G: own.G, planar })
  }
  // Final round: the best few drawings (at most two per symmetry) are untangled if needed, given
  // room for discs and chips, and judged as they will be shown.
  tried.sort((a, b) => a.s - b.s)
  const finalists: typeof tried = []
  for (const t of tried) {
    if (finalists.filter(f => f.G === t.G).length >= 2) continue
    finalists.push(t)
    if (finalists.length >= effort.finalists) break
  }
  for (const t of tried) if (t.planar && !finalists.includes(t)) finalists.push(t)
  let best = finalists[0], bestS = Infinity
  for (const c of finalists) {
    if (crossings(c.x, c.y, edges) > 0) {
      if (n <= 32 && finalists.indexOf(c) < 3) gridSearch(c.x, c.y, c.G, edges, r)
      untangle(c.x, c.y, c.G, edges, r, T, W, adj)
    }
    removeOverlaps(v, names, c.x, c.y, pinned)
    // Pushing apart can break the symmetry where zones met head-on; restore it and push once more.
    project(c.G, c.x, c.y)
    removeOverlaps(v, names, c.x, c.y, pinned, false)
    const s = shownScore(c.x, c.y, edges, r) - 4 * Math.log2(c.G.els.length)
    if (debugScores) debugScores.push('final ' + c.G.label + ':' + c.G.els.length + '=' + s.toFixed(2))
    if (s < bestS - 1e-9) { bestS = s; best = c }
  }
  const bx = best.x, by = best.y
  lastLayoutChoice = best.G.label + ':' + best.G.els.length
  orientToScreen(v, bx, by, best.G)
  // Rows and columns survive only quarter turns: a three- or five-fold drawing stays as it is.
  if (best.G.els.every(e => e.m[0] * e.m[3] - e.m[1] * e.m[2] < 0 || Math.abs(Math.sin(2 * Math.atan2(e.m[2], e.m[0]))) < 1e-6)) straighten(bx, by, edges, r)
  let cx = 0, cy = 0
  for (let i = 0; i < n; i++) { cx += bx[i]; cy += by[i] }
  cx /= n; cy /= n
  return Object.fromEntries(names.map((nm, i) => [nm, { x: Math.round(bx[i] - cx + CANVAS / 2), y: Math.round(by[i] - cy + CANVAS / 2) }]))
}

/**
 * Lines zones up that almost share a row or a column, so nearly straight links come out exactly
 * level or upright instead of slightly askew. Each axis is snapped only when that does not add
 * crossings, links through discs or discs pressed together. The drawing is already square on
 * screen, so a mirror or a quarter turn maps rows to rows and the snap keeps the symmetry.
 */
function straighten(x: Float64Array, y: Float64Array, edges: Edge[], r: number[]) {
  const n = x.length
  const L = edges.filter(e => e.w === 1).map(e => Math.hypot(x[e.a] - x[e.b], y[e.a] - y[e.b])).sort((a, b) => a - b)
  if (!L.length) return
  const tol = 0.09 * L[Math.floor(L.length / 2)]
  const R = r.map(v => v * 1.6)
  const flaws = () => {
    let bad = crossings(x, y, edges) * 100
    for (const E of edges) for (let c = 0; c < n; c++) {
      if (c !== E.a && c !== E.b && segDist(x[c], y[c], x[E.a], y[E.a], x[E.b], y[E.b]) < R[c]) bad += 10
    }
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (Math.hypot(x[i] - x[j], y[i] - y[j]) < R[i] + R[j]) bad++
    return bad
  }
  for (const c of [x, y]) {
    const before = flaws(), old = Float64Array.from(c)
    const order = [...c.keys()].sort((a, b) => c[a] - c[b])
    for (let s = 0; s < n;) {
      let e = s + 1
      // A run of close values, at most 2·tol wide, so long chains of small gaps are not merged.
      while (e < n && c[order[e]] - c[order[e - 1]] < tol && c[order[e]] - c[order[s]] < 2 * tol) e++
      if (e - s > 1) {
        let m = 0
        for (let k = s; k < e; k++) m += old[order[k]]
        m /= e - s
        for (let k = s; k < e; k++) c[order[k]] = m
      }
      s = e
    }
    if (flaws() > before) c.set(old)
  }
}

/**
 * Turns the finished drawing to sit square on screen: mirror axes along the screen axes (or the
 * smallest bounding box when there is no mirror), wider than tall, player 1 towards the top left.
 */
function orientToScreen(v: Variant, x: Float64Array, y: Float64Array, G: Group) {
  const n = x.length
  const apply = (c: number, s: number, fx: number) => { for (let i = 0; i < n; i++) { const px = x[i] * fx, py = y[i]; x[i] = px * c - py * s; y[i] = px * s + py * c } }
  // With mirrors, one mirror axis is laid along a screen axis (the one giving the smallest bounding
  // box: Symphony stands on a side, Countdown on a corner); without, the smallest bounding box wins.
  const mirrors = G.els.filter(e => e.m[0] * e.m[3] - e.m[1] * e.m[2] < 0).map(e => -Math.atan2(e.m[2], e.m[0]) / 2)
  const angles = mirrors.length ? mirrors : Array.from({ length: 90 }, (_, k) => (k * Math.PI) / 180)
  let bestA = 0, bestArea = Infinity
  for (const a of angles) {
    const c = Math.cos(a), s = Math.sin(a)
    let x1 = Infinity, x2 = -Infinity, y1 = Infinity, y2 = -Infinity
    for (let i = 0; i < n; i++) { const px = x[i] * c - y[i] * s, py = x[i] * s + y[i] * c; x1 = Math.min(x1, px); x2 = Math.max(x2, px); y1 = Math.min(y1, py); y2 = Math.max(y2, py) }
    const area = (x2 - x1) * (y2 - y1)
    if (area < bestArea * 0.97) { bestArea = area; bestA = a }
  }
  apply(Math.cos(bestA), Math.sin(bestA), 1)
  const spawns = v.zones.map((_, i) => i).filter(i => v.zones[i].mainObjects?.some(o => o?.type === 'Spawn')).sort((a, b) => player(v, a) - player(v, b))
  let bestT: [number, number, number] = [1, 0, 1], bestS = Infinity
  for (const fx of [1, -1]) for (let q = 0; q < 4; q++) {
    const c = Math.round(Math.cos((q * Math.PI) / 2)), s = Math.round(Math.sin((q * Math.PI) / 2))
    const X = (i: number) => x[i] * fx * c - y[i] * s, Y = (i: number) => x[i] * fx * s + y[i] * c
    let x1 = Infinity, x2 = -Infinity, y1 = Infinity, y2 = -Infinity
    for (let i = 0; i < n; i++) { x1 = Math.min(x1, X(i)); x2 = Math.max(x2, X(i)); y1 = Math.min(y1, Y(i)); y2 = Math.max(y2, Y(i)) }
    const w = x2 - x1 || 1, h = y2 - y1 || 1
    let s2 = w < h * 0.92 ? 10 : 0
    if (spawns.length) s2 += (X(spawns[0]) - x1) / w + (Y(spawns[0]) - y1) / h
    if (spawns.length > 1) s2 += 0.3 * (1 - (X(spawns[1]) - x1) / w) + 0.1 * Math.abs(Y(spawns[1]) - Y(spawns[0])) / h
    if (s2 < bestS - 1e-6) { bestS = s2; bestT = [c, s, fx] }
  }
  apply(bestT[0], bestT[1], bestT[2])
}

/**
 * Makes room for the discs (names are drawn inside them): first scales the drawing so linked zones
 * leave space for a guard chip between them, then pushes apart any discs that still come too close.
 */
function removeOverlaps(v: Variant, names: string[], x: Float64Array, y: Float64Array, pinned: boolean[], scale = true) {
  const n = names.length
  // Discs are drawn up to ~1.5× larger at overview zoom (MapCanvas nodeScale), so reserve that.
  const r = v.zones.map(z => radius(z.size) * 1.6)
  const idx = new Map(names.map((nm, i) => [nm, i]))
  if (scale && !pinned.some(Boolean)) {
    // Uniform scale so that the tightest linked pairs still leave ≈60 units for the guard chip.
    const ratios: number[] = []
    for (const c of v.connections) {
      const a = idx.get(c.from), b = idx.get(c.to)
      if (a === undefined || b === undefined || a === b || c.connectionType === 'Proximity' || c.connectionType === 'Portal') continue
      const d = Math.hypot(x[a] - x[b], y[a] - y[b])
      if (d < 1) continue
      ratios.push((r[a] + r[b] + 100) / d)
    }
    ratios.sort((p, q) => p - q)
    const k = ratios.length ? Math.min(3, Math.max(1, ratios[Math.floor((ratios.length - 1) * 0.97)])) : 1
    let cx = 0, cy = 0
    for (let i = 0; i < n; i++) { cx += x[i]; cy += y[i] }
    cx /= n; cy /= n
    for (let i = 0; i < n; i++) { x[i] = cx + (x[i] - cx) * k; y[i] = cy + (y[i] - cy) * k }
  }
  const linked = new Set<string>()
  for (const c of v.connections) {
    const a = idx.get(c.from), b = idx.get(c.to)
    if (a === undefined || b === undefined || c.connectionType === 'Proximity') continue
    linked.add(a < b ? a + ':' + b : b + ':' + a)
  }
  for (let it = 0; it < 300; it++) {
    let moved = false
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let dx = x[j] - x[i], dy = y[j] - y[i]
        let d = Math.hypot(dx, dy)
        // Linked zones need room for the guard chip between them.
        const need = r[i] + r[j] + (linked.has(i + ':' + j) ? 110 : 50)
        if (d >= need) continue
        moved = true
        if (d < 1e-3) { dx = hash(names[i] + names[j]) - 0.5; dy = hash(names[j] + names[i]) - 0.5; d = Math.hypot(dx, dy) }
        const push = (need - d) / 2, ux = dx / d, uy = dy / d
        const wi = pinned[i] ? 0 : pinned[j] ? 2 : 1, wj = pinned[j] ? 0 : pinned[i] ? 2 : 1
        x[i] -= ux * push * wi; y[i] -= uy * push * wi
        x[j] += ux * push * wj; y[j] += uy * push * wj
      }
    }
    // A link must pass clear of other discs, with room for its guard chip (Kerberos: the links
    // between the three treasures skirted the super treasure in the middle). A disc lying right on
    // the line stays put: the map bends that link round it (the portal across Jebus Cross).
    for (const key of linked) {
      const [a, b] = key.split(':').map(Number)
      const vx = x[b] - x[a], vy = y[b] - y[a], L = vx * vx + vy * vy
      if (L < 1) continue
      for (let c = 0; c < n; c++) {
        if (c === a || c === b) continue
        const t = ((x[c] - x[a]) * vx + (y[c] - y[a]) * vy) / L
        if (t <= 0.02 || t >= 0.98) continue
        const px = x[a] + t * vx, py = y[a] + t * vy
        let dx = x[c] - px, dy = y[c] - py
        let d = Math.hypot(dx, dy)
        const need = r[c] + 30
        if (d >= need || d < need * 0.15) continue
        moved = true
        const push = (need - d) / 2, ux = dx / d, uy = dy / d
        const wc = pinned[c] ? 0 : 1, wa = pinned[a] ? 0 : 1, wb = pinned[b] ? 0 : 1
        x[c] += ux * push * wc; y[c] += uy * push * wc
        x[a] -= ux * push * (1 - t) * wa; y[a] -= uy * push * (1 - t) * wa
        x[b] -= ux * push * t * wb; y[b] -= uy * push * t * wb
      }
    }
    if (!moved) break
  }
}

function player(v: Variant, i: number): number {
  const sp = v.zones[i].mainObjects?.find(o => o?.type === 'Spawn')?.spawn ?? ''
  const m = /(\d+)/.exec(sp)
  return m ? Number(m[1]) : 99
}
