import { describe, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { parseTemplateText } from '../src/core/format'
import { validateShape } from '../src/core/files'
import { validate } from '../src/core/validate'
import { builtinFiles, itB } from './builtins'

const dir = path.resolve(__dirname, '../reference/builtin-templates')
const files = builtinFiles().sort()

describe('validator on built-in templates', () => {
  itB('reports no errors for the game’s own templates', () => {
    const report: string[] = []
    for (const f of files) {
      const t = validateShape(parseTemplateText(fs.readFileSync(path.join(dir, f), 'utf8')))
      for (const i of validate(t)) if (i.level === 'error') report.push(`${f}: ${i.text}`)
    }
    if (report.length) fs.writeFileSync("/private/tmp/claude-501/s/574493481345/scratchpad/val.txt", report.join("\n"))
    expect(report).toEqual([])
  })
})
