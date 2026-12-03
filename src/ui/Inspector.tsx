import { useMemo, useState } from 'react'
import { Copy, Trash2, ArrowLeftRight, Plus, Route } from 'lucide-react'
import type { Draft } from 'immer'
import { useEditor } from '../core/store'
import type { Connection, MainObject, Template, Variant, Zone } from '../core/types'
import { asList, asRuleList } from '../core/types'
import {
  addMainObject, addZone, autoRoads, deleteConnections, deleteMainObject, deleteZones, editConnection, editVariant, editZone,
  moveMainObject, renameConnection, renameZone, addConnection, copyZoneToVariant,
} from '../core/ops'
import { CONNECTION_TYPES, MAIN_OBJECT_TYPES, PLACEMENTS, ROLE_LABEL, zoneRole, PLAYER_LABEL, fmtNum } from '../core/model'
import { V, compositionHint, nameOf } from '../core/vocab'
import { ChipList, Combo, Field, NumInput, Section, Select, TextInput, Toggle, Help, Expert, NoEffect } from './fields'
import { MoveButtons, ReactionEditor, RoadsEditor, RulesEditor, Seg, SelectorEditor, TierGrid, TriBool } from './editors'
import { ExtraFields } from './ExtraFields'
import { saveScheme, loadScheme } from '../core/files'
import { issuesFor } from '../core/validate'

export function Inspector() {
  const doc = useEditor(s => s.doc)!
  const vi = useEditor(s => s.variant)
  const selection = useEditor(s => s.selection)
  useEditor(s => s.expert) // re-render the whole inspector when the detail level changes
  useEditor(s => s.captions)
  const v = doc.variants[vi]
  if (!v) return null
  if (selection?.kind === 'zone') {
    const z = v.zones.find(z => z.name === selection.name)
    if (z) return <ZoneInspector key={vi + ':' + z.name} z={z} v={v} doc={doc} />
  }
  if (selection?.kind === 'connection') {
    const c = v.connections[selection.index]
    if (c) return <ConnectionInspector key={vi + ':' + selection.index} c={c} index={selection.index} v={v} doc={doc} />
  }
  if (selection?.kind === 'multi') return <MultiInspector names={selection.zones} v={v} doc={doc} />
  return <VariantInspector v={v} doc={doc} />
}

// ====================================================================== zone

const ZONE_KNOWN = new Set(['name', 'size', 'layout', 'zoneBiome', 'contentBiome', 'metaObjectsBiome', 'mainObjects', 'crossroadsPosition', 'roads', 'mandatoryContent', 'contentCountLimits', 'guardedContentPool', 'unguardedContentPool', 'resourcesContentPool', 'guardedContentValue', 'guardedContentValuePerArea', 'unguardedContentValue', 'unguardedContentValuePerArea', 'resourcesValue', 'resourcesValuePerArea', 'randomHireEnableWeeklyUnitIncrement', 'randomHireEnableModificatorWeeklyUnitIncrement', 'randomHireInitialUnitIncrement', 'diplomacyModifier', 'guardReactionDistribution', 'guardMultiplier', 'guardRandomization', 'guardWeeklyIncrement', 'guardCutoffValue', 'encounterHolesSettings'])

