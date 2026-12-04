// Editing operations with reference maintenance (rename/delete keep the template consistent).
import type { Draft } from 'immer'
import { useEditor, type Point } from './store'
import type { Connection, MainObject, Rule, Selector, Template, Variant, Zone } from './types'
import { uniqueName, zoneRole, type ZoneRole } from './model'
import { autoLayout } from './layout'
import { tr } from '../i18n'

type D = Draft<Template>
type DV = Draft<Variant>

const st = () => useEditor.getState()

export function editVariant(label: string, fn: (v: DV, d: D) => void, coalesce?: string) {
  const vi = st().variant
  st().edit(label, d => { const v = d.variants[vi]; if (v) fn(v, d) }, coalesce)
}

export function editZone(name: string, label: string, fn: (z: Draft<Zone>, v: DV, d: D) => void, coalesce?: string) {
  editVariant(label, (v, d) => { const z = v.zones.find(z => z.name === name); if (z) fn(z, v, d) }, coalesce)
}

export function editConnection(index: number, label: string, fn: (c: Draft<Connection>, v: DV) => void, coalesce?: string) {
  editVariant(label, v => { const c = v.connections[index]; if (c) fn(c, v) }, coalesce)
}

// ---------------------------------------------------------------- zones

export function defaultZone(name: string, d: Template): Zone {
  const layout = d.zoneLayouts.find(l => /treasure|side|center/.test(l.name))?.name ?? d.zoneLayouts[0]?.name ?? 'zone_layout_treasure_zone'
  const limits = d.contentCountLimits.find(l => /treasure/.test(l.name))?.name
  const mandatory = d.mandatoryContent.find(l => /treasure/.test(l.name))?.name
  return {
    name,
    size: 1.0,
    layout,
    zoneBiome: { type: 'FromList', args: [] },
    contentBiome: { type: 'FromList', args: [] },
    metaObjectsBiome: { type: 'FromList', args: [] },
    mainObjects: [],
    crossroadsPosition: 0,
    roads: [],
    mandatoryContent: mandatory ? [mandatory] : [],
    contentCountLimits: limits ? [limits] : [],
    guardedContentPool: [],
    unguardedContentPool: [],
    resourcesContentPool: ['content_pool_general_resources_treasure_zone_poor'],
    guardedContentValue: 250000,
    guardedContentValuePerArea: 0,
    unguardedContentValue: 25000,
    unguardedContentValuePerArea: 0,
    resourcesValue: 20000,
    resourcesValuePerArea: 0,
    randomHireEnableWeeklyUnitIncrement: [true, true, true, true, true, true, true],
    randomHireEnableModificatorWeeklyUnitIncrement: [true, true, true, true, true, true, true],
    randomHireInitialUnitIncrement: [1, 1, 1, 1, 1, 1, 1],
    diplomacyModifier: -0.5,
    guardReactionDistribution: [0, 1, 2, 4, 10, 20],
    guardMultiplier: 1.0,
    guardRandomization: 0.05,
    guardWeeklyIncrement: 0.1,
    guardCutoffValue: 1500,
    encounterHolesSettings: { affectedEncounters: 0.0, twoHoleEncounters: 0.0 },
  }
}

/** Adds a zone (a copy of `copyFrom` if given) at a canvas position. Returns its name. */
export function addZone(copyFrom?: string, at?: Point): string | null {
  const { doc, variant } = st()
  if (!doc) return null
  const v = doc.variants[variant]
  const src = copyFrom ? v.zones.find(z => z.name === copyFrom) : undefined
  const name = uniqueName(src ? src.name : 'Zone-1', v.zones.map(z => z.name))
  const zone: Zone = src ? structuredClone(src) as Zone : defaultZone(name, doc)
  zone.name = name
  if (src) {
    // A copied start zone would duplicate a player; copies become neutral zones.
    zone.mainObjects = zone.mainObjects.filter(o => o.type !== 'Spawn')
  }
  st().edit(src ? tr("Копия зоны {0}", [src.name]) : tr("Новая зона"), d => { d.variants[variant].zones.push(zone as Draft<Zone>) })
  const pos = st().positions[variant] ?? {}
  const p = at ?? (src && pos[src.name] ? { x: pos[src.name].x + 60, y: pos[src.name].y + 60 } : { x: 500, y: 500 })
  st().moveNode(variant, name, { x: Math.round(p.x), y: Math.round(p.y) })
  return name
}

