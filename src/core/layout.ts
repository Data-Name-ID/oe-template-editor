// Deterministic layout for the zone graph. Templates carry no coordinates, so the editor
// computes a readable arrangement:
//  1. player spawns go on an outer ring (ordered by player number);
//  2. every other zone starts at the average of the spawn positions, weighted by how close
//     (in connection hops) it is to each spawn — zones equally far from everyone land in the
//     middle, which keeps mirrored templates visibly symmetric;
//  3. a Fruchterman–Reingold pass with node-size-aware repulsion untangles the result.
// Units are abstract canvas units; the view fits to whatever extent results.
import type { Variant } from './types'
import type { Point } from './store'

export const CANVAS = 1000

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return (h >>> 0) / 4294967295
}

function playerOf(v: Variant, zone: string): number {
  const z = v.zones.find(z => z.name === zone)
  const sp = z?.mainObjects?.find(o => o?.type === 'Spawn')?.spawn ?? ''
  const m = /(\d+)/.exec(sp)
  return m ? Number(m[1]) : 99
}

const radius = (size: number | undefined) => 20 + 16 * Math.sqrt(Math.max(0.2, size ?? 1))

export function autoLayout(v: Variant, keep: Record<string, Point> = {}): Record<string, Point> {
  const names = v.zones.map(z => z.name)
  const n = names.length
  if (!n) return {}
  const idx = new Map(names.map((nm, i) => [nm, i]))
  const adj: number[][] = names.map(() => [])
  const edges: [number, number, number][] = []
  const seenPair = new Set<string>()
  for (const c of v.connections) {
    const a = idx.get(c.from), b = idx.get(c.to)
    if (a === undefined || b === undefined || a === b) continue
    adj[a].push(b); adj[b].push(a)
    const key = a < b ? `${a}:${b}` : `${b}:${a}`
    if (seenPair.has(key)) continue
    seenPair.add(key)
    edges.push([a, b, c.connectionType === 'Portal' ? 0.25 : c.connectionType === 'Proximity' ? 0.5 : 1])
  }

  const scale = Math.max(1, Math.sqrt(n / 6))
  const R = 420 * scale
  const C = CANVAS / 2
  const spawns = names.map((nm, i) => ({ nm, i })).filter(({ nm }) => v.zones[idx.get(nm)!].mainObjects?.some(o => o?.type === 'Spawn'))
    .sort((a, b) => playerOf(v, a.nm) - playerOf(v, b.nm) || a.nm.localeCompare(b.nm))
  const x = new Float64Array(n), y = new Float64Array(n)
  const pinned = new Uint8Array(n)

  spawns.forEach(({ i }, k) => {
    const a = -Math.PI + (2 * Math.PI * k) / spawns.length
    x[i] = C + Math.cos(a) * R; y[i] = C + Math.sin(a) * R
  })

  // Hop distances from every spawn.
  const dist = spawns.map(({ i }) => {
    const d = new Array(n).fill(Infinity)
    d[i] = 0
    const q = [i]
    while (q.length) { const u = q.shift()!; for (const w of adj[u]) if (d[w] === Infinity) { d[w] = d[u] + 1; q.push(w) } }
    return d
  })
  const isSpawn = new Set(spawns.map(s => s.i))
  for (let i = 0; i < n; i++) {
    if (isSpawn.has(i)) continue
    let wx = 0, wy = 0, ws = 0, dmin = Infinity
    dist.forEach((d, k) => {
      const di = d[i]
      if (di === Infinity) return
      dmin = Math.min(dmin, di)
      const w = 1 / Math.pow(di + 0.5, 3)
      wx += w * x[spawns[k].i]; wy += w * y[spawns[k].i]; ws += w
    })
    const jx = (hash(names[i]) - 0.5) * 60 * scale, jy = (hash(names[i] + '#') - 0.5) * 60 * scale
    if (ws > 0) {
      // Pull towards the centre a bit more the farther the zone is from any spawn.
      const pull = Math.min(0.85, 0.25 + dmin * 0.12)
      x[i] = (wx / ws) * (1 - pull) + C * pull + jx
      y[i] = (wy / ws) * (1 - pull) + C * pull + jy
    } else {
      const a = hash(names[i]) * Math.PI * 2
      x[i] = C + Math.cos(a) * R * 0.5; y[i] = C + Math.sin(a) * R * 0.5
    }
  }
  for (let i = 0; i < n; i++) {
    const p = keep[names[i]]
    if (p) { x[i] = p.x; y[i] = p.y; pinned[i] = 1 }
  }
  if (pinned.every(Boolean)) return Object.fromEntries(names.map((nm, i) => [nm, { x: Math.round(x[i]), y: Math.round(y[i]) }]))

  const rad = v.zones.map(z => radius(z.size))
  const k = (2 * R) / Math.sqrt(n) * 0.9
  const iters = 450
  let temp = R * 0.15
  const fx = new Float64Array(n), fy = new Float64Array(n)
  for (let it = 0; it < iters; it++) {
    fx.fill(0); fy.fill(0)
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let dx = x[i] - x[j], dy = y[i] - y[j]
        let d = Math.hypot(dx, dy)
        if (d < 0.01) { dx = hash(names[i] + j) - 0.5; dy = hash(names[j] + i) - 0.5; d = Math.hypot(dx, dy) }
        const minD = rad[i] + rad[j] + 70
        let f = (k * k) / d
        if (d < minD) f += (minD - d) * 4
        const ux = dx / d, uy = dy / d
        fx[i] += ux * f; fy[i] += uy * f; fx[j] -= ux * f; fy[j] -= uy * f
      }
    }
    for (const [a, b, w] of edges) {
      const dx = x[b] - x[a], dy = y[b] - y[a]
      const d = Math.hypot(dx, dy) || 0.01
      const f = ((d * d) / k) * w
      const ux = dx / d, uy = dy / d
      fx[a] += ux * f; fy[a] += uy * f; fx[b] -= ux * f; fy[b] -= uy * f
    }
    for (let i = 0; i < n; i++) {
      if (pinned[i]) continue
      if (isSpawn.has(i)) {
        // Keep spawns near the ring, free to slide along it.
        const dx = x[i] - C, dy = y[i] - C, d = Math.hypot(dx, dy) || 1
        fx[i] += (dx / d) * (R - d) * 2; fy[i] += (dy / d) * (R - d) * 2
      } else {
        fx[i] += (C - x[i]) * 0.02; fy[i] += (C - y[i]) * 0.02
      }
      const m = Math.hypot(fx[i], fy[i]) || 1
      const step = Math.min(m, temp)
      x[i] += (fx[i] / m) * step; y[i] += (fy[i] / m) * step
    }
    temp = Math.max(1, temp * 0.985)
  }
  // Normalise spacing: typical nearest-neighbour distance ≈ 170 units, so node sizes read the same at any zone count.
  if (!pinned.some(Boolean) && n > 1) {
    const nn: number[] = []
    for (let i = 0; i < n; i++) {
      let best = Infinity
      for (let j = 0; j < n; j++) if (i !== j) best = Math.min(best, Math.hypot(x[i] - x[j], y[i] - y[j]))
      nn.push(best)
    }
    nn.sort((a, b) => a - b)
    const med = nn[Math.floor(nn.length / 2)] || 1
    const f = 170 / med
    let cx = 0, cy = 0
    for (let i = 0; i < n; i++) { cx += x[i]; cy += y[i] }
    cx /= n; cy /= n
    for (let i = 0; i < n; i++) { x[i] = C + (x[i] - cx) * f; y[i] = C + (y[i] - cy) * f }
  }
  return Object.fromEntries(names.map((nm, i) => [nm, { x: Math.round(x[i]), y: Math.round(y[i]) }]))
}