function ZoneInspector({ z, v, doc }: { z: Zone; v: Variant; doc: Template }) {
  const role = zoneRole(z)
  const zones = v.zones.map(x => x.name)
  const set = <K extends keyof Zone>(k: K, val: Zone[K], label: string, c?: string) =>
    editZone(z.name, label, d => { if (val === undefined) delete d[k]; else (d as Record<string, unknown>)[k as string] = val }, c)
  const [renameErr, setRenameErr] = useState<string | null>(null)
  const zoneIssues = issuesFor(doc).filter(i => i.zone === z.name && i.variant === useEditor.getState().variant)
  const touching = v.connections.map((c, i) => ({ c, i })).filter(({ c }) => c.from === z.name || c.to === z.name)
  const contentNames = useMemo(() => {
    const sets = asList(z.mandatoryContent)
    return doc.mandatoryContent.filter(m => sets.includes(m.name)).flatMap(m => m.content.map(c => c.name).filter((n): n is string => !!n))
  }, [doc.mandatoryContent, z.mandatoryContent])
  const biomesLinked = JSON.stringify(z.zoneBiome) === JSON.stringify(z.contentBiome) && JSON.stringify(z.zoneBiome) === JSON.stringify(z.metaObjectsBiome)
  const [splitBiomes, setSplitBiomes] = useState(!biomesLinked)
  const limitSets = doc.contentCountLimits.map(l => l.name)
  const mandSets = doc.mandatoryContent.map(m => m.name)

  return (
    <div>
      <div className="insp-head">
        <div className="insp-kind">Зона · {ROLE_LABEL[role]}</div>
        <div className="insp-title">
          <TextInput value={z.name} invalid={!!renameErr} onChange={() => {}} onCommit={n => setRenameErr(renameZone(z.name, n))} />
        </div>
        {renameErr && <div className="field-msg err-text">{renameErr}</div>}
        <div className="insp-actions">
          <button className="btn small" onClick={() => { const n = addZone(z.name); if (n) useEditor.getState().select({ kind: 'zone', name: n }) }} title="Копия зоны (D)"><Copy aria-hidden />Копия</button>
          <button className="btn small danger" onClick={() => deleteZones([z.name])} title="Удалить зону и её связи (Del)"><Trash2 aria-hidden />Удалить</button>
          {doc.variants.length > 1 && (
            <Select value={undefined} placeholder="Копировать в вариант…" options={doc.variants.map((_, i) => ({ value: String(i), label: `Копировать в вариант ${i + 1}` })).filter(o => Number(o.value) !== useEditor.getState().variant)}
              onChange={t => { const r = copyZoneToVariant(z.name, Number(t)); useEditor.getState().notify(r) }} />
          )}
        </div>
        {zoneIssues.length > 0 && (
          <ul className="problems" style={{ padding: '6px 0 0' }}>
            {zoneIssues.map((i, k) => <li key={k} style={{ padding: '1px 0', cursor: 'default' }}><span className={'lvl ' + i.level}>{i.level === 'error' ? '!' : '•'}</span>{i.text.replace(`Зона «${z.name}»: `, '')}</li>)}
          </ul>
        )}
      </div>

      <Section title="Основное">
        <Field label="Подпись на карте" hint="Только для схемы в редакторе (например, «Ведьмина топь»). В файл шаблона не записывается">
          <TextInput value={useEditor.getState().captions[useEditor.getState().variant]?.[z.name] ?? ''} placeholder={z.name} onChange={() => {}}
            onCommit={c => useEditor.getState().setCaption(useEditor.getState().variant, z.name, c)} />
        </Field>
        <Field label="Размер" k="size" hint="Относительная доля площади карты: зоны делят карту пропорционально размеру">
          <NumInput value={z.size} step={0.05} min={0.05} onChange={(n, c) => set('size', n ?? 1, 'Размер зоны', c)} />
        </Field>
        <Field label="Ландшафт" k="layout" hint="Пресет генерации рельефа: препятствия, озёра, высоты. Редактируется в разделе «Ландшафт зон»">
          <Select value={z.layout} options={doc.zoneLayouts.map(l => l.name)} onChange={n => set('layout', n, 'Ландшафт зоны')} />
        </Field>
        <Field label="Связи" hint="Проходы, порталы и соседство с другими зонами">
          <span className="muted">{touching.length ? touching.map(({ c }) => (c.from === z.name ? c.to : c.from)).filter((x, i, a) => a.indexOf(x) === i).join(', ') : 'нет — потяните за край зоны на холсте'}</span>
        </Field>
      </Section>

      <Section title="Главные объекты" aside={<span className="pill">{z.mainObjects.length}</span>}>
        <Help>Города и стартовые замки. На них ссылаются по номеру дороги, биомы и фракции — при перестановке ссылки обновляются автоматически.</Help>
        <div className="items">
          {z.mainObjects.map((o, i) => (
            <MainObjectEditor key={i} o={o} i={i} z={z} v={v} doc={doc} />
          ))}
        </div>
        <div className="add-row">
          {MAIN_OBJECT_TYPES.map(t => (
            <button key={t.value} className="btn small" title={t.hint} onClick={() => addMainObject(z.name, t.value)}><Plus aria-hidden />{t.label}</button>
          ))}
        </div>
        {z.mainObjects.length > 0 && useEditor.getState().expert && (
          <Field label="Перекрёсток" k="crossroadsPosition" hint="Режим размещения перекрёстка дорог зоны. Во встроенных шаблонах почти всегда 0">
            <NumInput value={z.crossroadsPosition} int min={0} optional onChange={n => set('crossroadsPosition', n, 'Перекрёсток')} />
          </Field>
        )}
      </Section>

      <Section title="Биомы">
        <Toggle value={!splitBiomes} onChange={on => {
          setSplitBiomes(!on)
          if (on) editZone(z.name, 'Единый биом', d => { d.contentBiome = structuredClone(d.zoneBiome); d.metaObjectsBiome = structuredClone(d.zoneBiome) })
        }} label="Один биом для земли, объектов и декораций" />
        {!splitBiomes ? (
          <SelectorEditor kind="biome" value={z.zoneBiome} zones={zones} ownObjects={z.mainObjects.length} selfZone={z.name}
            onChange={s => editZone(z.name, 'Биом зоны', d => { d.zoneBiome = s; d.contentBiome = structuredClone(s); d.metaObjectsBiome = structuredClone(s) })} />
        ) : (
          <>
            <div className="subhead">Земля <code className="field-key">zoneBiome</code></div>
            <SelectorEditor kind="biome" value={z.zoneBiome} zones={zones} ownObjects={z.mainObjects.length} selfZone={z.name} onChange={s => set('zoneBiome', s, 'Биом земли')} />
            <div className="subhead">Объекты <code className="field-key">contentBiome</code></div>
            <SelectorEditor kind="biome" value={z.contentBiome} zones={zones} ownObjects={z.mainObjects.length} selfZone={z.name} onChange={s => set('contentBiome', s, 'Биом объектов')} />
            <div className="subhead">Декорации <code className="field-key">metaObjectsBiome</code></div>
            <SelectorEditor kind="biome" value={z.metaObjectsBiome} zones={zones} ownObjects={z.mainObjects.length} selfZone={z.name} onChange={s => set('metaObjectsBiome', s, 'Биом декораций')} />
          </>
        )}
      </Section>

      <Section title="Наполнение">
        <Field label="Обязательное" k="mandatoryContent" wide hint="Набор объектов, которые точно появятся в зоне (шахты, жилища, особые строения)">
          <ChipList value={asList(z.mandatoryContent)} options={mandSets} invalid={n => !mandSets.includes(n)} onChange={l => set('mandatoryContent', keepShape(z.mandatoryContent, l), 'Обязательное наполнение')} />
        </Field>
        <Field label="Лимиты" k="contentCountLimits" wide hint="Ограничения на количество объектов. Если наборов несколько, генератор выбирает один из них случайно">
          <ChipList value={asList(z.contentCountLimits)} options={limitSets} invalid={n => !limitSets.includes(n)} onChange={l => set('contentCountLimits', keepShape(z.contentCountLimits, l), 'Лимиты объектов')} />
        </Field>
        <div className="subhead">Бюджеты случайного наполнения</div>
        <Help>Итог = значение + на площадь × (свободные клетки ÷ 10).</Help>
        <BudgetRow label="Под охраной" vk="guardedContentValue" pk="guardedContentValuePerArea" z={z} />
        <BudgetRow label="Без охраны" vk="unguardedContentValue" pk="unguardedContentValuePerArea" z={z} />
        <BudgetRow label="Ресурсы" vk="resourcesValue" pk="resourcesValuePerArea" z={z} />
        <BudgetEstimate z={z} v={v} doc={doc} />
        <details className="sub-details">
        <summary className="subhead">Пулы — откуда берутся объекты</summary>
        <Field label="Под охраной" k="guardedContentPool" wide>
          <ChipList value={z.guardedContentPool ?? []} options={V.guardedPools()} hintOf={compositionHint} labelOf={nameOf} onChange={l => set('guardedContentPool', l, 'Пул охраняемого')} />
        </Field>
        <Field label="Без охраны" k="unguardedContentPool" wide>
          <ChipList value={z.unguardedContentPool ?? []} options={V.unguardedPools()} hintOf={compositionHint} labelOf={nameOf} onChange={l => set('unguardedContentPool', l, 'Пул без охраны')} />
        </Field>
        <Field label="Ресурсы" k="resourcesContentPool" wide>
          <ChipList value={z.resourcesContentPool ?? []} options={V.resourcePools()} hintOf={compositionHint} labelOf={nameOf} onChange={l => set('resourcesContentPool', l, 'Пул ресурсов')} />
        </Field>
        {(z.guardedContentPool ?? []).length > 0 && (
          <button className="btn small" onClick={() => set('unguardedContentPool', (z.guardedContentPool ?? []).map(p => p.replace('classic_template_pool_random_t', 'classic_template_pool_random_unguarded_t').replace('_guarded_', '_unguarded_')), 'Зеркальный пул')} title="Заполнить пул без охраны парными идентификаторами">
            Без охраны ← зеркально охраняемому
          </button>
        )}
        </details>
      </Section>

      <Section title="Охрана">
        <Field label="Множитель силы" k="guardMultiplier" hint="Сила охраны объектов зоны = ценность × множитель. На охрану проходов между зонами не влияет. Старты обычно 1.0, сокровищницы 1.6">
          <NumInput value={z.guardMultiplier} step={0.05} min={0} onChange={(n, c) => set('guardMultiplier', n, 'Множитель охраны', c)} optional />
        </Field>
        <Field label="Порог отсева" k="guardCutoffValue" hint="Охрана слабее этого значения не ставится">
          <NumInput value={z.guardCutoffValue} step={500} int min={0} onChange={(n, c) => set('guardCutoffValue', n, 'Порог охраны', c)} optional />
        </Field>
        <Field label="Рост в неделю" k="guardWeeklyIncrement" hint="На сколько охрана усиливается каждую неделю">
          <NumInput value={z.guardWeeklyIncrement} percent step={5} min={0} onChange={(n, c) => set('guardWeeklyIncrement', n, 'Рост охраны', c)} optional />
        </Field>
        <Expert>
          <Field label="Разброс силы" k="guardRandomization" hint="Случайное отклонение силы каждого отряда. Больше 25% ломает расстановку" warn={(z.guardRandomization ?? 0) > 0.25 ? 'Больше 25% — по тестам сообщества ломает расстановку' : undefined}>
            <NumInput value={z.guardRandomization} percent step={1} min={0} onChange={(n, c) => set('guardRandomization', n, 'Разброс охраны', c)} optional />
          </Field>
        </Expert>
        <Field label="Дипломатия" k="diplomacyModifier" hint="Насколько навык дипломатии действует на охрану зоны (−0.5 — обычно, −0.25 — слабее штраф)">
          <NumInput value={z.diplomacyModifier} step={0.05} min={-1} max={1} onChange={(n, c) => set('diplomacyModifier', n, 'Дипломатия', c)} optional />
        </Field>
        <div className="subhead">Нрав охраны <code className="field-key">guardReactionDistribution</code></div>
        <ReactionEditor value={z.guardReactionDistribution} onChange={(val, c) => set('guardReactionDistribution', val, 'Нрав охраны', c)} />
        {(useEditor.getState().expert || (z.encounterHolesSettings?.affectedEncounters ?? 0) > 0 || !!doc.gameRules.encounterHoles) && (<>
        <div className="subhead">Проходы в обход охраны <code className="field-key">encounterHolesSettings</code></div>
        {!doc.gameRules.encounterHoles && ((z.encounterHolesSettings?.affectedEncounters ?? 0) > 0) && (
          <p className="help warn-text">Глобальный флаг «обходные проходы» в правилах выключен — эти значения, вероятно, не действуют.</p>
        )}
        <Field label="Доля охраны с проходом" hint="Какая доля охраняемых объектов получает обходной проход">
          <NumInput value={z.encounterHolesSettings?.affectedEncounters} percent step={5} min={0} max={100}
            onChange={(n, c) => editZone(z.name, 'Обходные проходы', d => { d.encounterHolesSettings = { affectedEncounters: n ?? 0, twoHoleEncounters: d.encounterHolesSettings?.twoHoleEncounters ?? 0 } }, c)} />
        </Field>
        <Field label="Из них с двумя" hint="Доля из них, у которых два прохода">
          <NumInput value={z.encounterHolesSettings?.twoHoleEncounters} percent step={5} min={0} max={100}
            onChange={(n, c) => editZone(z.name, 'Обходные проходы', d => { d.encounterHolesSettings = { affectedEncounters: d.encounterHolesSettings?.affectedEncounters ?? 0, twoHoleEncounters: n ?? 0 } }, c)} />
        </Field>
        </>)}
      </Section>

      <Section title="Случайный найм — прирост" defaultOpen={false}>
        <Help>Случайные жилища существ 1–7 уровня в этой зоне: пополнение и стартовый запас по уровням.</Help>
        <TierGrid weekly={z.randomHireEnableWeeklyUnitIncrement} modif={z.randomHireEnableModificatorWeeklyUnitIncrement} initial={z.randomHireInitialUnitIncrement}
          onChange={(k, val, c) => editZone(z.name, 'Прирост найма', d => { (d as Record<string, unknown>)[k] = val }, c)} />
      </Section>

      <Section title="Дороги" aside={<span className="pill">{z.roads?.length ?? 0}</span>} defaultOpen={false}>
        <Help>Дорога соединяет две точки зоны: главный объект, проход связи, перекрёсток или объект наполнения.</Help>
        <RoadsEditor roads={z.roads ?? []} objects={z.mainObjects.map(o => MAIN_OBJECT_TYPES.find(t => t.value === o.type)?.label ?? o.type ?? '?')}
          connections={touching.map(({ c }) => c.name).filter((n): n is string => !!n)} contentNames={contentNames}
          onChange={r => set('roads', r, 'Дороги зоны')} />
        <div className="add-row">
          <button className="btn small" onClick={() => set('roads', [...(z.roads ?? []), { type: 'Stone', from: { type: 'MainObject', args: ['0'] }, to: { type: 'Connection', args: [touching[0]?.c.name ?? ''] } }], 'Новая дорога')}><Plus aria-hidden />Дорога</button>
          <button className="btn small" onClick={() => { if (!(z.roads ?? []).length || confirm('Заменить дороги зоны стандартным набором?')) autoRoads(z.name) }} title="От главного объекта к каждому проходу с дорогой"><Route aria-hidden />Проложить стандартно</button>
        </div>
      </Section>

      <ExtraFields obj={z} known={ZONE_KNOWN} onChange={(k, val) => editZone(z.name, `Поле ${k}`, d => { if (val === undefined) delete (d as Record<string, unknown>)[k]; else (d as Record<string, unknown>)[k] = val })} />
    </div>
  )
}

