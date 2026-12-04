// Template summary: the numbers a template author checks most — what is on the map, how strong
// the guards are, and whether every player gets the same. Charts are plain HTML: one hue per
// measure, the player colours of the map for players, the guard-chip colours for guard tiers.
import { useMemo, type ReactNode } from 'react'
import { CircleCheck, CircleAlert, TriangleAlert } from 'lucide-react'
import { useEditor } from '../../core/store'
import { summarize, type PlayerShare } from '../../core/summary'
import { BIOMES, fmtNum, fmtShort, PLAYER_COLORS, PLAYER_LABEL } from '../../core/model'
import { WIN_CONDITIONS } from '../../core/rules'
import { nameOf } from '../../core/vocab'
import { tr } from '../../i18n'

const VALUE_COLORS = { guarded: '#c0682e', unguarded: '#4f8fd0', resources: '#b8902a' }
const TIER_COLORS = ['#6b7586', '#3f6b35', '#7d7a2c', '#b0602a', '#a2342c', '#6e1c26']
const BIOME_COLORS: Record<string, string> = {
  Grass: '#7d9a4e', Sand: '#c9ad62', Dirt: '#8a6a4c', Snow: '#a9b4c2', Autumn: '#c0724e', Deathland: '#7a6670', Lava: '#8c3b2e', faction: '#5d6f8c', random: '#4a5568',
}

/** White or near-black text on a coloured block, by the block's luminance. */
function inkOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16)
  const lin = (c: number) => { const x = c / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 }
  const L = 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255)
  return L > 0.3 ? '#141414' : '#ffffff'
}

function Tile(props: { label: string; value: ReactNode; sub?: ReactNode; title?: string }) {
  return (
    <div className="sum-tile" title={props.title}>
      <div className="sum-tile-label">{props.label}</div>
      <div className="sum-tile-value">{props.value}</div>
      {props.sub && <div className="sum-tile-sub">{props.sub}</div>}
    </div>
  )
}

function Card(props: { title: string; aside?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <section className={'sum-card' + (props.wide ? ' wide' : '')}>
      <header><h2>{props.title}</h2>{props.aside && <span className="sum-aside">{props.aside}</span>}</header>
      {props.children}
    </section>
  )
}

/** Ranked horizontal bars, one hue; the value sits at the bar's end. */
function Bars(props: { rows: { key: string; label: ReactNode; value: number; text?: string; title?: string; onClick?: () => void }[]; color: string }) {
  const max = Math.max(1, ...props.rows.map(r => r.value))
  return (
    <div className="sum-bars">
      {props.rows.map(r => (
        <div key={r.key} className={'sum-bar-row' + (r.onClick ? ' link' : '')} title={r.title} onClick={r.onClick}>
          <span className="sum-bar-label">{r.label}</span>
          <span className="sum-bar-track"><span className="sum-bar" style={{ width: `${(r.value / max) * 100}%`, background: props.color }} /></span>
          <span className="sum-bar-value">{r.text ?? fmtNum(r.value)}</span>
        </div>
      ))}
    </div>
  )
}

function Legend(props: { items: { color: string; label: string }[] }) {
  return <div className="sum-legend">{props.items.map(i => <span key={i.label}><i style={{ background: i.color }} />{i.label}</span>)}</div>
}

