import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { parseTemplateText } from '../src/core/format'
import { validateShape } from '../src/core/files'
import { autoLayout } from '../src/core/layout'

;(globalThis as Record<string, unknown>).localStorage ??= { getItem: () => null, setItem: () => {}, removeItem: () => {} }
const dir = path.resolve(__dirname, '../reference/builtin-templates')
const load = (f: string) => validateShape(parseTemplateText(fs.readFileSync(path.join(dir, f), 'utf8')))

describe('auto layout', () => {
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.rmg.json'))) {
    it(f, () => {
      for (const v of load(f).variants) {
        const p = autoLayout(v)
        const pts = v.zones.map(z => p[z.name])
        expect(pts.every(q => q && Number.isFinite(q.x) && Number.isFinite(q.y))).toBe(true)
        // No two zone centres on top of each other.
        for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) expect(Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y)).toBeGreaterThan(40)
      }
    })
  }
  it('places mirrored spawns symmetrically and on opposite sides', () => {
    const v = load('Jebus Cross.rmg.json').variants[0]
    const p = autoLayout(v)
    expect(p['Spawn-A'].x).toBeLessThan(p['Spawn-B'].x)
    expect(Math.abs(p['Spawn-A'].y - p['Spawn-B'].y)).toBeLessThan(30)
  })
})
