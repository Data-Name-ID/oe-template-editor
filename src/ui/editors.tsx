// Structured editors for the template's small "mini-languages": biome/faction selectors,
// placement args, roads, placement rules, per-tier arrays and the guard reaction distribution.
import { type ReactNode } from 'react'
import { ArrowDown, ArrowUp, Trash2, Plus } from 'lucide-react'
import { Combo, NumInput, Select, Toggle, type Opt } from './fields'
import { BIOMES, FACTIONS, REACTIONS, ROAD_TYPES, ENDPOINT_TYPES, RULE_TYPES } from '../core/model'
import type { Rule, Selector, ZoneRoad } from '../core/types'

export function Seg<T extends string>(props: { value: T | undefined; options: { value: T; label: string; hint?: string }[]; onChange: (v: T) => void; ariaLabel?: string }) {
  return (
    <div className="seg" role="radiogroup" aria-label={props.ariaLabel}>
      {props.options.map(o => (
        <button type="button" key={o.value} role="radio" aria-checked={props.value === o.value} className={props.value === o.value ? 'on' : ''} title={o.hint} onClick={() => props.onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  )
}

/** Boolean that may be absent from the file (absent = game default). */
export function TriBool(props: { value: boolean | undefined; onChange: (v: boolean | undefined) => void; defaultLabel: string }) {
  return (
    <Select
      value={props.value === undefined ? '' : String(props.value)}
      options={[{ value: '', label: `не задано (${props.defaultLabel})` }, { value: 'true', label: 'да' }, { value: 'false', label: 'нет' }]}
      onChange={v => props.onChange(v === '' ? undefined : v === 'true')}
    />
  )
}

// ------------------------------------------------------------------ biome / faction selectors

interface Exclusion { index?: string; zone?: string }

function parseExclusion(a: string): Exclusion[] | null {
  if (!a.trim().startsWith('differentFrom:')) return null
  // Some built-ins pack two clauses into one string separated by a comma.
  return a.split(',').map(s => s.trim()).filter(Boolean).map(s => {
    const m = /^differentFrom:\s*(\d+)?\s*(.*)$/.exec(s)
    return { index: m?.[1], zone: m?.[2]?.trim() || undefined }
  })
}
const fmtExclusion = (e: Exclusion) => 'differentFrom: ' + [e.index, e.zone].filter(x => x !== undefined && x !== '').join(' ')

export function SelectorEditor(props: {
  kind: 'biome' | 'faction'
  value: Selector | undefined
  onChange: (s: Selector) => void
  zones: string[]
  ownObjects: number
  selfZone: string
}) {
  const sel = props.value ?? { type: 'FromList', args: [] }
  const isBiome = props.kind === 'biome'
  const literals = isBiome ? BIOMES : FACTIONS
  const types = isBiome
    ? [{ value: 'MatchMainObject', label: 'Как у города', hint: 'Биом фракции главного объекта' }, { value: 'MatchZone', label: 'Как у зоны', hint: 'Тот же биом, что у другой зоны' }, { value: 'FromList', label: 'Из списка', hint: 'Случайно из выбранных (пусто — любой)' }]
    : [{ value: 'Match', label: 'Как у объекта', hint: 'Та же фракция, что у другого главного объекта' }, { value: 'FromList', label: 'Из списка', hint: 'Случайно из выбранных (пусто — любая)' }]
  const set = (type: string, args: string[]) => props.onChange({ ...sel, type, args })
  const zoneOpts = props.zones.map(z => ({ value: z, label: z === props.selfZone ? z + ' (эта зона)' : z }))

  let body: ReactNode = null
  if (sel.type === 'MatchMainObject' || sel.type === 'Match') {
    const idx = sel.args[0] ?? '0'
    const zone = sel.args[1]
    body = (
      <div className="row">
        <span className="muted">объект №</span>
        <NumInput value={Number(idx) + 1} int min={1} width={56} onChange={n => set(sel.type, [String((n ?? 1) - 1), ...(zone ? [zone] : [])])} />
        <span className="muted">в зоне</span>
        <Select value={zone ?? ''} options={[{ value: '', label: 'эта зона' }, ...zoneOpts.filter(z => z.value !== props.selfZone)]} onChange={z => set(sel.type, [idx, ...(z ? [z] : [])])} />
      </div>
    )
  } else if (sel.type === 'MatchZone') {
    body = <Select value={sel.args[0]} placeholder="выберите зону" options={zoneOpts} onChange={z => set('MatchZone', [z])} />
  } else {
    const lits = sel.args.filter(a => !a.startsWith('differentFrom:'))
    const excl = sel.args.flatMap(a => parseExclusion(a) ?? [])
    const rawExcl = sel.args.filter(a => a.startsWith('differentFrom:'))
    const write = (l: string[], ex: Exclusion[]) => set('FromList', [...l, ...ex.map(fmtExclusion)])
    // Keep packed legacy strings untouched unless the user edits exclusions.
    const writeLits = (l: string[]) => set('FromList', [...l, ...rawExcl])
    body = (
      <>
        <div className="chips" role="group" aria-label={isBiome ? 'Биомы' : 'Фракции'}>
          {literals.map(b => {
            const on = lits.some(l => l.toLowerCase() === b.value.toLowerCase())
            return (
              <button type="button" key={b.value} className={'chip-add' + (on ? ' on' : '')} style={on ? { borderStyle: 'solid', color: 'var(--text-hi)', background: 'var(--sel)' } : undefined}
                onClick={() => writeLits(on ? lits.filter(l => l.toLowerCase() !== b.value.toLowerCase()) : [...lits, b.value])}>
                {b.label}
              </button>
            )
          })}
        </div>
        <span className="help">{lits.length ? 'Случайно из отмеченных.' : isBiome ? 'Ничего не отмечено — любой биом.' : 'Ничего не отмечено — любая фракция.'}</span>
        {excl.map((e, i) => (
          <div className="row" key={i}>
            <span className="muted" style={{ whiteSpace: 'nowrap' }}>не как</span>
            {!isBiome || e.index !== undefined ? (
              <>
                <span className="muted">объект №</span>
                <NumInput value={e.index !== undefined ? Number(e.index) + 1 : undefined} optional int min={1} width={50}
                  onChange={n => write(lits, excl.map((x, j) => (j === i ? { ...x, index: n === undefined ? undefined : String(n - 1) } : x)))} />
              </>
            ) : null}
            <Select value={e.zone ?? ''} options={[{ value: '', label: isBiome ? '—' : 'эта зона' }, ...zoneOpts]} onChange={z => write(lits, excl.map((x, j) => (j === i ? { ...x, zone: z || undefined } : x)))} />
            <button type="button" className="btn icon small" title="Убрать условие" onClick={() => write(lits, excl.filter((_, j) => j !== i))}><Trash2 aria-label="Убрать" /></button>
          </div>
        ))}
        <div>
          <button type="button" className="btn small" onClick={() => write(lits, [...excl, isBiome ? { zone: props.zones.find(z => z !== props.selfZone) } : { index: '0' }])}>
            <Plus aria-hidden />{isBiome ? 'Не как у зоны…' : 'Не как у объекта…'}
          </button>
        </div>
      </>
    )
  }
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <Seg value={sel.type} options={types} onChange={t => set(t, t === 'FromList' ? [] : t === 'MatchZone' ? [props.zones.find(z => z !== props.selfZone) ?? ''] : ['0'])} />
      {body}
    </div>
  )
}

// ------------------------------------------------------------------ per-tier arrays (random hires)

export function TierGrid(props: {
  weekly: boolean[] | undefined
  modif: boolean[] | undefined
  initial: number[] | undefined
  onChange: (k: 'randomHireEnableWeeklyUnitIncrement' | 'randomHireEnableModificatorWeeklyUnitIncrement' | 'randomHireInitialUnitIncrement', v: (boolean | number)[], coalesce?: string) => void
}) {
  const w = pad(props.weekly, 7, true), m = pad(props.modif, 7, true), ini = pad(props.initial, 7, 1)
  const tiers = [0, 1, 2, 3, 4, 5, 6]
  return (
    <table className="tbl tier-grid" style={{ tableLayout: 'fixed' }}>
      <thead>
        <tr><th style={{ width: 96 }}>Уровень</th>{tiers.map(t => <th key={t} style={{ textAlign: 'center' }}>{t + 1}</th>)}</tr>
      </thead>
      <tbody>
        <tr>
          <td title="Пополняется ли запас существ в жилищах «случайный найм» каждую неделю">Еженед. прирост</td>
          {tiers.map(t => <td key={t} style={{ textAlign: 'center' }}><Toggle value={w[t]} onChange={v => props.onChange('randomHireEnableWeeklyUnitIncrement', w.map((x, i) => (i === t ? v : x)))} /></td>)}
        </tr>
        <tr>
          <td title="Действуют ли на прирост бонусы и модификаторы (недели, строения)">Модификаторы</td>
          {tiers.map(t => <td key={t} style={{ textAlign: 'center' }}><Toggle value={m[t]} onChange={v => props.onChange('randomHireEnableModificatorWeeklyUnitIncrement', m.map((x, i) => (i === t ? v : x)))} /></td>)}
        </tr>
        <tr>
          <td title="Сколько недель прироста уже накоплено к началу игры">Стартовый запас</td>
          {tiers.map(t => <td key={t}><NumInput value={ini[t]} int min={0} max={20} onChange={(v, c) => props.onChange('randomHireInitialUnitIncrement', ini.map((x, i) => (i === t ? v ?? 1 : x)), c)} /></td>)}
        </tr>
      </tbody>
    </table>
  )
}

function pad<T>(a: T[] | undefined, n: number, fill: T): T[] {
  const r = [...(a ?? [])]
  while (r.length < n) r.push(fill)
  return r.slice(0, Math.max(n, r.length))
}

// ------------------------------------------------------------------ guard reaction distribution

export function ReactionEditor({ value, onChange }: { value: number[] | undefined; onChange: (v: number[], c: string) => void }) {
  const v = pad(value, 6, 0)
  const sum = v.reduce((a, b) => a + b, 0) || 1
  const colors = ['#b8463a', '#c9773a', '#9a8f7a', '#6f9a5e', '#4f88b0', '#7b6db0']
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <div className="reaction-bar" aria-hidden style={{ display: 'flex', height: 8, borderRadius: 2, overflow: 'hidden', border: '1px solid var(--line)' }}>
        {v.map((x, i) => <span key={i} style={{ width: `${(x / sum) * 100}%`, background: colors[i] }} />)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '4px 8px' }}>
        {v.map((x, i) => (
          <label key={i} className="field-wide" style={{ display: 'grid', gap: 2 }}>
            <span className="field-label" style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
              <i style={{ width: 8, height: 8, borderRadius: 2, background: colors[i], display: 'inline-block' }} />
              {REACTIONS[i]} <span className="muted" style={{ marginLeft: 'auto' }}>{Math.round((x / sum) * 100)}%</span>
            </span>
            <NumInput value={x} min={0} onChange={(n, c) => onChange(v.map((y, j) => (j === i ? n ?? 0 : y)), c)} />
          </label>
        ))}
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ roads

export function RoadsEditor(props: {
  roads: ZoneRoad[]
  onChange: (r: ZoneRoad[]) => void
  objects: string[]
  connections: string[]
  contentNames: string[]
}) {
  const endpoint = (s: Selector | undefined, upd: (s: Selector) => void) => {
    const type = s?.type ?? 'MainObject'
    const arg = s?.args?.[0]
    const argOpts: Opt[] =
      type === 'MainObject' ? props.objects.map((o, i) => ({ value: String(i), label: `№${i + 1} ${o}` }))
        : type === 'Connection' ? props.connections.map(c => ({ value: c }))
          : type === 'MandatoryContent' ? props.contentNames.map(c => ({ value: c }))
            : []
    return (
      <div className="row" style={{ flex: 1 }}>
        <Select value={type} options={ENDPOINT_TYPES} onChange={t => upd(t === 'Crossroads' ? { type: t } as Selector : { type: t, args: [t === 'MainObject' ? '0' : (t === 'Connection' ? props.connections[0] : props.contentNames[0]) ?? ''] })} />
        {type !== 'Crossroads' && (type === 'MainObject'
          ? <Select value={arg === undefined ? undefined : String(arg)} options={argOpts} onChange={a => upd({ type, args: [a] })} />
          : <Combo value={arg as string} options={argOpts} onChange={a => upd({ type, args: [a] })} invalid={!!arg && !argOpts.some(o => o.value === arg)} />)}
      </div>
    )
  }
  return (
    <div className="items">
      {props.roads.map((r, i) => (
        <div className="item" key={i}>
          <div className="item-head">
            <span className="n">{i + 1}</span>
            <Select value={r.type} options={ROAD_TYPES} onChange={t => props.onChange(props.roads.map((x, j) => (j === i ? { ...x, type: t } : x)))} />
            <span className="t" />
            <button type="button" className="btn icon small" title="Удалить дорогу" onClick={() => props.onChange(props.roads.filter((_, j) => j !== i))}><Trash2 aria-label="Удалить" /></button>
          </div>
          <div className="item-body">
            <div className="row"><span className="muted" style={{ width: 22 }}>от</span>{endpoint(r.from, s => props.onChange(props.roads.map((x, j) => (j === i ? { ...x, from: s } : x))))}</div>
            <div className="row"><span className="muted" style={{ width: 22 }}>до</span>{endpoint(r.to, s => props.onChange(props.roads.map((x, j) => (j === i ? { ...x, to: s } : x))))}</div>
          </div>
        </div>
      ))}
    </div>
  )
}

// ------------------------------------------------------------------ placement rules (content items, portals)

export function RulesEditor(props: { rules: Rule[]; onChange: (r: Rule[]) => void; connections?: string[]; contentNames?: string[]; sids?: string[] }) {
  const upd = (i: number, r: Partial<Rule>) => props.onChange(props.rules.map((x, j) => (j === i ? { ...x, ...r } as Rule : x)))
  return (
    <div className="items">
      {props.rules.map((r, i) => {
        const def = RULE_TYPES.find(t => t.value === r.type)
        const arg = r.args?.[0] as string | undefined
        const useRange = r.targetMin !== undefined || r.targetMax !== undefined || r.target === undefined
        return (
          <div className="item" key={i}>
            <div className="item-head">
              <Select value={r.type} options={RULE_TYPES.map(t => ({ value: t.value, label: t.label }))} onChange={t => {
                const d = RULE_TYPES.find(x => x.value === t)
                const args = d?.args === 'none' ? [] : d?.args === 'index' ? ['0'] : [arg ?? '']
                upd(i, { type: t, args })
              }} />
              <span className="t" />
              <button type="button" className="btn icon small" title="Выше" disabled={i === 0} onClick={() => { const a = [...props.rules]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; props.onChange(a) }}><ArrowUp aria-label="Выше" /></button>
              <button type="button" className="btn icon small" title="Удалить правило" onClick={() => props.onChange(props.rules.filter((_, j) => j !== i))}><Trash2 aria-label="Удалить" /></button>
            </div>
            <div className="item-body">
              {def?.args === 'index' && (
                <div className="row"><span className="muted">объект №</span><NumInput value={Number(arg ?? 0) + 1} int min={1} width={56} onChange={n => upd(i, { args: [String((n ?? 1) - 1), ...(r.args?.slice(1) ?? [])] })} />
                  {r.args?.[1] !== undefined && <span className="muted">в зоне <code>{String(r.args[1])}</code></span>}</div>
              )}
              {def?.args === 'connection' && <Combo value={arg} options={props.connections ?? []} placeholder="имя связи" onChange={a => upd(i, { args: [a] })} />}
              {def?.args === 'content' && <Combo value={arg} options={props.contentNames ?? []} placeholder="имя объекта наполнения" onChange={a => upd(i, { args: [a] })} />}
              {def?.args === 'sid' && <Combo value={arg} options={props.sids ?? []} placeholder="sid объекта" onChange={a => upd(i, { args: [a] })} />}
              {!def && <span className="help">Неизвестный тип правила — аргументы: <code>{JSON.stringify(r.args)}</code></span>}
              <div className="row">
                <span className="muted" title="Желаемое расстояние в долях зоны: 0 — вплотную, 1 — как можно дальше">дистанция</span>
                {useRange ? (
                  <>
                    <NumInput value={r.targetMin} step={0.05} min={0} max={1} width={64} onChange={n => upd(i, { targetMin: n ?? 0 })} />
                    <span className="muted">–</span>
                    <NumInput value={r.targetMax} step={0.05} min={0} max={1} width={64} onChange={n => upd(i, { targetMax: n ?? 0 })} />
                  </>
                ) : (
                  <NumInput value={r.target} step={0.05} min={0} max={1} width={64} onChange={n => upd(i, { target: n ?? 0 })} />
                )}
                <span className="muted" title="Важность правила относительно других">вес</span>
                <NumInput value={r.weight} int min={0} width={52} onChange={n => upd(i, { weight: n ?? 1 })} />
              </div>
            </div>
          </div>
        )
      })}
      <div className="add-row">
        <button type="button" className="btn small" onClick={() => props.onChange([...props.rules, { type: 'Road', args: [], targetMin: 0.0, targetMax: 0.3, weight: 1 }])}><Plus aria-hidden />Правило размещения</button>
      </div>
    </div>
  )
}

export function MoveButtons(props: { index: number; count: number; onMove: (to: number) => void; onDelete: () => void; what: string }) {
  return (
    <>
      <button type="button" className="btn icon small" title="Выше" disabled={props.index === 0} onClick={() => props.onMove(props.index - 1)}><ArrowUp aria-label="Выше" /></button>
      <button type="button" className="btn icon small" title="Ниже" disabled={props.index >= props.count - 1} onClick={() => props.onMove(props.index + 1)}><ArrowDown aria-label="Ниже" /></button>
      <button type="button" className="btn icon small" title={'Удалить ' + props.what} onClick={props.onDelete}><Trash2 aria-label="Удалить" /></button>
    </>
  )
}
