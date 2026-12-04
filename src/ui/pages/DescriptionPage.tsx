import type { Draft } from 'immer'
import { useState } from 'react'
import { RefreshCw, Trash2, ArrowUp, Plus } from 'lucide-react'
import { useEditor } from '../../core/store'
import type { Template } from '../../core/types'
import { NumInput, Select, TextInput, TextArea, Toggle, Help, Field } from '../fields'
import { buildDescBlocks, descDrift as drift, WIN_CONDITIONS } from '../../core/rules'
import { tr, trn } from '../../i18n'
import { PreviewDialog, usePreviewUrl } from '../PreviewDialog'

const WIN_ICON: Record<string, string> = { Classic: tr("классика"), StartingCapital: tr("столица"), StartingCity: tr("стартовый город"), StartingHero: tr("стартовый герой"), FinalBattle: tr("финальная битва"), Tournament: tr("турнир") }

type Block = { type: string; p?: string[] }
const edit = (label: string, fn: (d: Draft<Template>) => void, c?: string) => useEditor.getState().edit(label, fn, c)

const BLOCK_TYPES = [
  { value: 'text', label: tr("Текст") }, { value: 'spacer', label: tr("Отступ") }, { value: 'win_con', label: tr("Условие победы") },
  { value: 'text_count', label: tr("Текст с числом") }, { value: 'dates', label: tr("Даты турнира") }, { value: 'size', label: tr("Размер") },
  { value: 'players', label: tr("Игроки / герои") }, { value: 'difficulty', label: tr("Сложность") }, { value: 'time', label: tr("Время партии") }, { value: 'tags', label: tr("Метки") },
]
const TAGS: Record<number, string> = { 3: tr("малая карта"), 4: tr("средняя"), 5: tr("большая"), 14: tr("один герой"), 15: tr("классика"), 16: tr("команды") }

