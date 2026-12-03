import { describe, expect, it } from 'vitest'
import { createTemplate, type Topology } from '../src/core/newTemplate'
import { validate } from '../src/core/validate'
import { parseTemplateText, serializeTemplate } from '../src/core/format'

describe('new template generator', () => {
  for (const topology of ['duel', 'ring', 'hub', 'blank'] as Topology[]) {
    for (const players of [2, 4, 8]) {
      it(`${topology}, ${players} players: valid and round-trips`, () => {
        const { doc, positions } = createTemplate({ name: 'T', players, size: 160, mode: 'Classic', topology, treasuresPerPlayer: 2 })
        const errors = validate(doc).filter(i => i.level === 'error').map(i => i.text)
        expect(errors).toEqual([])
        const warnings = validate(doc).filter(i => i.level === 'warning').map(i => i.text)
        expect(warnings).toEqual([])
        expect(Object.keys(positions).sort()).toEqual(doc.variants[0].zones.map(z => z.name).sort())
        expect(parseTemplateText(serializeTemplate(doc))).toEqual(JSON.parse(JSON.stringify(doc)))
      })
    }
  }
})
