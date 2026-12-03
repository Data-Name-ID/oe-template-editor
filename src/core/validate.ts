// Referential-integrity and sanity checks. Errors are things the game is likely to reject or
// mis-generate; warnings are unusual but legal (several appear in built-in templates).
import type { Template } from './types'
import { asList, asRuleList } from './types'
import { descDrift, suggestWinCondition } from './rules'
import { knownIds } from './vocab'

export interface Issue {
  level: 'error' | 'warning' | 'info'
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
  const info = (text: string, extra: Partial<Issue> = {}) => out.push({ level: 'info', text, ...extra })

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
    dupes(v.connections.map(c => c.name).filter(Boolean)).forEach(n => warn(`Две связи с именем «${n}»`, { variant: vi, connection: n }))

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
          if (!a.trim().startsWith('differentFrom:')) continue
          // Some built-ins pack several clauses into one string: "differentFrom: A, differentFrom: B ".
          for (const part of a.split(',').map(x => x.trim().replace(/^differentFrom:\s*/, '')).filter(Boolean)) {
            const tok = part.replace(/^\d+\s*/, '').trim()
            if (tok && !zset.has(tok)) warn(`Зона «${z.name}»: ${biomeLabel(key)} ссылается на несуществующую зону «${tok}»`, at)
          }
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