export function deleteZones(names: string[]) {
  const set = new Set(names)
  editVariant(names.length > 1 ? tr("Удалить зоны ({0})", [names.length]) : tr("Удалить зону {0}", [names[0]]), v => {
    v.zones = v.zones.filter(z => !set.has(z.name))
    v.connections = v.connections.filter(c => !set.has(c.from) && !set.has(c.to))
  })
  st().select(null)
}

const tokenRe = (old: string) => new RegExp(`(^|[\\s:])${old.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[\\s,])`, 'g')
function replaceToken(s: string, old: string, neu: string): string {
  return s.replace(tokenRe(old), (_m, pre) => pre + neu)
}

function renameInSelector(sel: Draft<Selector> | undefined, old: string, neu: string) {
  if (!sel?.args) return
  sel.args = sel.args.map(a => (typeof a === 'string' ? replaceToken(a, old, neu) : a))
}

/** Renames a zone and every reference to it inside the variant. */
export function renameZone(old: string, neu: string): string | null {
  neu = neu.trim()
  const { doc, variant } = st()
  if (!doc || !neu || neu === old) return null
  const v = doc.variants[variant]
  if (v.zones.some(z => z.name === neu)) return tr("Зона «{0}» уже есть", [neu])
  st().edit(tr("Переименовать зону {0} → {1}", [old, neu]), d => {
    const dv = d.variants[variant]
    for (const z of dv.zones) {
      if (z.name === old) z.name = neu
      renameInSelector(z.zoneBiome, old, neu)
      renameInSelector(z.contentBiome, old, neu)
      renameInSelector(z.metaObjectsBiome, old, neu)
      for (const o of z.mainObjects) {
        renameInSelector(o.faction, old, neu)
        for (const a of o.uniformPlacementAnchors ?? []) if (a.zoneName === old) a.zoneName = neu
        if (o.placement === 'NearZone' && o.placementArgs?.[0] === old) o.placementArgs[0] = neu
      }
    }
    for (const c of dv.connections) {
      if (c.from === old) c.from = neu
      if (c.to === old) c.to = neu
      if (c.guardZone === old) c.guardZone = neu
      for (const r of [...(c.portalPlacementRulesFrom ?? []), ...(c.portalPlacementRulesTo ?? [])]) {
        if (r.type !== 'Connection' && r.args) r.args = r.args.map(a => (a === old ? neu : a))
      }
    }
    if (dv.orientation?.zeroAngleZone === old) dv.orientation.zeroAngleZone = neu
  })
  const pos = { ...(st().positions[variant] ?? {}) }
  if (pos[old]) { pos[neu] = pos[old]; delete pos[old]; st().setPositions(variant, pos) }
  const cap = st().captions[variant]?.[old]
  if (cap) { st().setCaption(variant, old, ''); st().setCaption(variant, neu, cap) }
  const sel = st().selection
  if (sel?.kind === 'zone' && sel.name === old) st().select({ kind: 'zone', name: neu })
  return null
}

// ---------------------------------------------------------------- connections

export function defaultConnection(name: string, from: string, to: string): Connection {
  return { name, from, to, connectionType: 'Direct', guardValue: 15000, guardWeeklyIncrement: 0.1, road: true }
}

