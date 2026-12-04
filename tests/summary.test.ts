import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { parseTemplateText } from '../src/core/format'
import { validateShape } from '../src/core/files'
import { summarize, guardTier } from '../src/core/summary'
import { builtinFiles, itB } from './builtins'

;(globalThis as Record<string, unknown>).localStorage ??= { getItem: () => null, setItem: () => {}, removeItem: () => {} }
const dir = path.resolve(__dirname, '../reference/builtin-templates')
const load = (f: string) => validateShape(parseTemplateText(fs.readFileSync(path.join(dir, f), 'utf8')))

describe('template summary', () => {
  itB('Jebus Cross: one way between the players, through the centre; equal shares', () => {
    const s = summarize(load('Jebus Cross.rmg.json'), 0)
    expect(s.zones).toBe(5)
    expect(s.towns.spawn).toBe(2)
    expect(s.routes).toHaveLength(1)
    expect(s.routes[0].hops).toBe(2)
    expect(s.routes[0].routes).toBe(1)
    expect(s.imbalance).toBe(0)
    expect(s.players.map(p => p.mines)).toEqual([s.players[0].mines, s.players[0].mines])
  })

  itB('Spider: eight players with the same land, three separate ways to each neighbour', () => {
    const s = summarize(load('Spider.rmg.json'), 0)
    expect(s.players).toHaveLength(8)
    expect(s.imbalance).toBe(0)
    expect(s.routes.every(r => r.routes === 3)).toBe(true)
  })

  itB('counts every built-in template without errors, and the links add up', () => {
    for (const f of builtinFiles()) {
      const t = load(f)
      for (let vi = 0; vi < t.variants.length; vi++) {
        const s = summarize(t, vi)
        const v = t.variants[vi]
        expect(s.links.passage + s.links.portal + s.links.proximity + s.links.arena).toBe(v.connections.length)
        expect(s.guards.tiers.reduce((a, b) => a + b, 0)).toBe(s.guards.count)
        expect(s.players.reduce((a, p) => a + p.zones, 0) + s.shared.zones).toBe(v.zones.length)
        expect(s.imbalance).toBeGreaterThanOrEqual(0)
        expect(s.imbalance).toBeLessThanOrEqual(1)
      }
    }
  })

  it('guard tiers match the map chips', () => {
    expect([0, 5000, 10000, 10001, 30000, 80000, 150000, 150001].map(guardTier)).toEqual([0, 1, 1, 2, 2, 3, 4, 5])
  })
})
