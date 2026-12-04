// Referential-integrity and sanity checks. Errors are things the game is likely to reject or
// mis-generate; warnings are unusual but legal (several appear in built-in templates).
import type { Template } from './types'
import { asList, asRuleList } from './types'
import { descDrift, suggestWinCondition } from './rules'
import { knownIds } from './vocab'
import { tr } from '../i18n'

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

  if (!t.name?.trim()) err(tr("У шаблона нет имени"), { section: 'description' })
  if (!(t.sizeX > 0) || !(t.sizeZ > 0)) err(tr("Размер карты должен быть больше нуля"), { section: 'rules' })

  const layouts = new Set(t.zoneLayouts.map(l => l.name))
  const mandatory = new Set(t.mandatoryContent.map(m => m.name))
  const limits = new Set(t.contentCountLimits.map(m => m.name))
  const players = t.spawnInfos.map(s => s.spawn)
  const playerSet = new Set(players)

  dupes(t.zoneLayouts.map(l => l.name)).forEach(n => err(tr("Ландшафт зоны «{0}» объявлен дважды", [n]), { section: 'layouts' }))
  dupes(t.mandatoryContent.map(l => l.name)).forEach(n => err(tr("Набор обязательного наполнения «{0}» объявлен дважды", [n]), { section: 'content' }))
  dupes(t.contentCountLimits.map(l => l.name)).forEach(n => err(tr("Набор лимитов «{0}» объявлен дважды", [n]), { section: 'content' }))
  dupes(players).forEach(n => err(tr("Игрок {0} указан в spawnInfos дважды", [n]), { section: 'rules' }))

  if (!t.variants.length) err(tr("В шаблоне нет ни одного варианта карты"))

  const usedLayouts = new Set<string>(), usedMandatory = new Set<string>(), usedLimits = new Set<string>()

  t.variants.forEach((v, vi) => {
    const names = v.zones.map(z => z.name)
    const zset = new Set(names)
    const cnames = new Set(v.connections.map(c => c.name))
    dupes(names).forEach(n => err(tr("Две зоны с именем «{0}»", [n]), { variant: vi, zone: n }))
    dupes(v.connections.map(c => c.name).filter(Boolean)).forEach(n => warn(tr("Две связи с именем «{0}»", [n]), { variant: vi, connection: n }))

    const spawnOwners = new Map<string, string>()
    for (const z of v.zones) {
      const at = { variant: vi, zone: z.name }
      if (!z.name?.trim()) err(tr("Зона без имени"), at)
      if (!layouts.has(z.layout)) err(tr("Зона «{0}»: ландшафт «{1}» не объявлен в zoneLayouts", [z.name, z.layout]), at)
      usedLayouts.add(z.layout)
      for (const m of asList(z.mandatoryContent)) { usedMandatory.add(m); if (!mandatory.has(m)) warn(tr("Зона «{0}»: нет набора наполнения «{1}»", [z.name, m]), at) }
      for (const m of asList(z.contentCountLimits)) { usedLimits.add(m); if (!limits.has(m)) warn(tr("Зона «{0}»: нет набора лимитов «{1}»", [z.name, m]), at) }
      if (!(z.size > 0)) err(tr("Зона «{0}»: размер должен быть больше нуля", [z.name]), at)

      for (const [key, sel] of [['zoneBiome', z.zoneBiome], ['contentBiome', z.contentBiome], ['metaObjectsBiome', z.metaObjectsBiome]] as const) {
        if (!sel) continue
        if (sel.type === 'MatchMainObject') {
          const idx = Number(sel.args[0] ?? 0)
          if (!z.mainObjects[idx]) warn(tr("Зона «{0}»: {1} берётся от главного объекта №{2}, которого нет", [z.name, biomeLabel(key), idx + 1]), at)
        }
        if (sel.type === 'MatchZone' && sel.args[0] && !zset.has(sel.args[0])) warn(tr("Зона «{0}»: {1} копируется с несуществующей зоны «{2}»", [z.name, biomeLabel(key), sel.args[0]]), at)
        for (const a of sel.args) {
          if (!a.trim().startsWith('differentFrom:')) continue
          // Some built-ins pack several clauses into one string: "differentFrom: A, differentFrom: B ".
          for (const part of a.split(',').map(x => x.trim().replace(/^differentFrom:\s*/, '')).filter(Boolean)) {
            const tok = part.replace(/^\d+\s*/, '').trim()
            if (tok && !zset.has(tok)) warn(tr("Зона «{0}»: {1} ссылается на несуществующую зону «{2}»", [z.name, biomeLabel(key), tok]), at)
          }
        }
      }

      z.mainObjects.forEach((o, oi) => {
        const what = tr("объект №{0} ({1})", [oi + 1, o.type])
        if (o.type === 'Spawn') {
          if (!o.spawn) err(tr("Зона «{0}»: стартовый {1} без игрока", [z.name, what]), at)
          else {
            if (!playerSet.has(o.spawn)) err(tr("Зона «{0}»: игрок {1} не объявлен в списке игроков", [z.name, o.spawn]), at)
            if (spawnOwners.has(o.spawn)) warn(tr("Игрок {0} стартует в двух местах: «{1}» и «{2}»", [o.spawn, spawnOwners.get(o.spawn), z.name]), at)
            spawnOwners.set(o.spawn, z.name)
          }
        }
        if (o.owner && !playerSet.has(o.owner)) err(tr("Зона «{0}»: {1} принадлежит необъявленному игроку {2}", [z.name, what, o.owner]), at)
        for (const a of o.uniformPlacementAnchors ?? []) if (a.zoneName && !zset.has(a.zoneName)) err(tr("Зона «{0}»: {1} привязан к несуществующей зоне «{2}»", [z.name, what, a.zoneName]), at)
        if (o.faction) {
          for (const a of o.faction.args) {
            for (const tok of a.replace(/^differentFrom:\s*/, '').split(/[\s,]+/)) {
              if (/^[A-Z][\w]*-[\w-]+$/.test(tok) && !zset.has(tok) && /^(Spawn|Side|Center|Treasure|Zone)/.test(tok)) warn(tr("Зона «{0}»: фракция {1} ссылается на зону «{2}», которой нет", [z.name, what, tok]), at)
            }
          }
        }
        if (o.placement === 'Connection' && o.placementArgs?.[0] && !cnames.has(o.placementArgs[0]) && !/^[-\d.]+$|^(true|false)$/.test(o.placementArgs[0])) {
          warn(tr("Зона «{0}»: {1} ставится у связи «{2}», которой нет", [z.name, what, o.placementArgs[0]]), at)
        }
      })

      ;(z.roads ?? []).forEach((r, ri) => {
        for (const [end, s] of [[tr("начало"), r.from], [tr("конец"), r.to]] as const) {
          if (!s) { err(tr("Зона «{0}»: у дороги №{1} не задан {2}", [z.name, ri + 1, end]), at); continue }
          if (s.type === 'Connection') {
            const c = v.connections.find(c => c.name === s.args[0])
            if (!c) warn(tr("Зона «{0}»: дорога №{1} ведёт к несуществующей связи «{2}»", [z.name, ri + 1, s.args[0]]), at)
            else if (c.from !== z.name && c.to !== z.name) warn(tr("Зона «{0}»: дорога №{1} ведёт к связи «{2}», которая не касается этой зоны", [z.name, ri + 1, c.name]), at)
          }
          if (s.type === 'MainObject' && !z.mainObjects[Number(s.args[0])]) warn(tr("Зона «{0}»: дорога №{1} ведёт к главному объекту №{2}, которого нет", [z.name, ri + 1, Number(s.args[0]) + 1]), at)
        }
      })
    }

    for (const c of v.connections) {
      const at = { variant: vi, connection: c.name }
      if (!zset.has(c.from)) err(tr("Связь «{0}»: нет зоны «{1}»", [c.name, c.from]), at)
      if (!zset.has(c.to)) err(tr("Связь «{0}»: нет зоны «{1}»", [c.name, c.to]), at)
      if (c.from === c.to) err(tr("Связь «{0}» соединяет зону саму с собой", [c.name]), at)
    }

    if (v.orientation?.zeroAngleZone && !zset.has(v.orientation.zeroAngleZone)) warn(tr("Ориентация: опорная зона «{0}» не найдена", [v.orientation.zeroAngleZone]), { variant: vi })

    for (const p of players) if (!spawnOwners.has(p)) err(tr("Вариант {0}: у игрока {1} нет стартовой зоны", [vi + 1, p]), { variant: vi, section: 'rules' })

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
      for (const nm of names) if (!all.has(nm)) err(tr("Зона «{0}» не связана с остальной картой", [nm]), { variant: vi, zone: nm })
      const spawnZones = [...spawnOwners.values()]
      if (spawnZones.length > 1) {
        const reach = comp(true)(spawnZones[0])
        const separated = spawnZones.some(z => !reach.has(z))
        const w = (t.gameRules.winConditions ?? {}) as Record<string, unknown>
        const arena = v.connections.some(c => c.connectionType === 'GladiatorArena')
        if (separated && !w.tournament && !arena) warn(tr("Игроки не могут дойти друг до друга: между их стартами нет проходов (так делают только для турнира)"), { variant: vi })
        if (!separated && w.tournament) info(tr("Включён турнир, но игроки могут встретиться на карте — во встроенных турнирах половины карты разделены"), { variant: vi })
      }
    }
    for (const c of v.connections) {
      if ((c.portalPlacementRulesFrom || c.portalPlacementRulesTo) && c.connectionType !== 'Portal') warn(tr("Связь «{0}»: правила порталов есть, но тип не «Портал»", [c.name ?? c.from + '—' + c.to]), { variant: vi, connection: c.name })
    }
    for (const z of v.zones) {
      const at = { variant: vi, zone: z.name }
      const fixed: [string, unknown, number][] = [['randomHireEnableWeeklyUnitIncrement', z.randomHireEnableWeeklyUnitIncrement, 7], ['randomHireEnableModificatorWeeklyUnitIncrement', z.randomHireEnableModificatorWeeklyUnitIncrement, 7], ['randomHireInitialUnitIncrement', z.randomHireInitialUnitIncrement, 7], ['guardReactionDistribution', z.guardReactionDistribution, 6]]
      for (const [k, arr, len] of fixed) if (Array.isArray(arr) && arr.length !== len) err(tr("Зона «{0}»: в {1} должно быть {2} значений, а не {3}", [z.name, k, len, arr.length]), at)
      if (Array.isArray(z.guardReactionDistribution) && z.guardReactionDistribution.length && z.guardReactionDistribution.every(n => !n)) warn(tr("Зона «{0}»: все веса нрава охраны нулевые", [z.name]), at)
      z.mainObjects.forEach((o, oi) => {
        if (o.type !== 'Spawn' && o.spawn) warn(tr("Зона «{0}»: у объекта №{1} ({2}) указан игрок старта — возможно, имелся в виду владелец", [z.name, oi + 1, o.type]), at)
        if (o.placement === 'Connection' && o.placementArgs?.[0]) {
          const c = v.connections.find(c => c.name === o.placementArgs![0])
          if (c && c.from !== z.name && c.to !== z.name) warn(tr("Зона «{0}»: объект №{1} стоит у связи «{2}», которая не касается зоны", [z.name, oi + 1, c.name]), at)
        }
        if (o.placement === 'NearZone' && o.placementArgs?.[0] && !zset.has(o.placementArgs[0])) err(tr("Зона «{0}»: объект №{1} стоит у несуществующей зоны «{2}»", [z.name, oi + 1, o.placementArgs[0]]), at)
      })
      const groups = asList(z.mandatoryContent).map(n => t.mandatoryContent.find(m => m.name === n)).filter(Boolean)
      const labels = new Set(groups.flatMap(g => g!.content.map(c => c.name).filter(Boolean)))
      ;(z.roads ?? []).forEach((r, ri) => {
        for (const s of [r.from, r.to]) if (s?.type === 'MandatoryContent' && s.args?.[0] && !labels.has(s.args[0])) warn(tr("Зона «{0}»: дорога №{1} ведёт к объекту «{2}», которого нет в наборах наполнения зоны", [z.name, ri + 1, s.args[0]]), at)
      })
    }
  })

  for (const set of t.mandatoryContent) {
    set.content.forEach((item, i) => {
      for (const r of asRuleList(item.rules)) {
        if (r.type === 'MandatoryContent' && r.args?.[0] && !set.content.some(c => c.name === r.args![0])) {
          warn(tr("Наполнение «{0}», элемент №{1}: правило ссылается на «{2}», которого нет в наборе", [set.name, i + 1, r.args[0]]), { section: 'content' })
        }
      }
    })
  }

  for (const l of t.zoneLayouts) if (!usedLayouts.has(l.name)) info(tr("Ландшафт «{0}» нигде не используется", [l.name]), { section: 'layouts' })
  for (const l of t.mandatoryContent) if (!usedMandatory.has(l.name)) info(tr("Набор наполнения «{0}» нигде не используется", [l.name]), { section: 'content' })
  for (const l of t.contentCountLimits) if (!usedLimits.has(l.name)) info(tr("Набор лимитов «{0}» нигде не используется", [l.name]), { section: 'content' })

  for (const set of t.mandatoryContent) {
    set.content.forEach((item, i) => {
      const at = { section: 'content' as const }
      if (item.name && set.content.findIndex(c => c.name === item.name) !== i) warn(tr("Наполнение «{0}»: метка «{1}» повторяется — дороги и правила не различат эти объекты", [set.name, item.name]), at)
      if (!item.sid && !item.includeLists?.length) err(tr("Наполнение «{0}», элемент №{1}: не задан ни объект, ни список", [set.name, i + 1]), at)
      for (const r of asRuleList(item.rules)) {
        if (r.targetMin !== undefined && r.targetMax !== undefined && r.targetMin > r.targetMax) err(tr("Наполнение «{0}», элемент №{1}: в правиле «{2}» минимум больше максимума", [set.name, i + 1, r.type]), at)
      }
    })
  }
  for (const l of t.zoneLayouts) {
    const at = { section: 'layouts' as const }
    const m = l.elevationModes ?? []
    if (!m.length || m.reduce((a, b) => a + (b.weight ?? 0), 0) <= 0) err(tr("Ландшафт «{0}»: нужен хотя бы один режим возвышенностей с весом больше 0", [l.name]), at)
    m.forEach((x, k) => { if (x.minElevatedFraction > x.maxElevatedFraction) err(tr("Ландшафт «{0}», режим {1}: минимум больше максимума", [l.name, k + 1]), at) })
    for (const k of ['obstaclesFill', 'obstaclesFillVoid', 'lakesFill'] as const) if (typeof l[k] === 'number' && (l[k] < 0 || l[k] > 1)) err(tr("Ландшафт «{0}»: {1} должно быть от 0 до 1", [l.name, k]), at)
    const g = l.ambientPickupDistribution?.groupSizeWeights
    if (Array.isArray(g) && g.length !== 3) warn(tr("Ландшафт «{0}»: в groupSizeWeights ожидается 3 значения", [l.name]), at)
    const f = l.guardedEncounterResourceFractions
    if (f && f.fractions?.length !== (f.countBounds?.length ?? 0) + 1) warn(tr("Ландшафт «{0}»: число fractions должно быть на 1 больше числа countBounds", [l.name]), at)
  }
  const ov = new Set<string>()
  for (const o of t.valueOverrides) {
    const k = `${o.sid}|${o.variant ?? -1}`
    if (ov.has(k)) err(tr("Охрана объектов: «{0}» (вариант {1}) задан дважды", [o.sid, o.variant ?? tr("все")]), { section: 'overrides' })
    ov.add(k)
  }
  const teams = t.spawnInfos.map(s => s.allianceIndex)
  if (teams.some(a => a >= 1) && teams.some(a => a < 1)) err(tr("Команды: у части игроков команда задана, у части нет"), { section: 'rules' })
  if (teams.length && teams.every(a => a >= 1)) {
    const sizes = new Map<number, number>()
    for (const a of teams) sizes.set(a, (sizes.get(a) ?? 0) + 1)
    if (t.maxAlliancesCount !== undefined && t.maxAlliancesCount !== sizes.size) warn(tr("Команды: задано команд {0}, а «Макс. команд» = {1}", [sizes.size, t.maxAlliancesCount]), { section: 'rules' })
    if (new Set(sizes.values()).size > 1) info(tr("Команды разного размера: {0}", [[...sizes.values()].join(' × ')]), { section: 'rules' })
  }
  const w = (t.gameRules.winConditions ?? {}) as Record<string, unknown>
  const td = (w.tournamentDays as number[] | undefined) ?? [], ta = (w.tournamentAnnounceDays as number[] | undefined) ?? []
  if (td.length !== ta.length) err(tr("Турнир: число дней объявления и дней ожидания не совпадает"), { section: 'rules' })
  if (ta.some((d, i) => i > 0 && d <= ta[i - 1])) err(tr("Турнир: дни объявления раундов должны возрастать"), { section: 'rules' })
  if (w.tournament && ta.some((d, i) => d + (td[i] ?? 0) <= 1)) err(tr("Турнир: битва не может быть в первый день"), { section: 'rules' })
  if ((w.tournament || w.gladiatorArena) && t.spawnInfos.length !== 2) warn(tr("Турнир и финальная битва работают только для двух игроков"), { section: 'rules' })
  const arenaAny = t.variants.some(v => v.zones.some(z => z.mainObjects.some(o => o.type === 'GladiatorArena')) || v.connections.some(c => c.connectionType === 'GladiatorArena'))
  if (w.gladiatorArena && !arenaAny) err(tr("Финальная битва включена, но на карте нет арены гладиаторов"), { section: 'rules' })
  if (!w.gladiatorArena && arenaAny) warn(tr("На карте есть арена гладиаторов, но финальная битва выключена"), { section: 'rules' })
  const holdTargets = Math.max(0, ...t.variants.map(v => v.zones.reduce((n, z) => n + z.mainObjects.filter(o => o.holdCityWinCon).length, 0)))
  if (w.cityHold && holdTargets > 1) info(tr("Целей удержания города {0}: как игра считает несколько целей, не проверено", [holdTargets]), { section: 'rules' })
  if (w.cityHold && !t.variants.some(v => v.zones.some(z => z.mainObjects.some(o => o.holdCityWinCon)))) warn(tr("Удержание города включено, но ни один город не отмечен целью"), { section: 'rules' })

  // Community-tested limits and consistency hints.
  t.variants.forEach((v, vi) => {
    const totalSize = v.zones.reduce((a, z) => a + (z.size ?? 1), 0) || 1
    for (const z of v.zones) {
      const at = { variant: vi, zone: z.name }
      if ((z.guardRandomization ?? 0) > 0.25) warn(tr("Зона «{0}»: разброс охраны больше 25% — по тестам сообщества это ломает расстановку", [z.name]), at)
      if (!z.guardedContentValue && !z.unguardedContentValue && !asList(z.mandatoryContent).length) info(tr("Зона «{0}»: нет ни бюджетов наполнения, ни обязательных объектов — зона будет пустой", [z.name]), at)
      const degree = v.connections.filter(c => (c.from === z.name || c.to === z.name) && (c.connectionType === 'Direct' || c.connectionType === 'Default')).map(c => (c.from === z.name ? c.to : c.from))
      const neighbours = new Set(degree).size
      if (neighbours > 6) info(tr("Зона «{0}»: прямых соседей {1} — часть проходов игра может заменить порталами", [z.name, neighbours]), at)
      const cells = (t.sizeX * t.sizeZ * (z.size ?? 1)) / totalSize
      if (cells < 500) info(tr("Зона «{0}»: около {1} клеток — очень маленькая зона для такого размера карты", [z.name, Math.round(cells)]), at)
    }
    for (const c of v.connections) if ((c.guardRandomization ?? 0) > 0.25) warn(tr("Связь «{0}»: разброс охраны больше 25%", [c.name ?? c.from + '—' + c.to]), { variant: vi, connection: c.name })
    // Links of one equality group share the squad the first one picks, so their guards must match.
    const groups = new Map<string, typeof v.connections>()
    for (const c of v.connections) if (c.guardMatchGroup) groups.set(c.guardMatchGroup, [...(groups.get(c.guardMatchGroup) ?? []), c])
    for (const [g, cs] of groups) {
      const sig = (c: (typeof cs)[number]) => `${c.guardValue ?? 0}/${c.guardWeeklyIncrement ?? '-'}/${c.guardEscape ?? '-'}`
      if (new Set(cs.map(sig)).size > 1) warn(tr("Группа равенства «{0}»: у связей разная охрана ({1})", [g, cs.map(c => `${c.name ?? c.from + '—' + c.to} ${c.guardValue ?? 0}`).join(', ')]), { variant: vi, connection: cs[0].name })
    }
  })
  if (t.displayWinCondition && t.displayWinCondition !== suggestWinCondition(t)) info(tr("Подпись условия победы в списке шаблонов не совпадает с включёнными правилами"), { section: 'rules' })
  if (w.tournament && Number(w.tournamentPointsToWin) !== Math.ceil(td.length / 2)) info(tr("Турнир: обычно для победы нужно {0} из {1} побед", [Math.ceil(td.length / 2), td.length]), { section: 'rules' })
  if (w.championSelectRule === 'Selected' && !t.mandatoryContent.some(m => m.content.some(c => c.sid === 'gladiator_spire'))) info(tr("Чемпион выбирается игроком, но на карте нет Шпиля Адского света (gladiator_spire)"), { section: 'content' })
  for (const d of descDrift(t, t.descBlocks?.blocks ?? [])) info(tr("Карточка: {0}", [d]), { section: 'description' })
  for (const o of t.valueOverrides) if ((o.variant ?? -1) === -1) { info(tr("Охрана объектов: по тестам сообщества вариант −1 («все») может не действовать — надёжнее указать конкретный вариант"), { section: 'overrides' }); break }
  if (Number(t.gameRules.heroCountIncrement ?? 0) < 0) err(tr("Прибавка героев не может быть отрицательной"), { section: 'rules' })

  // Unknown identifiers: usually a typo, sometimes an object added to the game after our dictionaries.
  const K = knownIds()
  const unknown = new Map<string, { kind: string; section?: Issue['section']; zone?: string; variant?: number }>()
  for (const m of t.mandatoryContent) for (const c of m.content) {
    if (c.sid && !K.sid.has(c.sid)) unknown.set(c.sid, { kind: tr("объект"), section: 'content' })
    for (const l of c.includeLists ?? []) if (!K.list.has(l)) unknown.set(l, { kind: tr("список"), section: 'content' })
    for (const n of c.content ?? []) if (n.sid && !K.sid.has(n.sid)) unknown.set(n.sid, { kind: tr("объект"), section: 'content' })
  }
  for (const m of t.contentCountLimits) for (const l of m.limits) {
    if (l.sid && !K.sid.has(l.sid)) unknown.set(l.sid, { kind: tr("объект"), section: 'content' })
    for (const x of l.includeLists ?? []) if (!K.list.has(x)) unknown.set(x, { kind: tr("список"), section: 'content' })
  }
  for (const o of t.valueOverrides) if (o.sid && !K.sid.has(o.sid)) unknown.set(o.sid, { kind: tr("объект"), section: 'overrides' })
  t.variants.forEach((v, vi) => v.zones.forEach(z => {
    for (const p of [...(z.guardedContentPool ?? []), ...(z.unguardedContentPool ?? []), ...(z.resourcesContentPool ?? [])]) if (!K.pool.has(p)) unknown.set(p, { kind: tr("пул"), zone: z.name, variant: vi })
  }))
  for (const [id, u] of unknown) info(tr("Неизвестный {0} «{1}» — проверьте написание (если это новый объект игры, всё в порядке)", [u.kind, id]), { section: u.section, zone: u.zone, variant: u.variant })

  const hmin = Number(t.gameRules.heroCountMin ?? 0), hmax = Number(t.gameRules.heroCountMax ?? 0)
  if (hmin > hmax) err(tr("Минимум героев больше максимума"), { section: 'rules' })
  if (t.gameMode === 'SingleHero' && (hmin !== 1 || hmax !== 1)) warn(tr("Режим «Один герой», но лимит героев {0}–{1}: в шаблонах игры он всегда 1–1", [hmin, hmax]), { section: 'rules' })

  return out
}

function biomeLabel(k: string) {
  return k === 'zoneBiome' ? tr("биом зоны") : k === 'contentBiome' ? tr("биом наполнения") : tr("биом декораций")
}

function dupes(xs: string[]): string[] {
  const seen = new Set<string>(), d = new Set<string>()
  for (const x of xs) (seen.has(x) ? d : seen).add(x)
  return [...d]
}