function BudgetRow({ label, vk, pk, z }: { label: string; vk: keyof Zone; pk: keyof Zone; z: Zone }) {
  return (
    <div className="field">
      <span className="field-label">{label}<code className="field-key">{String(vk)}</code></span>
      <div className="row">
        <NumInput value={z[vk] as number | undefined} step={5000} int min={0} onChange={(n, c) => editZone(z.name, label, d => { (d as Record<string, unknown>)[vk as string] = n ?? 0 }, c)} />
        <span className="muted" title="Добавка за площадь (на 10 свободных клеток)">+</span>
        <NumInput value={z[pk] as number | undefined} step={100} int min={0} width={78} onChange={(n, c) => editZone(z.name, label + ' (площадь)', d => { (d as Record<string, unknown>)[pk as string] = n ?? 0 }, c)} />
      </div>
    </div>
  )
}

/** Rough total budget: value + round(freeCells × perArea × 0.1); free cells estimated from size share and obstacle fill. */
function BudgetEstimate({ z, v, doc }: { z: Zone; v: Variant; doc: Template }) {
  const total = v.zones.reduce((a, x) => a + (x.size ?? 1), 0) || 1
  const cells = (doc.sizeX * doc.sizeZ * (z.size ?? 1)) / total
  const fill = doc.zoneLayouts.find(l => l.name === z.layout)?.obstaclesFill ?? 0.4
  const free = cells * (1 - fill)
  const est = (a?: number, p?: number) => (a ?? 0) + Math.round(free * (p ?? 0) * 0.1)
  const any = (z.guardedContentValuePerArea ?? 0) + (z.unguardedContentValuePerArea ?? 0) + (z.resourcesValuePerArea ?? 0) > 0
  return (
    <p className="help" title="Формула из разбора движка сообществом: значение + округл(свободные клетки × на площадь × 0.1). Свободные клетки оценены по доле размера зоны и плотности препятствий ландшафта.">
      Зона ≈ {fmtNum(Math.round(cells))} клеток{any ? <>, итого ≈ охрана {fmtNum(est(z.guardedContentValue, z.guardedContentValuePerArea))} · без охраны {fmtNum(est(z.unguardedContentValue, z.unguardedContentValuePerArea))} · ресурсы {fmtNum(est(z.resourcesValue, z.resourcesValuePerArea))}</> : null} <span className="muted">(оценка)</span>
    </p>
  )
}

