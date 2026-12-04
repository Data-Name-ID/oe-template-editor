import { describe, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { parseTemplateText } from '../src/core/format'
import { validateShape } from '../src/core/files'
import { autoLayout, lastLayoutChoice } from '../src/core/layout'
import { builtinFiles, itB } from './builtins'

;(globalThis as Record<string, unknown>).localStorage ??= { getItem: () => null, setItem: () => {}, removeItem: () => {} }
const dir = path.resolve(__dirname, '../reference/builtin-templates')
const load = (f: string) => validateShape(parseTemplateText(fs.readFileSync(path.join(dir, f), 'utf8')))

describe('auto layout', () => {
  for (const f of builtinFiles()) {
    itB(f, () => {
      for (const v of load(f).variants) {
        const p = autoLayout(v)
        const pts = v.zones.map(z => p[z.name])
        expect(pts.every(q => q && Number.isFinite(q.x) && Number.isFinite(q.y))).toBe(true)
        // No two zone centres on top of each other.
        for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) expect(Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y)).toBeGreaterThan(40)
      }
    }, 30000)
  }
  itB('places mirrored spawns symmetrically and on opposite sides', () => {
    const v = load('Jebus Cross.rmg.json').variants[0]
    const p = autoLayout(v)
    expect(p['Spawn-A'].x).toBeLessThan(p['Spawn-B'].x)
    expect(Math.abs(p['Spawn-A'].y - p['Spawn-B'].y)).toBeLessThan(30)
  })
})

const crossings = (v: ReturnType<typeof load>['variants'][number], p: Record<string, { x: number; y: number }>) => {
  const o = (a: any, b: any, c: any) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
  const E = v.connections.filter(c => c.connectionType !== 'Proximity')
  let n = 0
  for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) {
    const [a, b, c, d] = [E[i].from, E[i].to, E[j].from, E[j].to]
    if (new Set([a, b, c, d]).size < 4) continue
    if (o(p[c], p[d], p[a]) * o(p[c], p[d], p[b]) < 0 && o(p[a], p[b], p[c]) * o(p[a], p[b], p[d]) < 0) n++
  }
  return n
}
const dist = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y)

describe('symmetric, crossing-free drawings of the symmetric templates', () => {
  itB('King of the Hill: the host in the middle, six players on a ring', () => {
    const v = load('King of the Hill.rmg.json').variants[0]
    const p = autoLayout(v)
    const c = p['Spawn-Player']
    const d = ['A', 'B', 'C', 'D', 'E', 'F'].map(k => dist(p['Spawn-' + k], c))
    expect(Math.max(...d) - Math.min(...d)).toBeLessThan(25)
    expect(crossings(v, p)).toBe(0)
  })
  itB('Symphony: four players at the corners of a square, super treasure in the middle', () => {
    const v = load('Symphony.rmg.json').variants[0]
    const p = autoLayout(v)
    const c = p['SuperTreasure']
    const d = ['A', 'B', 'C', 'D'].map(k => dist(p['Spawn-' + k], c))
    expect(Math.max(...d) - Math.min(...d)).toBeLessThan(25)
    // Standing on a side: every spawn is off both axes through the centre.
    for (const k of ['A', 'B', 'C', 'D']) { expect(Math.abs(p['Spawn-' + k].x - c.x)).toBeGreaterThan(200); expect(Math.abs(p['Spawn-' + k].y - c.y)).toBeGreaterThan(200) }
    expect(crossings(v, p)).toBe(0)
  })
  itB('Spider (planar, eight players) is drawn without crossings', () => {
    const v = load('Spider.rmg.json').variants[0]
    expect(crossings(v, autoLayout(v))).toBe(0)
  })
  itB('Syndicate (Desargues graph, at least 6 crossings in any drawing): mirror-symmetric, few crossings', () => {
    const v = load('Syndicate.rmg.json').variants[0]
    const p = autoLayout(v)
    expect(crossings(v, p)).toBeLessThanOrEqual(6)
    expect(lastLayoutChoice).toMatch(/mirror|klein|half/)
  })
  itB('the same template always gets the same drawing', () => {
    const v = load('Syndicate.rmg.json').variants[0]
    expect(autoLayout(v)).toEqual(autoLayout(v))
  })
})

describe('rotational symmetry', () => {
  itB('Shamrock (3 players): spawns equidistant from Center, layout compact', () => {
    const v = load('Shamrock.rmg.json').variants[0]
    const p = autoLayout(v)
    const c = p['Center']
    const d = ['Spawn-A', 'Spawn-B', 'Spawn-C'].map(n => Math.hypot(p[n].x - c.x, p[n].y - c.y))
    expect(Math.max(...d) - Math.min(...d)).toBeLessThan(25)
    const xs = Object.values(p).map(q => q.x), ys = Object.values(p).map(q => q.y)
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(5000)
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(5000)
  })
})
