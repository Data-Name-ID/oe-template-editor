import { expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { parseTemplateText, serializeTemplate } from '../src/core/format'
import { builtinFiles, itB } from './builtins'

const dir = path.resolve(__dirname, '../reference/builtin-templates')
const squash = (s: string) => s.replace(/\s+/g, '').replace(/(?<![\w"])(-?\d+)\.(\d+)/g, (_m, i: string, f: string) => `${i}.${f.replace(/0+$/, '') || '0'}`).replace(/(?<![\w".])(-?\d+)(?![\d.])/g, '$1')

itB('canonical key order reproduces the key order of the built-in files', () => {
  const differ: string[] = []
  for (const f of builtinFiles()) {
    const text = fs.readFileSync(path.join(dir, f), 'utf8')
    const a = squash(text).replace(/(\d)\.0(?!\d)/g, '$1'), b = squash(serializeTemplate(parseTemplateText(text))).replace(/(\d)\.0(?!\d)/g, '$1')
    if (a !== b) differ.push(f)
  }
  // Only Maneuvers writes `spawn` after other keys on three cities; everything else matches.
  expect(differ).toEqual(['Maneuvers.rmg.json'])
})