/** A field written as a bare string in the file stays a string while it holds one value. */
function keepShape(orig: string[] | string | undefined, next: string[]): string[] | string {
  return typeof orig === 'string' && next.length === 1 ? next[0] : next
}

const OBJ_KNOWN = new Set(['type', 'spawn', 'owner', 'holdCityWinCon', 'placement', 'placementArgs', 'uniformPlacementAnchors', 'faction', 'buildingsConstructionSid', 'buildingsBanSid', 'initialUnitIncrement', 'enableWeeklyUnitIncrement', 'guardChance', 'guardValue', 'guardWeeklyIncrement', 'guardRandomization', 'removeGuardIfHasOwner', 'isKeyObject'])

function MainObjectEditor({ o, i, z, v, doc }: { o: MainObject; i: number; z: Zone; v: Variant; doc: Template }) {
  const [open, setOpen] = useState(z.mainObjects.length <= 2)
  const upd = (label: string, fn: (d: Draft<MainObject>) => void, c?: string) => editZone(z.name, label, dz => { const d = dz.mainObjects[i]; if (d) fn(d) }, c)
  const setK = (k: string, val: unknown, label: string, c?: string) => upd(label, d => { if (val === undefined) delete (d as Record<string, unknown>)[k]; else (d as Record<string, unknown>)[k] = val }, c)
  const players = doc.spawnInfos.map(s => s.spawn)
  const touching = v.connections.filter(c => (c.from === z.name || c.to === z.name) && c.name).map(c => c.name)
  const neighbours = [...new Set(v.connections.filter(c => c.from === z.name || c.to === z.name).map(c => (c.from === z.name ? c.to : c.from)))]
  const typeLabel = MAIN_OBJECT_TYPES.find(t => t.value === o.type)?.label ?? (o.type || 'пустой объект')
  const pa = o.placementArgs ?? []
  const tupleStart = o.placement === 'Connection' ? 1 : 0
  const tuple = pa.slice(tupleStart, tupleStart + 3)
  const hasTuple = tuple.length === 3
  const setTuple = (t: string[] | null) => {
    const head = o.placement === 'Connection' ? [pa[0] ?? touching[0] ?? ''] : o.placement === 'NearZone' ? [pa[0] ?? neighbours[0] ?? ''] : []
    setK('placementArgs', t ? [...head, ...t] : head.length ? head : undefined, 'Параметры размещения')
  }
  const summary = [o.spawn && PLAYER_LABEL(o.spawn), o.owner && 'владелец ' + PLAYER_LABEL(o.owner), PLACEMENTS.find(p => p.value === o.placement)?.label.toLowerCase(), o.guardValue ? 'охрана ' + fmtNum(o.guardValue) : null].filter(Boolean).join(' · ')

  return (
    <div className={'item' + (open ? '' : ' collapsed')}>
      <div className="item-head">
        <span className="n">№{i + 1}</span>
        <button className="btn small" style={{ flex: 1, justifyContent: 'flex-start', overflow: 'hidden' }} onClick={() => setOpen(!open)} aria-expanded={open}>
          <b style={{ color: 'var(--text-hi)' }}>{typeLabel}</b><span className="muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{summary}</span>
        </button>
        <MoveButtons index={i} count={z.mainObjects.length} onMove={to => moveMainObject(z.name, i, to)} onDelete={() => deleteMainObject(z.name, i)} what="объект" />
      </div>
      {open && (
        <div className="item-body">
          <Field label="Тип" k="type">
            <Select value={o.type} options={MAIN_OBJECT_TYPES} onChange={t => setK('type', t, 'Тип объекта')} />
          </Field>
          {o.type === 'Spawn' && (
            <Field label="Игрок" k="spawn">
              <Select value={o.spawn} options={players.map(p => ({ value: p, label: PLAYER_LABEL(p) }))} onChange={p => setK('spawn', p, 'Игрок старта')} />
            </Field>
          )}
          {o.type !== 'Spawn' && (
            <Field label="Владелец" k="owner" hint="Город с самого начала принадлежит игроку">
              <Select value={o.owner ?? ''} options={[{ value: '', label: 'нейтральный' }, ...players.map(p => ({ value: p, label: PLAYER_LABEL(p) }))]} onChange={p => setK('owner', p || undefined, 'Владелец города')} />
            </Field>
          )}
          {o.type !== 'AbandonedOutpost' && (
            <Field label="Фракция" k="faction" wide>
              {o.faction ? (
                <>
                  <SelectorEditor kind="faction" value={o.faction} zones={v.zones.map(x => x.name)} ownObjects={z.mainObjects.length} selfZone={z.name} onChange={s => setK('faction', s, 'Фракция')} />
                  <button className="btn small" onClick={() => setK('faction', undefined, 'Фракция по умолчанию')}>Убрать правило ({o.type === 'Spawn' ? 'фракция игрока' : 'случайная'})</button>
                </>
              ) : (
                <div className="row"><span className="muted">{o.type === 'Spawn' ? 'выбранная игроком' : 'случайная'}</span><button className="btn small" onClick={() => setK('faction', { type: 'FromList', args: [] }, 'Правило фракции')}>Задать правило</button></div>
              )}
            </Field>
          )}
          <Field label="Размещение" k="placement" wide>
            <Seg value={o.placement ?? 'Uniform'} options={PLACEMENTS} onChange={p => upd('Размещение', d => {
              d.placement = p
              if (p === 'Connection') d.placementArgs = [touching[0] ?? '']
              else if (p === 'NearZone') d.placementArgs = [neighbours[0] ?? '']
              else if (d.placementArgs && (o.placement === 'Connection' || o.placement === 'NearZone')) delete d.placementArgs
            })} />
          </Field>
          {o.placement === 'Connection' && (
            <Field label="Проход" hint="Связь этой зоны, у ворот которой стоит объект">
              <Select value={pa[0]} options={touching} onChange={c => setK('placementArgs', [c, ...pa.slice(1)], 'Проход для объекта')} />
            </Field>
          )}
          {o.placement === 'NearZone' && (
            <Field label="Соседняя зона">
              <Select value={pa[0]} options={neighbours} onChange={c => setK('placementArgs', [c, ...pa.slice(1)], 'Зона для объекта')} />
            </Field>
          )}
          {(o.placement === 'Uniform' || o.placement === 'Center' || o.placement === undefined || o.placement === 'Connection') && (
            <>
              <Toggle value={hasTuple} onChange={on => setTuple(on ? ['true', '0.7', '0'] : null)} label="Уточнить положение" title="Опорность, тяга к центру или краю и отступ от других объектов" />
              {hasTuple && (
                <div className="row" style={{ flexWrap: 'wrap' }}>
                  <Toggle value={tuple[0] === 'true'} onChange={b => setTuple([String(b), tuple[1], tuple[2]])} label="опорный" title="true — положение относительно зоны (обычно у первого объекта), false — относительно опорного объекта" />
                  <span className="muted" title="От −1 (к краю / подальше) до 1 (к центру / поближе)">тяга</span>
                  <NumInput value={Number(tuple[1])} step={0.1} min={-1} max={1} width={64} onChange={n => setTuple([tuple[0], formatArgNumber(n ?? 0, tuple[1]), tuple[2]])} />
                  <span className="muted" title="Минимальный отступ в клетках">отступ</span>
                  <NumInput value={Number(tuple[2])} int min={0} width={52} onChange={n => setTuple([tuple[0], tuple[1], String(n ?? 0)])} />
                </div>
              )}
            </>
          )}
          {o.uniformPlacementAnchors && (
            <Field label="Тянуться к зонам" k="uniformPlacementAnchors" wide>
              <ChipList value={o.uniformPlacementAnchors.map(a => a.zoneName ?? '')} options={v.zones.map(x => x.name)}
                onChange={l => setK('uniformPlacementAnchors', l.map(n => o.uniformPlacementAnchors!.find(a => a.zoneName === n) ?? { type: 'Zone', weight: 1.0, zoneName: n }), 'Якоря размещения')} />
              <Expert>
                {o.uniformPlacementAnchors.map((a, ai) => (
                  <div className="row" key={ai}><span className="muted" style={{ minWidth: 90 }}>вес «{a.zoneName}»</span>
                    <NumInput value={a.weight} step={0.1} min={0} width={70} onChange={(n, c) => setK('uniformPlacementAnchors', o.uniformPlacementAnchors!.map((x, xi) => (xi === ai ? { ...x, weight: n ?? 1 } : x)), 'Вес якоря', c)} /></div>
                ))}
              </Expert>
            </Field>
          )}
          {!o.uniformPlacementAnchors && (o.placement ?? 'Uniform') === 'Uniform' && (
            <button className="btn small" onClick={() => setK('uniformPlacementAnchors', [], 'Якоря размещения')} title="Сместить объект к границам указанных зон">+ Тянуться к зонам</button>
          )}
          {o.type !== 'GladiatorArena' && (
            <>
              <Field label="Застройка" k="buildingsConstructionSid" hint="Набор заранее построенных зданий">
                <Combo value={o.buildingsConstructionSid} options={V.construction()} onChange={s => setK('buildingsConstructionSid', s || undefined, 'Застройка')} placeholder="по умолчанию" />
              </Field>
              {(useEditor.getState().expert || o.buildingsBanSid) && <Field label="Запрет зданий" k="buildingsBanSid">
                <Combo value={o.buildingsBanSid} options={V.buildingsBan()} onChange={s => setK('buildingsBanSid', s || undefined, 'Запрет зданий')} placeholder="нет" />
              </Field>}
            </>
          )}
          <div className="subhead">Охрана объекта</div>
          <Field label="Шанс охраны" k="guardChance">
            <NumInput value={o.guardChance} percent step={10} min={0} max={100} optional onChange={(n, c) => setK('guardChance', n, 'Шанс охраны', c)} />
          </Field>
          <Field label="Сила" k="guardValue">
            <NumInput value={o.guardValue} step={1000} int min={0} optional onChange={(n, c) => setK('guardValue', n, 'Сила охраны', c)} />
          </Field>
          <Field label="Рост в неделю" k="guardWeeklyIncrement">
            <NumInput value={o.guardWeeklyIncrement} percent step={5} min={0} optional onChange={(n, c) => setK('guardWeeklyIncrement', n, 'Рост охраны', c)} />
          </Field>
          {(useEditor.getState().expert || o.guardRandomization !== undefined) && <Field label="Разброс" k="guardRandomization">
            <NumInput value={o.guardRandomization} percent step={5} min={0} optional placeholder="как у зоны" onChange={(n, c) => setK('guardRandomization', n, 'Разброс охраны', c)} />
          </Field>}
          <Field label="Без охраны у владельца" k="removeGuardIfHasOwner">
            <TriBool value={o.removeGuardIfHasOwner} defaultLabel="нет" onChange={b => setK('removeGuardIfHasOwner', b, 'Охрана у владельца')} />
          </Field>
          <div className="subhead">Особые флаги</div>
          <Toggle value={o.holdCityWinCon} onChange={b => setK('holdCityWinCon', b || undefined, 'Цель удержания')} label="Цель «удержать город»" title="Этот объект нужно удерживать для победы удержанием города" />
          {(useEditor.getState().expert || o.isKeyObject || o.enableWeeklyUnitIncrement || o.initialUnitIncrement !== undefined) && (<>
            <Toggle value={o.isKeyObject} onChange={b => setK('isKeyObject', b || undefined, 'Ключевой объект')} label="Ключевой объект зоны" title="Главный замок зоны, приоритетная цель для ИИ" />
            <Toggle value={o.enableWeeklyUnitIncrement} onChange={b => setK('enableWeeklyUnitIncrement', b || undefined, 'Прирост гарнизона')} label="Еженедельный прирост в городе" title="Гарнизон нейтрального города пополняется каждую неделю" />
            <Field label="Стартовый прирост" k="initialUnitIncrement">
              <NumInput value={o.initialUnitIncrement} int min={0} optional onChange={n => setK('initialUnitIncrement', n, 'Стартовый прирост')} />
            </Field>
          </>)}
          <ExtraFields obj={o} known={OBJ_KNOWN} compact onChange={(k, val) => setK(k, val, `Поле ${k}`)}
            suggestions={[
              { key: 'isStartCity', hint: 'Стартовый город (поле движка, во встроенных шаблонах нет)', value: true },
              { key: 'weekOneOnlyModificatorGrowth', hint: 'Модификаторы прироста только в первую неделю (поле движка)', value: true },
            ]} />
        </div>
      )}
    </div>
  )
}

