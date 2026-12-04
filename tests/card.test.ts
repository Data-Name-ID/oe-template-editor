import { describe, expect, it } from 'vitest'
import { produce } from 'immer'
import { createTemplate } from '../src/core/newTemplate'
import { buildDescBlocks, cardInSync, descDrift, expectedBlock, followRules, parseTags, sameBlock } from '../src/core/rules'
import type { Template } from '../src/core/types'

const fresh = () => createTemplate({ name: 'T', players: 2, size: 128, mode: 'Classic', topology: 'duel', treasuresPerPlayer: 1 }).doc
const line = (t: Template, type: string, key?: string) => t.descBlocks!.blocks.find(b => b.type === type && (!key || b.p?.includes(key)))!

describe('in-game card', () => {
  it('a new template has a card in step with the rules, and rebuilding it changes nothing', () => {
    const t = fresh()
    expect(cardInSync(t)).toBe(true)
    expect(buildDescBlocks(t, t.descBlocks!.blocks)).toEqual(t.descBlocks!.blocks)
    expect(descDrift(t, t.descBlocks!.blocks)).toEqual([])
  })

  it('a card in step follows rule edits: size, hero limit, mode tags', () => {
    const t = fresh()
    const next = followRules(t, produce(t, d => { d.sizeX = 160; d.sizeZ = 160; d.gameRules.heroCountMax = 5; d.gameMode = 'SingleHero' }))
    expect(line(next, 'size').p?.slice(2)).toEqual(['160', '160'])
    expect(line(next, 'players', 'template_map_desc_hero_max').p?.[2]).toBe('1')
    const tags = parseTags(line(next, 'tags').p?.[0])
    expect(tags.has(14) && !tags.has(15)).toBe(true)
    expect(cardInSync(next)).toBe(true)
  })

  it('a card edited by hand is left alone, but its first text follows the description', () => {
    const t = produce(fresh(), d => { d.descBlocks!.blocks.find(b => b.type === 'size')!.p![2] = '999' })
    expect(cardInSync(t)).toBe(false)
    const next = followRules(t, produce(t, d => { d.sizeX = 160; d.description = 'New text' }))
    expect(line(next, 'size').p?.[2]).toBe('999')
    expect(next.descBlocks!.blocks[0].p?.[0]).toBe('New text')
  })

  it('an edit of the card itself is not rebuilt', () => {
    const t = fresh()
    const next = followRules(t, produce(t, d => { d.descBlocks!.blocks[0].p = ['Hand-written'] }))
    expect(next.descBlocks!.blocks[0].p).toEqual(['Hand-written'])
  })

  it('knows what the rules expect of a line', () => {
    const t = produce(fresh(), d => { d.sizeX = 160 })
    const size = line(t, 'size')
    expect(sameBlock(expectedBlock(t, size), size)).toBe(false)
    expect(expectedBlock(t, size)?.p?.[2]).toBe('160')
    expect(expectedBlock(t, line(t, 'difficulty'))).toBeUndefined()
  })
})
