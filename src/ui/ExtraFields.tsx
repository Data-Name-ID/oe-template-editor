import { useEffect, useState } from 'react'
import { Braces, Plus, Trash2 } from 'lucide-react'
import { ChipList, Combo, NumInput, Section, TextInput, Toggle, type Opt } from './fields'
import { useEditor } from '../core/store'
import { tr } from '../i18n'

/** A field the game engine reads but no built-in template uses: offered by name, edited by its type. */
export interface EngineField { key: string; label?: string; hint: string; value: unknown; options?: Opt[] }

/**
 * Fields the editor has no dedicated control for (rare keys, newer game versions).
 * They are always preserved. Each gets a control by its value (switch, number, text, list);
 * only objects and mixed lists are edited as JSON.
 */
export function ExtraFields(props: { title?: string; obj: object; known: Set<string>; onChange: (k: string, v: unknown) => void; compact?: boolean; suggestions?: EngineField[] }) {
  const extra = Object.keys(props.obj).filter(k => !props.known.has(k))
  const [newKey, setNewKey] = useState('')
  const expert = useEditor(s => s.expert)
  if (!expert && !extra.length) return null
  const engine = new Map((props.suggestions ?? []).map(s => [s.key, s]))
  const offered = (props.suggestions ?? []).filter(s => !(s.key in props.obj))
  const body = (
    <>
      {extra.length === 0 && <p className="help">{tr("Других полей нет.")}</p>}
      {extra.map(k => (
        <ExtraField key={k} k={k} value={(props.obj as Record<string, unknown>)[k]} def={engine.get(k)} onChange={v => props.onChange(k, v)} />
      ))}
      {offered.length > 0 && (
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <span className="muted" style={{ fontSize: 12 }}>{tr("Поля движка:")}</span>
          {offered.map(s => (
            <button key={s.key} className="btn small" title={`${s.key}\n${s.hint}`} onClick={() => props.onChange(s.key, s.value)}><Plus aria-hidden />{s.label ?? s.key}</button>
          ))}
        </div>
      )}
      {expert && (
        <div className="row">
          <input className="text mono" placeholder={tr("новое поле")} value={newKey} onChange={e => setNewKey(e.target.value.trim())} />
          <button className="btn small secondary" disabled={!newKey || newKey in props.obj} onClick={() => { props.onChange(newKey, engine.get(newKey)?.value ?? true); setNewKey('') }}>{tr("Добавить")}</button>
        </div>
      )}
    </>
  )
  if (props.compact) {
    if (!extra.length && !expert) return null
    return <><div className="subhead">{tr("Прочие поля")}</div>{body}</>
  }
  return (
    <Section title={props.title ?? tr("Прочие поля")} defaultOpen={extra.length > 0} aside={extra.length ? <span className="pill">{extra.length}</span> : undefined}>
      <p className="help">{tr("Поля без отдельного редактора сохраняются как есть.")}</p>
      {body}
    </Section>
  )
}

type Shape = 'bool' | 'number' | 'string' | 'strings' | 'numbers' | 'json'
function shapeOf(v: unknown): Shape {
  if (typeof v === 'boolean') return 'bool'
  if (typeof v === 'number') return 'number'
  if (typeof v === 'string') return 'string'
  if (Array.isArray(v) && v.every(x => typeof x === 'string')) return 'strings'
  if (Array.isArray(v) && v.length > 0 && v.every(x => typeof x === 'number')) return 'numbers'
  return 'json'
}

function ExtraField({ k, value, def, onChange }: { k: string; value: unknown; def?: EngineField; onChange: (v: unknown) => void }) {
  const shape = shapeOf(value)
  const [asJson, setAsJson] = useState(shape === 'json')
  const json = asJson || shape === 'json'
  let control
  if (json) control = <JsonValue value={value} onChange={onChange} />
  else switch (shape) {
    case 'bool': control = <Toggle value={value as boolean} label={value ? tr("да") : tr("нет")} onChange={onChange} />; break
    case 'number': control = <NumInput value={value as number} onChange={n => onChange(n ?? 0)} />; break
    case 'string': control = def?.options ? <Combo value={value as string} options={def.options} onChange={onChange} /> : <TextInput value={value as string} onChange={onChange} />; break
    case 'strings': control = <ChipList value={value as string[]} options={def?.options} onChange={onChange} placeholder={tr("значение…")} />; break
    case 'numbers': {
      const a = value as number[]
      control = (
        <div className="row" style={{ flexWrap: 'wrap' }}>
          {a.map((x, i) => <NumInput key={i} value={x} width={70} onChange={n => onChange(a.map((y, j) => (j === i ? n ?? 0 : y)))} />)}
          <button className="btn icon small" title={tr("Добавить число")} onClick={() => onChange([...a, a[a.length - 1] ?? 0])}><Plus aria-label={tr("Добавить число")} /></button>
          {a.length > 1 && <button className="btn small" onClick={() => onChange(a.slice(0, -1))}>{tr("− последнее")}</button>}
        </div>
      )
    }
  }
  return (
    <div className="field field-wide" title={def?.hint}>
      <span className="field-label" style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <span style={{ color: 'var(--text)' }}>{def?.label ?? <code>{k}</code>}</span>
        {def?.label && <code className="field-key">{k}</code>}
        {def && <span className="no-effect" title={tr("Поле читает движок игры, но во встроенных шаблонах его нет: действие не проверено")}>{tr("поле движка")}</span>}
        <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 2 }}>
          {shape !== 'json' && <button className={'btn icon small' + (asJson ? ' on' : '')} title={tr("Править как JSON")} onClick={() => setAsJson(!asJson)}><Braces aria-label={tr("Править как JSON")} /></button>}
          <button className="btn icon small" title={tr("Удалить поле")} onClick={() => onChange(undefined)}><Trash2 aria-label={tr("Удалить поле")} /></button>
        </span>
      </span>
      {control}
    </div>
  )
}

function JsonValue({ value, onChange }: { value: unknown; onChange: (v: unknown) => void }) {
  const text = JSON.stringify(value)
  const [t, setT] = useState(text)
  const [err, setErr] = useState(false)
  useEffect(() => { setT(text); setErr(false) }, [text])
  return (
    <textarea className={'text mono' + (err ? ' invalid' : '')} rows={Math.min(8, Math.max(1, Math.ceil(t.length / 40)))} value={t} spellCheck={false}
      onChange={e => { setT(e.target.value); try { JSON.parse(e.target.value); setErr(false) } catch { setErr(true) } }}
      onBlur={() => { if (!err && t !== text) onChange(JSON.parse(t)) }} />
  )
}