/** Keeps "-0.8"-style strings; integers stay without a decimal like the built-ins ("-1", "1"). */
function formatArgNumber(n: number, prev: string): string {
  if (Number.isInteger(n) && !/\./.test(prev)) return String(n)
  return Number.isInteger(n) ? n.toFixed(1) : String(Number(n.toPrecision(6)))
}

// ====================================================================== connection

const CONN_KNOWN = new Set(['name', 'from', 'to', 'connectionType', 'simTurnSquad', 'portalPlacementRulesFrom', 'portalPlacementRulesTo', 'guardZone', 'guardValue', 'guardWeeklyIncrement', 'guardEscape', 'guardMatchGroup', 'guardRandomization', 'gatePlacement', 'road', 'length'])

function ConnectionInspector({ c, index, v }: { c: Connection; index: number; v: Variant; doc: Template }) {
  const zones = v.zones.map(z => z.name)
  const setK = (k: string, val: unknown, label: string, co?: string) => editConnection(index, label, d => { if (val === undefined) delete (d as Record<string, unknown>)[k]; else (d as Record<string, unknown>)[k] = val }, co)
  const [renameErr, setRenameErr] = useState<string | null>(null)
  const siblings = v.connections.map((x, i) => ({ x, i })).filter(({ x }) => [x.from, x.to].sort().join() === [c.from, c.to].sort().join())
  const type = CONNECTION_TYPES.find(t => t.value === c.connectionType)
  const isProx = c.connectionType === 'Proximity'
  const isPortal = c.connectionType === 'Portal'
  const connNames = v.connections.map(x => x.name).filter((n): n is string => !!n)
  const refs = useMemo(() => {
    if (!c.name) return 0
    let n = 0
    for (const z of v.zones) for (const r of z.roads ?? []) for (const s of [r.from, r.to]) if (s?.type === 'Connection' && s.args?.[0] === c.name) n++
    return n
  }, [v, c.name])

  return (
    <div>
      <div className="insp-head">
        <div className="insp-kind">Связь · {type?.label ?? c.connectionType}</div>
        <div className="insp-title">
          <TextInput value={c.name ?? ''} placeholder="без имени" invalid={!!renameErr} onChange={() => {}} onCommit={n => {
            if (!c.name) { setK('name', n || undefined, 'Имя связи'); return }
            setRenameErr(renameConnection(index, n))
          }} />
        </div>
        {renameErr && <div className="field-msg err-text">{renameErr}</div>}
        <div className="insp-actions">
          <button className="btn small" onClick={() => addConnection(c.from, c.to, c)} title="Ещё одна такая же связь — ещё один проход"><Copy aria-hidden />Копия</button>
          <button className="btn small" onClick={() => editConnection(index, 'Развернуть связь', d => { const f = d.from; d.from = d.to; d.to = f; const r = d.portalPlacementRulesFrom; d.portalPlacementRulesFrom = d.portalPlacementRulesTo; d.portalPlacementRulesTo = r; if (!d.portalPlacementRulesFrom) delete d.portalPlacementRulesFrom; if (!d.portalPlacementRulesTo) delete d.portalPlacementRulesTo })} title="Поменять местами «откуда» и «куда»"><ArrowLeftRight aria-hidden />Развернуть</button>
          <button className="btn small danger" onClick={() => deleteConnections([index])}><Trash2 aria-hidden />Удалить</button>
        </div>
        {siblings.length > 1 && (
          <div className="row" style={{ marginTop: 8, flexWrap: 'wrap', gap: 3 }} role="tablist" aria-label="Параллельные связи">
            <span className="muted" style={{ fontSize: 12 }}>Между этими зонами {siblings.length}:</span>
            {siblings.map(({ x, i }, k) => (
              <button key={i} role="tab" aria-selected={i === index} className={'btn small' + (i === index ? ' on' : '')} title={`${x.name ?? 'без имени'} · ${CONNECTION_TYPES.find(t => t.value === x.connectionType)?.label ?? x.connectionType}`}
                onClick={() => useEditor.getState().select({ kind: 'connection', index: i })}>{k + 1}{x.connectionType !== c.connectionType ? ' ' + (CONNECTION_TYPES.find(t => t.value === x.connectionType)?.label.toLowerCase() ?? '') : ''}</button>
            ))}
          </div>
        )}
      </div>

      <Section title="Связь">
        <Field label="Откуда" k="from"><Select value={c.from} options={zones} onChange={z => setK('from', z, 'Начало связи')} /></Field>
        <Field label="Куда" k="to"><Select value={c.to} options={zones} onChange={z => setK('to', z, 'Конец связи')} /></Field>
        <Field label="Тип" k="connectionType" wide>
          <Seg value={c.connectionType} options={CONNECTION_TYPES} onChange={t => editConnection(index, 'Тип связи', d => {
            d.connectionType = t
            if (t === 'Proximity') { delete d.road; delete d.guardWeeklyIncrement; delete d.guardEscape; delete d.simTurnSquad; delete d.guardValue }
            else if (d.guardValue === undefined) { d.guardValue = 15000; d.guardWeeklyIncrement = 0.1 }
            if (t !== 'Portal') { delete d.portalPlacementRulesFrom; delete d.portalPlacementRulesTo }
          })} />
        </Field>
        <Help>{type?.hint}{c.connectionType === 'Direct' || c.connectionType === 'Default' ? ' Если зоны не удастся сделать соседними, игра молча заменит проход порталом — частая жалоба игроков. Держите связанные зоны рядом и не перегружайте зону связями.' : ''}</Help>
        {(isProx || c.length !== undefined) && (
          <Field label="Дистанция" k="length" hint="Желаемое расстояние между зонами при раскладке (в «размерах зоны»; 0 — вплотную)">
            <NumInput value={c.length} step={0.25} min={0} optional onChange={(n, co) => setK('length', n, 'Дистанция', co)} />
          </Field>
        )}
      </Section>

      {(!isProx || c.guardValue !== undefined) && (
        <Section title="Охрана прохода">
          <Field label="Сила" k="guardValue" hint="Ценность армии охраны. 0 и меньше — без охраны">
            <NumInput value={c.guardValue} step={1000} int optional onChange={(n, co) => setK('guardValue', n, 'Охрана связи', co)} />
          </Field>
          <Field label="Рост в неделю" k="guardWeeklyIncrement">
            <NumInput value={c.guardWeeklyIncrement} percent step={5} min={0} optional placeholder="как у зоны" onChange={(n, co) => setK('guardWeeklyIncrement', n, 'Рост охраны', co)} />
          </Field>
          {(useEditor.getState().expert || c.guardRandomization !== undefined) && <Field label={<>Разброс <NoEffect /></>} k="guardRandomization">
            <NumInput value={c.guardRandomization} percent step={5} min={0} optional placeholder="как у зоны" onChange={(n, co) => setK('guardRandomization', n, 'Разброс охраны', co)} />
          </Field>}
          <Field label="Стража в зоне" k="guardZone" hint="Чьи настройки охраны (множитель, нрав) применяются к проходу">
            <Select value={c.guardZone ?? ''} options={[{ value: '', label: 'по умолчанию' }, { value: c.from, label: c.from }, { value: c.to, label: c.to }, ...(c.guardZone && c.guardZone !== c.from && c.guardZone !== c.to ? [{ value: c.guardZone, label: c.guardZone + (zones.includes(c.guardZone) ? '' : ' (нет такой зоны)') }] : [])]}
              onChange={z => setK('guardZone', z || undefined, 'Зона стражи')} />
          </Field>
          <Field label="Группа равенства" k="guardMatchGroup" hint="Связи одной группы получают одинаковую охрану — для честности между игроками">
            <Combo value={c.guardMatchGroup} options={V.guardMatchGroups()} placeholder="нет" onChange={g => setK('guardMatchGroup', g || undefined, 'Группа охраны')} />
          </Field>
          <Field label="Охрана может сбежать" k="guardEscape">
            <TriBool value={c.guardEscape} defaultLabel="да" onChange={b => setK('guardEscape', b, 'Бегство охраны')} />
          </Field>
          {(useEditor.getState().expert || c.gatePlacement) && <Field label="Ворота" k="gatePlacement" hint="Где на общей границе стоит проход">
            <Select value={c.gatePlacement ?? ''} options={[{ value: '', label: 'по умолчанию' }, { value: 'Center', label: 'посередине границы' }]} onChange={g => setK('gatePlacement', g || undefined, 'Ворота')} />
          </Field>}
          <Help>Охрана проходов всегда нападает: нрав и множитель охраны зоны на неё не действуют.</Help>
        </Section>
      )}

      {!isProx && (
        <Section title="Дороги">
          {c.name ? <Help>Дорог зон к этому проходу: {refs}. Прокладываются в инспекторе зоны, раздел «Дороги».</Help> : <Help>У связи нет имени — дороги зон не могут к ней вести.</Help>}
          {(useEditor.getState().expert || c.road !== undefined || c.simTurnSquad) && (<>
            <Field label={<>Дорога через проход <NoEffect /></>} k="road">
              <TriBool value={c.road} defaultLabel="да" onChange={b => setK('road', b, 'Дорога')} />
            </Field>
            <div className="row"><Toggle value={c.simTurnSquad} onChange={b => setK('simTurnSquad', b || undefined, 'Граница одновременных ходов')} label="Граница одновременных ходов" title="Охрана на рубеже между территориями игроков" /><NoEffect /></div>
          </>)}
        </Section>
      )}

      {isPortal && (
        <Section title="Порталы">
          <div className="subhead">Портал в зоне «{c.from}»</div>
          <RulesEditor rules={asRuleList(c.portalPlacementRulesFrom)} connections={connNames} onChange={r => setK('portalPlacementRulesFrom', r.length ? r : undefined, 'Правила портала')} />
          <div className="subhead">Портал в зоне «{c.to}»</div>
          <RulesEditor rules={asRuleList(c.portalPlacementRulesTo)} connections={connNames} onChange={r => setK('portalPlacementRulesTo', r.length ? r : undefined, 'Правила портала')} />
        </Section>
      )}

      <ExtraFields obj={c} known={CONN_KNOWN} onChange={(k, val) => setK(k, val, `Поле ${k}`)}
        suggestions={[
          { key: 'portalFromEnabled', hint: 'Портал со стороны «откуда» (поле движка)', value: true },
          { key: 'portalToEnabled', hint: 'Портал со стороны «куда» (поле движка)', value: true },
          { key: 'guardReaction', hint: 'Нрав охраны прохода (поле движка)', value: 0 },
          { key: 'gatePlacementArgs', hint: 'Параметры размещения ворот (поле движка)', value: [] },
        ]} />
    </div>
  )
}

