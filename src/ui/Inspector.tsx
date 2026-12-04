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
import { CONNECTION_TYPES, MAIN_OBJECT_TYPES, PLACEMENTS, ROLE_LABEL, zoneRole, PLAYER_LABEL, fmtNum, REACTIONS } from '../core/model'
import { V, compositionHint, nameOf } from '../core/vocab'
import { ChipList, Combo, Field, NumInput, Section, Select, TextInput, Toggle, Help, Expert, NoEffect } from './fields'
import { MoveButtons, ReactionEditor, RoadsEditor, RulesEditor, Seg, SelectorEditor, TierGrid, TriBool } from './editors'
import { ExtraFields } from './ExtraFields'
import { saveScheme, loadScheme } from '../core/files'
import { issuesFor } from '../core/validate'
import { tr, trn } from '../i18n'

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
        <div className="insp-kind">{tr("Зона · {0}", [ROLE_LABEL[role]])}</div>
        <div className="insp-title">
          <TextInput value={z.name} invalid={!!renameErr} onChange={() => {}} onCommit={n => setRenameErr(renameZone(z.name, n))} />
        </div>
        {renameErr && <div className="field-msg err-text">{renameErr}</div>}
        <div className="insp-actions">
          <button className="btn small" onClick={() => { const n = addZone(z.name); if (n) useEditor.getState().select({ kind: 'zone', name: n }) }} title={tr("Копия зоны (D)")}><Copy aria-hidden />{tr("Копия")}</button>
          <button className="btn small danger" onClick={() => deleteZones([z.name])} title={tr("Удалить зону и её связи (Del)")}><Trash2 aria-hidden />{tr("Удалить")}</button>
          {doc.variants.length > 1 && (
            <Select value={undefined} placeholder={tr("Копировать в вариант…")} options={doc.variants.map((_, i) => ({ value: String(i), label: tr("Копировать в вариант {0}", [i + 1]) })).filter(o => Number(o.value) !== useEditor.getState().variant)}
              onChange={t => { const r = copyZoneToVariant(z.name, Number(t)); useEditor.getState().notify(r) }} />
          )}
        </div>
        {zoneIssues.length > 0 && (
          <ul className="problems" style={{ padding: '6px 0 0' }}>
            {zoneIssues.map((i, k) => <li key={k} style={{ padding: '1px 0', cursor: 'default' }}><span className={'lvl ' + i.level}>{i.level === 'error' ? '!' : '•'}</span>{i.text.replace(tr("Зона «{0}»: ", [z.name]), '')}</li>)}
          </ul>
        )}
      </div>

      <Section title={tr("Основное")}>
        <Field label={tr("Подпись на карте")} hint={tr("Только для схемы в редакторе (например, «Ведьмина топь»). В файл шаблона не записывается")}>
          <TextInput value={useEditor.getState().captions[useEditor.getState().variant]?.[z.name] ?? ''} placeholder={z.name} onChange={() => {}}
            onCommit={c => useEditor.getState().setCaption(useEditor.getState().variant, z.name, c)} />
        </Field>
        <Field label={tr("Размер")} k="size" hint={tr("Относительная доля площади карты: зоны делят карту пропорционально размеру")}>
          <NumInput value={z.size} step={0.05} min={0.05} onChange={(n, c) => set('size', n ?? 1, tr("Размер зоны"), c)} />
        </Field>
        <Field label={tr("Ландшафт")} k="layout" hint={tr("Пресет генерации рельефа: препятствия, озёра, высоты. Редактируется в разделе «Ландшафт зон»")}>
          <Select value={z.layout} options={doc.zoneLayouts.map(l => l.name)} onChange={n => set('layout', n, tr("Ландшафт зоны"))} />
        </Field>
        <Field label={tr("Связи")} hint={tr("Проходы, порталы и соседство с другими зонами")}>
          <span className="muted">{touching.length ? touching.map(({ c }) => (c.from === z.name ? c.to : c.from)).filter((x, i, a) => a.indexOf(x) === i).join(', ') : tr("нет — потяните за край зоны на холсте")}</span>
        </Field>
      </Section>

      <Section title={tr("Главные объекты")} aside={<span className="pill">{z.mainObjects.length}</span>}>
        <Help>{tr("Города и стартовые замки. На них ссылаются по номеру дороги, биомы и фракции — при перестановке ссылки обновляются автоматически.")}</Help>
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
          <Field label={tr("Перекрёсток")} k="crossroadsPosition" hint={tr("Режим размещения перекрёстка дорог зоны. Во встроенных шаблонах почти всегда 0")}>
            <NumInput value={z.crossroadsPosition} int min={0} optional onChange={n => set('crossroadsPosition', n, tr("Перекрёсток"))} />
          </Field>
        )}
      </Section>

      <Section title={tr("Биомы")}>
        <Toggle value={!splitBiomes} onChange={on => {
          setSplitBiomes(!on)
          if (on) editZone(z.name, tr("Единый биом"), d => { d.contentBiome = structuredClone(d.zoneBiome); d.metaObjectsBiome = structuredClone(d.zoneBiome) })
        }} label={tr("Один биом для земли, объектов и декораций")} title={tr("Снимите, чтобы задать биом земли, объектов и декораций по отдельности")} />
        {!splitBiomes ? (
          <SelectorEditor kind="biome" value={z.zoneBiome} zones={zones} ownObjects={z.mainObjects.length} selfZone={z.name}
            onChange={s => editZone(z.name, tr("Биом зоны"), d => { d.zoneBiome = s; d.contentBiome = structuredClone(s); d.metaObjectsBiome = structuredClone(s) })} />
        ) : (
          <>
            <div className="subhead">{trn("Земля {0}", [<code className="field-key">zoneBiome</code>])}</div>
            <SelectorEditor kind="biome" value={z.zoneBiome} zones={zones} ownObjects={z.mainObjects.length} selfZone={z.name} onChange={s => set('zoneBiome', s, tr("Биом земли"))} />
            <div className="subhead">{trn("Объекты {0}", [<code className="field-key">contentBiome</code>])}</div>
            <SelectorEditor kind="biome" value={z.contentBiome} zones={zones} ownObjects={z.mainObjects.length} selfZone={z.name} onChange={s => set('contentBiome', s, tr("Биом объектов"))} />
            <div className="subhead">{trn("Декорации {0}", [<code className="field-key">metaObjectsBiome</code>])}</div>
            <SelectorEditor kind="biome" value={z.metaObjectsBiome} zones={zones} ownObjects={z.mainObjects.length} selfZone={z.name} onChange={s => set('metaObjectsBiome', s, tr("Биом декораций"))} />
          </>
        )}
      </Section>

      <Section title={tr("Наполнение")}>
        <Field label={tr("Обязательное")} k="mandatoryContent" wide hint={tr("Набор объектов, которые точно появятся в зоне (шахты, жилища, особые строения)")}>
          <ChipList value={asList(z.mandatoryContent)} options={mandSets} invalid={n => !mandSets.includes(n)} onChange={l => set('mandatoryContent', keepShape(z.mandatoryContent, l), tr("Обязательное наполнение"))} />
        </Field>
        <Field label={tr("Лимиты")} k="contentCountLimits" wide hint={tr("Ограничения на количество объектов. Если наборов несколько, генератор выбирает один из них случайно")}>
          <ChipList value={asList(z.contentCountLimits)} options={limitSets} invalid={n => !limitSets.includes(n)} onChange={l => set('contentCountLimits', keepShape(z.contentCountLimits, l), tr("Лимиты объектов"))} />
        </Field>
        <div className="subhead">{tr("Бюджеты случайного наполнения")}</div>
        <Help>{tr("Итог = значение + на площадь × (свободные клетки ÷ 10).")}</Help>
        <BudgetRow label={tr("Под охраной")} vk="guardedContentValue" pk="guardedContentValuePerArea" z={z} />
        <BudgetRow label={tr("Без охраны")} vk="unguardedContentValue" pk="unguardedContentValuePerArea" z={z} />
        <BudgetRow label={tr("Ресурсы")} vk="resourcesValue" pk="resourcesValuePerArea" z={z} />
        <BudgetEstimate z={z} v={v} doc={doc} />
        <details className="sub-details">
        <summary className="subhead">{tr("Пулы — откуда берутся объекты")}</summary>
        <Field label={tr("Под охраной")} k="guardedContentPool" wide hint={tr("Списки, из которых генератор набирает охраняемые объекты на бюджет «под охраной»")}>
          <ChipList value={z.guardedContentPool ?? []} options={V.guardedPools()} hintOf={compositionHint} labelOf={nameOf} onChange={l => set('guardedContentPool', l, tr("Пул охраняемого"))} />
        </Field>
        <Field label={tr("Без охраны")} k="unguardedContentPool" wide hint={tr("Списки объектов без охраны на бюджет «без охраны»")}>
          <ChipList value={z.unguardedContentPool ?? []} options={V.unguardedPools()} hintOf={compositionHint} labelOf={nameOf} onChange={l => set('unguardedContentPool', l, tr("Пул без охраны"))} />
        </Field>
        <Field label={tr("Ресурсы")} k="resourcesContentPool" wide hint={tr("Списки кучек ресурсов на бюджет ресурсов")}>
          <ChipList value={z.resourcesContentPool ?? []} options={V.resourcePools()} hintOf={compositionHint} labelOf={nameOf} onChange={l => set('resourcesContentPool', l, tr("Пул ресурсов"))} />
        </Field>
        {(z.guardedContentPool ?? []).length > 0 && (
          <button className="btn small" onClick={() => set('unguardedContentPool', (z.guardedContentPool ?? []).map(p => p.replace('classic_template_pool_random_t', 'classic_template_pool_random_unguarded_t').replace('_guarded_', '_unguarded_')), tr("Зеркальный пул"))} title={tr("Заполнить пул без охраны парными идентификаторами")}>{tr("Без охраны ← зеркально охраняемому")}</button>
        )}
        </details>
      </Section>

      <Section title={tr("Охрана")}>
        <Field label={tr("Множитель силы")} k="guardMultiplier" hint={tr("Сила охраны объектов зоны = ценность × множитель. На охрану проходов между зонами не влияет. Старты обычно 1.0, сокровищницы 1.6")}>
          <NumInput value={z.guardMultiplier} step={0.05} min={0} onChange={(n, c) => set('guardMultiplier', n, tr("Множитель охраны"), c)} optional />
        </Field>
        <Field label={tr("Порог отсева")} k="guardCutoffValue" hint={tr("Охрана слабее этого значения не ставится")}>
          <NumInput value={z.guardCutoffValue} step={500} int min={0} onChange={(n, c) => set('guardCutoffValue', n, tr("Порог охраны"), c)} optional />
        </Field>
        <Field label={tr("Рост в неделю")} k="guardWeeklyIncrement" hint={tr("На сколько охрана усиливается каждую неделю")}>
          <NumInput value={z.guardWeeklyIncrement} percent step={5} min={0} onChange={(n, c) => set('guardWeeklyIncrement', n, tr("Рост охраны"), c)} optional />
        </Field>
        <Expert>
          <Field label={tr("Разброс силы")} k="guardRandomization" hint={tr("Случайное отклонение силы каждого отряда. Больше 25% ломает расстановку")} warn={(z.guardRandomization ?? 0) > 0.25 ? tr("Больше 25% — по тестам сообщества ломает расстановку") : undefined}>
            <NumInput value={z.guardRandomization} percent step={1} min={0} onChange={(n, c) => set('guardRandomization', n, tr("Разброс охраны"), c)} optional />
          </Field>
        </Expert>
        <Field label={tr("Дипломатия")} k="diplomacyModifier" hint={tr("Насколько навык дипломатии действует на охрану зоны (−0.5 — обычно, −0.25 — слабее штраф)")}>
          <NumInput value={z.diplomacyModifier} step={0.05} min={-1} max={1} onChange={(n, c) => set('diplomacyModifier', n, tr("Дипломатия"), c)} optional />
        </Field>
        <div className="subhead">{trn("Нрав охраны {0}", [<code className="field-key">guardReactionDistribution</code>])}</div>
        <ReactionEditor value={z.guardReactionDistribution} onChange={(val, c) => set('guardReactionDistribution', val, tr("Нрав охраны"), c)} />
        {(useEditor.getState().expert || (z.encounterHolesSettings?.affectedEncounters ?? 0) > 0 || !!doc.gameRules.encounterHoles) && (<>
        <div className="subhead">{trn("Проходы в обход охраны {0}", [<code className="field-key">encounterHolesSettings</code>])}</div>
        {!doc.gameRules.encounterHoles && ((z.encounterHolesSettings?.affectedEncounters ?? 0) > 0) && (
          <p className="help warn-text">{tr("Глобальный флаг «обходные проходы» в правилах выключен — эти значения, вероятно, не действуют.")}</p>
        )}
        <Field label={tr("Доля охраны с проходом")} hint={tr("Какая доля охраняемых объектов получает обходной проход")}>
          <NumInput value={z.encounterHolesSettings?.affectedEncounters} percent step={5} min={0} max={100}
            onChange={(n, c) => editZone(z.name, tr("Обходные проходы"), d => { d.encounterHolesSettings = { affectedEncounters: n ?? 0, twoHoleEncounters: d.encounterHolesSettings?.twoHoleEncounters ?? 0 } }, c)} />
        </Field>
        <Field label={tr("Из них с двумя")} hint={tr("Доля из них, у которых два прохода")}>
          <NumInput value={z.encounterHolesSettings?.twoHoleEncounters} percent step={5} min={0} max={100}
            onChange={(n, c) => editZone(z.name, tr("Обходные проходы"), d => { d.encounterHolesSettings = { affectedEncounters: d.encounterHolesSettings?.affectedEncounters ?? 0, twoHoleEncounters: n ?? 0 } }, c)} />
        </Field>
        </>)}
      </Section>

      <Section title={tr("Случайный найм — прирост")} defaultOpen={false}>
        <Help>{tr("Случайные жилища существ 1–7 уровня в этой зоне: пополнение и стартовый запас по уровням.")}</Help>
        <TierGrid weekly={z.randomHireEnableWeeklyUnitIncrement} modif={z.randomHireEnableModificatorWeeklyUnitIncrement} initial={z.randomHireInitialUnitIncrement}
          onChange={(k, val, c) => editZone(z.name, tr("Прирост найма"), d => { (d as Record<string, unknown>)[k] = val }, c)} />
      </Section>

      <Section title={tr("Дороги")} aside={<span className="pill">{z.roads?.length ?? 0}</span>} defaultOpen={false}>
        <Help>{tr("Дорога соединяет две точки зоны: главный объект, проход связи, перекрёсток или объект наполнения.")}</Help>
        <RoadsEditor roads={z.roads ?? []} objects={z.mainObjects.map(o => MAIN_OBJECT_TYPES.find(t => t.value === o.type)?.label ?? o.type ?? '?')}
          connections={touching.map(({ c }) => c.name).filter((n): n is string => !!n)} contentNames={contentNames}
          onChange={r => set('roads', r, tr("Дороги зоны"))} />
        <div className="add-row">
          <button className="btn small" onClick={() => set('roads', [...(z.roads ?? []), { type: 'Stone', from: { type: 'MainObject', args: ['0'] }, to: { type: 'Connection', args: [touching[0]?.c.name ?? ''] } }], tr("Новая дорога"))}><Plus aria-hidden />{tr("Дорога")}</button>
          <button className="btn small" onClick={() => { if (!(z.roads ?? []).length || confirm(tr("Заменить дороги зоны стандартным набором?"))) autoRoads(z.name) }} title={tr("От главного объекта к каждому проходу с дорогой")}><Route aria-hidden />{tr("Проложить стандартно")}</button>
        </div>
      </Section>

      <ExtraFields obj={z} known={ZONE_KNOWN} onChange={(k, val) => editZone(z.name, tr("Поле {0}", [k]), d => { if (val === undefined) delete (d as Record<string, unknown>)[k]; else (d as Record<string, unknown>)[k] = val })} />
    </div>
  )
}

