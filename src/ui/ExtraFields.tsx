import { useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Section } from './fields'
import { useEditor } from '../core/store'
import { tr } from '../i18n'

/**
 * Fields the editor has no dedicated control for (rare keys, newer game versions).
 * They are always preserved; here they can be viewed and edited as JSON.
 */
export function ExtraFields(props: { title?: string; obj: object; known: Set<string>; onChange: (k: string, v: unknown) => void; compact?: boolean; suggestions?: { key: string; hint: string; value: unknown }[] }) {
  const extra = Object.keys(props.obj).filter(k => !props.known.has(k))
  const [newKey, setNewKey] = useState('')
  const expert = useEditor(s => s.expert)
  if (!expert && !extra.length) return null
  const body = (
    <>
      {extra.length === 0 && <p className="help">{tr("Других полей нет.")}</p>}
      {extra.map(k => (
        <JsonField key={k} k={k} value={(props.obj as Record<string, unknown>)[k]} onChange={v => props.onChange(k, v)} />
      ))}
      <div className="row">
        <input className="text mono" placeholder={tr("новое поле")} value={newKey} onChange={e => setNewKey(e.target.value.trim())} />
        <button className="btn small secondary" disabled={!newKey || newKey in props.obj} onClick={() => { props.onChange(newKey, true); setNewKey('') }}>{tr("Добавить")}</button>
      </div>
      {props.suggestions && props.suggestions.filter(s => !(s.key in props.obj)).length > 0 && (
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <span className="muted" style={{ fontSize: 12 }}>{tr("Поля движка:")}</span>
          {props.suggestions.filter(s => !(s.key in props.obj)).map(s => (
            <button key={s.key} className="btn small" title={s.hint} onClick={() => props.onChange(s.key, s.value)}><code>{s.key}</code></button>
          ))}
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
      <p className="help">{tr("Поля без отдельного редактора сохраняются как есть. Значение — в формате JSON.")}</p>
      {body}
    </Section>
  )
}

function JsonField({ k, value, onChange }: { k: string; value: unknown; onChange: (v: unknown) => void }) {
  const text = JSON.stringify(value)
  const [t, setT] = useState(text)
  const [err, setErr] = useState(false)
  useEffect(() => { setT(text); setErr(false) }, [text])
  return (
    <div className="field field-wide">
      <span className="field-label" style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <code style={{ color: 'var(--text)' }}>{k}</code>
        <button className="btn icon small" style={{ marginLeft: 'auto' }} title={tr("Удалить поле")} onClick={() => onChange(undefined)}><Trash2 aria-label={tr("Удалить поле")} /></button>
      </span>
      <textarea className={'text mono' + (err ? ' invalid' : '')} rows={Math.min(8, Math.max(1, Math.ceil(t.length / 40)))} value={t} spellCheck={false}
        onChange={e => { setT(e.target.value); try { JSON.parse(e.target.value); setErr(false) } catch { setErr(true) } }}
        onBlur={() => { if (!err && t !== text) onChange(JSON.parse(t)) }} />
    </div>
  )
}