// ====================================================================== multi-selection

const BULK_FIELDS: { k: keyof Zone; label: string; step: number; percent?: boolean; int?: boolean }[] = [
  { k: 'size', label: 'Размер', step: 0.05 },
  { k: 'guardedContentValue', label: 'Ценность под охраной', step: 5000, int: true },
  { k: 'unguardedContentValue', label: 'Ценность без охраны', step: 5000, int: true },
  { k: 'resourcesValue', label: 'Ценность ресурсов', step: 5000, int: true },
  { k: 'guardMultiplier', label: 'Множитель охраны', step: 0.05 },
  { k: 'guardCutoffValue', label: 'Порог охраны', step: 500, int: true },
  { k: 'guardWeeklyIncrement', label: 'Рост охраны', step: 5, percent: true },
  { k: 'diplomacyModifier', label: 'Дипломатия', step: 0.05 },
]

function MultiInspector({ names, v, doc }: { names: string[]; v: Variant; doc: Template }) {
  const zs = v.zones.filter(z => names.includes(z.name))
  const common = <K extends keyof Zone>(k: K) => { const vals = zs.map(z => JSON.stringify(z[k])); return vals.every(x => x === vals[0]) ? zs[0]?.[k] : undefined }
  const setAll = (k: keyof Zone, val: unknown, label: string, c?: string) => editVariant(label, dv => { for (const z of dv.zones) if (names.includes(z.name)) (z as Record<string, unknown>)[k as string] = val }, c)
  return (
    <div>
      <div className="insp-head">
        <div className="insp-kind">Выделено зон: {zs.length}</div>
        <div className="muted" style={{ fontSize: 12 }}>{names.join(', ')}</div>
        <div className="insp-actions">
          <button className="btn small danger" onClick={() => { if (confirm(`Удалить ${zs.length} зон вместе с их связями?`)) deleteZones(names) }}><Trash2 aria-hidden />Удалить</button>
        </div>
      </div>
      <Section title="Изменить все сразу">
        <Help>Пустое поле — у зон разные значения. Новое значение запишется во все выделенные зоны.</Help>
        {BULK_FIELDS.map(f => (
          <Field key={String(f.k)} label={f.label} k={String(f.k)}>
            <NumInput value={common(f.k) as number | undefined} step={f.step} percent={f.percent} int={f.int} optional placeholder="разные"
              onChange={(n, c) => n !== undefined && setAll(f.k, n, f.label, c)} />
          </Field>
        ))}
        <Field label="Ландшафт" k="layout">
          <Select value={common('layout') as string | undefined} placeholder="разные" options={doc.zoneLayouts.map(l => l.name)} onChange={n => setAll('layout', n, 'Ландшафт')} />
        </Field>
      </Section>
    </div>
  )
}