/** Typical guard by zone roles (medians of the built-in templates). */
function typicalGuard(a: ZoneRole, b: ZoneRole): number {
  const has = (r: ZoneRole) => a === r || b === r
  if (has('center')) return a === b ? 25000 : has('spawn') ? 70000 : has('treasure') ? 45000 : 66666
  if (has('spawn')) return has('treasure') || has('connector') ? 6000 : has('side') ? 12000 : a === b ? 4500 : 6000
  if (has('supertreasure')) return has('treasure') ? 9000 : 13000
  if (has('side')) return 30000
  if (has('treasure')) return 40000
  return 15000
}

export function addConnection(from: string, to: string, copy?: Connection): string | null {
  const { doc, variant } = st()
  if (!doc || from === to) return null
  const v = doc.variants[variant]
  const name = uniqueName(`${from}-${to}`, v.connections.map(c => c.name))
  const za = v.zones.find(z => z.name === from), zb = v.zones.find(z => z.name === to)
  const c: Connection = copy ? { ...structuredClone(copy), name, from, to } : { ...defaultConnection(name, from, to), guardValue: za && zb ? typicalGuard(zoneRole(za), zoneRole(zb)) : 15000 }
  st().edit(tr("Связь {0} — {1}", [from, to]), d => { d.variants[variant].connections.push(c as Draft<Connection>) })
  st().select({ kind: 'connection', index: v.connections.length })
  return name
}

export function deleteConnections(indices: number[]) {
  const set = new Set(indices)
  editVariant(indices.length > 1 ? tr("Удалить связи ({0})", [indices.length]) : tr("Удалить связь"), v => { v.connections = v.connections.filter((_, i) => !set.has(i)) })
  st().select(null)
}

function renameConnRefs(rules: Draft<Rule>[] | Draft<Rule> | undefined, old: string, neu: string) {
  if (!rules) return
  for (const r of Array.isArray(rules) ? rules : [rules]) {
    if (r.type === 'Connection' && r.args) r.args = r.args.map(a => (a === old ? neu : a))
  }
}

/**
 * Renames a connection and every road / placement / rule reference to it. Shared mandatory-content
 * rules reference connections by name across variants, so the rename applies to every variant that
 * has a connection with that name (variants are usually copies of each other).
 */
export function renameConnection(index: number, neu: string): string | null {
  neu = neu.trim()
  const { doc, variant } = st()
  const old = doc?.variants[variant].connections[index]?.name
  if (!doc || old === undefined || !neu || neu === old) return null
  if (doc.variants.some(v => v.connections.some(c => c.name === neu))) return tr("Связь «{0}» уже есть", [neu])
  // Built-ins sometimes reuse a name within a variant; then only this connection is renamed.
  const shared = doc.variants[variant].connections.filter(c => c.name === old).length > 1
  const others = doc.variants.filter((v, i) => i !== variant && v.connections.some(c => c.name === old)).length
  st().edit(tr("Переименовать связь {0} → {1}{2}", [old, neu, others ? tr(" (во всех вариантах)") : '']), d => {
    if (shared) { d.variants[variant].connections[index].name = neu; return }
    for (const dv of d.variants) {
      if (!dv.connections.some(c => c.name === old)) continue
      for (const c of dv.connections) if (c.name === old) c.name = neu
      for (const z of dv.zones) {
        for (const r of z.roads ?? []) {
          for (const s of [r.from, r.to]) if (s?.type === 'Connection' && s.args) s.args = s.args.map(a => (a === old ? neu : a))
        }
        for (const o of z.mainObjects as Draft<MainObject>[]) {
          if (o.placement === 'Connection' && o.placementArgs) o.placementArgs = o.placementArgs.map(a => (a === old ? neu : a))
        }
      }
      for (const c of dv.connections) { renameConnRefs(c.portalPlacementRulesFrom, old, neu); renameConnRefs(c.portalPlacementRulesTo, old, neu) }
    }
    for (const set of d.mandatoryContent) for (const item of set.content) renameConnRefs(item.rules as Draft<Rule>[] | undefined, old, neu)
  })
  return null
}

export function deleteSelection() {
  const s = st().selection
  if (!s) return
  if (s.kind === 'zone') deleteZones([s.name])
  else if (s.kind === 'multi') deleteZones(s.zones)
  else if (s.kind === 'connection') deleteConnections([s.index])
}

