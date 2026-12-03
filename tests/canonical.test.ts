import { expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { parseTemplateText, serializeTemplate } from '../src/core/format'

const dir = path.resolve(__dirname, '../reference/builtin-templates')
const squash = (s: string) => s.replace(/\s+/g, '').replace(/(?<![\w"])(-?\d+)\.(\d+)/g, (_m, i: string, f: string) => `${i}.${f.replace(/0+$/, '') || '0'}`).replace(/(?<![\w".])(-?\d+)(?![\d.])/g, '$1')

it('canonical key order reproduces the key order of the built-in files', () => {
  const differ: string[] = []
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.rmg.json'))) {
    const text = fs.readFileSync(path.join(dir, f), 'utf8')
    const a = squash(text).replace(/(\d)\.0(?!\d)/g, '$1'), b = squash(serializeTemplate(parseTemplateText(text))).replace(/(\d)\.0(?!\d)/g, '$1')
    if (a !== b) differ.push(f)
  }
  // Only Maneuvers writes `spawn` after other keys on three cities; everything else matches.
  expect(differ).toEqual(['Maneuvers.rmg.json'])
})