// ====================================================================== nothing selected: variant settings

const VARIANT_KNOWN = new Set(['orientation', 'border', 'river', 'zones', 'connections'])

function VariantInspector({ v, doc }: { v: Variant; doc: Template }) {
  const vi = useEditor(s => s.variant)
  const o = v.orientation ?? ({} as Variant['orientation'])
  const b = v.border ?? ({} as Variant['border'])
  const setO = (k: string, val: unknown, label: string, c?: string) => editVariant(label, d => { (d.orientation as Record<string, unknown>)[k] = val }, c)
  const setB = (k: string, val: unknown, label: string, c?: string) => editVariant(label, d => { (d.border as Record<string, unknown>)[k] = val }, c)
  const zones = v.zones.map(z => z.name)
  return (
    <div>
      <div className="insp-head">
        <div className="insp-kind">Вариант {vi + 1} из {doc.variants.length}</div>
        <div className="muted" style={{ fontSize: 12 }}>{v.zones.length} зон · {v.connections.length} связей. Выберите зону или связь на карте, чтобы изменить её.</div>
      </div>
      <div className="insp-empty" style={{ paddingTop: 10, paddingBottom: 6 }}>
        <ul>
          <li>Двойной щелчок по пустому месту — новая зона.</li>
          <li>Потяните от края зоны к другой — новая связь.</li>
          <li><kbd>Shift</kbd> + рамка — выделить несколько зон и править их вместе.</li>
        </ul>
      </div>
      <Section title="Схема в редакторе">
        <Help>Положения зон и подписи («Ведьмина топь» вместо технического имени) хранятся только в редакторе. Их можно сохранить отдельным файлом и передать вместе с шаблоном.</Help>
        <div className="add-row">
          <button className="btn small" onClick={() => saveScheme().then(n => n && useEditor.getState().notify('Схема сохранена: ' + n))}>Сохранить схему…</button>
          <button className="btn small" onClick={() => loadScheme().then(n => n && useEditor.getState().notify('Схема загружена: ' + n)).catch(e => useEditor.getState().notify((e as Error).message, 'error'))}>Загрузить схему…</button>
        </div>
      </Section>
      <Section title="Поворот карты" defaultOpen={false}>
        <Help>Как граф зон поворачивается при укладке на квадратную карту.</Help>
        <Field label="Режим" k="mode">
          <Select value={o.mode} options={[{ value: 'MinimalBoundingSquare', label: 'Вписать в квадрат' }, { value: 'BoundingCircle', label: 'Вписать в круг' }]} onChange={m => setO('mode', m, 'Режим поворота')} />
        </Field>
        <Field label="Опорная зона" k="zeroAngleZone" warn={o.zeroAngleZone && !zones.includes(o.zeroAngleZone) ? 'Такой зоны нет' : undefined}>
          <Select value={o.zeroAngleZone} options={zones} onChange={z => setO('zeroAngleZone', z, 'Опорная зона')} />
        </Field>
        <Field label="Базовый угол" k="baseAngleMin…Max">
          <div className="row">
            <NumInput value={o.baseAngleMin} int min={0} max={360} suffix="°" onChange={(n, c) => setO('baseAngleMin', n ?? 0, 'Угол', c)} />
            <span className="muted">–</span>
            <NumInput value={o.baseAngleMax} int min={0} max={360} suffix="°" onChange={(n, c) => setO('baseAngleMax', n ?? 0, 'Угол', c)} />
          </div>
        </Field>
        <Field label="Случайный поворот" k="randomAngleAmplitude / Step">
          <div className="row">
            <NumInput value={o.randomAngleAmplitude} int min={0} max={360} suffix="°" onChange={(n, c) => setO('randomAngleAmplitude', n ?? 0, 'Случайный поворот', c)} />
            <span className="muted">шаг</span>
            <NumInput value={o.randomAngleStep} int min={0} max={360} suffix="°" onChange={(n, c) => setO('randomAngleStep', n ?? 0, 'Шаг поворота', c)} />
          </div>
        </Field>
      </Section>
      <Section title="Край карты" defaultOpen={false}>
        <Field label="Скругление углов" k="cornerRadius"><NumInput value={b.cornerRadius} step={0.05} min={0} max={1} onChange={(n, c) => setB('cornerRadius', n ?? 0, 'Скругление', c)} /></Field>
        <Field label="Полоса препятствий" k="obstaclesWidth"><NumInput value={b.obstaclesWidth} int min={0} suffix="кл." onChange={(n, c) => setB('obstaclesWidth', n ?? 0, 'Полоса препятствий', c)} /></Field>
        <Expert><NoiseEditor label="Шум препятствий" value={b.obstaclesNoise} onChange={(val, c) => setB('obstaclesNoise', val, 'Шум препятствий', c)} /></Expert>
        <Field label="Полоса воды" k="waterWidth"><NumInput value={b.waterWidth} int min={0} suffix="кл." onChange={(n, c) => setB('waterWidth', n ?? 0, 'Полоса воды', c)} /></Field>
        <Expert><NoiseEditor label="Шум воды" value={b.waterNoise} onChange={(val, c) => setB('waterNoise', val, 'Шум воды', c)} /></Expert>
        <Field label="Тип воды" k="waterType">
          <Combo value={b.waterType} options={['water grass', 'water sand', 'water death', 'water snow', 'water fallen', 'water dirt', 'lava']} onChange={t => setB('waterType', t, 'Тип воды')} />
        </Field>
      </Section>
      <Section title="Реки" defaultOpen={false}>
        <Toggle value={v.river?.createRiverSystem} onChange={on => editVariant('Реки', d => { d.river = { ...(d.river ?? { tributarySpacing: 25 }), createRiverSystem: on } })} label="Создавать реки" />
        <Field label="Шаг притоков" k="tributarySpacing"><NumInput value={v.river?.tributarySpacing} int min={1} suffix="кл." onChange={(n, c) => editVariant('Шаг притоков', d => { d.river = { ...(d.river ?? { createRiverSystem: true }), tributarySpacing: n ?? 25 } }, c)} /></Field>
      </Section>
      <ExtraFields obj={v} known={VARIANT_KNOWN} onChange={(k, val) => editVariant(`Поле ${k}`, d => { if (val === undefined) delete (d as Record<string, unknown>)[k]; else (d as Record<string, unknown>)[k] = val })} />
    </div>
  )
}

