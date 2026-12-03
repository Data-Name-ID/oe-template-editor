import { useMemo, useState } from 'react'
import type { Draft } from 'immer'
import { Plus, Copy, Trash2, ChevronsDownUp, ChevronsUpDown } from 'lucide-react'
import { useEditor } from '../../core/store'
import type { ContentItem, ContentLimitSet, CountLimit, MandatoryContentSet, Rule, Template } from '../../core/types'
import { asList, asRuleList } from '../../core/types'
import { ChipList, Combo, Field, NumInput, Select, TextInput, Toggle, Help } from '../fields'
import { MoveButtons, RulesEditor, Seg, TriBool } from '../editors'
import { V, nameOf, listMembers, compositionHint } from '../../core/vocab'
import { uniqueName, PLAYER_LABEL } from '../../core/model'
import { ExtraFields } from '../ExtraFields'
import { BASE_LIMITS } from '../../core/presets'
import { renameContentLabel } from '../../core/ops'

const edit = (label: string, fn: (d: Draft<Template>) => void, c?: string) => useEditor.getState().edit(label, fn, c)
type Kind = 'mandatory' | 'limits'

function usage(doc: Template, kind: Kind, name: string): string[] {
  const out: string[] = []
  doc.variants.forEach((v, vi) => v.zones.forEach(z => {
    const refs = asList(kind === 'mandatory' ? z.mandatoryContent : z.contentCountLimits)
    if (refs.includes(name)) out.push(doc.variants.length > 1 ? `${z.name} (в.${vi + 1})` : z.name)
  }))
  return out
}

/** Renames a set and every zone reference to it (all variants). */
function renameSet(kind: Kind, old: string, neu: string): string | null {
  neu = neu.trim()
  const doc = useEditor.getState().doc!
  if (!neu || neu === old) return null
  const list = kind === 'mandatory' ? doc.mandatoryContent : doc.contentCountLimits
  if (list.some(s => s.name === neu)) return `Набор «${neu}» уже есть`
  edit(`Переименовать набор ${old} → ${neu}`, d => {
    const l = kind === 'mandatory' ? d.mandatoryContent : d.contentCountLimits
    for (const s of l) if (s.name === old) s.name = neu
    for (const v of d.variants) for (const z of v.zones) {
      const key = kind === 'mandatory' ? 'mandatoryContent' : 'contentCountLimits'
      const cur = z[key]
      if (typeof cur === 'string') { if (cur === old) z[key] = neu }
      else if (Array.isArray(cur)) z[key] = cur.map(x => (x === old ? neu : x))
    }
  })
  return null
}

