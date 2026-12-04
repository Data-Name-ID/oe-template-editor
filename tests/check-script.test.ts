import { describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createTemplate } from '../src/core/newTemplate'
import { serializeTemplate } from '../src/core/format'

;(globalThis as Record<string, unknown>).localStorage ??= { getItem: () => null, setItem: () => {}, removeItem: () => {} }

const root = path.resolve(__dirname, '..')
const run = (...args: string[]) => spawnSync('node', [path.join(root, 'scripts/check-template.mjs'), ...args, '--json'], { cwd: root, encoding: 'utf8' })

describe('check-template script', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oe-check-'))
  const { doc } = createTemplate({ name: 'Duel', players: 2, size: 128, mode: 'Classic', topology: 'duel', treasuresPerPlayer: 1 })
  const good = path.join(dir, 'Duel.rmg.json')
  fs.writeFileSync(good, serializeTemplate(doc))

  it('passes a wizard draft and reports both players with equal shares', () => {
    const r = run(good)
    expect(r.status).toBe(0)
    const out = JSON.parse(r.stdout.trim())
    expect(out.errors).toEqual([])
    expect(out.variants[0].players).toHaveLength(2)
    expect(out.variants[0].imbalance).toBe(0)
  }, 30000)

  it('reports guard groups with different guards and zones that break the mirror', () => {
    const odd = path.join(dir, 'Odd.rmg.json')
    const t = structuredClone(doc)
    const v = t.variants[0]
    const [a, b] = v.connections.filter(c => /^Spawn-[AB]-Treasure/.test(c.name ?? ''))
    a.guardMatchGroup = b.guardMatchGroup = 'pair'
    a.guardValue = 20000
    v.zones.find(z => z.name === 'Treasure-B')!.guardMultiplier = 1.2
    fs.writeFileSync(odd, JSON.stringify(t))
    const out = JSON.parse(run(odd).stdout.trim())
    expect(out.warnings.some((w: { text: string }) => w.text.includes('pair'))).toBe(true)
    expect(out.symmetry.some((w: { text: string }) => w.text.includes('Treasure-A ↔ Treasure-B'))).toBe(true)
  }, 30000)

  it('fails on a connection to a missing zone', () => {
    const bad = path.join(dir, 'Bad.rmg.json')
    const broken = structuredClone(doc)
    broken.variants[0].connections[0].to = 'Nowhere'
    fs.writeFileSync(bad, JSON.stringify(broken))
    const r = run(bad)
    expect(r.status).toBe(1)
    expect(JSON.parse(r.stdout.trim()).errors.some((e: { text: string }) => e.text.includes('Nowhere'))).toBe(true)
  }, 30000)
})
