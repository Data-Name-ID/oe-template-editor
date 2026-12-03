import { expect, it } from 'vitest'
import vocab from '../src/data/vocab.json'
import gl from '../src/data/gameLists.json'
import { ruIdLabel } from '../src/core/ru'

it('describes every content list and pool id seen in the game data in Russian', () => {
  const v = vocab as Record<string, string[]>
  const ids = new Set([
    ...v['$.mandatoryContent[].content[].includeLists[]'], ...v['$.contentCountLimits[].limits[].includeLists[]'],
    ...v['$.variants[].zones[].guardedContentPool[]'], ...v['$.variants[].zones[].unguardedContentPool[]'], ...v['$.variants[].zones[].resourcesContentPool[]'],
    ...Object.keys((gl as { lists: object }).lists), ...Object.keys((gl as { pools: object }).pools),
  ])
  const missing = [...ids].filter(id => !ruIdLabel(id))
  const sample = ['basic_content_list_building_guarded_resource_banks_tier_3', 'classic_template_pool_random_unguarded_t3_hire', 'content_pool_general_resources_treasure_zone_rich_no_scrolls', 'template_pool_jebus_cross_guarded_center_zone', 'basic_content_list_building_guarded_units_banks_no_biome_restriction'].map(i => `${i} → ${ruIdLabel(i)}`)
  console.log(sample.join('\n'))
  console.log('missing', missing.length, missing.slice(0, 40).join('\n'))
  expect(missing).toEqual([])
})