export function ContentPage() {
  const doc = useEditor(s => s.doc)!
  const [kind, setKind] = useState<Kind>('mandatory')
  const [sel, setSel] = useState<string | null>(null)
  const sets = kind === 'mandatory' ? doc.mandatoryContent : doc.contentCountLimits
  const current = sets.find(s => s.name === sel) ?? sets[0]

  const add = (copy?: MandatoryContentSet | ContentLimitSet) => {
    const base = kind === 'mandatory' ? 'mandatory_content_new' : 'content_limits_new'
    const name = uniqueName(copy ? copy.name + '_copy' : base, sets.map(s => s.name))
    edit('Новый набор', d => {
      if (kind === 'mandatory') d.mandatoryContent.push(copy ? { ...structuredClone(copy as MandatoryContentSet), name } : { name, content: [] })
      else d.contentCountLimits.push(copy ? { ...structuredClone(copy as ContentLimitSet), name } : { name, limits: structuredClone(BASE_LIMITS) })
    })
    setSel(name)
  }

  return (
    <div className="page" style={{ display: 'grid', gridTemplateColumns: '260px 1fr', height: '100%', overflow: 'hidden' }}>
      <div style={{ borderRight: '1px solid var(--line)', overflow: 'auto', background: 'var(--bg-1)' }}>
        <div style={{ padding: '12px 10px 8px' }}>
          <Seg value={kind} options={[{ value: 'mandatory', label: 'Обязательное' }, { value: 'limits', label: 'Лимиты' }]} onChange={k => { setKind(k); setSel(null) }} />
        </div>
        <div className="outline" style={{ overflow: 'visible' }}>
          <ul>
            {sets.map(s => {
              const used = usage(doc, kind, s.name).length
              return (
                <li key={s.name} className={current?.name === s.name ? 'on' : ''} onClick={() => setSel(s.name)} title={s.name}>
                  <span className="nm mono" style={{ fontSize: 12 }}>{s.name.replace(/^(mandatory_content_|content_limits_)/, '')}</span>
                  <span className="meta" title="Сколько зон используют набор">{used ? `${used} зон` : <span className="warn-text">не исп.</span>}</span>
                </li>
              )
            })}
          </ul>
          <div style={{ padding: '8px 10px' }} className="add-row">
            <button className="btn small" onClick={() => add()}><Plus aria-hidden />Набор</button>
            {current && <button className="btn small" onClick={() => add(current)}><Copy aria-hidden />Копия</button>}
          </div>
        </div>
      </div>
      <div style={{ overflow: 'auto' }}>
        <div className="page-inner">
          {!current ? (
            <p className="empty-note">Наборов нет. Создайте первый.</p>
          ) : kind === 'mandatory' ? (
            <MandatoryEditor key={current.name} set={current as MandatoryContentSet} doc={doc} onRenamed={setSel} />
          ) : (
            <LimitsEditor key={current.name} set={current as ContentLimitSet} doc={doc} onRenamed={setSel} />
          )}
        </div>
      </div>
    </div>
  )
}

function SetHeader({ kind, name, doc, onRenamed, count }: { kind: Kind; name: string; doc: Template; onRenamed: (n: string) => void; count: number }) {
  const [err, setErr] = useState<string | null>(null)
  const used = usage(doc, kind, name)
  return (
    <>
      <h1 style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        {kind === 'mandatory' ? 'Обязательное наполнение' : 'Лимиты объектов'}
        <span className="pill">{count}</span>
      </h1>
      <div className="row" style={{ marginBottom: 6, maxWidth: 640 }}>
        <TextInput value={name} mono invalid={!!err} onChange={() => {}} onCommit={n => { const e = renameSet(kind, name, n); setErr(e); if (!e && n.trim()) onRenamed(n.trim()) }} />
        <button className="btn small danger" onClick={() => {
          if (used.length && !confirm(`Набор используют зоны: ${used.join(', ')}. Удалить? Ссылки в зонах останутся и будут отмечены как ошибки.`)) return
          edit('Удалить набор', d => { if (kind === 'mandatory') d.mandatoryContent = d.mandatoryContent.filter(s => s.name !== name); else d.contentCountLimits = d.contentCountLimits.filter(s => s.name !== name) })
        }}><Trash2 aria-hidden />Удалить</button>
      </div>
      {err && <p className="err-text">{err}</p>}
      <p className="lead">
        {used.length ? <>Используют зоны: {used.join(', ')}.</> : <span className="warn-text">Набор не назначен ни одной зоне — назначьте его в инспекторе зоны.</span>}
        {kind === 'limits' && ' Если у зоны несколько наборов лимитов, генератор берёт один из них случайно.'}
      </p>
    </>
  )
}

// ====================================================================== mandatory content

