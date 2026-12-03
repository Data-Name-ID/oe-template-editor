import type { Draft } from 'immer'
import { RefreshCw, Trash2, ArrowUp, Plus } from 'lucide-react'
import { useEditor } from '../../core/store'
import type { Template } from '../../core/types'
import { NumInput, Select, TextInput, Toggle, Help, Field } from '../fields'
import { buildDescBlocks, battleDates } from '../../core/rules'

type Block = { type: string; p?: string[] }
const edit = (label: string, fn: (d: Draft<Template>) => void, c?: string) => useEditor.getState().edit(label, fn, c)

const BLOCK_TYPES = [
  { value: 'text', label: 'Текст' }, { value: 'spacer', label: 'Отступ' }, { value: 'win_con', label: 'Условие победы' },
  { value: 'text_count', label: 'Текст с числом' }, { value: 'dates', label: 'Даты турнира' }, { value: 'size', label: 'Размер' },
  { value: 'players', label: 'Игроки / герои' }, { value: 'difficulty', label: 'Сложность' }, { value: 'time', label: 'Время партии' }, { value: 'tags', label: 'Метки' },
]
const TAGS: Record<number, string> = { 3: 'малая карта', 4: 'средняя', 5: 'большая', 14: 'один герой', 15: 'классика', 16: 'команды' }