function BudgetRow({ label, vk, pk, z }: { label: string; vk: keyof Zone; pk: keyof Zone; z: Zone }) {
  return (
    <div className="field">
      <span className="field-label">{label}<code className="field-key">{String(vk)}</code></span>
      <div className="row">
        <NumInput value={z[vk] as number | undefined} step={5000} int min={0} onChange={(n, c) => editZone(z.name, label, d => { (d as Record<string, unknown>)[vk as string] = n ?? 0 }, c)} />
        <span className="muted" title={tr("Добавка за площадь (на 10 свободных клеток)")}>+</span>
        <NumInput value={z[pk] as number | undefined} step={100} int min={0} width={78} onChange={(n, c) => editZone(z.name, tr("{0} (площадь)", [label]), d => { (d as Record<string, unknown>)[pk as string] = n ?? 0 }, c)} />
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
    <p className="help" title={tr("Формула из разбора движка сообществом: значение + округл(свободные клетки × на площадь × 0.1). Свободные клетки оценены по доле размера зоны и плотности препятствий ландшафта.")}>{tr("Зона ≈ {0} клеток", [fmtNum(Math.round(cells))])}{any ? <>{tr(", итого ≈ охрана {0} · без охраны {1} · ресурсы {2}", [fmtNum(est(z.guardedContentValue, z.guardedContentValuePerArea)), fmtNum(est(z.unguardedContentValue, z.unguardedContentValuePerArea)), fmtNum(est(z.resourcesValue, z.resourcesValuePerArea))])}</> : null} <span className="muted">{tr("(оценка)")}</span>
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
  const typeLabel = MAIN_OBJECT_TYPES.find(t => t.value === o.type)?.label ?? (o.type || tr("пустой объект"))
  const pa = o.placementArgs ?? []
  const tupleStart = o.placement === 'Connection' ? 1 : 0
  const tuple = pa.slice(tupleStart, tupleStart + 3)
  const hasTuple = tuple.length === 3
  const setTuple = (t: string[] | null) => {
    const head = o.placement === 'Connection' ? [pa[0] ?? touching[0] ?? ''] : o.placement === 'NearZone' ? [pa[0] ?? neighbours[0] ?? ''] : []
    setK('placementArgs', t ? [...head, ...t] : head.length ? head : undefined, tr("Параметры размещения"))
  }
  const summary = [o.spawn && PLAYER_LABEL(o.spawn), o.owner && tr("владелец {0}", [PLAYER_LABEL(o.owner)]), PLACEMENTS.find(p => p.value === o.placement)?.label.toLowerCase(), o.guardValue ? tr("охрана {0}", [fmtNum(o.guardValue)]) : null].filter(Boolean).join(' · ')

  return (
    <div className={'item' + (open ? '' : ' collapsed')}>
      <div className="item-head">
        <span className="n">№{i + 1}</span>
        <button className="btn small" style={{ flex: 1, justifyContent: 'flex-start', overflow: 'hidden' }} onClick={() => setOpen(!open)} aria-expanded={open}>
          <b style={{ color: 'var(--text-hi)' }}>{typeLabel}</b><span className="muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{summary}</span>
        </button>
        <MoveButtons index={i} count={z.mainObjects.length} onMove={to => moveMainObject(z.name, i, to)} onDelete={() => deleteMainObject(z.name, i)} what={tr("объект")} />
      </div>
      {open && (
        <div className="item-body">
          <Field label={tr("Тип")} k="type">
            <Select value={o.type} options={MAIN_OBJECT_TYPES} onChange={t => setK('type', t, tr("Тип объекта"))} />
          </Field>
          {o.type === 'Spawn' && (
            <Field label={tr("Игрок")} k="spawn" hint={tr("Игрок, который начинает в этом замке")}>
              <Select value={o.spawn} options={players.map(p => ({ value: p, label: PLAYER_LABEL(p) }))} onChange={p => setK('spawn', p, tr("Игрок старта"))} />
            </Field>
          )}
          {o.type !== 'Spawn' && (
            <Field label={tr("Владелец")} k="owner" hint={tr("Город с самого начала принадлежит игроку")}>
              <Select value={o.owner ?? ''} options={[{ value: '', label: tr("нейтральный") }, ...players.map(p => ({ value: p, label: PLAYER_LABEL(p) }))]} onChange={p => setK('owner', p || undefined, tr("Владелец города"))} />
            </Field>
          )}
          {o.type !== 'AbandonedOutpost' && (
            <Field label={tr("Фракция")} k="faction" wide hint={tr("Правило выбора фракции замка. Без правила у старта — фракция игрока, у города — случайная")}>
              {o.faction ? (
                <>
                  <SelectorEditor kind="faction" value={o.faction} zones={v.zones.map(x => x.name)} ownObjects={z.mainObjects.length} selfZone={z.name} onChange={s => setK('faction', s, tr("Фракция"))} />
                  <button className="btn small" onClick={() => setK('faction', undefined, tr("Фракция по умолчанию"))}>{tr("Убрать правило ({0})", [o.type === 'Spawn' ? tr("фракция игрока") : tr("случайная")])}</button>
                </>
              ) : (
                <div className="row"><span className="muted">{o.type === 'Spawn' ? tr("выбранная игроком") : tr("случайная")}</span><button className="btn small" onClick={() => setK('faction', { type: 'FromList', args: [] }, tr("Правило фракции"))}>{tr("Задать правило")}</button></div>
              )}
            </Field>
          )}
          <Field label={tr("Размещение")} k="placement" wide hint={tr("Где в зоне ставится объект")}>
            <Seg value={o.placement ?? 'Uniform'} options={PLACEMENTS} onChange={p => upd(tr("Размещение"), d => {
              d.placement = p
              if (p === 'Connection') d.placementArgs = [touching[0] ?? '']
              else if (p === 'NearZone') d.placementArgs = [neighbours[0] ?? '']
              else if (d.placementArgs && (o.placement === 'Connection' || o.placement === 'NearZone')) delete d.placementArgs
            })} />
          </Field>
          {o.placement === 'Connection' && (
            <Field label={tr("Проход")} hint={tr("Связь этой зоны, у ворот которой стоит объект")}>
              <Select value={pa[0]} options={touching} onChange={c => setK('placementArgs', [c, ...pa.slice(1)], tr("Проход для объекта"))} />
            </Field>
          )}
          {o.placement === 'NearZone' && (
            <Field label={tr("Соседняя зона")} hint={tr("Объект встанет у границы с этой зоной. Зона должна быть соседней")}>
              <Select value={pa[0]} options={neighbours} onChange={c => setK('placementArgs', [c, ...pa.slice(1)], tr("Зона для объекта"))} />
            </Field>
          )}
          {(o.placement === 'Uniform' || o.placement === 'Center' || o.placement === undefined || o.placement === 'Connection') && (
            <>
              <Toggle value={hasTuple} onChange={on => setTuple(on ? ['true', '0.7', '0'] : null)} label={tr("Уточнить положение")} title={tr("Опорность, тяга к центру или краю и отступ от других объектов")} />
              {hasTuple && (
                <div className="row" style={{ flexWrap: 'wrap' }}>
                  <Toggle value={tuple[0] === 'true'} onChange={b => setTuple([String(b), tuple[1], tuple[2]])} label={tr("опорный")} title={tr("true — положение относительно зоны (обычно у первого объекта), false — относительно опорного объекта")} />
                  <span className="muted" title={tr("От −1 (к краю / подальше) до 1 (к центру / поближе)")}>{tr("тяга")}</span>
                  <NumInput value={Number(tuple[1])} step={0.1} min={-1} max={1} width={64} onChange={n => setTuple([tuple[0], formatArgNumber(n ?? 0, tuple[1]), tuple[2]])} />
                  <span className="muted" title={tr("Минимальный отступ в клетках")}>{tr("отступ")}</span>
                  <NumInput value={Number(tuple[2])} int min={0} width={52} onChange={n => setTuple([tuple[0], tuple[1], String(n ?? 0)])} />
                </div>
              )}
            </>
          )}
          {o.uniformPlacementAnchors && (
            <Field label={tr("Тянуться к зонам")} k="uniformPlacementAnchors" wide hint={tr("Случайная точка смещается к границам этих зон; вес — сила тяги")}>
              <ChipList value={o.uniformPlacementAnchors.map(a => a.zoneName ?? '')} options={v.zones.map(x => x.name)}
                onChange={l => setK('uniformPlacementAnchors', l.map(n => o.uniformPlacementAnchors!.find(a => a.zoneName === n) ?? { type: 'Zone', weight: 1.0, zoneName: n }), tr("Якоря размещения"))} />
              <Expert>
                {o.uniformPlacementAnchors.map((a, ai) => (
                  <div className="row" key={ai}><span className="muted" style={{ minWidth: 90 }}>{tr("вес «{0}»", [a.zoneName])}</span>
                    <NumInput value={a.weight} step={0.1} min={0} width={70} onChange={(n, c) => setK('uniformPlacementAnchors', o.uniformPlacementAnchors!.map((x, xi) => (xi === ai ? { ...x, weight: n ?? 1 } : x)), tr("Вес якоря"), c)} /></div>
                ))}
              </Expert>
            </Field>
          )}
          {!o.uniformPlacementAnchors && (o.placement ?? 'Uniform') === 'Uniform' && (
            <button className="btn small" onClick={() => setK('uniformPlacementAnchors', [], tr("Якоря размещения"))} title={tr("Сместить объект к границам указанных зон")}>{tr("+ Тянуться к зонам")}</button>
          )}
          {o.type !== 'GladiatorArena' && (
            <>
              <Field label={tr("Застройка")} k="buildingsConstructionSid" hint={tr("Набор заранее построенных зданий")}>
                <Combo value={o.buildingsConstructionSid} options={V.construction()} onChange={s => setK('buildingsConstructionSid', s || undefined, tr("Застройка"))} placeholder={tr("по умолчанию")} />
              </Field>
              {(useEditor.getState().expert || o.buildingsBanSid) && <Field label={tr("Запрет зданий")} k="buildingsBanSid" hint={tr("Список зданий, которые в этом городе нельзя построить (из данных игры)")}>
                <Combo value={o.buildingsBanSid} options={V.buildingsBan()} onChange={s => setK('buildingsBanSid', s || undefined, tr("Запрет зданий"))} placeholder={tr("нет")} />
              </Field>}
            </>
          )}
          <div className="subhead">{tr("Охрана объекта")}</div>
          <Field label={tr("Шанс охраны")} k="guardChance" hint={tr("Вероятность, что у объекта будет охрана")}>
            <NumInput value={o.guardChance} percent step={10} min={0} max={100} optional onChange={(n, c) => setK('guardChance', n, tr("Шанс охраны"), c)} />
          </Field>
          <Field label={tr("Сила")} k="guardValue" hint={tr("Ценность армии охраны объекта")}>
            <NumInput value={o.guardValue} step={1000} int min={0} optional onChange={(n, c) => setK('guardValue', n, tr("Сила охраны"), c)} />
          </Field>
          <Field label={tr("Рост в неделю")} k="guardWeeklyIncrement" hint={tr("На сколько охрана объекта усиливается каждую неделю")}>
            <NumInput value={o.guardWeeklyIncrement} percent step={5} min={0} optional onChange={(n, c) => setK('guardWeeklyIncrement', n, tr("Рост охраны"), c)} />
          </Field>
          {(useEditor.getState().expert || o.guardRandomization !== undefined) && <Field label={tr("Разброс")} k="guardRandomization" hint={tr("Случайное отклонение силы охраны. Пусто — как у зоны")}>
            <NumInput value={o.guardRandomization} percent step={5} min={0} optional placeholder={tr("как у зоны")} onChange={(n, c) => setK('guardRandomization', n, tr("Разброс охраны"), c)} />
          </Field>}
          <Field label={tr("Без охраны у владельца")} k="removeGuardIfHasOwner" hint={tr("Охрана снимается, если у объекта есть владелец. Ставят на стартах и городах игроков")}>
            <TriBool value={o.removeGuardIfHasOwner} defaultLabel={tr("нет")} onChange={b => setK('removeGuardIfHasOwner', b, tr("Охрана у владельца"))} />
          </Field>
          <div className="subhead">{tr("Особые флаги")}</div>
          <Toggle value={o.holdCityWinCon} onChange={b => setK('holdCityWinCon', b || undefined, tr("Цель удержания"))} label={tr("Цель «удержать город»")} title={tr("Этот объект нужно удерживать для победы удержанием города")} />
          {(useEditor.getState().expert || o.isKeyObject || o.enableWeeklyUnitIncrement || o.initialUnitIncrement !== undefined) && (<>
            <Toggle value={o.isKeyObject} onChange={b => setK('isKeyObject', b || undefined, tr("Ключевой объект"))} label={tr("Ключевой объект зоны")} title={tr("Главный замок зоны, приоритетная цель для ИИ")} />
            <Toggle value={o.enableWeeklyUnitIncrement} onChange={b => setK('enableWeeklyUnitIncrement', b || undefined, tr("Прирост гарнизона"))} label={tr("Еженедельный прирост в городе")} title={tr("Гарнизон нейтрального города пополняется каждую неделю")} />
            <Field label={tr("Стартовый прирост")} k="initialUnitIncrement" hint={tr("Начальный прирост гарнизона города. Во встроенных шаблонах встречается одно значение — 2, у центральных городов")}>
              <NumInput value={o.initialUnitIncrement} int min={0} optional onChange={n => setK('initialUnitIncrement', n, tr("Стартовый прирост"))} />
            </Field>
          </>)}
          <ExtraFields obj={o} known={OBJ_KNOWN} compact onChange={(k, val) => setK(k, val, tr("Поле {0}", [k]))}
            suggestions={[
              { key: 'isStartCity', label: tr("Стартовый город"), hint: tr("Стартовый город (поле движка, во встроенных шаблонах нет)"), value: true },
              { key: 'weekOneOnlyModificatorGrowth', label: tr("Модификаторы прироста только в 1-ю неделю"), hint: tr("Модификаторы прироста только в первую неделю (поле движка)"), value: true },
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

/** The engine's guard reactions, in the order of REACTIONS. */
const REACTION_IDS = ['Aggressive', 'Negative', 'Common', 'Friendly', 'Peaceful', 'Docile']
const CONN_KNOWN = new Set(['name', 'from', 'to', 'connectionType', 'simTurnSquad', 'portalPlacementRulesFrom', 'portalPlacementRulesTo', 'guardZone', 'guardValue', 'guardWeeklyIncrement', 'guardEscape', 'guardMatchGroup', 'guardRandomization', 'gatePlacement', 'gatePlacementArgs', 'road', 'length'])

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
        <div className="insp-kind">{tr("Связь · {0}", [type?.label ?? c.connectionType])}</div>
        <div className="insp-title">
          <TextInput value={c.name ?? ''} placeholder={tr("без имени")} invalid={!!renameErr} onChange={() => {}} onCommit={n => {
            if (!c.name) { setK('name', n || undefined, tr("Имя связи")); return }
            setRenameErr(renameConnection(index, n))
          }} />
        </div>
        {renameErr && <div className="field-msg err-text">{renameErr}</div>}
        <div className="insp-actions">
          <button className="btn small" onClick={() => addConnection(c.from, c.to, c)} title={tr("Ещё одна такая же связь — ещё один проход")}><Copy aria-hidden />{tr("Копия")}</button>
          <button className="btn small" onClick={() => editConnection(index, tr("Развернуть связь"), d => { const f = d.from; d.from = d.to; d.to = f; const r = d.portalPlacementRulesFrom; d.portalPlacementRulesFrom = d.portalPlacementRulesTo; d.portalPlacementRulesTo = r; if (!d.portalPlacementRulesFrom) delete d.portalPlacementRulesFrom; if (!d.portalPlacementRulesTo) delete d.portalPlacementRulesTo })} title={tr("Поменять местами «откуда» и «куда»")}><ArrowLeftRight aria-hidden />{tr("Развернуть")}</button>
          <button className="btn small danger" onClick={() => deleteConnections([index])}><Trash2 aria-hidden />{tr("Удалить")}</button>
        </div>
        {siblings.length > 1 && (
          <div className="row" style={{ marginTop: 8, flexWrap: 'wrap', gap: 3 }} role="tablist" aria-label={tr("Параллельные связи")}>
            <span className="muted" style={{ fontSize: 12 }}>{tr("Между этими зонами {0}:", [siblings.length])}</span>
            {siblings.map(({ x, i }, k) => (
              <button key={i} role="tab" aria-selected={i === index} className={'btn small' + (i === index ? ' on' : '')} title={`${x.name ?? tr("без имени")} · ${CONNECTION_TYPES.find(t => t.value === x.connectionType)?.label ?? x.connectionType}`}
                onClick={() => useEditor.getState().select({ kind: 'connection', index: i })}>{k + 1}{x.connectionType !== c.connectionType ? ' ' + (CONNECTION_TYPES.find(t => t.value === x.connectionType)?.label.toLowerCase() ?? '') : ''}</button>
            ))}
          </div>
        )}
      </div>

      <Section title={tr("Связь")}>
        <Field label={tr("Откуда")} k="from"><Select value={c.from} options={zones} onChange={z => setK('from', z, tr("Начало связи"))} /></Field>
        <Field label={tr("Куда")} k="to"><Select value={c.to} options={zones} onChange={z => setK('to', z, tr("Конец связи"))} /></Field>
        <Field label={tr("Тип")} k="connectionType" wide>
          <Seg value={c.connectionType} options={CONNECTION_TYPES} onChange={t => editConnection(index, tr("Тип связи"), d => {
            d.connectionType = t
            if (t === 'Proximity') { delete d.road; delete d.guardWeeklyIncrement; delete d.guardEscape; delete d.simTurnSquad; delete d.guardValue }
            else if (d.guardValue === undefined) { d.guardValue = 15000; d.guardWeeklyIncrement = 0.1 }
            if (t !== 'Portal') { delete d.portalPlacementRulesFrom; delete d.portalPlacementRulesTo }
          })} />
        </Field>
        <Help>{type?.hint}{c.connectionType === 'Direct' || c.connectionType === 'Default' ? (/[.!?。]$/.test(type?.hint ?? '') ? '' : '.') + tr(" Если зоны не удастся сделать соседними, игра молча заменит проход порталом — частая жалоба игроков. Держите связанные зоны рядом и не перегружайте зону связями.") : ''}</Help>
        {(isProx || c.length !== undefined) && (
          <Field label={tr("Дистанция")} k="length" hint={tr("Желаемое расстояние между зонами при раскладке (в «размерах зоны»; 0 — вплотную)")}>
            <NumInput value={c.length} step={0.25} min={0} optional onChange={(n, co) => setK('length', n, tr("Дистанция"), co)} />
          </Field>
        )}
      </Section>

      {(!isProx || c.guardValue !== undefined) && (
        <Section title={tr("Охрана прохода")}>
          <Field label={tr("Сила")} k="guardValue" hint={tr("Ценность армии охраны. 0 и меньше — без охраны")}>
            <NumInput value={c.guardValue} step={1000} int optional onChange={(n, co) => setK('guardValue', n, tr("Охрана связи"), co)} />
          </Field>
          <Field label={tr("Рост в неделю")} k="guardWeeklyIncrement" hint={tr("На сколько охрана прохода усиливается каждую неделю. Пусто — как у зоны")}>
            <NumInput value={c.guardWeeklyIncrement} percent step={5} min={0} optional placeholder={tr("как у зоны")} onChange={(n, co) => setK('guardWeeklyIncrement', n, tr("Рост охраны"), co)} />
          </Field>
          {(useEditor.getState().expert || c.guardRandomization !== undefined) && <Field label={<>{tr("Разброс")}{" "}<NoEffect /></>} k="guardRandomization" hint={tr("Случайное отклонение силы охраны прохода")}>
            <NumInput value={c.guardRandomization} percent step={5} min={0} optional placeholder={tr("как у зоны")} onChange={(n, co) => setK('guardRandomization', n, tr("Разброс охраны"), co)} />
          </Field>}
          <Field label={tr("Стража в зоне")} k="guardZone" hint={tr("На чьей стороне прохода ставятся ворота и стража. Имя зоны, которая не входит в эту связь, игра не учитывает.")}>
            <Select value={c.guardZone ?? ''} options={[{ value: '', label: tr("по умолчанию") }, { value: c.from, label: c.from }, { value: c.to, label: c.to }, ...(c.guardZone && c.guardZone !== c.from && c.guardZone !== c.to ? [{ value: c.guardZone, label: c.guardZone + (zones.includes(c.guardZone) ? '' : tr(" (нет такой зоны)")) }] : [])]}
              onChange={z => setK('guardZone', z || undefined, tr("Зона стражи"))} />
          </Field>
          <Field label={tr("Группа равенства")} k="guardMatchGroup" hint={tr("Связи одной группы получают одинаковую охрану — для честности между игроками")}>
            <Combo value={c.guardMatchGroup} options={V.guardMatchGroups()} placeholder={tr("нет")} onChange={g => setK('guardMatchGroup', g || undefined, tr("Группа охраны"))} />
          </Field>
          <Field label={tr("Охрана может сбежать")} k="guardEscape" hint={tr("Может ли стража бежать от сильного героя. На главных проходах обычно «нет»")}>
            <TriBool value={c.guardEscape} defaultLabel={tr("да")} onChange={b => setK('guardEscape', b, tr("Бегство охраны"))} />
          </Field>
          {(useEditor.getState().expert || c.gatePlacement) && <Field label={tr("Ворота")} k="gatePlacement" hint={tr("Где на общей границе стоит проход")}>
            <Select value={c.gatePlacement ?? ''} options={[{ value: '', label: tr("по умолчанию") }, { value: 'Center', label: tr("посередине границы") }, { value: 'Random', label: tr("в случайном месте") }, { value: 'NearZone', label: tr("ближе к другой зоне") }]}
              onChange={g => editConnection(index, tr("Ворота"), d => {
                if (g) d.gatePlacement = g; else delete d.gatePlacement
                if (g === 'NearZone') d.gatePlacementArgs = [(d.gatePlacementArgs as string[] | undefined)?.[0] ?? v.zones.find(z => z.name !== c.from && z.name !== c.to)?.name ?? '']
                else delete d.gatePlacementArgs
              })} />
          </Field>}
          {c.gatePlacement === 'NearZone' && <Field label={tr("Ворота ближе к зоне")} k="gatePlacementArgs" hint={tr("Ворота сдвигаются к этой зоне по графу. Неизвестное имя — ошибка в журнале игры")}>
            <Select value={(c.gatePlacementArgs as string[] | undefined)?.[0]} options={v.zones.map(z => z.name)} onChange={z => setK('gatePlacementArgs', [z], tr("Ворота ближе к зоне"))} />
          </Field>}
          <Help>{tr("Охрана проходов всегда нападает: нрав и множитель охраны зоны на неё не действуют.")}</Help>
        </Section>
      )}

      {!isProx && (
        <Section title={tr("Дороги")}>
          {c.name ? <Help>{tr("Дорог зон к этому проходу: {0}. Прокладываются в инспекторе зоны, раздел «Дороги».", [refs])}</Help> : <Help>{tr("У связи нет имени — дороги зон не могут к ней вести.")}</Help>}
          {(useEditor.getState().expert || c.road !== undefined || c.simTurnSquad) && (<>
            <Field label={<>{tr("Дорога через проход")}{" "}<NoEffect /></>} k="road" hint={tr("Ведёт ли дорога через ворота прохода")}>
              <TriBool value={c.road} defaultLabel={tr("да")} onChange={b => setK('road', b, tr("Дорога"))} />
            </Field>
            <div className="row"><Toggle value={c.simTurnSquad} onChange={b => setK('simTurnSquad', b || undefined, tr("Граница одновременных ходов"))} label={tr("Граница одновременных ходов")} title={tr("Охрана на рубеже между территориями игроков")} /><NoEffect /></div>
          </>)}
        </Section>
      )}

      {isPortal && (
        <Section title={tr("Порталы")}>
          <div className="subhead">{tr("Портал в зоне «{0}»", [c.from])}</div>
          <RulesEditor rules={asRuleList(c.portalPlacementRulesFrom)} connections={connNames} onChange={r => setK('portalPlacementRulesFrom', r.length ? r : undefined, tr("Правила портала"))} />
          <div className="subhead">{tr("Портал в зоне «{0}»", [c.to])}</div>
          <RulesEditor rules={asRuleList(c.portalPlacementRulesTo)} connections={connNames} onChange={r => setK('portalPlacementRulesTo', r.length ? r : undefined, tr("Правила портала"))} />
        </Section>
      )}

      <ExtraFields obj={c} known={CONN_KNOWN} onChange={(k, val) => setK(k, val, tr("Поле {0}", [k]))}
        suggestions={[
          { key: 'portalFromEnabled', label: tr("Портал «откуда» включён"), hint: tr("Портал со стороны «откуда» (поле движка)"), value: true },
          { key: 'portalToEnabled', label: tr("Портал «куда» включён"), hint: tr("Портал со стороны «куда» (поле движка)"), value: true },
          { key: 'guardReaction', label: tr("Нрав охраны прохода"), hint: tr("Нрав охраны прохода (поле движка). По сообщениям сообщества охрана проходов всё равно нападает"), value: 'Common', options: REACTION_IDS.map((r, i) => ({ value: r, label: REACTIONS[i] })) },
        ]} />
    </div>
  )
}

// ====================================================================== multi-selection

const BULK_FIELDS: { k: keyof Zone; label: string; step: number; percent?: boolean; int?: boolean; hint?: string }[] = [
  { k: 'size', label: tr("Размер"), step: 0.05, hint: tr("Относительная доля площади карты: зоны делят карту пропорционально размеру") },
  { k: 'guardedContentValue', label: tr("Ценность под охраной"), step: 5000, int: true },
  { k: 'unguardedContentValue', label: tr("Ценность без охраны"), step: 5000, int: true },
  { k: 'resourcesValue', label: tr("Ценность ресурсов"), step: 5000, int: true },
  { k: 'guardMultiplier', label: tr("Множитель охраны"), step: 0.05, hint: tr("Сила охраны объектов зоны = ценность × множитель. На охрану проходов между зонами не влияет. Старты обычно 1.0, сокровищницы 1.6") },
  { k: 'guardCutoffValue', label: tr("Порог охраны"), step: 500, int: true, hint: tr("Охрана слабее этого значения не ставится") },
  { k: 'guardWeeklyIncrement', label: tr("Рост охраны"), step: 5, percent: true, hint: tr("На сколько охрана усиливается каждую неделю") },
  { k: 'diplomacyModifier', label: tr("Дипломатия"), step: 0.05, hint: tr("Насколько навык дипломатии действует на охрану зоны (−0.5 — обычно, −0.25 — слабее штраф)") },
]

function MultiInspector({ names, v, doc }: { names: string[]; v: Variant; doc: Template }) {
  const zs = v.zones.filter(z => names.includes(z.name))
  const common = <K extends keyof Zone>(k: K) => { const vals = zs.map(z => JSON.stringify(z[k])); return vals.every(x => x === vals[0]) ? zs[0]?.[k] : undefined }
  const setAll = (k: keyof Zone, val: unknown, label: string, c?: string) => editVariant(label, dv => { for (const z of dv.zones) if (names.includes(z.name)) (z as Record<string, unknown>)[k as string] = val }, c)
  return (
    <div>
      <div className="insp-head">
        <div className="insp-kind">{tr("Выделено зон: {0}", [zs.length])}</div>
        <div className="muted" style={{ fontSize: 12 }}>{names.join(', ')}</div>
        <div className="insp-actions">
          <button className="btn small danger" onClick={() => { if (confirm(tr("Удалить {0} зон вместе с их связями?", [zs.length]))) deleteZones(names) }}><Trash2 aria-hidden />{tr("Удалить")}</button>
        </div>
      </div>
      <Section title={tr("Изменить все сразу")}>
        <Help>{tr("Пустое поле — у зон разные значения. Новое значение запишется во все выделенные зоны.")}</Help>
        {BULK_FIELDS.map(f => (
          <Field key={String(f.k)} label={f.label} k={String(f.k)} hint={f.hint}>
            <NumInput value={common(f.k) as number | undefined} step={f.step} percent={f.percent} int={f.int} optional placeholder={tr("разные")}
              onChange={(n, c) => n !== undefined && setAll(f.k, n, f.label, c)} />
          </Field>
        ))}
        <Field label={tr("Ландшафт")} k="layout" hint={tr("Пресет генерации рельефа: препятствия, озёра, высоты. Редактируется в разделе «Ландшафт зон»")}>
          <Select value={common('layout') as string | undefined} placeholder={tr("разные")} options={doc.zoneLayouts.map(l => l.name)} onChange={n => setAll('layout', n, tr("Ландшафт"))} />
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
        <div className="insp-kind">{tr("Вариант {0} из {1}", [vi + 1, doc.variants.length])}</div>
        <div className="muted" style={{ fontSize: 12 }}>{tr("{0} зон · {1} связей. Выберите зону или связь на карте, чтобы изменить её.", [v.zones.length, v.connections.length])}</div>
      </div>
      <div className="insp-empty" style={{ paddingTop: 10, paddingBottom: 6 }}>
        <ul>
          <li>{tr("Двойной щелчок по пустому месту — новая зона.")}</li>
          <li>{tr("Потяните от края зоны к другой — новая связь.")}</li>
          <li>{trn("{0} + рамка — выделить несколько зон и править их вместе.", [<kbd>Shift</kbd>])}</li>
        </ul>
      </div>
      <Section title={tr("Схема в редакторе")}>
        <Help>{tr("Положения зон и подписи («Ведьмина топь» вместо технического имени) хранятся только в редакторе. Их можно сохранить отдельным файлом и передать вместе с шаблоном.")}</Help>
        <div className="add-row">
          <button className="btn small" onClick={() => saveScheme().then(n => n && useEditor.getState().notify(tr("Схема сохранена: {0}", [n])))}>{tr("Сохранить схему…")}</button>
          <button className="btn small" onClick={() => loadScheme().then(n => n && useEditor.getState().notify(tr("Схема загружена: {0}", [n]))).catch(e => useEditor.getState().notify((e as Error).message, 'error'))}>{tr("Загрузить схему…")}</button>
        </div>
      </Section>
      <Section title={tr("Поворот карты")} defaultOpen={false}>
        <Help>{tr("Как граф зон поворачивается при укладке на квадратную карту.")}</Help>
        <Field label={tr("Режим")} k="mode" hint={tr("Как раскладка зон вписывается в квадратную карту")}>
          <Select value={o.mode} options={[{ value: 'MinimalBoundingSquare', label: tr("Вписать в квадрат") }, { value: 'BoundingCircle', label: tr("Вписать в круг") }]} onChange={m => setO('mode', m, tr("Режим поворота"))} />
        </Field>
        <Field label={tr("Опорная зона")} k="zeroAngleZone" hint={tr("От направления на эту зону отсчитывается угол поворота. Обычно Spawn-A")} warn={o.zeroAngleZone && !zones.includes(o.zeroAngleZone) ? tr("Такой зоны нет") : undefined}>
          <Select value={o.zeroAngleZone} options={zones} onChange={z => setO('zeroAngleZone', z, tr("Опорная зона"))} />
        </Field>
        <Field label={tr("Базовый угол")} k="baseAngleMin…Max" hint={tr("Диапазон основного поворота раскладки. 0–0 — без поворота")}>
          <div className="row">
            <NumInput value={o.baseAngleMin} int min={0} max={360} suffix="°" onChange={(n, c) => setO('baseAngleMin', n ?? 0, tr("Угол"), c)} />
            <span className="muted">–</span>
            <NumInput value={o.baseAngleMax} int min={0} max={360} suffix="°" onChange={(n, c) => setO('baseAngleMax', n ?? 0, tr("Угол"), c)} />
          </div>
        </Field>
        <Field label={tr("Случайный поворот")} k="randomAngleAmplitude / Step" hint={tr("Добавочный случайный поворот: размах и шаг, с которым выбирается угол. 0 — без него")}>
          <div className="row">
            <NumInput value={o.randomAngleAmplitude} int min={0} max={360} suffix="°" onChange={(n, c) => setO('randomAngleAmplitude', n ?? 0, tr("Случайный поворот"), c)} />
            <span className="muted">{tr("шаг")}</span>
            <NumInput value={o.randomAngleStep} int min={0} max={360} suffix="°" onChange={(n, c) => setO('randomAngleStep', n ?? 0, tr("Шаг поворота"), c)} />
          </div>
        </Field>
      </Section>
      <Section title={tr("Край карты")} defaultOpen={false}>
        <Field label={tr("Скругление углов")} k="cornerRadius" hint={tr("0 — квадратная карта, 0.7–0.8 — почти круглая")}><NumInput value={b.cornerRadius} step={0.05} min={0} max={1} onChange={(n, c) => setB('cornerRadius', n ?? 0, tr("Скругление"), c)} /></Field>
        <Field label={tr("Полоса препятствий")} k="obstaclesWidth" hint={tr("Ширина непроходимой полосы по краю карты")}><NumInput value={b.obstaclesWidth} int min={0} suffix={tr("кл.")} onChange={(n, c) => setB('obstaclesWidth', n ?? 0, tr("Полоса препятствий"), c)} /></Field>
        <Expert><NoiseEditor label={tr("Шум препятствий")} value={b.obstaclesNoise} onChange={(val, c) => setB('obstaclesNoise', val, tr("Шум препятствий"), c)} /></Expert>
        <Field label={tr("Полоса воды")} k="waterWidth" hint={tr("Ширина воды по краю карты. 0 — без воды")}><NumInput value={b.waterWidth} int min={0} suffix={tr("кл.")} onChange={(n, c) => setB('waterWidth', n ?? 0, tr("Полоса воды"), c)} /></Field>
        <Expert><NoiseEditor label={tr("Шум воды")} value={b.waterNoise} onChange={(val, c) => setB('waterNoise', val, tr("Шум воды"), c)} /></Expert>
        <Field label={tr("Тип воды")} k="waterType" hint={tr("Вид воды у края карты")}>
          <Combo value={b.waterType} options={['water grass', 'water sand', 'water death', 'water snow', 'water fallen', 'water dirt', 'lava']} onChange={t => setB('waterType', t, tr("Тип воды"))} />
        </Field>
      </Section>
      <Section title={tr("Реки")} defaultOpen={false}>
        <Toggle value={v.river?.createRiverSystem} onChange={on => editVariant(tr("Реки"), d => { d.river = { ...(d.river ?? { tributarySpacing: 25 }), createRiverSystem: on } })} label={tr("Создавать реки")} />
        <Field label={tr("Шаг притоков")} k="tributarySpacing" hint={tr("Расстояние между притоками рек. Во встроенных шаблонах всегда 25")}><NumInput value={v.river?.tributarySpacing} int min={1} suffix={tr("кл.")} onChange={(n, c) => editVariant(tr("Шаг притоков"), d => { d.river = { ...(d.river ?? { createRiverSystem: true }), tributarySpacing: n ?? 25 } }, c)} /></Field>
      </Section>
      <ExtraFields obj={v} known={VARIANT_KNOWN} onChange={(k, val) => editVariant(tr("Поле {0}", [k]), d => { if (val === undefined) delete (d as Record<string, unknown>)[k]; else (d as Record<string, unknown>)[k] = val })} />
    </div>
  )
}

function NoiseEditor({ label, value, onChange }: { label: string; value: { amp: number; freq: number }[] | undefined; onChange: (v: { amp: number; freq: number }[], c: string) => void }) {
  const list = value ?? []
  return (
    <Field label={label} wide hint={tr("Октавы шума, делающие край неровным: амплитуда и частота")}>
      <div style={{ display: 'grid', gap: 4 }}>
        {list.map((n, i) => (
          <div className="row" key={i}>
            <span className="muted">{tr("амп.")}</span><NumInput value={n.amp} step={0.25} min={0} width={70} onChange={(x, c) => onChange(list.map((y, j) => (j === i ? { ...y, amp: x ?? 0 } : y)), c)} />
            <span className="muted">{tr("част.")}</span><NumInput value={n.freq} int min={0} width={60} onChange={(x, c) => onChange(list.map((y, j) => (j === i ? { ...y, freq: x ?? 0 } : y)), c)} />
            <button className="btn icon small" title={tr("Убрать октаву")} onClick={() => onChange(list.filter((_, j) => j !== i), 'del')}><Trash2 aria-label={tr("Убрать")} /></button>
          </div>
        ))}
        <div><button className="btn small" onClick={() => onChange([...list, { amp: 1, freq: 12 }], 'add')}><Plus aria-hidden />{tr("Октава")}</button></div>
      </div>
    </Field>
  )
}
