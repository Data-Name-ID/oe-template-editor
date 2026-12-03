// Referential-integrity and sanity checks. Errors are things the game is likely to reject or
// mis-generate; warnings are unusual but legal (several appear in built-in templates).
import type { Template } from './types'
import { asList, asRuleList } from './types'

export interface Issue {
  level: 'error' | 'warning'
  text: string
  variant?: number
  zone?: string
  connection?: string
  /** section to jump to when the issue is not on the map */
  section?: 'rules' | 'content' | 'layouts' | 'overrides' | 'description' | 'bans'
}

let lastDoc: Template | null = null
let lastIssues: Issue[] = []

/** Memoised on document identity (immer gives a new object per edit). */
export function issuesFor(doc: Template): Issue[] {
  if (doc !== lastDoc) { lastDoc = doc; lastIssues = validate(doc) }
  return lastIssues
}

export function validate(t: Template): Issue[] {
  const out: Issue[] = []
  const err = (text: string, extra: Partial<Issue> = {}) => out.push({ level: 'error', text, ...extra })
  const warn = (text: string, extra: Partial<Issue> = {}) => out.push({ level: 'warning', text, ...extra })

  if (!t.name?.trim()) err('У шаблона нет имени', { section: 'description' })
  if (!(t.sizeX > 0) || !(t.sizeZ > 0)) err('Размер карты должен быть больше нуля', { section: 'rules' })

  const layouts = new Set(t.zoneLayouts.map(l => l.name))
  const mandatory = new Set(t.mandatoryContent.map(m => m.name))
  const limits = new Set(t.contentCountLimits.map(m => m.name))
  const players = t.spawnInfos.map(s => s.spawn)
  const playerSet = new Set(players)

  dupes(t.zoneLayouts.map(l => l.name)).forEach(n => err(`Ландшафт зоны «${n}» объявлен дважды`, { section: 'layouts' }))
  dupes(t.mandatoryContent.map(l => l.name)).forEach(n => err(`Набор обязательного наполнения «${n}» объявлен дважды`, { section: 'content' }))
  dupes(t.contentCountLimits.map(l => l.name)).forEach(n => err(`Набор лимитов «${n}» объявлен дважды`, { section: 'content' }))
  dupes(players).forEach(n => err(`Игрок ${n} указан в spawnInfos дважды`, { section: 'rules' }))

  if (!t.variants.length) err('В шаблоне нет ни одного варианта карты')

  const usedLayouts = new Set<string>(), usedMandatory = new Set<string>(), usedLimits = new Set<string>()

  t.variants.forEach((v, vi) => {
    const names = v.zones.map(z => z.name)
    const zset = new Set(names)
    const cnames = new Set(v.connections.map(c => c.name))
    dupes(names).forEach(n => err(`Две зоны с именем «${n}»`, { variant: vi, zone: n }))
    dupes(v.connections.map(c => c.name)).forEach(n => warn(`Две связи с именем «${n}»`, { variant: vi, connection: n }))

    const spawnOwners = new Map<string, string>()
    for (const z of v.zones) {
      const at = { variant: vi, zone: z.name }
      if (!z.name?.trim()) err('Зона без имени', at)
      if (!layouts.has(z.layout)) err(`Зона «${z.name}»: ландшафт «${z.layout}» не объявлен в zoneLayouts`, at)
      usedLayouts.add(z.layout)
      for (const m of asList(z.mandatoryContent)) { usedMandatory.add(m); if (!mandatory.has(m)) warn(`Зона «${z.name}»: нет набора наполнения «${m}»`, at) }
      for (const m of asList(z.contentCountLimits)) { usedLimits.add(m); if (!limits.has(m)) warn(`Зона «${z.name}»: нет набора лимитов «${m}»`, at) }
      if (!(z.size > 0)) err(`Зона «${z.name}»: размер должен быть больше нуля`, at)

      for (const [key, sel] of [['zoneBiome', z.zoneBiome], ['contentBiome', z.contentBiome], ['metaObjectsBiome', z.metaObjectsBiome]] as const) {
        if (!sel) continue
        if (sel.type === 'MatchMainObject') {
          const idx = Number(sel.args[0] ?? 0)
          if (!z.mainObjects[idx]) warn(`Зона «${z.name}»: ${biomeLabel(key)} берётся от главного объекта №${idx + 1}, которого нет`, at)
        }
        if (sel.type === 'MatchZone' && sel.args[0] && !zset.has(sel.args[0])) warn(`Зона «${z.name}»: ${biomeLabel(key)} копируется с несуществующей зоны «${sel.args[0]}»`, at)
        for (const a of sel.args) {
          const m = /^differentFrom:\s*(.+)$/.exec(a)
          if (m) for (const tok of m[1].split(/[\s,]+/).filter(Boolean)) if (!/^\d+$/.test(tok) && !zset.has(tok)) warn(`Зона «${z.name}»: ${biomeLabel(key)} ссылается на несуществующую зону «${tok}»`, at)
        }
      }

      z.mainObjects.forEach((o, oi) => {
        const what = `объект №${oi + 1} (${o.type})`
        if (o.type === 'Spawn') {
          if (!o.spawn) err(`Зона «${z.name}»: стартовый ${what} без игрока`, at)
          else {
            if (!playerSet.has(o.spawn)) err(`Зона «${z.name}»: игрок ${o.spawn} не объявлен в списке игроков`, at)
            if (spawnOwners.has(o.spawn)) warn(`Игрок ${o.spawn} стартует в двух местах: «${spawnOwners.get(o.spawn)}» и «${z.name}»`, at)
            spawnOwners.set(o.spawn, z.name)
          }
        }
        if (o.owner && !playerSet.has(o.owner)) err(`Зона «${z.name}»: ${what} принадлежит необъявленному игроку ${o.owner}`, at)
        for (const a of o.uniformPlacementAnchors ?? []) if (a.zoneName && !zset.has(a.zoneName)) err(`Зона «${z.name}»: ${what} привязан к несуществующей зоне «${a.zoneName}»`, at)
        if (o.faction) {
          for (const a of o.faction.args) {
            for (const tok of a.replace(/^differentFrom:\s*/, '').split(/[\s,]+/)) {
              if (/^[A-Z][\w]*-[\w-]+$/.test(tok) && !zset.has(tok) && /^(Spawn|Side|Center|Treasure|Zone)/.test(tok)) warn(`Зона «${z.name}»: фракция ${what} ссылается на зону «${tok}», которой нет`, at)
            }
          }
        }
        if (o.placement === 'Connection' && o.placementArgs?.[0] && !cnames.has(o.placementArgs[0]) && !/^[-\d.]+$|^(true|false)$/.test(o.placementArgs[0])) {
          warn(`Зона «${z.name}»: ${what} ставится у связи «${o.placementArgs[0]}», которой нет`, at)
        }
      })

      ;(z.roads ?? []).forEach((r, ri) => {
        for (const [end, s] of [['начало', r.from], ['конец', r.to]] as const) {
          if (!s) { err(`Зона «${z.name}»: у дороги №${ri + 1} не задан ${end}`, at); continue }
          if (s.type === 'Connection') {
            const c = v.connections.find(c => c.name === s.args[0])
            if (!c) warn(`Зона «${z.name}»: дорога №${ri + 1} ведёт к несуществующей связи «${s.args[0]}»`, at)
            else if (c.from !== z.name && c.to !== z.name) warn(`Зона «${z.name}»: дорога №${ri + 1} ведёт к связи «${c.name}», которая не касается этой зоны`, at)
          }
          if (s.type === 'MainObject' && !z.mainObjects[Number(s.args[0])]) warn(`Зона «${z.name}»: дорога №${ri + 1} ведёт к главному объекту №${Number(s.args[0]) + 1}, которого нет`, at)
        }
      })
    }

    for (const c of v.connections) {
      const at = { variant: vi, connection: c.name }
      if (!zset.has(c.from)) err(`Связь «${c.name}»: нет зоны «${c.from}»`, at)
      if (!zset.has(c.to)) err(`Связь «${c.name}»: нет зоны «${c.to}»`, at)
      if (c.from === c.to) err(`Связь «${c.name}» соединяет зону саму с собой`, at)
    }

    if (v.orientation?.zeroAngleZone && !zset.has(v.orientation.zeroAngleZone)) warn(`Ориентация: опорная зона «${v.orientation.zeroAngleZone}» не найдена`, { variant: vi })

    for (const p of players) if (!spawnOwners.has(p)) err(`Вариант ${vi + 1}: у игрока ${p} нет стартовой зоны`, { variant: vi, section: 'rules' })

    // Reachability: every zone should be reachable from player 1 through passable links.
    const adj = new Map<string, string[]>()
    for (const c of v.connections) {
      if (c.connectionType === 'Proximity') continue
      adj.set(c.from, [...(adj.get(c.from) ?? []), c.to])
      adj.set(c.to, [...(adj.get(c.to) ?? []), c.from])
    }
    const start = names[0]
    if (start) {
      const seen = new Set([start]), q = [start]
      while (q.length) for (const n of adj.get(q.shift()!) ?? []) if (!seen.has(n)) { seen.add(n); q.push(n) }
      for (const n of names) if (!seen.has(n)) warn(`Зона «${n}» недостижима: нет пути через проходы и порталы`, { variant: vi, zone: n })
    }
  })

  for (const set of t.mandatoryContent) {
    set.content.forEach((item, i) => {
      for (const r of asRuleList(item.rules)) {
        if (r.type === 'MandatoryContent' && r.args?.[0] && !set.content.some(c => c.name === r.args![0])) {
          warn(`Наполнение «${set.name}», элемент №${i + 1}: правило ссылается на «${r.args[0]}», которого нет в наборе`, { section: 'content' })
        }
      }
    })
  }

  for (const l of t.zoneLayouts) if (!usedLayouts.has(l.name)) warn(`Ландшафт «${l.name}» нигде не используется`, { section: 'layouts' })
  for (const l of t.mandatoryContent) if (!usedMandatory.has(l.name)) warn(`Набор наполнения «${l.name}» нигде не используется`, { section: 'content' })
  for (const l of t.contentCountLimits) if (!usedLimits.has(l.name)) warn(`Набор лимитов «${l.name}» нигде не используется`, { section: 'content' })

  const hmin = Number(t.gameRules.heroCountMin ?? 0), hmax = Number(t.gameRules.heroCountMax ?? 0)
  if (hmin > hmax) err('Минимум героев больше максимума', { section: 'rules' })

  return out
}

function biomeLabel(k: string) {
  return k === 'zoneBiome' ? 'биом зоны' : k === 'contentBiome' ? 'биом наполнения' : 'биом декораций'
}

function dupes(xs: string[]): string[] {
  const seen = new Set<string>(), d = new Set<string>()
  for (const x of xs) (seen.has(x) ? d : seen).add(x)
  return [...d]
}