function MandatoryEditor({ set, doc, onRenamed }: { set: MandatoryContentSet; doc: Template; onRenamed: (n: string) => void }) {
  const [openAll, setOpenAll] = useState<boolean | null>(null)
  const si = doc.mandatoryContent.findIndex(s => s.name === set.name)
  const upd = (label: string, fn: (s: Draft<MandatoryContentSet>) => void, c?: string) => edit(label, d => { const s = d.mandatoryContent[si]; if (s) fn(s) }, c)
  const conns = useMemo(() => [...new Set(doc.variants.flatMap(v => v.connections.map(c => c.name).filter((n): n is string => !!n)))], [doc.variants])
  const names = set.content.map(c => c.name).filter((n): n is string => !!n)
  return (
    <>
      <SetHeader kind="mandatory" name={set.name} doc={doc} onRenamed={onRenamed} count={set.content.length} />
      <div className="row" style={{ marginBottom: 10, flexWrap: 'wrap' }}>
        <button className="btn small secondary" onClick={() => upd('Добавить объект', s => { s.content.push({ sid: 'mine_gold', isMine: true, isGuarded: true, rules: [{ type: 'MainObject', args: ['0'], targetMin: 0.2, targetMax: 0.4, weight: 1 }] }) })}><Plus aria-hidden />Шахта</button>
        <button className="btn small secondary" onClick={() => upd('Добавить объект', s => { s.content.push({ sid: 'pandora_box' }) })}><Plus aria-hidden />Объект</button>
        <button className="btn small secondary" onClick={() => upd('Добавить объект', s => { s.content.push({ includeLists: ['basic_content_list_building_random_hires'] }) })}><Plus aria-hidden />Случайный из списка</button>
        <span className="spacer" />
        <button className="btn small" onClick={() => setOpenAll(true)}><ChevronsUpDown aria-hidden />Развернуть все</button>
        <button className="btn small" onClick={() => setOpenAll(false)}><ChevronsDownUp aria-hidden />Свернуть все</button>
      </div>
      <div className="items" style={{ maxWidth: 820 }}>
        {set.content.map((item, i) => (
          <ContentItemEditor key={i} item={item} i={i} count={set.content.length} openAll={openAll} upd={upd} conns={conns} names={names} players={doc.spawnInfos.map(p => p.spawn)} renameLabel={(idx, v) => renameContentLabel(set.name, idx, v)} />
        ))}
        {!set.content.length && <p className="empty-note">Пусто. Добавьте шахты, жилища или особые объекты — они точно появятся в каждой зоне с этим набором.</p>}
      </div>
    </>
  )
}

const ITEM_KNOWN = new Set(['name', 'owner', 'sid', 'variant', 'includeLists', 'isMine', 'isGuarded', 'soloEncounter', 'designatedEncounter', 'road', 'guardValue', 'content', 'rules'])

