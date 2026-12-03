// Deterministic layout for the zone graph. Templates carry no coordinates, so the editor
// computes one that reflects the template's structure:
//  1. graph distances (hops; portals count double) between all zones;
//  2. classical MDS for a global starting shape, then stress majorization (as in Graphviz
//     neato) so on-screen distance ≈ number of hops × a fixed step;
//  3. if the template mirrors its players (Spawn-A ↔ Spawn-B, A-… ↔ B-…), the layout is made
//     exactly symmetric and shared zones are placed on the axis;
//  4. overlap removal that accounts for node size and label width.
import type { Variant } from './types'
import type { Point } from './store'
import { mirrorName } from './symmetry'

export const CANVAS = 1000
const STEP = 165

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return (h >>> 0) / 4294967295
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
  for (const c of v.connections) {
    const a = idx.get(c.from), b = idx.get(c.to)
    if (a === undefined || b === undefined || a === b) continue
    if (c.connectionType === 'Proximity') { prox.push([a, b, typeof c.length === 'number' ? c.length : undefined]); all[a].push([b, 1]); all[b].push([a, 1]); continue }
    const w = c.connectionType === 'Portal' ? 2 : 1
    all[a].push([b, w]); all[b].push([a, w])
    if (c.connectionType !== 'Portal') { main[a].push([b, 1]); main[b].push([a, 1]) }
  }
  const Dm = distances(n, main), Da = distances(n, all)
  let maxD = 0
  for (const row of Da) for (const d of row) if (d !== Infinity) maxD = Math.max(maxD, d)
  const D = Dm.map((row, i) => row.map((d, j) => (d !== Infinity ? d : Da[i][j] !== Infinity ? Da[i][j] + 1 : maxD + 2)))
  for (const [a, b, len] of prox) {
    if (len === undefined) continue
    const t = Dm[a][b] !== Infinity ? Math.max(Dm[a][b], len) : Math.max(1, len)
    D[a][b] = D[b][a] = t
  }
  const [mx, my] = classicalMds(D)
  const x = Float64Array.from(mx, (val, i) => val * STEP + (hash(names[i]) - 0.5) * 2)
  const y = Float64Array.from(my, (val, i) => val * STEP + (hash(names[i] + '#') - 0.5) * 2)
  const pinned = names.map(nm => !!keep[nm])
  names.forEach((nm, i) => { if (keep[nm]) { x[i] = keep[nm].x; y[i] = keep[nm].y } })
  if (pinned.every(Boolean)) return Object.fromEntries(names.map((nm, i) => [nm, { x: Math.round(x[i]), y: Math.round(y[i]) }]))

  // Stress majorization, localized (neato): x_i = Σ w_ij (x_j + d_ij (x_i − x_j)/|x_i − x_j|) / Σ w_ij
  const T = D.map(r => r.map(d => d * STEP))
  const W = D.map(r => r.map(d => (d > 0 ? 1 / (d * d) : 0)))
  for (let it = 0; it < 300; it++) {
    for (let i = 0; i < n; i++) {
      if (pinned[i]) continue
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
      if (sw) { x[i] = sx / sw; y[i] = sy / sw }
    }
  }

  if (!pinned.some(Boolean)) {
    spread(v, names, x, y)
    symmetrize(v, names, x, y)
    // Put spawn A on the left and spawn B on the right (stable, familiar orientation).
    orient(v, names, x, y)
    widen(x, y)
  }
  removeOverlaps(v, names, x, y, pinned)
  let cx = 0, cy = 0
  for (let i = 0; i < n; i++) { cx += x[i]; cy += y[i] }
  cx /= n; cy /= n
  const ox = pinned.some(Boolean) ? 0 : CANVAS / 2 - cx, oy = pinned.some(Boolean) ? 0 : CANVAS / 2 - cy
  return Object.fromEntries(names.map((nm, i) => [nm, { x: Math.round(x[i] + ox), y: Math.round(y[i] + oy) }]))
}

/**
 * Mirror pairs become exact reflections or 180° rotations — whichever fits the layout better.
 * Pairs come from names (A↔B…) and are extended through the graph: an unnamed zone mirrors the
 * zone whose neighbours are the mirrors of its own (Rift-West ↔ Rift-East). Zones that mirror onto
 * themselves are placed on the axis.
 */