/** Mismatches between the info card and the real rules (the built-ins often drift). */
function drift(t: Template, blocks: Block[]): string[] {
  const out: string[] = []
  const size = blocks.find(b => b.type === 'size')
  if (size && (size.p?.[2] !== String(t.sizeX) || size.p?.[3] !== String(t.sizeZ))) out.push(`Размер в карточке ${size.p?.[2]}×${size.p?.[3]}, а на самом деле ${t.sizeX}×${t.sizeZ}`)
  const pl = blocks.find(b => b.type === 'players' && b.p?.[0]?.startsWith('playersAndCommands'))
  if (pl && pl.p?.[2] !== String(t.spawnInfos.length)) out.push(`Игроков в карточке ${pl.p?.[2]}, а в шаблоне ${t.spawnInfos.length}`)
  const w = (t.gameRules.winConditions ?? {}) as Record<string, unknown>
  const dates = blocks.find(b => b.type === 'dates')
  if (w.tournament) {
    const calc = battleDates((w.tournamentAnnounceDays as number[]) ?? [], (w.tournamentDays as number[]) ?? []).map(d => d.code).join(',')
    if (dates && dates.p?.[2] !== calc) out.push(`Даты турнира в карточке ${dates.p?.[2]}, по правилам ${calc}`)
    if (!dates) out.push('Включён турнир, но в карточке нет дат')
  }
  const hm = blocks.find(b => b.p?.[1] === 'template_map_desc_hero_max')
  if (hm && hm.p?.[2] !== String(t.gameRules.heroCountMax)) out.push(`Макс. героев в карточке ${hm.p?.[2]}, в правилах ${t.gameRules.heroCountMax}`)
  if (blocks[0]?.p?.[0] && blocks[0].p[0] !== t.description) out.push('Первый текст карточки не совпадает с ключом описания шаблона')
  return out
}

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
        <h1>Карточка в игре</h1>
        <p className="lead">Описание, которое игрок видит при выборе шаблона. Это только текст: настоящие правила задаются в других разделах, поэтому карточку удобно пересобирать из них.</p>
        <div className="row" style={{ marginBottom: 12 }}>
          <button className="btn primary" onClick={() => set(buildDescBlocks(doc, blocks), 'Пересобрать карточку')}><RefreshCw aria-hidden />Пересобрать из правил</button>
          <span className="muted">Тексты, сложность, время и метки сохранятся.</span>
        </div>
        {problems.length > 0 && (
          <ul className="problems" style={{ marginBottom: 12 }}>
            {problems.map((p, i) => <li key={i} style={{ cursor: 'default' }}><span className="lvl warning">•</span>{p}</li>)}
          </ul>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 24, alignItems: 'start' }}>
          <div>
            <div className="subhead" style={{ marginBottom: 6 }}>Быстрые настройки</div>
            {diffIdx >= 0 && (
              <Field label="Сложность">
                <Select value={blocks[diffIdx].p?.[0]?.replace('difficulty_', '')} options={['1', '2', '3', '4', '5'].map(v => ({ value: v, label: '★'.repeat(Number(v)) }))}
                  onChange={v => upd(diffIdx, { type: 'difficulty', p: [`difficulty_${v}`, `template_map_desc_diff_${Number(v) + 1}`] }, 'Сложность')} />
              </Field>
            )}
            {timeIdx >= 0 && (
              <Field label="Время партии, мин">
                <div className="row">
                  <NumInput value={Number(blocks[timeIdx].p?.[2])} int min={0} step={15} onChange={(n, c) => { const p = [...(blocks[timeIdx].p ?? [])]; p[2] = String(n ?? 0); upd(timeIdx, { type: 'time', p }, 'Время', c) }} />
                  <span className="muted">–</span>
                  <NumInput value={Number(blocks[timeIdx].p?.[3])} int min={0} step={15} onChange={(n, c) => { const p = [...(blocks[timeIdx].p ?? [])]; p[3] = String(n ?? 0); upd(timeIdx, { type: 'time', p }, 'Время', c) }} />
                </div>
              </Field>
            )}
            {tagsIdx >= 0 && (
              <div className="field field-wide">
                <span className="field-label">Метки <code className="field-key">map_tags_1…16</code></span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4 }}>
                  {Array.from({ length: 16 }, (_, k) => k + 1).map(n => (
                    <Toggle key={n} value={tags.has(n)} title={TAGS[n] ?? 'значение неизвестно'} label={TAGS[n] ? `${n} · ${TAGS[n]}` : String(n)}
                      onChange={on => { const s = new Set(tags); on ? s.add(n) : s.delete(n); upd(tagsIdx, { type: 'tags', p: [[...s].sort((a, b) => a - b).map(x => `map_tags_${x}`).join(',')] }, 'Метки') }} />
                  ))}
                </div>
              </div>
            )}
            <div className="subhead" style={{ margin: '14px 0 6px' }}>Блоки карточки</div>
            <div className="items">
              {blocks.map((b, i) => (
                <div className="item" key={i}>
                  <div className="item-head">
                    <span className="n">{i + 1}</span>
                    <Select value={b.type} options={BLOCK_TYPES} onChange={t => upd(i, t === 'spacer' ? { type: t } : { type: t, p: b.p ?? [''] }, 'Тип блока')} />
                    <span className="t" />
                    <button className="btn icon small" disabled={i === 0} title="Выше" onClick={() => { const a = [...blocks]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; set(a, 'Порядок блоков') }}><ArrowUp aria-label="Выше" /></button>
                    <button className="btn icon small" title="Удалить блок" onClick={() => set(blocks.filter((_, j) => j !== i), 'Удалить блок')}><Trash2 aria-label="Удалить" /></button>
                  </div>
                  {b.type !== 'spacer' && (
                    <div className="item-body">
                      {(b.p ?? []).map((v, k) => (
                        <TextInput key={k} value={v} mono onChange={(t, c) => { const p = [...(b.p ?? [])]; p[k] = t; upd(i, { ...b, p }, 'Параметр блока', c) }} />
                      ))}
                      <div className="row">
                        <button className="btn small" onClick={() => upd(i, { ...b, p: [...(b.p ?? []), ''] }, 'Параметр блока')}><Plus aria-hidden />параметр</button>
                        {(b.p?.length ?? 0) > 0 && <button className="btn small" onClick={() => upd(i, { ...b, p: (b.p ?? []).slice(0, -1) }, 'Параметр блока')}>− последний</button>}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <button className="btn small" style={{ marginTop: 6 }} onClick={() => set([...blocks, { type: 'text', p: [''] }], 'Новый блок')}><Plus aria-hidden />Блок</button>
          </div>
          <CardPreview blocks={blocks} name={doc.name} />
        </div>
        <Help>Все тексты — ключи локализации игры. Для своих ключей игра, скорее всего, покажет сам ключ.</Help>
      </div>
    </div>
  )
}

/** Approximate rendering of the lobby card, so authors see what each block becomes. */
function CardPreview({ blocks, name }: { blocks: Block[]; name: string }) {
  const line = (label: string, value: string) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '3px 0' }}><span className="muted">{label}</span><span style={{ color: 'var(--text-hi)', textAlign: 'right' }}>{value}</span></div>
  )
  return (
    <div style={{ position: 'sticky', top: 0, border: '1px solid var(--line-strong)', borderRadius: 3, padding: '12px 14px', background: 'var(--bg-1)' }} aria-label="Предпросмотр карточки">
      <div style={{ font: '600 16px var(--font-head)', color: 'var(--text-hi)', letterSpacing: '0.02em', borderBottom: '1px solid color-mix(in oklab, var(--gilt) 45%, transparent)', paddingBottom: 6, marginBottom: 6 }}>{name}</div>
      {blocks.map((b, i) => {
        const p = b.p ?? []
        switch (b.type) {
          case 'spacer': return <div key={i} style={{ height: 8 }} />
          case 'text': return <p key={i} className="mono" style={{ margin: '2px 0', color: 'var(--text)', fontSize: 11.5 }}>{p[0]}</p>
          case 'win_con': return <div key={i}>{line('Победа', `${p[0]?.replace('winCondition_', '')} · ${p[1] ?? ''}`)}</div>
          case 'size': return <div key={i}>{line('Размер', `${p[2]} × ${p[3]}`)}</div>
          case 'players': return <div key={i}>{line(p[1]?.includes('hero') ? (p[1].includes('max') ? 'Героев максимум' : p[1].includes('plus') ? 'Прибавка героев' : 'Героев в начале') : 'Игроки', p.slice(2).join(' / '))}</div>
          case 'difficulty': return <div key={i}>{line('Сложность', '★'.repeat(Number(p[0]?.replace('difficulty_', '') ?? 0)))}</div>
          case 'time': return <div key={i}>{line('Время', `${p[2]}–${p[3]} мин`)}</div>
          case 'dates': return <div key={i}>{line('Бои турнира', (p[2] ?? '').split(',').map(c => `${c[0]}·${c[1]}·${c[2]}`).join(', '))}</div>
          case 'text_count': return <div key={i}>{line(p[0]?.includes('battle') ? 'Побед для турнира' : p[0]?.includes('capture') ? 'Дней удержания' : p[0] ?? '', p[1] ?? '')}</div>
          case 'tags': return <div key={i} className="muted" style={{ fontSize: 11.5 }}>метки: {(p[0] ?? '').replace(/map_tags_/g, '')}</div>
          default: return <div key={i} className="muted">{b.type}: {p.join(', ')}</div>
        }
      })}
    </div>
  )
}
