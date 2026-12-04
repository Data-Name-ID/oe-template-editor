import { beforeEach, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { parseTemplateText } from '../src/core/format'
import { validateShape } from '../src/core/files'
import { useEditor } from '../src/core/store'
import { moveMainObject, deleteMainObject, renameZone, renameConnection, deleteZones, renameContentLabel } from '../src/core/ops'
import { validate } from '../src/core/validate'
import { haveBuiltins, itB } from './builtins'

const dir = path.resolve(__dirname, '../reference/builtin-templates')
const load = (f: string) => useEditor.getState().load(validateShape(parseTemplateText(fs.readFileSync(path.join(dir, f), 'utf8'))), f)
const doc = () => useEditor.getState().doc!
const errors = () => validate(doc()).filter(i => i.level !== 'info').map(i => i.text).sort()

;(globalThis as Record<string, unknown>).localStorage ??= { getItem: () => null, setItem: () => {}, removeItem: () => {} }

describe.skipIf(!haveBuiltins)('reference-maintaining operations', () => {
  beforeEach(() => load('Jebus Cross.rmg.json'))

  it('moving a main object renumbers roads and faction references', () => {
    const before = errors()
    const center = () => doc().variants[0].zones.find(z => z.name === 'Center')!
    const obj0 = JSON.stringify(center().mainObjects[0])
    const roadsTo0 = center().roads!.filter(r => r.from.type === 'MainObject' && r.from.args[0] === '0').length
    moveMainObject('Center', 0, 2)
    expect(JSON.stringify(center().mainObjects[2])).toBe(obj0)
    expect(center().roads!.filter(r => r.from.type === 'MainObject' && r.from.args[0] === '2').length).toBeGreaterThanOrEqual(roadsTo0)
    expect(errors()).toEqual(before)
    useEditor.getState().undo()
    expect(JSON.stringify(center().mainObjects[0])).toBe(obj0)
  })

  itB('moving a spawn keeps "differentFrom: 0 Spawn-A" style references pointing at it', () => {
    load('Jebus Cross.rmg.json')
    const spawnA = () => doc().variants[0].zones.find(z => z.name === 'Spawn-A')!
    if (spawnA().mainObjects.length < 2) return
    moveMainObject('Spawn-A', 0, 1)
    const center = doc().variants[0].zones.find(z => z.name === 'Center')!
    const refs = center.mainObjects.flatMap(o => o.faction?.args ?? []).filter(a => a.endsWith('Spawn-A'))
    expect(refs.every(a => a === 'differentFrom: 1 Spawn-A')).toBe(true)
  })

  it('renaming a zone updates connections, biomes, factions and anchors', () => {
    const before = errors()
    renameZone('Spawn-A', 'Home-A')
    const v = doc().variants[0]
    expect(v.zones.some(z => z.name === 'Spawn-A')).toBe(false)
    expect(v.connections.some(c => c.from === 'Spawn-A' || c.to === 'Spawn-A')).toBe(false)
    expect(JSON.stringify(v)).not.toMatch(/"Spawn-A"|differentFrom: 0 Spawn-A"/)
    expect(errors()).toEqual(before.map(e => e.replace('Spawn-A', 'Home-A')).sort())
  })

  it('renaming a connection updates roads and content rules', () => {
    const before = errors()
    const i = doc().variants[0].connections.findIndex(c => c.name === 'Center-A-Main')
    renameConnection(i, 'Main-Lane-A')
    expect(JSON.stringify(doc())).not.toMatch(/"Center-A-Main"/)
    expect(errors()).toEqual(before)
  })

  it('renaming a content label updates roads that point at it', () => {
    const before = errors()
    const set = doc().mandatoryContent.find(m => m.content.some(c => c.name === 'name_remote_foothold_1'))!
    const idx = set.content.findIndex(c => c.name === 'name_remote_foothold_1')
    renameContentLabel(set.name, idx, 'foothold_main')
    const zonesUsing = doc().variants[0].zones.filter(z => (z.mandatoryContent as string[]).includes(set.name))
    const roads = zonesUsing.flatMap(z => z.roads ?? []).flatMap(r => [r.from, r.to]).filter(e => e.type === 'MandatoryContent').map(e => e.args[0])
    expect(roads).not.toContain('name_remote_foothold_1')
    expect(roads).toContain('foothold_main')
    expect(errors()).toEqual(before)
  })

  itB('renaming a zone also rewrites comma-joined differentFrom clauses (Symphony)', () => {
    load('Symphony.rmg.json')
    renameZone('Spawn-A', 'Home-A')
    const text = JSON.stringify(doc())
    expect(text).not.toMatch(/differentFrom: Spawn-A[,\s"]/)
    expect(text).toMatch(/differentFrom: Home-A, differentFrom:/)
  })

  it('deleting a main object and a zone leaves no dangling connections', () => {
    deleteMainObject('Center', 4)
    deleteZones(['Side-C'])
    const v = doc().variants[0]
    expect(v.connections.some(c => c.from === 'Side-C' || c.to === 'Side-C')).toBe(false)
  })
})
