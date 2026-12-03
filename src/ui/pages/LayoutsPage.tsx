import { useState, type ReactNode } from 'react'
import type { Draft } from 'immer'
import { Copy, Trash2, Plus } from 'lucide-react'
import { useEditor } from '../../core/store'
import type { Template, ZoneLayout } from '../../core/types'
import { NumInput, TextInput, Help } from '../fields'
import { ExtraFields } from '../ExtraFields'
import { LAYOUT_PRESETS } from '../../core/presets'
import { uniqueName } from '../../core/model'

const edit = (label: string, fn: (d: Draft<Template>) => void, c?: string) => useEditor.getState().edit(label, fn, c)

function renameLayout(old: string, neu: string): string | null {
  const doc = useEditor.getState().doc!
  neu = neu.trim()
  if (!neu || neu === old) return null
  if (doc.zoneLayouts.some(l => l.name === neu)) return `Ландшафт «${neu}» уже есть`
  edit(`Переименовать ландшафт ${old} → ${neu}`, d => {
    for (const l of d.zoneLayouts) if (l.name === old) l.name = neu
    for (const v of d.variants) for (const z of v.zones) if (z.layout === old) z.layout = neu
  })
  return null
}

const LAYOUT_KNOWN = new Set(['name', 'obstaclesFill', 'obstaclesFillVoid', 'lakesFill', 'minLakeArea', 'elevationClusterScale', 'elevationModes', 'roadClusterArea', 'guardedEncounterResourceFractions', 'ambientPickupDistribution'])

