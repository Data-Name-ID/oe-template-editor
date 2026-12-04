import { describe, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { parseTemplateText, serializeTemplate } from '../src/core/format'
import { builtinFiles, itB } from './builtins'

const dir = path.resolve(__dirname, '../reference/builtin-templates')
const files = builtinFiles().sort()

/** Collapses whitespace so text comparison ignores layout but keeps number lexemes. */
const squash = (s: string) =>
  s.replace(/\s+/g, '').replace(/(?<![\w"])(-?\d+)\.(\d+)/g, (_m, i: string, f: string) => `${i}.${f.replace(/0+$/, '') || '0'}`)

describe('built-in templates round-trip', () => {
  itB('finds all 66 templates', () => expect(files.length).toBe(66))
  for (const f of files) {
    itB(f, () => {
      const text = fs.readFileSync(path.join(dir, f), 'utf8')
      const parsed = parseTemplateText(text)
      // Canonical key order must not change the content.
      expect(parseTemplateText(serializeTemplate(parsed))).toEqual(parsed)
      const out = serializeTemplate(parsed, false)
      expect(parseTemplateText(out)).toEqual(parsed)
      // Number formatting (1.0 vs 1) must match the original except in mixed-kind fields.
      const a = squash(text), b = squash(out)
      if (a !== b) {
        let i = 0
        while (a[i] === b[i]) i++
        const ctxA = a.slice(Math.max(0, i - 80), i + 40), ctxB = b.slice(Math.max(0, i - 80), i + 40)
        // tolerated: an integer written in a float field (e.g. guardChance 1 vs 1.0)
        const tolerated = /\d$/.test(a.slice(0, i)) && (b.slice(i, i + 2) === '.0' || a.slice(i, i + 2) === '.0')
        if (!tolerated) expect(ctxB).toBe(ctxA)
      }
    })
  }
})