export function DescriptionPage() {
  const doc = useEditor(s => s.doc)!
  const blocks: Block[] = doc.descBlocks?.blocks ?? []
  const set = (b: Block[], label: string, c?: string) => edit(label, d => { d.descBlocks = { ...(d.descBlocks ?? {}), blocks: b } }, c)
  const upd = (i: number, b: Block, label: string, c?: string) => set(blocks.map((x, j) => (j === i ? b : x)), label, c)
  const problems = drift(doc, blocks)
  const diffIdx = blocks.findIndex(b => b.type === 'difficulty')
  const timeIdx = blocks.findIndex(b => b.type === 'time')
  const tagsIdx = blocks.findIndex(b => b.type === 'tags')
  const tags = new Set((blocks[tagsIdx]?.p?.[0] ?? '').split(',').map(s => Number(s.trim().replace('map_tags_', ''))).filter(Boolean))

  return (
    <div className="page">
      <div className="page-inner">
        <h1>{tr("Карточка в игре")}</h1>
        <p className="lead">{tr("Описание, которое игрок видит при выборе шаблона. Это только текст: настоящие правила задаются в других разделах, поэтому карточку удобно пересобирать из них.")}</p>
        <div className="row" style={{ marginBottom: 12 }}>
          <button className="btn primary" onClick={() => set(buildDescBlocks(doc, blocks), tr("Пересобрать карточку"))}><RefreshCw aria-hidden />{tr("Пересобрать из правил")}</button>
          <span className="muted">{tr("Тексты, сложность, время и метки сохранятся.")}</span>
        </div>
        {problems.length > 0 && (
          <ul className="problems" style={{ marginBottom: 12 }}>
            {problems.map((p, i) => <li key={i} style={{ cursor: 'default' }}><span className="lvl warning">•</span>{p}</li>)}
          </ul>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 24, alignItems: 'start' }}>
          <div>
            <div className="subhead" style={{ marginBottom: 6 }}>{tr("Быстрые настройки")}</div>
            {diffIdx >= 0 && (
              <Field label={tr("Сложность")} hint={tr("Звёзды сложности в карточке шаблона")}>
                <Select value={blocks[diffIdx].p?.[0]?.replace('difficulty_', '')} options={['1', '2', '3', '4', '5'].map(v => ({ value: v, label: '★'.repeat(Number(v)) }))}
                  onChange={v => upd(diffIdx, { type: 'difficulty', p: [`difficulty_${v}`, `template_map_desc_diff_${Number(v) + 1}`] }, tr("Сложность"))} />
              </Field>
            )}
            {timeIdx >= 0 && (
              <Field label={tr("Время партии, мин")} hint={tr("Примерная длительность партии в карточке шаблона")}>
                <div className="row">
                  <NumInput value={Number(blocks[timeIdx].p?.[2])} int min={0} step={15} width={72} onChange={(n, c) => { const p = [...(blocks[timeIdx].p ?? [])]; p[2] = String(n ?? 0); upd(timeIdx, { type: 'time', p }, tr("Время"), c) }} />
                  <span className="muted">–</span>
                  <NumInput value={Number(blocks[timeIdx].p?.[3])} int min={0} step={15} width={72} onChange={(n, c) => { const p = [...(blocks[timeIdx].p ?? [])]; p[3] = String(n ?? 0); upd(timeIdx, { type: 'time', p }, tr("Время"), c) }} />
                </div>
              </Field>
            )}
            {tagsIdx >= 0 && (
              <div className="field field-wide">
                <span className="field-label">{trn("Метки {0}", [<code className="field-key">map_tags_1…16</code>])}</span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4 }}>
                  {Array.from({ length: 16 }, (_, k) => k + 1).map(n => (
                    <Toggle key={n} value={tags.has(n)} title={TAGS[n] ?? tr("значение неизвестно")} label={TAGS[n] ? `${n} · ${TAGS[n]}` : String(n)}
                      onChange={on => { const s = new Set(tags); on ? s.add(n) : s.delete(n); upd(tagsIdx, { type: 'tags', p: [[...s].sort((a, b) => a - b).map(x => `map_tags_${x}`).join(',')] }, tr("Метки")) }} />
                  ))}
                </div>
              </div>
            )}
            <div className="subhead" style={{ margin: '14px 0 6px' }}>{tr("Блоки карточки")}</div>
            <div className="items">
              {blocks.map((b, i) => (
                <div className="item" key={i}>
                  <div className="item-head">
                    <span className="n">{i + 1}</span>
                    <Select value={b.type} options={BLOCK_TYPES} onChange={t => upd(i, t === 'spacer' ? { type: t } : { type: t, p: b.p ?? [''] }, tr("Тип блока"))} />
                    <span className="t" />
                    <button className="btn icon small" disabled={i === 0} title={tr("Выше")} onClick={() => { const a = [...blocks]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; set(a, tr("Порядок блоков")) }}><ArrowUp aria-label={tr("Выше")} /></button>
                    <button className="btn icon small" title={tr("Удалить блок")} onClick={() => set(blocks.filter((_, j) => j !== i), tr("Удалить блок"))}><Trash2 aria-label={tr("Удалить")} /></button>
                  </div>
                  {b.type !== 'spacer' && (
                    <div className="item-body">
                      {(b.p ?? []).map((v, k) => (b.type === 'text' || v.length > 60)
                        ? <TextArea key={k} value={v} mono={/^[a-z0-9_]+$/.test(v)} onChange={(t, c) => { const p = [...(b.p ?? [])]; p[k] = t; upd(i, { ...b, p }, tr("Параметр блока"), c) }} />
                        : <TextInput key={k} value={v} mono onChange={(t, c) => { const p = [...(b.p ?? [])]; p[k] = t; upd(i, { ...b, p }, tr("Параметр блока"), c) }} />)}
                      <div className="row">
                        <button className="btn small" onClick={() => upd(i, { ...b, p: [...(b.p ?? []), ''] }, tr("Параметр блока"))}><Plus aria-hidden />{tr("параметр")}</button>
                        {(b.p?.length ?? 0) > 0 && <button className="btn small" onClick={() => upd(i, { ...b, p: (b.p ?? []).slice(0, -1) }, tr("Параметр блока"))}>{tr("− последний")}</button>}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <button className="btn small" style={{ marginTop: 6 }} onClick={() => set([...blocks, { type: 'text', p: [''] }], tr("Новый блок"))}><Plus aria-hidden />{tr("Блок")}</button>
          </div>
          <CardPreview blocks={blocks} name={doc.name} />
        </div>
        <Help>{tr("Все тексты — ключи локализации игры. Для своих ключей игра, скорее всего, покажет сам ключ.")}</Help>
      </div>
    </div>
  )
}

/** Approximate rendering of the lobby card, so authors see what each block becomes. */
function CardPreview({ blocks, name }: { blocks: Block[]; name: string }) {
  const picture = usePreviewUrl()
  const [open, setOpen] = useState(false)
  const line = (label: string, value: string) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '3px 0' }}><span className="muted">{label}</span><span style={{ color: 'var(--text-hi)', textAlign: 'right' }}>{value}</span></div>
  )
  return (
    <div style={{ position: 'sticky', top: 0, border: '1px solid var(--line-strong)', borderRadius: 3, padding: '12px 14px', background: 'var(--bg-1)' }} aria-label={tr("Предпросмотр карточки")}>
      {picture && <button className="card-picture" onClick={() => setOpen(true)} title={tr("Картинка шаблона в списке игры — открыть предпросмотр")}><img src={picture} alt="" /></button>}
      {open && <PreviewDialog onClose={() => setOpen(false)} />}
      <div style={{ font: '600 16px var(--font-head)', color: 'var(--text-hi)', letterSpacing: '0.02em', borderBottom: '1px solid color-mix(in oklab, var(--gilt) 45%, transparent)', paddingBottom: 6, marginBottom: 6 }}>{name}</div>
      {blocks.map((b, i) => {
        const p = b.p ?? []
        switch (b.type) {
          case 'spacer': return <div key={i} style={{ height: 8 }} />
          case 'text': return <p key={i} className={/^[a-z0-9_]+$/.test(p[0] ?? '') ? 'mono' : ''} style={{ margin: '2px 0', color: 'var(--text)', fontSize: /^[a-z0-9_]+$/.test(p[0] ?? '') ? 11.5 : 12.5 }}>{p[0]}</p>
          case 'win_con': return <div key={i}>{line(tr("Победа"), `${WIN_ICON[p[0]?.replace('winCondition_', '') ?? ''] ?? p[0]} · ${WIN_CONDITIONS.find(w => w.value === (p[1] ?? '').replace('_sum', ''))?.label ?? p[1] ?? ''}`)}</div>
          case 'size': return <div key={i}>{line(tr("Размер"), `${p[2]} × ${p[3]}`)}</div>
          case 'players': return <div key={i}>{line(p[1]?.includes('hero') ? (p[1].includes('max') ? tr("Героев максимум") : p[1].includes('plus') ? tr("Прибавка героев") : tr("Героев в начале")) : tr("Игроки"), p.slice(2).join(' / '))}</div>
          case 'difficulty': return <div key={i}>{line(tr("Сложность"), '★'.repeat(Number(p[0]?.replace('difficulty_', '') ?? 0)))}</div>
          case 'time': return <div key={i}>{line(tr("Время"), tr("{0}–{1} мин", [p[2], p[3]]))}</div>
          case 'dates': return <div key={i}>{line(tr("Бои турнира"), (p[2] ?? '').split(',').map(c => `${c[0]}·${c[1]}·${c[2]}`).join(', '))}</div>
          case 'text_count': return <div key={i}>{line(p[0]?.includes('battle') ? tr("Побед для турнира") : p[0]?.includes('capture') ? tr("Дней удержания") : p[0] ?? '', p[1] ?? '')}</div>
          case 'tags': return <div key={i} className="muted" style={{ fontSize: 11.5 }}>{tr("метки: {0}", [(p[0] ?? '').replace(/map_tags_/g, '')])}</div>
          default: return <div key={i} className="muted">{b.type}: {p.join(', ')}</div>
        }
      })}
    </div>
  )
}