export function SummaryPage() {
  const doc = useEditor(s => s.doc)!
  const vi = useEditor(s => s.variant)
  const s = useMemo(() => summarize(doc, vi), [doc, vi])
  const st = useEditor.getState
  const goZone = (name: string) => { st().setSection('map'); st().select({ kind: 'zone', name }) }
  const playerColor = (p: PlayerShare) => PLAYER_COLORS[(Number(/(\d+)/.exec(p.player)?.[1] ?? 1) - 1) % PLAYER_COLORS.length]
  const wc = (doc.gameRules.winConditions ?? {}) as Record<string, unknown>
  const bans = doc.globalBans
  const bonuses = doc.gameRules.bonuses
  const bonusCount = Array.isArray(bonuses) ? bonuses.length : bonuses ? 1 : 0

  // Balance verdict: the largest gap between players over towns, mines, dwellings and content value.
  const gapPct = Math.round(s.imbalance * 100)
  const verdict = s.players.length < 2 ? null
    : gapPct <= 5 ? { cls: 'ok', icon: <CircleCheck aria-hidden />, text: tr("Игрокам достаётся поровну") }
      : gapPct <= 15 ? { cls: 'warn', icon: <TriangleAlert aria-hidden />, text: tr("Небольшой перекос: до {0}%", [gapPct]) }
        : { cls: 'bad', icon: <CircleAlert aria-hidden />, text: tr("Заметный перекос: до {0}%", [gapPct]) }

  const totalValue = (z: { guarded: number; unguarded: number; resources: number }) => z.guarded + z.unguarded + z.resources
  const topValues = [...s.values].sort((a, b) => totalValue(b) - totalValue(a)).slice(0, 12)
  const maxValue = Math.max(1, ...topValues.map(totalValue))
  const maxPlayerValue = Math.max(1, ...s.players.map(p => p.value), s.shared.value)
  const biomeLabel = (b: string) => b === 'faction' ? tr("По фракции города") : b === 'random' ? tr("Случайный") : BIOMES.find(x => x.value === b)?.label ?? b
  const tierLabels = [tr("без охраны"), '≤ 10k', '≤ 30k', '≤ 80k', '≤ 150k', '> 150k']
  const guardMax = Math.max(1, ...s.guards.tiers)
  const winOn = [
    wc.classic && tr("уничтожение всех противников"),
    wc.desertion && tr("дезертирство без городов через {0} дн.", [wc.desertionDay as number]),
    wc.lostStartHero && tr("гибель стартового героя — поражение"),
    wc.lostStartCity && tr("потеря стартового города — поражение"),
    wc.cityHold && tr("удержание города {0} дн.", [wc.cityHoldDays as number]),
    wc.gladiatorArena && tr("финальная битва на арене"),
    wc.tournament && tr("турнир"),
  ].filter(Boolean) as string[]

  return (
    <div className="page">
      <div className="page-inner summary">
        <h1>{tr("Сводка")}</h1>
        <p className="lead">{doc.variants.length > 1 ? tr("Что получится на карте: вариант {0} из {1}. Ценности — оценка по размеру зон.", [vi + 1, doc.variants.length]) : tr("Что получится на карте. Ценности — оценка по размеру зон.")}</p>

        <div className="sum-tiles">
          <Tile label={tr("Игроки")} value={doc.spawnInfos.length} sub={doc.gameMode === 'SingleHero' ? tr("один герой") : tr("классика")} />
          <Tile label={tr("Размер карты")} value={`${doc.sizeX}×${doc.sizeZ}`} sub={tr("клеток: {0}", [fmtShort(doc.sizeX * doc.sizeZ)])} />
          <Tile label={tr("Зоны")} value={s.zones} sub={tr("стартовых: {0}", [s.towns.spawn])} />
          <Tile label={tr("Связи")} value={s.links.passage + s.links.portal + s.links.arena} sub={tr("проходов {0} · порталов {1}", [s.links.passage, s.links.portal])} title={s.links.proximity ? tr("И подсказок близости: {0}", [s.links.proximity]) : undefined} />
          <Tile label={tr("Города")} value={s.towns.spawn + s.towns.city} sub={tr("стартовых {0} · других {1}", [s.towns.spawn, s.towns.city]) + (s.towns.outpost ? ' · ' + tr("застав {0}", [s.towns.outpost]) : '')} />
          <Tile label={tr("Шахты")} value={s.mines.total} sub={s.mines.random ? tr("из них случайных: {0}", [s.mines.random]) : tr("в обязательном наполнении")} />
          <Tile label={tr("Жилища")} value={s.dwellings.total} sub={tr("прирост существ")} />
          <Tile label={tr("Дороги")} value={s.roads.stone + s.roads.dirt + s.roads.other} sub={tr("мощёных {0} · грунтовых {1}", [s.roads.stone, s.roads.dirt])} title={tr("Отрезки дорог внутри зон")} />
        </div>

        <div className="sum-grid">
          {s.players.length > 0 && (
            <Card title={tr("Игроки и их земли")} wide aside={verdict && <span className={'sum-verdict ' + verdict.cls}>{verdict.icon}{verdict.text}</span>}>
              <table className="sum-table">
                <thead><tr><th>{tr("Игрок")}</th><th>{tr("Зоны")}</th><th>{tr("Города")}</th><th>{tr("Шахты")}</th><th>{tr("Жилища")}</th><th className="wide">{tr("Ценность наполнения")}</th></tr></thead>
                <tbody>
                  {[...s.players, ...(s.shared.zones ? [s.shared] : [])].map(p => (
                    <tr key={p.zone || 'shared'}>
                      <td>{p.zone ? <><i className="sum-swatch" style={{ background: playerColor(p) }} />{PLAYER_LABEL(p.player)} <span className="muted">· {p.zone}</span></> : <><i className="sum-swatch shared" />{tr("Общие (на равном расстоянии)")}</>}</td>
                      <td>{p.zones}</td><td>{p.towns}</td><td>{p.mines}</td><td>{p.dwellings}</td>
                      <td className="wide"><span className="sum-inline"><span className="sum-bar-track"><span className="sum-bar" style={{ width: `${(p.value / maxPlayerValue) * 100}%`, background: p.zone ? playerColor(p) : 'var(--text-faint)' }} /></span><span className="sum-bar-value">{fmtShort(p.value)}</span></span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="help">{tr("Зона считается землёй игрока, если до его старта ближе, чем до чужих (по числу переходов).")}</p>
            </Card>
          )}

          {s.routes.length > 0 && (
            <Card title={tr("Путь до соперника")}>
              <div className="sum-routes">
                {s.routes.map(r => (
                  <div key={r.a + r.b} className="sum-route">
                    <div className="sum-route-head"><b>{r.a}</b> ↔ <b>{r.b}</b></div>
                    <div className="sum-route-facts">
                      <span><b>{Number.isFinite(r.hops) ? r.hops : '—'}</b> {tr("переходы")}</span>
                      <span><b>{r.routes}</b> {tr("независимые маршруты")}</span>
                      <span title={tr("Путь с наименьшей суммой охраны на связях")}><b>{Number.isFinite(r.guardSum) ? fmtShort(r.guardSum) : '—'}</b> {tr("охраны на самом лёгком пути")}</span>
                    </div>
                  </div>
                ))}
              </div>
              <p className="help">{tr("Независимые маршруты не проходят через одни и те же зоны.")}</p>
            </Card>
          )}

          <Card title={tr("Охрана проходов")} aside={s.guards.count ? tr("от {0} до {1}, медиана {2}", [fmtShort(s.guards.min), fmtShort(s.guards.max), fmtShort(s.guards.median)]) : undefined}>
            <div className="sum-columns" role="img" aria-label={tierLabels.map((l, i) => `${l}: ${s.guards.tiers[i]}`).join(', ')}>
              {s.guards.tiers.map((n, i) => (
                <div key={i} className="sum-col" title={`${tierLabels[i]}: ${n}`}>
                  <span className="sum-col-value">{n || ''}</span>
                  <span className="sum-col-bar" style={{ height: `${(n / guardMax) * 100}%`, background: TIER_COLORS[i] }} />
                  <span className="sum-col-label">{tierLabels[i]}</span>
                </div>
              ))}
            </div>
            <p className="help">{tr("Цвета — как у меток охраны на карте.")}</p>
          </Card>

          <Card title={tr("Обязательные объекты")} aside={tr("всего {0}", [s.groups.reduce((a, g) => a + g[1], 0)])}>
            {s.groups.length ? <Bars color="#4f8fd0" rows={s.groups.map(([g, n]) => ({ key: g, label: tr(g), value: n }))} /> : <p className="help">{tr("Обязательного наполнения нет.")}</p>}
            {s.mines.byType.length > 0 && (
              <div className="sum-chips">
                <span className="muted">{tr("Шахты:")}</span>
                {s.mines.byType.map(([sid, n]) => <span key={sid} className="sum-chip" title={sid}>{nameOf(sid) ?? sid} <b>{n}</b></span>)}
              </div>
            )}
            {s.dwellings.byTier.length > 0 && (
              <div className="sum-chips">
                <span className="muted">{tr("Жилища по уровням:")}</span>
                {s.dwellings.byTier.map(([tier, n]) => <span key={tier} className="sum-chip">{tr("ур. {0}", [tier])} <b>{n}</b></span>)}
                {s.dwellings.other > 0 && <span className="sum-chip">{tr("другие")} <b>{s.dwellings.other}</b></span>}
              </div>
            )}
          </Card>

          <Card title={tr("Биомы")} aside={tr("по площади зон")}>
            <div className="sum-segbar" role="img" aria-label={s.biomes.map(b => `${biomeLabel(b.biome)}: ${Math.round((b.area / s.area) * 100)}%`).join(', ')}>
              {s.biomes.map(b => {
                const pct = Math.round((b.area / s.area) * 100)
                const bg = BIOME_COLORS[b.biome] ?? '#5d6f8c'
                return <span key={b.biome} style={{ flexGrow: b.area, background: bg, color: inkOn(bg) }} title={`${biomeLabel(b.biome)}: ${pct}% · ${tr("зон: {0}", [b.zones])}`}>{pct >= 9 ? pct + '%' : ''}</span>
              })}
            </div>
            <Legend items={s.biomes.map(b => ({ color: BIOME_COLORS[b.biome] ?? '#5d6f8c', label: `${biomeLabel(b.biome)} · ${b.zones}` }))} />
          </Card>

          <Card title={tr("Ценность наполнения по зонам")} wide aside={<Legend items={[{ color: VALUE_COLORS.guarded, label: tr("под охраной") }, { color: VALUE_COLORS.unguarded, label: tr("без охраны") }, { color: VALUE_COLORS.resources, label: tr("ресурсы") }]} />}>
            <div className="sum-bars">
              {topValues.map(z => (
                <div key={z.zone} className="sum-bar-row link" onClick={() => goZone(z.zone)}
                  title={tr("{0}: под охраной {1} · без охраны {2} · ресурсы {3}", [z.zone, fmtNum(z.guarded), fmtNum(z.unguarded), fmtNum(z.resources)])}>
                  <span className="sum-bar-label">{z.zone}</span>
                  <span className="sum-bar-track">
                    <span className="sum-stack" style={{ width: `${(totalValue(z) / maxValue) * 100}%` }}>
                      {(['guarded', 'unguarded', 'resources'] as const).map(k => z[k] > 0 && <span key={k} style={{ flexGrow: z[k], background: VALUE_COLORS[k] }} />)}
                    </span>
                  </span>
                  <span className="sum-bar-value">{fmtShort(totalValue(z))}</span>
                </div>
              ))}
            </div>
            {s.values.length > topValues.length && <p className="help">{tr("Показаны 12 самых богатых зон из {0}. Щелчок по зоне — открыть её на карте.", [s.values.length])}</p>}
          </Card>

          <Card title={tr("Дороги")}>
            <div className="sum-meter-row">
              <span>{tr("Связи с дорогой")}</span>
              <span className="sum-meter"><span style={{ width: `${(s.roads.linksWithRoad / Math.max(1, s.roads.linksWithRoad + s.roads.linksWithout)) * 100}%` }} /></span>
              <b>{s.roads.linksWithRoad} / {s.roads.linksWithRoad + s.roads.linksWithout}</b>
            </div>
            <Bars color="#8a7a5c" rows={[
              { key: 'stone', label: tr("Мощёные"), value: s.roads.stone },
              { key: 'dirt', label: tr("Грунтовые"), value: s.roads.dirt },
              ...(s.roads.other ? [{ key: 'other', label: tr("Другие"), value: s.roads.other }] : []),
            ]} />
            <p className="help">{tr("Отрезки дорог внутри зон: от города или перекрёстка к проходам и объектам.")}</p>
          </Card>

          <Card title={tr("Правила")}>
            <dl className="sum-dl">
              <dt>{tr("Значок победы")}</dt><dd>{WIN_CONDITIONS.find(w => w.value === doc.displayWinCondition)?.label ?? doc.displayWinCondition ?? '—'}</dd>
              <dt>{tr("Условия")}</dt><dd>{winOn.length ? winOn.join(' · ') : '—'}</dd>
              <dt>{tr("Герои")}</dt><dd>{tr("от {0} до {1}, +{2} за город", [doc.gameRules.heroCountMin ?? '—', doc.gameRules.heroCountMax ?? '—', doc.gameRules.heroCountIncrement ?? 0])}{doc.gameRules.heroHireBan ? ' · ' + tr("найм запрещён") : ''}</dd>
              <dt>{tr("Запреты")}</dt><dd>{tr("артефактов {0} · заклинаний {1} · навыков {2} · героев {3} · существ {4}", [bans?.items?.length ?? 0, bans?.magics?.length ?? 0, bans?.skills?.length ?? 0, bans?.heroes?.length ?? 0, bans?.units?.length ?? 0])}</dd>
              <dt>{tr("Бонусы")}</dt><dd>{bonusCount || '—'}</dd>
              <dt>{tr("Охрана объектов")}</dt><dd>{doc.valueOverrides.length ? tr("своя у {0} объектов", [doc.valueOverrides.length]) : '—'}</dd>
            </dl>
          </Card>
        </div>
      </div>
    </div>
  )
}