function NoiseEditor({ label, value, onChange }: { label: string; value: { amp: number; freq: number }[] | undefined; onChange: (v: { amp: number; freq: number }[], c: string) => void }) {
  const list = value ?? []
  return (
    <Field label={label} wide hint="Октавы шума, делающие край неровным: амплитуда и частота">
      <div style={{ display: 'grid', gap: 4 }}>
        {list.map((n, i) => (
          <div className="row" key={i}>
            <span className="muted">амп.</span><NumInput value={n.amp} step={0.25} min={0} width={70} onChange={(x, c) => onChange(list.map((y, j) => (j === i ? { ...y, amp: x ?? 0 } : y)), c)} />
            <span className="muted">част.</span><NumInput value={n.freq} int min={0} width={60} onChange={(x, c) => onChange(list.map((y, j) => (j === i ? { ...y, freq: x ?? 0 } : y)), c)} />
            <button className="btn icon small" title="Убрать октаву" onClick={() => onChange(list.filter((_, j) => j !== i), 'del')}><Trash2 aria-label="Убрать" /></button>
          </div>
        ))}
        <div><button className="btn small" onClick={() => onChange([...list, { amp: 1, freq: 12 }], 'add')}><Plus aria-hidden />Октава</button></div>
      </div>
    </Field>
  )
}