export function relayout(keepExisting = false) {
  const { doc, variant, positions } = st()
  if (!doc) return
  st().setPositions(variant, autoLayout(doc.variants[variant], keepExisting ? positions[variant] : {}), true, keepExisting ? undefined : false)
  window.dispatchEvent(new Event('oe:fit'))
}

// ---------------------------------------------------------------- variants

export function addVariant(copyOf: number) {
  const { doc } = st()
  if (!doc) return
  st().edit(tr("Новый вариант"), d => { d.variants.push(structuredClone(doc.variants[copyOf]) as Draft<Variant>) })
  const idx = doc.variants.length
  const pos = st().positions[copyOf]
  if (pos) st().setPositions(idx, { ...pos })
  st().setVariant(idx)
}

export function deleteVariant(i: number) {
  const { doc } = st()
  if (!doc || doc.variants.length <= 1) return
  st().edit(tr("Удалить вариант {0}", [i + 1]), d => { d.variants.splice(i, 1) })
  const pos = { ...st().positions }
  const shifted: typeof pos = {}
  for (const [k, p] of Object.entries(pos)) {
    const n = Number(k)
    if (n < i) shifted[n] = p
    else if (n > i) shifted[n - 1] = p
  }
  useEditor.setState({ positions: shifted, variant: Math.max(0, Math.min(i, doc.variants.length - 2)), selection: null })
}

// ---------------------------------------------------------------- main objects (index-referenced!)

/**
 * Rewrites every index reference to main objects of `zoneName` after a reorder/delete.
 * `map[old] = new index`, or -1 when the object was removed (references are then left
 * pointing at the old index so the validator flags them rather than silently retargeting).
 */
function remapMainObjectRefs(v: DV, zoneName: string, map: number[]) {
  const re = (s: string) => {
    const n = Number(s)
    if (!/^\d+$/.test(s) || map[n] === undefined || map[n] < 0) return s
    return String(map[n])
  }
  const reDiff = (a: string, self: boolean) => {
    // "differentFrom: N" (own zone) or "differentFrom: N Zone"
    const m = /^differentFrom:\s*(\d+)(?:\s+(.+))?$/.exec(a)
    if (!m) return a
    const target = m[2]?.trim()
    if ((target === undefined && self) || target === zoneName) return `differentFrom: ${re(m[1])}${m[2] ? ' ' + m[2] : ''}`
    return a
  }
  for (const z of v.zones) {
    const self = z.name === zoneName
    for (const sel of [z.zoneBiome, z.contentBiome, z.metaObjectsBiome]) {
      if (!sel) continue
      if (sel.type === 'MatchMainObject' && sel.args.length && ((sel.args[1] === undefined && self) || sel.args[1] === zoneName)) sel.args[0] = re(sel.args[0])
      sel.args = sel.args.map(a => reDiff(a, self))
    }
    for (const o of z.mainObjects) {
      const f = o.faction
      if (!f) continue
      if (f.type === 'Match' && f.args.length && ((f.args[1] === undefined && self) || f.args[1] === zoneName)) f.args[0] = re(f.args[0])
      f.args = f.args.map(a => reDiff(a, self))
    }
    if (self) for (const r of z.roads ?? []) for (const s of [r.from, r.to]) if (s?.type === 'MainObject' && s.args?.length) s.args[0] = re(String(s.args[0]))
  }
  for (const c of v.connections) {
    for (const [rules, side] of [[c.portalPlacementRulesFrom, c.from], [c.portalPlacementRulesTo, c.to]] as const) {
      for (const r of rules ?? []) {
        if (r.type !== 'MainObject' || !r.args?.length) continue
        const target = (r.args[1] as string | undefined) ?? side
        if (target === zoneName) r.args[0] = re(String(r.args[0]))
      }
    }
  }
}

