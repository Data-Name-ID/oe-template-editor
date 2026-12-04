import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { LANGUAGES } from '../src/i18n'

// Every interface text (tr()/trn() calls and catalogue groups) must be translated in every
// language, with the same {N} placeholders.
const root = path.resolve(__dirname, '..')
const keys: string[] = JSON.parse(execFileSync('node', [path.join(root, 'scripts/i18n-keys.mjs')], { cwd: root, encoding: 'utf8' }))
const holes = (s: string) => [...s.matchAll(/\{(\d+)\}/g)].map(m => m[1]).sort().join(',')

describe('interface translations', () => {
  it('collects the interface texts', () => expect(keys.length).toBeGreaterThan(1000))
  for (const l of LANGUAGES.filter(l => l.code !== 'ru')) {
    it(l.name, () => {
      const file = path.join(root, 'src/i18n/locales', l.code + '.json')
      const dict: Record<string, string> = JSON.parse(fs.readFileSync(file, 'utf8'))
      const missing = keys.filter(k => typeof dict[k] !== 'string' || !dict[k].trim())
      expect(missing.slice(0, 5)).toEqual([])
      const badHoles = keys.filter(k => holes(k) !== holes(dict[k]))
      expect(badHoles.slice(0, 5)).toEqual([])
    })
  }
})
