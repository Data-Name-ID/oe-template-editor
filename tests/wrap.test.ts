import { expect, it } from 'vitest'
import { wrapName } from '../src/ui/MapCanvas'
it('wraps zone names into short lines', () => {
  expect(wrapName('SuperTreasure-4', 7)).toEqual(['Super', 'Treasure-', '4'])
  expect(wrapName('Spawn-A', 7)).toEqual(['Spawn-A'])
  expect(wrapName('A-Witch-Bog', 7)).toEqual(['A-Witch-', 'Bog'])
  expect(wrapName('Ведьмина топь', 9)).toEqual(['Ведьмина', 'топь'])
})
