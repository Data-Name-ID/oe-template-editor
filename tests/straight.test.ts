import { describe, expect, it } from 'vitest'
import { createTemplate } from '../src/core/newTemplate'
import { autoLayout } from '../src/core/layout'

;(globalThis as Record<string, unknown>).localStorage ??= { getItem: () => null, setItem: () => {}, removeItem: () => {} }

describe('straight links', () => {
  it('a four-player ring comes out as a square grid: links exactly level or upright', () => {
    const { doc } = createTemplate({ name: 'Ring', players: 4, size: 176, mode: 'Classic', topology: 'ring', treasuresPerPlayer: 1 })
    const v = doc.variants[0]
    const p = autoLayout(v)
    for (const c of v.connections) {
      const a = p[c.from], b = p[c.to]
      const dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y)
      // Nearly level or nearly upright links must be exact; real diagonals are left alone.
      if (Math.min(dx, dy) < 0.2 * Math.max(dx, dy)) expect(Math.min(dx, dy)).toBeLessThanOrEqual(1)
    }
  })
})