function ContentItemEditor(props: { item: ContentItem; i: number; count: number; openAll: boolean | null; upd: (l: string, fn: (s: Draft<MandatoryContentSet>) => void, c?: string) => void; conns: string[]; names: string[]; players: string[]; renameLabel: (i: number, v: string) => void }) {
  const { item, i } = props
  const [openLocal, setOpen] = useState(false)
  const expert = useEditor(s => s.expert)
  const open = props.openAll ?? openLocal
  const isList = !!item.includeLists
  const set = (k: string, v: unknown, label: string, c?: string) => props.upd(label, s => { const it = s.content[i] as Record<string, unknown>; if (v === undefined) delete it[k]; else it[k] = v }, c)
  const title = isList ? (item.includeLists ?? []).map(l => nameOf(l) ?? l).join(' + ') : (nameOf(item.sid ?? '') ?? item.sid)
  const flags = [item.isMine && 'шахта', item.isGuarded === true && 'охрана', item.isGuarded === false && 'без охраны', item.soloEncounter && 'отдельно', item.owner && PLAYER_LABEL(item.owner), item.variant !== undefined && `вар. ${item.variant}`, asRuleList(item.rules).length && `правил: ${asRuleList(item.rules).length}`].filter(Boolean).join(' · ')
  return (
    <div className={'item' + (open ? '' : ' collapsed')}>
      <div className="item-head">
        <span className="n">{i + 1}</span>
        <button className="btn small" style={{ flex: 1, justifyContent: 'flex-start', overflow: 'hidden' }} onClick={() => { setOpen(!open) }} aria-expanded={open}>
          <b style={{ color: 'var(--text-hi)', overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</b>
          {item.name && <code className="muted">{item.name}</code>}
          <span className="muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{flags}</span>
        </button>
        <button className="btn icon small" title="Копия" onClick={() => props.upd('Копия объекта', s => { s.content.splice(i + 1, 0, structuredClone(s.content[i])) })}><Copy aria-label="Копия" /></button>
        <MoveButtons index={i} count={props.count} what="объект" onMove={to => props.upd('Переставить', s => { const [x] = s.content.splice(i, 1); s.content.splice(to, 0, x) })} onDelete={() => props.upd('Удалить объект', s => { s.content.splice(i, 1) })} />
      </div>
      {open && (
        <div className="item-body">
          <Seg value={isList ? 'list' : 'sid'} options={[{ value: 'sid', label: 'Конкретный объект' }, { value: 'list', label: 'Случайный из списков' }]}
            onChange={m => props.upd('Вид объекта', s => {
              const it = s.content[i]
              if (m === 'list') { delete it.sid; delete it.variant; it.includeLists = ['basic_content_list_building_random_hires'] }
              else { delete it.includeLists; delete it.content; it.sid = 'pandora_box' }
            })} />
          {!isList ? (
            <div className="row">
              <div style={{ flex: 1 }}><Combo value={item.sid} options={V.contentSid()} placeholder="Объект…" onChange={v => set('sid', v, 'Объект')} /></div>
              <span className="muted" title="Вариант объекта (−1 — любой)">вариант</span>
              <NumInput value={item.variant} int min={-1} optional width={70} placeholder="—" onChange={n => set('variant', n, 'Вариант')} />
            </div>
          ) : (
            <>
              <ChipList value={item.includeLists ?? []} options={V.contentLists()} hintOf={compositionHint} labelOf={nameOf} onChange={l => set('includeLists', l, 'Списки')} />
              <ListPreview ids={item.includeLists ?? []} />
              <div className="subhead">Веса членов списка</div>
              <Help>Переопределяет вероятность отдельных объектов списка; вес 0 исключает объект.</Help>
              {(item.content ?? []).map((c, j) => (
                <div className="row" key={j}>
                  <div style={{ flex: 1 }}><Combo value={c.sid} options={V.contentSid()} onChange={v => props.upd('Вес', s => { s.content[i].content![j].sid = v })} /></div>
                  <span className="muted">вар.</span>
                  <NumInput value={c.variant} int optional width={56} placeholder="—" onChange={n => props.upd('Вес', s => { const x = s.content[i].content![j]; if (n === undefined) delete x.variant; else x.variant = n })} />
                  <span className="muted">вес</span>
                  <NumInput value={c.weight} int min={0} width={60} onChange={(n, co) => props.upd('Вес', s => { s.content[i].content![j].weight = n ?? 0 }, co)} />
                  <button className="btn icon small" title="Убрать" onClick={() => props.upd('Вес', s => { s.content[i].content!.splice(j, 1); if (!s.content[i].content!.length) delete s.content[i].content })}><Trash2 aria-label="Убрать" /></button>
                </div>
              ))}
              <div><button className="btn small" onClick={() => props.upd('Вес', s => { (s.content[i].content ??= []).push({ sid: listMembers(item.includeLists?.[0] ?? '')?.[0]?.sid ?? '', weight: 0 }) })}><Plus aria-hidden />Вес объекта</button></div>
            </>
          )}
          <Field label="Метка" k="name" hint="Имя, по которому на объект ссылаются дороги и правила размещения. При переименовании ссылки обновляются">
            <TextInput value={item.name ?? ''} mono placeholder="без метки" onChange={() => {}} onCommit={v => props.renameLabel(i, v)} />
          </Field>
          <div className="row" style={{ flexWrap: 'wrap', gap: '6px 16px' }}>
            <Toggle value={item.isMine} onChange={b => set('isMine', b ? true : undefined, 'Шахта')} label="Шахта / производит ресурсы" title="Объект захватывается и приносит ресурсы" />
            {(expert || item.designatedEncounter !== undefined) && <Toggle value={item.designatedEncounter} onChange={b => set('designatedEncounter', b ? true : undefined, 'Ключевая охрана')} label="Ключевая охрана зоны" title="Отмечает главную охраняемую группу зоны" />}
          </div>
          <Field label="Охрана" k="isGuarded"><TriBool value={item.isGuarded} defaultLabel="по правилам генератора" onChange={b => set('isGuarded', b, 'Охрана')} /></Field>
          <Field label="Отдельная охрана" k="soloEncounter" hint="Объект получает собственную охрану, а не общую группу"><TriBool value={item.soloEncounter} defaultLabel="нет" onChange={b => set('soloEncounter', b, 'Отдельная охрана')} /></Field>
          <Field label="Сила охраны" k="guardValue"><NumInput value={item.guardValue} int min={0} step={1000} optional placeholder="по умолчанию" onChange={(n, c) => set('guardValue', n, 'Сила охраны', c)} /></Field>
          <Field label="Владелец" k="owner">
            <Select value={item.owner ?? ''} options={[{ value: '', label: 'нейтральный' }, ...props.players.map(p => ({ value: p, label: PLAYER_LABEL(p) }))]} onChange={p => set('owner', p || undefined, 'Владелец')} />
          </Field>
          <Field label="Дорога к объекту" k="road"><TriBool value={item.road} defaultLabel="да" onChange={b => set('road', b, 'Дорога')} /></Field>
          <div className="subhead">Правила размещения</div>
          <Help>Расстояния — в долях зоны: 0 — вплотную, 1 — как можно дальше. «Главный объект» — по номеру в зоне, где используется набор.</Help>
          <RulesEditor rules={asRuleList(item.rules)} connections={props.conns} contentNames={props.names} sids={[...props.names, ...V.contentSid().map(o => o.value)]}
            onChange={(r: Rule[]) => set('rules', r.length ? r : undefined, 'Правила размещения')} />
          <ExtraFields obj={item} known={ITEM_KNOWN} compact onChange={(k, v) => set(k, v, `Поле ${k}`)} />
        </div>
      )}
    </div>
  )
}

function ListPreview({ ids }: { ids: string[] }) {
  const members = ids.flatMap(id => (listMembers(id) ?? []).map(m => ({ ...m, list: id })))
  if (!ids.length) return null
  if (!members.length) return <p className="help">Состав списка неизвестен редактору (список задан в данных игры).</p>
  return (
    <details>
      <summary className="help" style={{ cursor: 'pointer' }}>Состав: {members.length} объектов</summary>
      <div className="chips" style={{ marginTop: 4 }}>
        {members.slice(0, 80).map((m, k) => (
          <span key={k} className="chip" title={`${m.sid}${m.variant !== undefined ? ' вар. ' + m.variant : ''}${m.biome ? ' · ' + m.biome : ''}`} style={{ paddingRight: 7 }}>
            {nameOf(m.sid) ?? <code>{m.sid}</code>}{m.weight !== undefined && <span className="muted">×{m.weight}</span>}
          </span>
        ))}
      </div>
    </details>
  )
}

// ====================================================================== count limits

function LimitsEditor({ set, doc, onRenamed }: { set: ContentLimitSet; doc: Template; onRenamed: (n: string) => void }) {
  const si = doc.contentCountLimits.findIndex(s => s.name === set.name)
  const [q, setQ] = useState('')
  const upd = (label: string, fn: (s: Draft<ContentLimitSet>) => void, c?: string) => edit(label, d => { const s = d.contentCountLimits[si]; if (s) fn(s) }, c)
  const rows = set.limits.map((l, i) => ({ l, i })).filter(({ l }) => {
    if (!q) return true
    const hay = `${l.sid ?? ''} ${nameOf(l.sid ?? '') ?? ''} ${(l.includeLists ?? []).join(' ')}`.toLowerCase()
    return hay.includes(q.toLowerCase())
  })
  const extra = Object.keys(set).filter(k => k !== 'name' && k !== 'limits')
  return (
    <>
      <SetHeader kind="limits" name={set.name} doc={doc} onRenamed={onRenamed} count={set.limits.length} />
      <div className="row" style={{ marginBottom: 8, maxWidth: 820 }}>
        <input className="text" placeholder="Фильтр по объекту или списку" value={q} onChange={e => setQ(e.target.value)} />
        <button className="btn small secondary" onClick={() => upd('Лимит', s => { s.limits.push({ sid: 'random_hire_7', maxCount: 1 }) })}><Plus aria-hidden />Объект</button>
        <button className="btn small secondary" onClick={() => upd('Лимит', s => { s.limits.push({ includeLists: ['basic_content_list_building_guarded_resource_banks_tier_3'], maxCount: 2 }) })}><Plus aria-hidden />Список</button>
      </div>
      <Help>Максимум объектов в зоне. 0 — запрещено, 99 — без ограничений.</Help>
      <div className="tbl-wrap" style={{ maxWidth: 820, marginTop: 8 }}>
        <table className="tbl">
          <thead><tr><th>Объект или список</th><th style={{ width: 90 }}>Вариант</th><th style={{ width: 100 }}>Максимум</th><th style={{ width: 36 }} /></tr></thead>
          <tbody>
            {rows.map(({ l, i }) => <LimitRow key={i} l={l} i={i} upd={upd} />)}
          </tbody>
        </table>
      </div>
      {extra.length > 0 && <ExtraFields obj={set} known={new Set(['name', 'limits'])} onChange={(k, v) => upd(`Поле ${k}`, s => { const r = s as Record<string, unknown>; if (v === undefined) delete r[k]; else r[k] = v })} />}
      {!extra.length && (
        <p className="help" style={{ marginTop: 10 }}>
          Сообщество находило в движке поля «мин./макс. игроков» (<code>playerMin</code>/<code>playerMax</code>) для наборов лимитов.{' '}
          <button className="btn small" onClick={() => upd('playerMin', s => { (s as Record<string, unknown>).playerMin = 2 })}>Добавить «мин. игроков»</button>
        </p>
      )}
    </>
  )
}

function LimitRow({ l, i, upd }: { l: CountLimit; i: number; upd: (label: string, fn: (s: Draft<ContentLimitSet>) => void, c?: string) => void }) {
  const isList = !!l.includeLists
  return (
    <tr>
      <td>
        {isList ? (
          <div style={{ display: 'grid', gap: 3 }}>
            <ChipList value={l.includeLists ?? []} options={V.contentLists()} labelOf={nameOf} hintOf={compositionHint} onChange={v => upd('Лимит', s => { s.limits[i].includeLists = v })} />
            <div className="row" style={{ alignItems: 'flex-start' }}>
              <span className="muted" style={{ fontSize: 11.5, paddingTop: 3 }} title="Если задано, лимит считает только эти объекты списка">только:</span>
              <ChipList value={(l.content ?? []).map(c => c.sid)} options={V.contentSid()} labelOf={nameOf} placeholder="все объекты списка"
                onChange={ids => upd('Объекты лимита', s => { const x = s.limits[i]; if (ids.length) x.content = ids.map(sid => ({ sid })); else delete x.content })} />
            </div>
          </div>
        ) : (
          <div className="row"><span style={{ flex: 1 }}><Combo value={l.sid} options={V.contentSid()} onChange={v => upd('Лимит', s => { s.limits[i].sid = v })} /></span>
            {nameOf(l.sid ?? '') && <span className="muted" style={{ fontSize: 11.5, whiteSpace: 'nowrap' }}>{nameOf(l.sid ?? '')}</span>}</div>
        )}
      </td>
      <td>{!isList && <NumInput value={l.variant} int min={-1} optional placeholder="все" onChange={n => upd('Вариант', s => { const x = s.limits[i]; if (n === undefined) delete x.variant; else x.variant = n })} />}</td>
      <td><NumInput value={l.maxCount} int min={0} onChange={(n, c) => upd('Лимит', s => { s.limits[i].maxCount = n ?? 0 }, c)} /></td>
      <td><button className="btn icon small" title="Удалить строку" onClick={() => upd('Удалить лимит', s => { s.limits.splice(i, 1) })}><Trash2 aria-label="Удалить" /></button></td>
    </tr>
  )
}