function warnSharedObjectRules(zoneName: string) {
  const { doc, variant } = st()
  const z = doc?.variants[variant].zones.find(z => z.name === zoneName)
  if (!doc || !z) return
  const sets = new Set(Array.isArray(z.mandatoryContent) ? z.mandatoryContent : z.mandatoryContent ? [z.mandatoryContent] : [])
  const uses = doc.mandatoryContent.some(m => sets.has(m.name) && m.content.some(c => (Array.isArray(c.rules) ? c.rules : c.rules ? [c.rules] : []).some(r => r.type === 'MainObject')))
  if (uses) st().notify(tr("Правила обязательного наполнения этой зоны ссылаются на главные объекты по номеру — они общие для зон с этим набором и не переставлены. Проверьте раздел «Наполнение»."))
}

export function moveMainObject(zoneName: string, from: number, to: number) {
  setTimeout(() => warnSharedObjectRules(zoneName))
  editZone(zoneName, tr("Переставить главный объект"), (z, v) => {
    if (to < 0 || to >= z.mainObjects.length) return
    const order = z.mainObjects.map((_, i) => i)
    const [x] = order.splice(from, 1)
    order.splice(to, 0, x)
    const map: number[] = []
    order.forEach((old, neu) => { map[old] = neu })
    z.mainObjects = order.map(i => z.mainObjects[i])
    remapMainObjectRefs(v, zoneName, map)
  })
}

export function deleteMainObject(zoneName: string, idx: number) {
  editZone(zoneName, tr("Удалить главный объект"), (z, v) => {
    const map = z.mainObjects.map((_, i) => (i < idx ? i : i === idx ? -1 : i - 1))
    z.mainObjects.splice(idx, 1)
    remapMainObjectRefs(v, zoneName, map)
    if (!z.mainObjects.length) delete z.crossroadsPosition
  })
}

export function addMainObject(zoneName: string, type: string) {
  const { doc } = st()
  editZone(zoneName, tr("Добавить главный объект"), z => {
    const isFirst = z.mainObjects.length === 0
    const o: MainObject = type === 'Spawn'
      ? { type: 'Spawn', spawn: freePlayer(doc!, st().variant), placement: 'Uniform', placementArgs: ['true', '0.7', '0'], buildingsConstructionSid: 'default_buildings_construction', guardChance: 0.5, guardValue: 3000, guardWeeklyIncrement: 0.1, removeGuardIfHasOwner: true }
      : type === 'City'
        ? { type: 'City', placement: isFirst ? 'Center' : 'Uniform', ...(isFirst ? {} : { placementArgs: ['false', '-0.4', '3'] }), faction: { type: 'FromList', args: [] }, buildingsConstructionSid: 'poor_buildings_construction', guardChance: 0.5, guardValue: 10000, guardWeeklyIncrement: 0.1 }
        : type === 'AbandonedOutpost'
          ? { type: 'AbandonedOutpost', placement: 'Uniform', buildingsConstructionSid: 'poor_buildings_construction', guardChance: 1.0, guardValue: 5000, guardWeeklyIncrement: 0.1 }
          : { type: 'GladiatorArena', placement: 'Uniform', placementArgs: ['true', '0', '0'] }
    z.mainObjects.push(o as Draft<MainObject>)
    if (isFirst && z.crossroadsPosition === undefined) z.crossroadsPosition = 0
  })
}

function freePlayer(d: Template, vi: number): string {
  const used = new Set(d.variants[vi].zones.flatMap(z => z.mainObjects.filter(o => o.type === 'Spawn').map(o => o.spawn)))
  return d.spawnInfos.map(s => s.spawn).find(p => !used.has(p)) ?? d.spawnInfos[0]?.spawn ?? 'Player1'
}