    // Connectivity over all links (V8) and between players over passable links (V15).
    const comp = (passable: boolean) => {
      const adj = new Map<string, string[]>()
      for (const c of v.connections) {
        if (passable && c.connectionType === 'Proximity') continue
        adj.set(c.from, [...(adj.get(c.from) ?? []), c.to])
        adj.set(c.to, [...(adj.get(c.to) ?? []), c.from])
      }
      return (start: string) => {
        const seen = new Set([start]), q = [start]
        while (q.length) for (const nn of adj.get(q.shift()!) ?? []) if (!seen.has(nn)) { seen.add(nn); q.push(nn) }
        return seen
      }
    }
    if (names.length) {
      const all = comp(false)(names[0])
      for (const nm of names) if (!all.has(nm)) err(`Зона «${nm}» не связана с остальной картой`, { variant: vi, zone: nm })
      const spawnZones = [...spawnOwners.values()]
      if (spawnZones.length > 1) {
        const reach = comp(true)(spawnZones[0])
        const separated = spawnZones.some(z => !reach.has(z))
        const w = (t.gameRules.winConditions ?? {}) as Record<string, unknown>
        const arena = v.connections.some(c => c.connectionType === 'GladiatorArena')
        if (separated && !w.tournament && !arena) warn('Игроки не могут дойти друг до друга: между их стартами нет проходов (так делают только для турнира)', { variant: vi })
        if (!separated && w.tournament) info('Включён турнир, но игроки могут встретиться на карте — во встроенных турнирах половины карты разделены', { variant: vi })
      }
    }
    for (const c of v.connections) {
      if ((c.portalPlacementRulesFrom || c.portalPlacementRulesTo) && c.connectionType !== 'Portal') warn(`Связь «${c.name ?? c.from + '—' + c.to}»: правила порталов есть, но тип не «Портал»`, { variant: vi, connection: c.name })
    }
    for (const z of v.zones) {
      const at = { variant: vi, zone: z.name }
      const fixed: [string, unknown, number][] = [['randomHireEnableWeeklyUnitIncrement', z.randomHireEnableWeeklyUnitIncrement, 7], ['randomHireEnableModificatorWeeklyUnitIncrement', z.randomHireEnableModificatorWeeklyUnitIncrement, 7], ['randomHireInitialUnitIncrement', z.randomHireInitialUnitIncrement, 7], ['guardReactionDistribution', z.guardReactionDistribution, 6]]
      for (const [k, arr, len] of fixed) if (Array.isArray(arr) && arr.length !== len) err(`Зона «${z.name}»: в ${k} должно быть ${len} значений, а не ${arr.length}`, at)
      if (Array.isArray(z.guardReactionDistribution) && z.guardReactionDistribution.length && z.guardReactionDistribution.every(n => !n)) warn(`Зона «${z.name}»: все веса нрава охраны нулевые`, at)
      z.mainObjects.forEach((o, oi) => {
        if (o.type !== 'Spawn' && o.spawn) warn(`Зона «${z.name}»: у объекта №${oi + 1} (${o.type}) указан игрок старта — возможно, имелся в виду владелец`, at)
        if (o.placement === 'Connection' && o.placementArgs?.[0]) {
          const c = v.connections.find(c => c.name === o.placementArgs![0])
          if (c && c.from !== z.name && c.to !== z.name) warn(`Зона «${z.name}»: объект №${oi + 1} стоит у связи «${c.name}», которая не касается зоны`, at)
        }
        if (o.placement === 'NearZone' && o.placementArgs?.[0] && !zset.has(o.placementArgs[0])) err(`Зона «${z.name}»: объект №${oi + 1} стоит у несуществующей зоны «${o.placementArgs[0]}»`, at)
      })
      const groups = asList(z.mandatoryContent).map(n => t.mandatoryContent.find(m => m.name === n)).filter(Boolean)
      const labels = new Set(groups.flatMap(g => g!.content.map(c => c.name).filter(Boolean)))
      ;(z.roads ?? []).forEach((r, ri) => {
        for (const s of [r.from, r.to]) if (s?.type === 'MandatoryContent' && s.args?.[0] && !labels.has(s.args[0])) warn(`Зона «${z.name}»: дорога №${ri + 1} ведёт к объекту «${s.args[0]}», которого нет в наборах наполнения зоны`, at)
      })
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

  for (const l of t.zoneLayouts) if (!usedLayouts.has(l.name)) info(`Ландшафт «${l.name}» нигде не используется`, { section: 'layouts' })
  for (const l of t.mandatoryContent) if (!usedMandatory.has(l.name)) info(`Набор наполнения «${l.name}» нигде не используется`, { section: 'content' })
  for (const l of t.contentCountLimits) if (!usedLimits.has(l.name)) info(`Набор лимитов «${l.name}» нигде не используется`, { section: 'content' })

  for (const set of t.mandatoryContent) {
    set.content.forEach((item, i) => {
      const at = { section: 'content' as const }
      if (item.name && set.content.findIndex(c => c.name === item.name) !== i) warn(`Наполнение «${set.name}»: метка «${item.name}» повторяется — дороги и правила не различат эти объекты`, at)
      if (!item.sid && !item.includeLists?.length) err(`Наполнение «${set.name}», элемент №${i + 1}: не задан ни объект, ни список`, at)
      for (const r of asRuleList(item.rules)) {
        if (r.targetMin !== undefined && r.targetMax !== undefined && r.targetMin > r.targetMax) err(`Наполнение «${set.name}», элемент №${i + 1}: в правиле «${r.type}» минимум больше максимума`, at)
      }
    })
  }
  for (const l of t.zoneLayouts) {
    const at = { section: 'layouts' as const }
    const m = l.elevationModes ?? []
    if (!m.length || m.reduce((a, b) => a + (b.weight ?? 0), 0) <= 0) err(`Ландшафт «${l.name}»: нужен хотя бы один режим возвышенностей с весом больше 0`, at)
    m.forEach((x, k) => { if (x.minElevatedFraction > x.maxElevatedFraction) err(`Ландшафт «${l.name}», режим ${k + 1}: минимум больше максимума`, at) })
    for (const k of ['obstaclesFill', 'obstaclesFillVoid', 'lakesFill'] as const) if (typeof l[k] === 'number' && (l[k] < 0 || l[k] > 1)) err(`Ландшафт «${l.name}»: ${k} должно быть от 0 до 1`, at)
    const g = l.ambientPickupDistribution?.groupSizeWeights
    if (Array.isArray(g) && g.length !== 3) warn(`Ландшафт «${l.name}»: в groupSizeWeights ожидается 3 значения`, at)
    const f = l.guardedEncounterResourceFractions
    if (f && f.fractions?.length !== (f.countBounds?.length ?? 0) + 1) warn(`Ландшафт «${l.name}»: число fractions должно быть на 1 больше числа countBounds`, at)
  }
  const ov = new Set<string>()
  for (const o of t.valueOverrides) {
    const k = `${o.sid}|${o.variant ?? -1}`
    if (ov.has(k)) err(`Охрана объектов: «${o.sid}» (вариант ${o.variant ?? 'все'}) задан дважды`, { section: 'overrides' })
    ov.add(k)
  }
  const teams = t.spawnInfos.map(s => s.allianceIndex)
  if (teams.some(a => a >= 1) && teams.some(a => a < 1)) err('Команды: у части игроков команда задана, у части нет', { section: 'rules' })
  const w = (t.gameRules.winConditions ?? {}) as Record<string, unknown>
  const td = (w.tournamentDays as number[] | undefined) ?? [], ta = (w.tournamentAnnounceDays as number[] | undefined) ?? []
  if (td.length !== ta.length) err('Турнир: число дней объявления и дней ожидания не совпадает', { section: 'rules' })
  if (ta.some((d, i) => i > 0 && d <= ta[i - 1])) err('Турнир: дни объявления раундов должны возрастать', { section: 'rules' })
  if (w.tournament && ta.some((d, i) => d + (td[i] ?? 0) <= 1)) err('Турнир: битва не может быть в первый день', { section: 'rules' })
  if ((w.tournament || w.gladiatorArena) && t.spawnInfos.length !== 2) warn('Турнир и финальная битва работают только для двух игроков', { section: 'rules' })
  const arenaAny = t.variants.some(v => v.zones.some(z => z.mainObjects.some(o => o.type === 'GladiatorArena')) || v.connections.some(c => c.connectionType === 'GladiatorArena'))
  if (w.gladiatorArena && !arenaAny) err('Финальная битва включена, но на карте нет арены гладиаторов', { section: 'rules' })
  if (!w.gladiatorArena && arenaAny) warn('На карте есть арена гладиаторов, но финальная битва выключена', { section: 'rules' })
  if (w.cityHold && !t.variants.some(v => v.zones.some(z => z.mainObjects.some(o => o.holdCityWinCon)))) warn('Удержание города включено, но ни один город не отмечен целью', { section: 'rules' })

  // Community-tested limits and consistency hints.
  t.variants.forEach((v, vi) => {
    const totalSize = v.zones.reduce((a, z) => a + (z.size ?? 1), 0) || 1
    for (const z of v.zones) {
      const at = { variant: vi, zone: z.name }
      if ((z.guardRandomization ?? 0) > 0.25) warn(`Зона «${z.name}»: разброс охраны больше 25% — по тестам сообщества это ломает расстановку`, at)
      if (!z.guardedContentValue && !z.unguardedContentValue && !asList(z.mandatoryContent).length) info(`Зона «${z.name}»: нет ни бюджетов наполнения, ни обязательных объектов — зона будет пустой`, at)
      const degree = v.connections.filter(c => (c.from === z.name || c.to === z.name) && (c.connectionType === 'Direct' || c.connectionType === 'Default')).map(c => (c.from === z.name ? c.to : c.from))
      const neighbours = new Set(degree).size
      if (neighbours > 6) info(`Зона «${z.name}»: прямых соседей ${neighbours} — часть проходов игра может заменить порталами`, at)
      const cells = (t.sizeX * t.sizeZ * (z.size ?? 1)) / totalSize
      if (cells < 500) info(`Зона «${z.name}»: около ${Math.round(cells)} клеток — очень маленькая зона для такого размера карты`, at)
    }
    for (const c of v.connections) if ((c.guardRandomization ?? 0) > 0.25) warn(`Связь «${c.name ?? c.from + '—' + c.to}»: разброс охраны больше 25%`, { variant: vi, connection: c.name })
  })
  if (t.displayWinCondition && t.displayWinCondition !== suggestWinCondition(t)) info('Подпись условия победы в списке шаблонов не совпадает с включёнными правилами', { section: 'rules' })
  if (w.tournament && Number(w.tournamentPointsToWin) !== Math.ceil(td.length / 2)) info(`Турнир: обычно для победы нужно ${Math.ceil(td.length / 2)} из ${td.length} побед`, { section: 'rules' })
  if (w.championSelectRule === 'Selected' && !t.mandatoryContent.some(m => m.content.some(c => c.sid === 'gladiator_spire'))) info('Чемпион выбирается игроком, но на карте нет Шпиля Адского света (gladiator_spire)', { section: 'content' })
  for (const d of descDrift(t, t.descBlocks?.blocks ?? [])) info('Карточка: ' + d, { section: 'description' })
  for (const o of t.valueOverrides) if ((o.variant ?? -1) === -1) { info('Охрана объектов: по тестам сообщества вариант −1 («все») может не действовать — надёжнее указать конкретный вариант', { section: 'overrides' }); break }
  if (Number(t.gameRules.heroCountIncrement ?? 0) < 0) err('Прибавка героев не может быть отрицательной', { section: 'rules' })

  // Unknown identifiers: usually a typo, sometimes an object added to the game after our dictionaries.
  const K = knownIds()
  const unknown = new Map<string, { kind: string; section?: Issue['section']; zone?: string; variant?: number }>()
  for (const m of t.mandatoryContent) for (const c of m.content) {
    if (c.sid && !K.sid.has(c.sid)) unknown.set(c.sid, { kind: 'объект', section: 'content' })
    for (const l of c.includeLists ?? []) if (!K.list.has(l)) unknown.set(l, { kind: 'список', section: 'content' })
    for (const n of c.content ?? []) if (n.sid && !K.sid.has(n.sid)) unknown.set(n.sid, { kind: 'объект', section: 'content' })
  }
  for (const m of t.contentCountLimits) for (const l of m.limits) {
    if (l.sid && !K.sid.has(l.sid)) unknown.set(l.sid, { kind: 'объект', section: 'content' })
    for (const x of l.includeLists ?? []) if (!K.list.has(x)) unknown.set(x, { kind: 'список', section: 'content' })
  }
  for (const o of t.valueOverrides) if (o.sid && !K.sid.has(o.sid)) unknown.set(o.sid, { kind: 'объект', section: 'overrides' })
  t.variants.forEach((v, vi) => v.zones.forEach(z => {
    for (const p of [...(z.guardedContentPool ?? []), ...(z.unguardedContentPool ?? []), ...(z.resourcesContentPool ?? [])]) if (!K.pool.has(p)) unknown.set(p, { kind: 'пул', zone: z.name, variant: vi })
  }))
  for (const [id, u] of unknown) info(`Неизвестный ${u.kind} «${id}» — проверьте написание (если это новый объект игры, всё в порядке)`, { section: u.section, zone: u.zone, variant: u.variant })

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
