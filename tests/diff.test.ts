import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { diff, duplicateKeys } from '../src/core/diff'
import { builtinFiles, itB } from './builtins'

describe('diff and duplicate keys', () => {
  it('finds duplicate keys with paths', () => {
    expect(duplicateKeys('{"a":1,"b":{"x":1,"x":2},"c":[{"k":1},{"k":2,"k":3}],"a":5}')).toEqual(['$.b.x', '$.c[].k', '$.a'])
  })
  itB('reports no duplicates in the built-ins', () => {
    const dir = path.resolve(__dirname, '../reference/builtin-templates')
    for (const f of builtinFiles()) expect(duplicateKeys(fs.readFileSync(path.join(dir, f), 'utf8'))).toEqual([])
  })
  it('matches named arrays by name', () => {
    const a = { zones: [{ name: 'A', size: 1 }, { name: 'B', size: 1 }] }
    const b = { zones: [{ name: 'B', size: 2 }, { name: 'C', size: 1 }] }
    expect(diff(a, b).map(c => `${c.kind} ${c.path}`)).toEqual(['removed zones[A]', 'changed zones[B].size', 'added zones[C]'])
  })
})