function symmetrize(v: Variant, names: string[], x: Float64Array, y: Float64Array) {
  const n = names.length
  const idx = new Map(names.map((nm, i) => [nm, i]))
  const perm = new Map<number, number>()
  names.forEach((nm, i) => {
    const m = mirrorName(nm)
    const j = m ? idx.get(m) : undefined
    if (j !== undefined && j !== i) { perm.set(i, j); perm.set(j, i) }
  })
  if (perm.size < 4 || perm.size < n * 0.5) return
  const nb: Set<number>[] = names.map(() => new Set())
  for (const c of v.connections) {
    const a = idx.get(c.from), b = idx.get(c.to)
    if (a !== undefined && b !== undefined && a !== b) { nb[a].add(b); nb[b].add(a) }
  }
  const same = (s1: Set<number>, s2: Set<number>) => s1.size === s2.size && [...s1].every(e => s2.has(e))
  for (let round = 0; round < 6; round++) {
    let changed = false
    for (let k = 0; k < n; k++) {
      if (perm.has(k)) continue
      const img = new Set<number>()
      let ok = true
      for (const e of nb[k]) { const pe = perm.get(e); if (pe === undefined) { ok = false; break } img.add(pe) }
      if (!ok || !img.size) continue
      const cands = [...Array(n).keys()].filter(c => !perm.has(c) && same(nb[c], img))
      if (cands.includes(k)) { perm.set(k, k); changed = true }
      else if (cands.length === 1) { perm.set(k, cands[0]); perm.set(cands[0], k); changed = true }
    }
    if (!changed) break
  }
  const pairs: [number, number][] = []
  for (const [i, j] of perm) if (i < j) pairs.push([i, j])
  if (pairs.length < 2) return
  const spawnPair = pairs.find(([i]) => v.zones[i].mainObjects?.some(o => o?.type === 'Spawn')) ?? pairs[0]
  const [a, b] = spawnPair
  const mxp = (x[a] + x[b]) / 2, myp = (y[a] + y[b]) / 2
  let ux = x[b] - x[a], uy = y[b] - y[a]
  const len = Math.hypot(ux, uy) || 1
  ux /= len; uy /= len
  const reflect = (px: number, py: number): [number, number] => {
    const d = (px - mxp) * ux + (py - myp) * uy
    return [px - 2 * d * ux, py - 2 * d * uy]
  }
  const rotate = (px: number, py: number): [number, number] => [2 * mxp - px, 2 * myp - py]
  const cost = (f: (px: number, py: number) => [number, number]) => pairs.reduce((sum, [i, j]) => { const [rx, ry] = f(x[j], y[j]); return sum + (rx - x[i]) ** 2 + (ry - y[i]) ** 2 }, 0)
  const T = cost(reflect) <= cost(rotate) ? reflect : rotate
  for (const [i, j] of pairs) {
    const [rx, ry] = T(x[j], y[j])
    const px = (x[i] + rx) / 2, py = (y[i] + ry) / 2
    x[i] = px; y[i] = py
    const [qx, qy] = T(px, py)
    x[j] = qx; y[j] = qy
  }
  for (const [i, j] of perm) {
    if (i !== j) continue
    const [rx, ry] = T(x[i], y[i])
    x[i] = (x[i] + rx) / 2; y[i] = (y[i] + ry) / 2
  }
}

/**
 * Makes room for the discs (names are drawn inside them): first scales the drawing so linked zones
 * leave space for a guard chip between them, then pushes apart any discs that still come too close.
 */
function removeOverlaps(v: Variant, names: string[], x: Float64Array, y: Float64Array, pinned: boolean[]) {
  const n = names.length
  // Discs are drawn up to ~1.5× larger at overview zoom (MapCanvas nodeScale), so reserve that.
  const r = v.zones.map(z => radius(z.size) * 1.45)
  const idx = new Map(names.map((nm, i) => [nm, i]))
  if (!pinned.some(Boolean)) {
    // Uniform scale so that the tightest linked pairs still leave ≈60 units for the guard chip.
    const ratios: number[] = []
    for (const c of v.connections) {
      const a = idx.get(c.from), b = idx.get(c.to)
      if (a === undefined || b === undefined || a === b || c.connectionType === 'Proximity') continue
      const d = Math.hypot(x[a] - x[b], y[a] - y[b]) || 1
      ratios.push((r[a] + r[b] + 40) / d)
    }
    ratios.sort((p, q) => p - q)
    const k = ratios.length ? Math.max(1, ratios[Math.floor(ratios.length * 0.8)]) : 1
    let cx = 0, cy = 0
    for (let i = 0; i < n; i++) { cx += x[i]; cy += y[i] }
    cx /= n; cy /= n
    for (let i = 0; i < n; i++) { x[i] = cx + (x[i] - cx) * k; y[i] = cy + (y[i] - cy) * k }
  }
  for (let it = 0; it < 200; it++) {
    let moved = false
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let dx = x[j] - x[i], dy = y[j] - y[i]
        let d = Math.hypot(dx, dy)
        const need = r[i] + r[j] + 24
        if (d >= need) continue
        moved = true
        if (d < 1e-3) { dx = hash(names[i] + names[j]) - 0.5; dy = hash(names[j] + names[i]) - 0.5; d = Math.hypot(dx, dy) }
        const push = (need - d) / 2, ux = dx / d, uy = dy / d
        const wi = pinned[i] ? 0 : pinned[j] ? 2 : 1, wj = pinned[j] ? 0 : pinned[i] ? 2 : 1
        x[i] -= ux * push * wi; y[i] -= uy * push * wi
        x[j] += ux * push * wj; y[j] += uy * push * wj
      }
    }
    if (!moved) break
  }
}

