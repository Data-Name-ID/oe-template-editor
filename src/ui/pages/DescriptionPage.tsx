import type { Draft } from 'immer'
import { useState, type ReactNode } from 'react'
import { RefreshCw, Plus, Link2, Link2Off, Pencil } from 'lucide-react'
import { useEditor } from '../../core/store'
import type { Template } from '../../core/types'
import { NumInput, Select, TextInput, TextArea, Toggle, Help } from '../fields'
import { MoveButtons } from '../editors'
import {
  buildDescBlocks, cardInSync, cardKind, descDrift, expectedBlock, sameBlock, newCardLine, derivedTags, syncTags, parseTags, joinTags,
  WIN_ICONS, WIN_SUMS, COUNT_KINDS, HERO_KINDS, TIME_PRESETS, PLAYER_ICONS, TAG_GROUPS, NEW_LINES, type CardBlock, type CardKind,
} from '../../core/rules'
import { tr } from '../../i18n'
import { PreviewDialog, usePreviewUrl } from '../PreviewDialog'

const edit = (label: string, fn: (d: Draft<Template>) => void, c?: string) => useEditor.getState().edit(label, fn, c)
const isKey = (s: string | undefined) => !!s && /^[a-z0-9]+(_[a-z0-9]+)+$/.test(s)
const labelOf = (list: { value: string; label: string }[], v: string | undefined) => list.find(x => x.value === v)?.label ?? v ?? ''

const KIND_LABEL: Record<CardKind, string> = {
  spacer: tr("Отступ"), text: tr("Текст"), win: tr("Условие победы"), count: tr("Число"), dates: tr("Даты турнира"), size: tr("Размер карты"),
  players: tr("Игроки и команды"), hero: tr("Герои"), difficulty: tr("Сложность"), time: tr("Время партии"), tags: tr("Метки"), unknown: tr("Неизвестный блок"),
}
/** Lines whose content follows from the rules: a mismatch there is a mistake, not a choice. */
const STRICT: CardKind[] = ['size', 'players', 'dates', 'count', 'hero']

const playersText = (p: string[]) => p[3] ? tr("игроков: {0}, команд: {1}", [p[2], p[3]]) : tr("игроков: {0}", [p[2]])
const datesText = (codes: string) => codes.split(',').filter(Boolean).map(c => tr("м{0} н{1} д{2}", [c[0], c[1], c[2]])).join(' · ')
const goRules = () => useEditor.getState().setSection('rules')