/** Builds the usual road set for a zone: main object 0 to every other main object and to every passable exit. */
export function autoRoads(zoneName: string) {
  editZone(zoneName, tr("Дороги по умолчанию"), (z, v) => {
    const roads: Draft<Zone>['roads'] = []
    const exits = v.connections.filter(c => (c.from === zoneName || c.to === zoneName) && c.connectionType !== 'Proximity' && c.road !== false && c.name)
    const hub = z.mainObjects.length ? { type: 'MainObject', args: ['0'] } : null
    for (let i = 1; i < z.mainObjects.length; i++) roads.push({ type: 'Stone', from: { type: 'MainObject', args: ['0'] }, to: { type: 'MainObject', args: [String(i)] } })
    if (hub) for (const c of exits) roads.push({ type: 'Stone', from: { ...hub, args: [...hub.args] }, to: { type: 'Connection', args: [c.name] } })
    else if (exits.length > 1) {
      for (const c of exits) roads.push({ type: 'Stone', from: { type: 'Crossroads' } as Draft<Selector>, to: { type: 'Connection', args: [c.name] } })
    }
    z.roads = roads
  })
}

/** Copies a zone (with its connections to zones that exist there too) into another variant. */
export function copyZoneToVariant(name: string, target: number): string {
  const { doc, variant, positions } = st()
  if (!doc || target === variant || !doc.variants[target]) return ''
  const src = doc.variants[variant]
  const z = src.zones.find(z => z.name === name)
  if (!z) return ''
  const dst = doc.variants[target]
  const neu = uniqueName(name, dst.zones.map(x => x.name))
  const targetNames = new Set(dst.zones.map(x => x.name))
  const conns = src.connections.filter(c => (c.from === name && targetNames.has(c.to)) || (c.to === name && targetNames.has(c.from)))
  st().edit(tr("Копия зоны {0} в вариант {1}", [name, target + 1]), d => {
    const copy = structuredClone(z) as Draft<Zone>
    copy.name = neu
    d.variants[target].zones.push(copy)
    const taken = d.variants[target].connections.map(c => c.name)
    for (const c of conns) {
      const cc = structuredClone(c) as Draft<Connection>
      if (cc.from === name) cc.from = neu
      if (cc.to === name) cc.to = neu
      if (cc.name) { cc.name = uniqueName(cc.name.replace(name, neu), taken); taken.push(cc.name) }
      d.variants[target].connections.push(cc)
    }
  })
  const p = positions[variant]?.[name]
  if (p) st().setPositions(target, { ...(st().positions[target] ?? {}), [neu]: { x: p.x, y: p.y } })
  return tr("Зона скопирована в вариант {0} как «{1}»{2}", [target + 1, neu, conns.length ? tr(", связей: {0}", [conns.length]) : ''])
}

/** Renames a mandatory-content item label and the roads / rules that point at it. */
export function renameContentLabel(setName: string, itemIndex: number, neu: string) {
  const { doc } = st()
  const set = doc?.mandatoryContent.find(m => m.name === setName)
  const old = set?.content[itemIndex]?.name
  neu = neu.trim()
  st().edit(neu ? tr("Метка {0} → {1}", [old ?? '', neu]) : tr("Убрать метку"), d => {
    const ds = d.mandatoryContent.find(m => m.name === setName)
    const it = ds?.content[itemIndex]
    if (!ds || !it) return
    if (neu) it.name = neu; else delete it.name
    if (!old || !neu) return
    const stillUsed = ds.content.some((c, i) => i !== itemIndex && c.name === old)
    if (stillUsed) return
    for (const c of ds.content) for (const r of (Array.isArray(c.rules) ? c.rules : c.rules ? [c.rules] : [])) {
      if ((r.type === 'MandatoryContent' || r.type === 'Sid') && r.args?.[0] === old) r.args[0] = neu
    }
    for (const v of d.variants) for (const z of v.zones) {
      const sets = Array.isArray(z.mandatoryContent) ? z.mandatoryContent : z.mandatoryContent ? [z.mandatoryContent] : []
      if (!sets.includes(setName)) continue
      for (const r of z.roads ?? []) for (const e of [r.from, r.to]) if (e?.type === 'MandatoryContent' && e.args?.[0] === old) e.args[0] = neu
    }
  })
}