export function LayoutsPage() {
  const doc = useEditor(s => s.doc)!
  const expert = useEditor(s => s.expert)
  const [err, setErr] = useState<string | null>(null)
  const L = doc.zoneLayouts
  const usedBy = (name: string) => doc.variants.flatMap(v => v.zones.filter(z => z.layout === name).map(z => z.name))
  const upd = (i: number, label: string, fn: (l: Draft<ZoneLayout>) => void, c?: string) => edit(label, d => { const l = d.zoneLayouts[i]; if (l) fn(l) }, c)
  const num = (i: number, k: keyof ZoneLayout, opts: { step: number; int?: boolean; min?: number; max?: number }) => (
    <NumInput value={L[i][k] as number} step={opts.step} int={opts.int} min={opts.min} max={opts.max} onChange={(n, c) => upd(i, String(k), l => { (l as Record<string, unknown>)[k as string] = n ?? 0 }, c)} />
  )
  const apd = (i: number, k: string, step: number) => (
    <NumInput value={(L[i].ambientPickupDistribution as Record<string, number> | undefined)?.[k]} step={step}
      onChange={(n, c) => upd(i, k, l => { l.ambientPickupDistribution = { ...(l.ambientPickupDistribution ?? {}), [k]: n ?? 0 } }, c)} />
  )
  const row = (label: ReactNode, k: string, hint: string, cell: (i: number) => ReactNode) => (
    <tr key={k}>
      <th scope="row" style={{ position: 'static', background: 'transparent', whiteSpace: 'normal', minWidth: 170 }} title={hint}>{label}<code className="field-key" style={{ display: 'block' }}>{k}</code></th>
      {L.map((_, i) => <td key={i}>{cell(i)}</td>)}
    </tr>
  )

  return (
    <div className="page">
      <div className="page-inner" style={{ maxWidth: 'none' }}>
        <h1>Ландшафт зон</h1>
        <p className="lead">Пресеты рельефа: плотность препятствий, озёра, возвышенности, дороги и россыпь находок. Зона ссылается на пресет по имени.</p>
        <div className="row" style={{ flexWrap: 'wrap', marginBottom: 12 }}>
          <span className="muted">Новый из готового:</span>
          {LAYOUT_PRESETS.map(p => (
            <button key={p.label} className="btn small secondary" title={p.hint} onClick={() => edit('Новый ландшафт', d => { d.zoneLayouts.push({ name: uniqueName('zone_layout_new', d.zoneLayouts.map(l => l.name)), ...structuredClone(p.layout) } as Draft<ZoneLayout>) })}>
              <Plus aria-hidden />{p.label}
            </button>
          ))}
        </div>
        {err && <p className="err-text">{err}</p>}
        <div className="tbl-wrap">
          <table className="tbl layouts">
            <thead>
              <tr>
                <th style={{ minWidth: 170 }}>Параметр</th>
                {L.map((l, i) => (
                  <th key={i} style={{ minWidth: 170 }}>
                    <div className="row">
                      <TextInput value={l.name} mono onChange={() => {}} onCommit={n => setErr(renameLayout(l.name, n))} />
                      <button className="btn icon small" title="Копия" onClick={() => edit('Копия ландшафта', d => { d.zoneLayouts.splice(i + 1, 0, { ...structuredClone(d.zoneLayouts[i]), name: uniqueName(l.name, d.zoneLayouts.map(x => x.name)) }) })}><Copy aria-label="Копия" /></button>
                      <button className="btn icon small" title="Удалить" onClick={() => {
                        const u = usedBy(l.name)
                        if (u.length && !confirm(`Ландшафт используют зоны: ${u.join(', ')}. Удалить?`)) return
                        edit('Удалить ландшафт', d => { d.zoneLayouts.splice(i, 1) })
                      }}><Trash2 aria-label="Удалить" /></button>
                    </div>
                    <div className="muted" style={{ fontWeight: 400, fontSize: 11.5, marginTop: 3, whiteSpace: 'normal' }}>
                      {usedBy(l.name).length ? `зоны: ${usedBy(l.name).join(', ')}` : <span className="warn-text">не используется</span>}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {row('Препятствия', 'obstaclesFill', 'Доля свободной площади под деревья, горы и т. п.', i => num(i, 'obstaclesFill', { step: 0.02, min: 0, max: 1 }))}
              {row('Препятствия в пустотах', 'obstaclesFillVoid', 'Плотность там, где не нужны ни проходы, ни объекты', i => num(i, 'obstaclesFillVoid', { step: 0.02, min: 0, max: 1 }))}
              {row('Озёра', 'lakesFill', 'Доля препятствий, превращаемая в воду', i => num(i, 'lakesFill', { step: 0.05, min: 0, max: 1 }))}
              {row('Мин. озеро, клеток', 'minLakeArea', 'Меньшие водоёмы не создаются', i => num(i, 'minLakeArea', { step: 1, int: true, min: 0 }))}
              {row('Масштаб возвышенностей', 'elevationClusterScale', 'Частота шума, группирующего плато: меньше — крупнее', i => num(i, 'elevationClusterScale', { step: 0.02, min: 0 }))}
              {row('Возвышенности', 'elevationModes', 'Генератор выбирает режим по весу и поднимает долю площади из диапазона', i => <ElevationModes i={i} l={L[i]} upd={upd} />)}
              {row('Площадь узла дорог', 'roadClusterArea', 'Больше — меньше и длиннее ответвления дорог', i => num(i, 'roadClusterArea', { step: 16, int: true, min: 1 }))}
              {row('Охрана → ресурсы', 'guardedEncounterResourceFractions', 'Доля ценности охраняемых групп, выдаваемая кучками ресурсов', i => (
                <NumInput value={L[i].guardedEncounterResourceFractions?.fractions?.[0]} step={0.01} min={0} max={1}
                  onChange={(n, c) => upd(i, 'Доля ресурсов', l => { l.guardedEncounterResourceFractions = { countBounds: l.guardedEncounterResourceFractions?.countBounds ?? [], fractions: [n ?? 0.5, ...(l.guardedEncounterResourceFractions?.fractions?.slice(1) ?? [])] } }, c)} />
              ))}
              {row('Находки: тяга к дорогам', 'roadAttraction', '>0 — ближе к дорогам, <0 — в стороне', i => apd(i, 'roadAttraction', 0.05))}
              {expert && row('Находки: тяга к препятствиям', 'obstacleAttraction', '', i => apd(i, 'obstacleAttraction', 0.05))}
              {expert && row('Находки: случайность', 'noise', '', i => apd(i, 'noise', 0.05))}
              {expert && row('Находки: отталкивание', 'repulsion', 'Минимальный разнос между находками', i => apd(i, 'repulsion', 0.1))}
              {expert && row('Охрана → ресурсы: пороги и доли', 'countBounds / fractions', 'Пороги числа охраняемых групп и доли для каждого интервала (долей на одну больше, чем порогов)', i => {
                const f = L[i].guardedEncounterResourceFractions ?? { countBounds: [], fractions: [0.5] }
                const parse = (t: string) => t.split(/[,\s]+/).filter(Boolean).map(Number).filter(Number.isFinite)
                return (
                  <div style={{ display: 'grid', gap: 3 }}>
                    <TextInput value={f.countBounds.join(', ')} mono placeholder="пороги" onChange={() => {}} onCommit={t => upd(i, 'Пороги', l => { l.guardedEncounterResourceFractions = { ...f, countBounds: parse(t) } })} />
                    <TextInput value={f.fractions.join(', ')} mono placeholder="доли" onChange={() => {}} onCommit={t => upd(i, 'Доли', l => { l.guardedEncounterResourceFractions = { ...f, fractions: parse(t) } })} />
                  </div>
                )
              })}
              {expert && row('Прочие поля', '…', 'Поля без отдельного редактора; сохраняются как есть', i => (
                <ExtraFields obj={L[i]} known={LAYOUT_KNOWN} compact onChange={(k, val) => upd(i, `Поле ${k}`, l => { const r = l as Record<string, unknown>; if (val === undefined) delete r[k]; else r[k] = val })}
                  suggestions={[
                    { key: 'guardedEncounterDencity', hint: 'Плотность охраняемых групп (поле из данных игры)', value: 1.0 },
                    { key: 'unguardedEncounterDencity', hint: 'Плотность неохраняемых объектов (поле из данных игры)', value: 1.0 },
                    { key: 'ambientPickupDensity', hint: 'Плотность мелких находок (поле из данных игры)', value: 1.0 },
                  ]} />
              ))}
              {expert && row('Находки: группы 1/2/3', 'groupSizeWeights', 'Веса появления находки поодиночке, парой и тройкой', i => {
                const g = (L[i].ambientPickupDistribution?.groupSizeWeights as number[] | undefined) ?? [1, 0, 0]
                return (
                  <div className="row">
                    {[0, 1, 2].map(k => <NumInput key={k} value={g[k]} int min={0} onChange={(n, c) => upd(i, 'Группы находок', l => { const a = [...g]; a[k] = n ?? 0; l.ambientPickupDistribution = { ...(l.ambientPickupDistribution ?? {}), groupSizeWeights: a } }, c)} />)}
                  </div>
                )
              })}
            </tbody>
          </table>
        </div>
        <Help>{expert ? 'Поля из данных игры, которых нет во встроенных шаблонах, можно добавить в строке «Прочие поля».' : 'Редкие параметры находок, пороги долей и прочие поля — в подробном режиме.'}</Help>
      </div>
    </div>
  )
}

function ElevationModes({ i, l, upd }: { i: number; l: ZoneLayout; upd: (i: number, label: string, fn: (l: Draft<ZoneLayout>) => void, c?: string) => void }) {
  const m = l.elevationModes ?? []
  const total = m.reduce((a, b) => a + b.weight, 0) || 1
  return (
    <div style={{ display: 'grid', gap: 4 }}>
      {m.map((x, k) => (
        <div className="row" key={k} title={`Шанс ${Math.round((x.weight / total) * 100)}%`}>
          <NumInput value={x.weight} int min={0} width={46} onChange={(n, c) => upd(i, 'Возвышенности', d => { d.elevationModes[k].weight = n ?? 0 }, c)} />
          <span className="muted">×</span>
          <NumInput value={x.minElevatedFraction} step={0.1} min={0} max={1} width={56} onChange={(n, c) => upd(i, 'Возвышенности', d => { d.elevationModes[k].minElevatedFraction = n ?? 0 }, c)} />
          <span className="muted">–</span>
          <NumInput value={x.maxElevatedFraction} step={0.1} min={0} max={1} width={56} onChange={(n, c) => upd(i, 'Возвышенности', d => { d.elevationModes[k].maxElevatedFraction = n ?? 0 }, c)} />
          <button className="btn icon small" title="Убрать режим" disabled={m.length <= 1} onClick={() => upd(i, 'Возвышенности', d => { d.elevationModes.splice(k, 1) })}><Trash2 aria-label="Убрать" /></button>
        </div>
      ))}
      <div><button className="btn small" onClick={() => upd(i, 'Возвышенности', d => { d.elevationModes.push({ weight: 1, minElevatedFraction: 0.0, maxElevatedFraction: 0.2 }) })}><Plus aria-hidden />режим</button></div>
    </div>
  )
}