/** Rotates the drawing so the first player's spawn is on the left and the second on the right. */
function orient(v: Variant, names: string[], x: Float64Array, y: Float64Array) {
  const spawns = names.map((_, i) => i).filter(i => v.zones[i].mainObjects?.some(o => o?.type === 'Spawn'))
    .sort((a, b) => player(v, a) - player(v, b))
  if (spawns.length < 2) return
  const [a, b] = spawns
  const cx = (x[a] + x[b]) / 2, cy = (y[a] + y[b]) / 2
  const ang = Math.atan2(y[b] - y[a], x[b] - x[a])
  const c = Math.cos(-ang), s = Math.sin(-ang)
  for (let i = 0; i < names.length; i++) {
    const dx = x[i] - cx, dy = y[i] - cy
    x[i] = cx + dx * c - dy * s
    y[i] = cy + dx * s + dy * c
  }
}

function player(v: Variant, i: number): number {
  const sp = v.zones[i].mainObjects?.find(o => o?.type === 'Spawn')?.spawn ?? ''
  const m = /(\d+)/.exec(sp)
  return m ? Number(m[1]) : 99
}

/** Stretches horizontally towards a widescreen aspect (players left and right, shared zones in the middle). */
function widen(x: Float64Array, y: Float64Array, target = 1.2) {
  const n = x.length
  let x1 = Infinity, x2 = -Infinity, y1 = Infinity, y2 = -Infinity
  for (let i = 0; i < n; i++) { x1 = Math.min(x1, x[i]); x2 = Math.max(x2, x[i]); y1 = Math.min(y1, y[i]); y2 = Math.max(y2, y[i]) }
  const w = x2 - x1 || 1, h = y2 - y1 || 1
  if (w / h >= target) return
  const k = Math.min(1.8, (target * h) / w)
  const cx = (x1 + x2) / 2
  for (let i = 0; i < n; i++) x[i] = cx + (x[i] - cx) * k
}

/** Force pass that lets crowded clusters use free space: all zones repel, links keep about one step. */
function spread(v: Variant, names: string[], x: Float64Array, y: Float64Array) {
  const n = names.length
  const idx = new Map(names.map((nm, i) => [nm, i]))
  const edges: [number, number][] = []
  const seen = new Set<string>()
  for (const c of v.connections) {
    if (c.connectionType === 'Portal' || c.connectionType === 'Proximity') continue
    const a = idx.get(c.from), b = idx.get(c.to)
    if (a === undefined || b === undefined || a === b) continue
    const k = a < b ? a + ':' + b : b + ':' + a
    if (!seen.has(k)) { seen.add(k); edges.push([a, b]) }
  }
  let cx = 0, cy = 0
  for (let i = 0; i < n; i++) { cx += x[i]; cy += y[i] }
  cx /= n; cy /= n
  const R2 = (STEP * 0.85) ** 2
  const fx = new Float64Array(n), fy = new Float64Array(n)
  let temp = STEP * 0.25
  for (let it = 0; it < 200; it++) {
    fx.fill(0); fy.fill(0)
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const dx = x[i] - x[j], dy = y[i] - y[j]
      const d2 = Math.max(dx * dx + dy * dy, 25)
      if (d2 > 9 * R2) continue
      const f = R2 / d2
      fx[i] += dx * f; fy[i] += dy * f; fx[j] -= dx * f; fy[j] -= dy * f
    }
    for (const [a, b] of edges) {
      const dx = x[b] - x[a], dy = y[b] - y[a]
      const d = Math.hypot(dx, dy) || 1
      const f = ((d - STEP) / d) * 0.6
      fx[a] += dx * f; fy[a] += dy * f; fx[b] -= dx * f; fy[b] -= dy * f
    }
    for (let i = 0; i < n; i++) {
      fx[i] += (cx - x[i]) * 0.01; fy[i] += (cy - y[i]) * 0.01
      const m = Math.hypot(fx[i], fy[i])
      if (m > 0) { const st = Math.min(m, temp); x[i] += (fx[i] / m) * st; y[i] += (fy[i] / m) * st }
    }
    temp = Math.max(2, temp * 0.98)
  }
}