export function DescriptionPage() {
  const doc = useEditor(s => s.doc)!
  const expert = useEditor(s => s.expert)
  const blocks: CardBlock[] = doc.descBlocks?.blocks ?? []
  const [sel, setSel] = useState<number | null>(null)
  const synced = cardInSync(doc)
  const problems = descDrift(doc, blocks)
  const set = (b: CardBlock[], label: string, c?: string) => edit(label, d => { d.descBlocks = { ...(d.descBlocks ?? {}), blocks: b } }, c)
  const upd = (i: number, b: CardBlock, label: string, c?: string) => set(blocks.map((x, j) => (j === i ? b : x)), label, c)
  const firstText = blocks.findIndex(b => b.type === 'text')
  const linked = firstText >= 0 && blocks[firstText].p?.[0] === (doc.description ?? '')
  const add = (kind: string) => {
    const line = newCardLine(doc, kind)
    const tagsAt = blocks.length && blocks[blocks.length - 1].type === 'tags' && line.type !== 'tags' ? blocks.length - 1 : blocks.length
    set([...blocks.slice(0, tagsAt), line, ...blocks.slice(tagsAt)], tr("Новая строка карточки"))
    setSel(tagsAt)
  }
  const focus = (i: number) => { setSel(i); document.getElementById(`card-line-${i}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }

  return (
    <div className="page">
      <div className="page-inner">
        <h1>{tr("Карточка в игре")}</h1>
        <p className="lead">{tr("Описание, которое игрок видит при выборе шаблона. Это только текст: настоящие правила задаются в других разделах, поэтому карточку удобно пересобирать из них.")}</p>

        {synced ? (
          <div className="card-status ok"><Link2 aria-hidden /><span>{tr("Карточка собрана из правил и обновляется сама: размер, игроки, условия победы и герои всегда совпадают с шаблоном.")}</span></div>
        ) : (
          <div className="card-status">
            <Link2Off aria-hidden />
            <span>{blocks.length ? tr("Карточка изменена вручную и не следит за правилами.") : tr("Карточки ещё нет.")}</span>
            <button className="btn small primary" onClick={() => set(buildDescBlocks(doc, blocks), tr("Пересобрать карточку"))}><RefreshCw aria-hidden />{tr("Пересобрать из правил")}</button>
            {blocks.length > 0 && <span className="muted">{tr("Тексты, сложность, время и метки сохранятся.")}</span>}
          </div>
        )}
        {problems.length > 0 && (
          <ul className="problems" style={{ marginBottom: 12 }}>
            {problems.map((p, i) => <li key={i} style={{ cursor: 'default' }}><span className="lvl warning">•</span>{p}</li>)}
          </ul>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 0.8fr)', gap: 24, alignItems: 'start' }}>
          <div>
            <div className="items">
              {blocks.map((b, i) => (
                <CardLine key={i} i={i} b={b} doc={doc} count={blocks.length} selected={sel === i} expert={expert}
                  isDescription={i === firstText && linked}
                  onSelect={() => setSel(i)}
                  onChange={(nb, label, c) => {
                    if (i === firstText && linked && nb.type === 'text') edit(label, d => { d.description = nb.p?.[0] ?? ''; d.descBlocks = { ...(d.descBlocks ?? {}), blocks: blocks.map((x, j) => (j === i ? nb : x)) } }, c)
                    else upd(i, nb, label, c)
                  }}
                  onMove={to => { const a = [...blocks]; const [x] = a.splice(i, 1); a.splice(to, 0, x); set(a, tr("Порядок строк")); setSel(to) }}
                  onDelete={() => { set(blocks.filter((_, j) => j !== i), tr("Удалить строку")); setSel(null) }} />
              ))}
            </div>
            <div className="row" style={{ marginTop: 8 }}>
              <span style={{ width: 220 }}><Select value={undefined} placeholder={tr("+ Строка…")} options={NEW_LINES} onChange={add} /></span>
            </div>
          </div>
          <CardPreview blocks={blocks} name={doc.name} selected={sel} onPick={focus} />
        </div>
        <Help>{tr("Тексты могут быть ключами локализации игры: тогда игра покажет свой перевод. Для своего шаблона пишите обычный текст — новые ключи игра не знает и покажет как есть.")}</Help>
      </div>
    </div>
  )
}

function CardLine(props: {
  i: number; b: CardBlock; doc: Template; count: number; selected: boolean; expert: boolean; isDescription: boolean
  onSelect: () => void; onChange: (b: CardBlock, label: string, c?: string) => void; onMove: (to: number) => void; onDelete: () => void
}) {
  const { b, doc } = props
  const kind = cardKind(b)
  const p = b.p ?? []
  const setP = (i: number, v: string, label: string, c?: string) => { const np = [...p]; np[i] = v; props.onChange({ ...b, p: np }, label, c) }
  const exp = expectedBlock(doc, b)
  const off = exp && !sameBlock(exp, b)
  const strictOff = off && STRICT.includes(kind)

  if (kind === 'spacer') {
    return (
      <div id={`card-line-${props.i}`} className={'card-gap' + (props.selected ? ' sel' : '')} onClick={props.onSelect}>
        <span className="muted">{tr("отступ")}</span>
        <MoveButtons index={props.i} count={props.count} onMove={props.onMove} onDelete={props.onDelete} what={tr("отступ")} />
      </div>
    )
  }

  let body: ReactNode
  switch (kind) {
    case 'text': {
      const key = isKey(p[0])
      body = (<>
        {props.isDescription && <Help>{tr("Это описание шаблона — тот же текст, что в «Правилах».")}</Help>}
        {key && (
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <span className="pill">{tr("ключ игры")}</span>
            <span className="muted" style={{ fontSize: 12 }}>{tr("Игра покажет свой текст по этому ключу.")}</span>
            <button className="btn small" onClick={() => setP(0, '', tr("Свой текст"))}><Pencil aria-hidden />{tr("Написать свой текст")}</button>
          </div>
        )}
        <TextArea value={p[0]} mono={key} onChange={(t, c) => setP(0, t, tr("Текст карточки"), c)} />
      </>)
      break
    }
    case 'win':
      body = (
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <span className="muted">{tr("значок")}</span>
          <span style={{ width: 170 }}><Select value={p[0]} options={WIN_ICONS} onChange={v => setP(0, v, tr("Значок победы"))} /></span>
          <span className="muted">{tr("текст")}</span>
          <span style={{ width: 230 }}><Select value={p[1]} options={WIN_SUMS} onChange={v => setP(1, v, tr("Текст победы"))} /></span>
        </div>
      )
      break
    case 'count':
      body = (
        <div className="row">
          <span style={{ width: 230 }}><Select value={p[0]} options={COUNT_KINDS} onChange={v => props.onChange({ ...b, p: [v, expectedBlock(doc, { type: 'text_count', p: [v, p[1] ?? ''] })?.p?.[1] ?? p[1] ?? '3'] }, tr("Вид числа"))} /></span>
          <NumInput value={Number(p[1] ?? 0)} int min={0} width={70} onChange={(n, c) => setP(1, String(n ?? 0), tr("Число в карточке"), c)} />
        </div>
      )
      break
    case 'dates':
      body = <Derived text={datesText(p[2] ?? '') || tr("дат нет")} />
      break
    case 'size':
      body = <Derived text={`${p[2]} × ${p[3]}`} />
      break
    case 'players': {
      const combo = (p[0] ?? '').replace('playersAndCommands_', '')
      body = (<>
        <Derived text={playersText(p)} />
        {!PLAYER_ICONS.has(combo) && <p className="help warn-text">{tr("Для сочетания {0} у игры, возможно, нет значка.", [combo.replace('_', '/')])}</p>}
      </>)
      break
    }
    case 'hero':
      body = (
        <div className="row">
          <span style={{ width: 200 }}><Select value={p[1]} options={HERO_KINDS} onChange={v => { const e = expectedBlock(doc, { type: 'players', p: [p[0] ?? 'type_Classic', v, p[2] ?? ''] }); props.onChange(e ?? { ...b, p: [p[0] ?? 'type_Classic', v, p[2] ?? ''] }, tr("Вид строки героев")) }} /></span>
          <b style={{ color: 'var(--text-hi)' }}>{p[2]}</b>
          <button className="btn small" onClick={goRules}>{tr("лимиты героев в «Правилах»")}</button>
        </div>
      )
      break
    case 'difficulty':
      body = <Stars value={Number((p[0] ?? '').replace('difficulty_', '')) || 0} onChange={n => props.onChange({ type: 'difficulty', p: [`difficulty_${n}`, `template_map_desc_diff_${n + 1}`] }, tr("Сложность"))} />
      break
    case 'time':
      body = (<>
        <div className="row">
          <NumInput value={Number(p[2])} int min={0} step={15} width={72} suffix={tr("мин")} onChange={(n, c) => setP(2, String(n ?? 0), tr("Время"), c)} />
          <span className="muted">–</span>
          <NumInput value={Number(p[3])} int min={0} step={15} width={72} suffix={tr("мин")} onChange={(n, c) => setP(3, String(n ?? 0), tr("Время"), c)} />
        </div>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          {TIME_PRESETS.map(([a, z]) => (
            <button key={a + '-' + z} className={'btn small' + (p[2] === String(a) && p[3] === String(z) ? ' on' : '')} onClick={() => props.onChange({ ...b, p: [p[0] ?? 'other_2', p[1] ?? 'template_map_desc_game_time_0', String(a), String(z)] }, tr("Время"))}>{a}–{z}</button>
          ))}
        </div>
      </>)
      break
    case 'tags':
      body = <TagsEditor value={p[0] ?? ''} doc={doc} onChange={v => props.onChange({ ...b, p: [v] }, tr("Метки"))} />
      break
    default:
      body = <RawParams b={b} onChange={props.onChange} />
  }

  return (
    <div id={`card-line-${props.i}`} className={'item card-line' + (props.selected ? ' sel' : '') + (strictOff ? ' off' : '')} onFocusCapture={props.onSelect} onClick={props.onSelect}>
      <div className="item-head">
        <span className="t">{KIND_LABEL[kind]}{kind === 'unknown' && <code className="field-key">{b.type}</code>}</span>
        {exp && !off && <span className="pill" title={tr("Значения берутся из правил шаблона")}>{tr("из правил")}</span>}
        {off && (
          <button className={'btn small' + (strictOff ? ' warn' : '')} title={tr("Заменить строку тем, что следует из правил")} onClick={e => { e.stopPropagation(); props.onChange(exp, tr("Как в правилах")) }}>
            <RefreshCw aria-hidden />{strictOff ? tr("исправить") : tr("как в правилах")}
          </button>
        )}
        <MoveButtons index={props.i} count={props.count} onMove={props.onMove} onDelete={props.onDelete} what={tr("строку")} />
      </div>
      <div className="item-body">
        {body}
        {props.expert && kind !== 'unknown' && (
          <details className="card-raw">
            <summary>{tr("Значения в файле")}</summary>
            <RawParams b={b} onChange={props.onChange} />
          </details>
        )}
      </div>
    </div>
  )
}

/** A value that comes from the rules: shown, edited where the rule lives. */
function Derived({ text }: { text: string }) {
  return (
    <div className="row">
      <b style={{ color: 'var(--text-hi)' }}>{text}</b>
      <button className="btn small" onClick={goRules}>{tr("изменить в «Правилах»")}</button>
    </div>
  )
}

function Stars({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div className="stars" role="radiogroup" aria-label={tr("Сложность")}>
      {[1, 2, 3, 4, 5].map(n => (
        <button key={n} type="button" role="radio" aria-checked={value === n} className={n <= value ? 'on' : ''} title={tr("{0} из 5", [n])} onClick={() => onChange(n)}>★</button>
      ))}
    </div>
  )
}

function TagsEditor({ value, doc, onChange }: { value: string; doc: Template; onChange: (v: string) => void }) {
  const tags = parseTags(value)
  const toggle = (n: number, on: boolean) => { const s = new Set(tags); if (on) s.add(n); else s.delete(n); onChange(joinTags(s)) }
  const group = (title: string, items: { n: number; label: string }[], hint?: string) => (
    <div className="tag-group">
      <span className="muted" title={hint}>{title}</span>
      <div className="row" style={{ flexWrap: 'wrap', gap: '2px 14px' }}>
        {items.map(t => <Toggle key={t.n} value={tags.has(t.n)} label={t.label} title={`map_tags_${t.n}`} onChange={on => toggle(t.n, on)} />)}
      </div>
    </div>
  )
  const length = [3, 4, 5].find(n => tags.has(n))
  const want = derivedTags(doc)
  const shown = [14, 15, 16].filter(n => tags.has(n))
  const derivedOk = syncTags(doc, value) === joinTags(tags)
  const known = new Set([...Object.values(TAG_GROUPS).flat().map(t => t.n)])
  const other = [...tags].filter(n => !known.has(n))
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      {group(tr("Соперники"), TAG_GROUPS.versus, tr("По сообщениям сообщества"))}
      <div className="tag-group">
        <span className="muted" title={tr("Ровно одна из меток 3/4/5: длина партии или размер карты (смысл не подтверждён)")}>{tr("Длина партии")}</span>
        <span style={{ width: 170 }}><Select value={String(length ?? 0)} options={[{ value: '0', label: tr("не указана") }, ...TAG_GROUPS.length.map(t => ({ value: String(t.n), label: t.label }))]}
          onChange={v => { const s = new Set(tags); [3, 4, 5].forEach(n => s.delete(n)); if (v !== '0') s.add(Number(v)); onChange(joinTags(s)) }} /></span>
      </div>
      {group(tr("Экономика"), TAG_GROUPS.economy, tr("Метки 7 и 8 по сообщениям сообщества описывают уровень экономики; какая что значит, не подтверждено"))}
      {group(tr("Победа"), TAG_GROUPS.special, tr("Метка 11 стоит у всех встроенных шаблонов с особым условием победы"))}
      <div className="tag-group">
        <span className="muted">{tr("Режим и команды")}</span>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          {shown.map(n => <span key={n} className="pill">{TAG_GROUPS.derived.find(t => t.n === n)?.label}</span>)}
          {derivedOk ? <span className="muted" style={{ fontSize: 12 }}>{tr("из правил")}</span>
            : <button className="btn small warn" onClick={() => onChange(syncTags(doc, value))}><RefreshCw aria-hidden />{tr("по правилам: {0}", [want.map(n => TAG_GROUPS.derived.find(t => t.n === n)?.label).join(', ')])}</button>}
        </div>
      </div>
      <details>
        <summary className="muted" style={{ cursor: 'pointer', fontSize: 12 }}>{tr("Метки с неизвестным смыслом")}{other.length + TAG_GROUPS.unknown.filter(t => tags.has(t.n)).length > 0 ? ` · ${[...TAG_GROUPS.unknown.filter(t => tags.has(t.n)).map(t => t.n), ...other].join(', ')}` : ''}</summary>
        <div className="row" style={{ flexWrap: 'wrap', gap: '2px 14px', marginTop: 4 }}>
          {[...TAG_GROUPS.unknown, ...other.map(n => ({ n, label: String(n) }))].map(t => <Toggle key={t.n} value={tags.has(t.n)} label={t.label} title={`map_tags_${t.n}`} onChange={on => toggle(t.n, on)} />)}
        </div>
      </details>
    </div>
  )
}

/** The block's raw parameters, for unknown blocks and the detailed mode. */
function RawParams({ b, onChange }: { b: CardBlock; onChange: (b: CardBlock, label: string, c?: string) => void }) {
  const p = b.p ?? []
  return (
    <div style={{ display: 'grid', gap: 4 }}>
      {p.map((v, k) => (
        <div className="row" key={k}>
          <span className="muted mono" style={{ width: 18, fontSize: 11 }}>{k}</span>
          <span style={{ flex: 1 }}><TextInput value={v} mono onChange={(t, c) => { const np = [...p]; np[k] = t; onChange({ ...b, p: np }, tr("Параметр блока"), c) }} /></span>
        </div>
      ))}
      <div className="row">
        <button className="btn small" onClick={() => onChange({ ...b, p: [...p, ''] }, tr("Параметр блока"))}><Plus aria-hidden />{tr("параметр")}</button>
        {p.length > 0 && <button className="btn small" onClick={() => onChange({ ...b, p: p.slice(0, -1) }, tr("Параметр блока"))}>{tr("− последний")}</button>}
      </div>
    </div>
  )
}

/** Approximate rendering of the lobby card; a click on a line opens it in the editor. */
function CardPreview({ blocks, name, selected, onPick }: { blocks: CardBlock[]; name: string; selected: number | null; onPick: (i: number) => void }) {
  const picture = usePreviewUrl()
  const [open, setOpen] = useState(false)
  const line = (i: number, label: string, value: ReactNode) => (
    <div key={i} className={'card-pv-line' + (selected === i ? ' sel' : '')} onClick={() => onPick(i)}>
      <span className="muted">{label}</span><span style={{ color: 'var(--text-hi)', textAlign: 'right' }}>{value}</span>
    </div>
  )
  return (
    <div className="card-pv" aria-label={tr("Предпросмотр карточки")}>
      {picture && <button className="card-picture" onClick={() => setOpen(true)} title={tr("Картинка шаблона в списке игры — открыть предпросмотр")}><img src={picture} alt="" /></button>}
      {open && <PreviewDialog onClose={() => setOpen(false)} />}
      <div className="card-pv-title">{name}</div>
      {blocks.map((b, i) => {
        const p = b.p ?? []
        switch (cardKind(b)) {
          case 'spacer': return <div key={i} style={{ height: 8 }} />
          case 'text': return (
            <p key={i} className={'card-pv-line card-pv-text' + (isKey(p[0]) ? ' mono' : '') + (selected === i ? ' sel' : '')} onClick={() => onPick(i)}>
              {p[0] || <span className="muted">{tr("пустой текст")}</span>}
            </p>
          )
          case 'win': return line(i, tr("Победа"), `${labelOf(WIN_ICONS, p[0])} · ${labelOf(WIN_SUMS, p[1])}`)
          case 'count': return line(i, labelOf(COUNT_KINDS, p[0]), p[1] ?? '')
          case 'dates': return line(i, tr("Бои турнира"), datesText(p[2] ?? ''))
          case 'size': return line(i, tr("Размер"), `${p[2]} × ${p[3]}`)
          case 'players': return line(i, tr("Игроки"), playersText(p))
          case 'hero': return line(i, labelOf(HERO_KINDS, p[1]), p[2] ?? '')
          case 'difficulty': return line(i, tr("Сложность"), '★'.repeat(Number(p[0]?.replace('difficulty_', '') ?? 0)))
          case 'time': return line(i, tr("Время"), tr("{0}–{1} мин", [p[2], p[3]]))
          case 'tags': {
            const all = Object.values(TAG_GROUPS).flat()
            const names = [...parseTags(p[0])].map(n => all.find(t => t.n === n && t.label !== String(n))?.label ?? `#${n}`)
            return <div key={i} className={'card-pv-line muted' + (selected === i ? ' sel' : '')} style={{ fontSize: 11.5, display: 'block' }} onClick={() => onPick(i)}>{tr("метки: {0}", [names.join(', ')])}</div>
          }
          default: return <div key={i} className={'card-pv-line muted' + (selected === i ? ' sel' : '')} onClick={() => onPick(i)}>{b.type}: {p.join(', ')}</div>
        }
      })}
    </div>
  )
}
