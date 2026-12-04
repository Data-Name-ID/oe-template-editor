import { expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { parseTemplateText } from '../src/core/format'
import { validateShape } from '../src/core/files'
import { checkSymmetry, mirrorName } from '../src/core/symmetry'
import { itB } from './builtins'

;(globalThis as Record<string, unknown>).localStorage ??= { getItem: () => null, setItem: () => {}, removeItem: () => {} }

it('mirrors zone names', () => {
  expect(mirrorName('Spawn-A')).toBe('Spawn-B')
  expect(mirrorName('Treasure-B-2')).toBe('Treasure-A-2')
  expect(mirrorName('Side-A1')).toBe('Side-B1')
  expect(mirrorName('Player-1')).toBe('Player-2')
  expect(mirrorName('Center')).toBe(null)
})

itB('finds Jebus Cross spawns symmetric', () => {
  const t = validateShape(parseTemplateText(fs.readFileSync(path.resolve(__dirname, '../reference/builtin-templates/Jebus Cross.rmg.json'), 'utf8')))
  const r = checkSymmetry(t.variants[0])
  const spawn = r.pairs.find(p => p.a === 'Spawn-A')!
  expect(spawn.b).toBe('Spawn-B')
  expect(spawn.diffs).toEqual([])
})
