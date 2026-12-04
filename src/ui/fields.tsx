import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { useEditor } from '../core/store'
import { tr } from '../i18n'

let coalesceSeq = 0
/** A fresh coalesce key per focus session, so one typing session = one undo step. */
export function useCoalesceKey() {
  const ref = useRef<string>('')
  return {
    key: () => ref.current || (ref.current = 'c' + ++coalesceSeq),
    reset: () => { ref.current = '' },
  }
}

export function Field(props: { label: ReactNode; k?: string; hint?: string; children: ReactNode; wide?: boolean; warn?: string }) {
  return (
    <label className={'field' + (props.wide ? ' field-wide' : '') + (props.warn ? ' field-warn' : '')} title={props.hint}>
      <span className="field-label">
        {props.label}
        {props.k && <code className="field-key">{props.k}</code>}
      </span>
      {props.children}
      {props.warn && <span className="field-msg">{props.warn}</span>}
    </label>
  )
}

function fmt(v: number | undefined): string {
  if (v === undefined || v === null || Number.isNaN(v)) return ''
  return String(Number(v.toPrecision(12)))
}

/**
 * Numeric input. Arrow keys step (Shift ×10, Alt ×0.1), wheel is ignored to avoid accidental changes.
 * Empty input means "not set" when `optional`.
 */
export function NumInput(props: {
  value: number | undefined
  onChange: (v: number | undefined, coalesce: string) => void
  step?: number
  min?: number
  max?: number
  int?: boolean
  optional?: boolean
  placeholder?: string
  suffix?: string
  percent?: boolean
  width?: number
}) {
  const { value, step = 1, min, max, int, percent } = props
  const shown = percent && value !== undefined ? fmt(value * 100) : fmt(value)
  const [text, setText] = useState(shown)
  const [focused, setFocused] = useState(false)
  const ck = useCoalesceKey()
  useEffect(() => { if (!focused) setText(shown) }, [shown, focused])

  const clamp = (n: number) => {
    if (min !== undefined) n = Math.max(min, n)
    if (max !== undefined) n = Math.min(max, n)
    if (int) n = Math.round(n)
    return n
  }
  const commit = (raw: string) => {
    const t = raw.replace(',', '.').replace(/\s/g, '').trim()
    if (t === '') { if (props.optional) props.onChange(undefined, ck.key()); return }
    let n = Number(t)
    if (!Number.isFinite(n)) return
    if (percent) n = n / 100
    props.onChange(clamp(percent ? Number(n.toPrecision(10)) : n), ck.key())
  }
  const bad = text.trim() !== '' && !Number.isFinite(Number(text.replace(',', '.').replace(/\s/g, '')))
  return (
    <span className={'num' + (bad ? ' num-bad' : '')} style={props.width ? { width: props.width } : undefined}>
      <input
        inputMode="decimal"
        value={text}
        placeholder={props.placeholder ?? (props.optional ? tr("по умолч.") : '')}
        onFocus={() => { setFocused(true); ck.reset() }}
        onBlur={() => { setFocused(false); setText(shown) }}
        onChange={e => { setText(e.target.value); commit(e.target.value) }}
        onKeyDown={e => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault()
            const mult = e.shiftKey ? 10 : e.altKey ? 0.1 : 1
            const cur = value ?? 0
            const s = (percent ? step / 100 : step) * mult
            const n = clamp(Number((cur + (e.key === 'ArrowUp' ? s : -s)).toPrecision(10)))
            props.onChange(n, ck.key())
            setText(percent ? fmt(n * 100) : fmt(n))
          }
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
          if (e.key === 'Escape') { setText(shown); (e.target as HTMLInputElement).blur() }
        }}
      />
      {(props.suffix || percent) && <span className="num-suffix">{percent ? '%' : props.suffix}</span>}
    </span>
  )
}

export function TextInput(props: { value: string | undefined; onChange: (v: string, coalesce: string) => void; placeholder?: string; mono?: boolean; onCommit?: (v: string) => void; invalid?: boolean }) {
  const ck = useCoalesceKey()
  const [text, setText] = useState(props.value ?? '')
  const [focused, setFocused] = useState(false)
  useEffect(() => { if (!focused) setText(props.value ?? '') }, [props.value, focused])
  const deferred = !!props.onCommit
  return (
    <input
      className={'text' + (props.mono ? ' mono' : '') + (props.invalid ? ' invalid' : '')}
      value={text}
      placeholder={props.placeholder}
      spellCheck={false}
      onFocus={() => { setFocused(true); ck.reset() }}
      onBlur={() => { setFocused(false); if (deferred && text !== props.value) props.onCommit!(text) }}
      onChange={e => { setText(e.target.value); if (!deferred) props.onChange(e.target.value, ck.key()) }}
      onKeyDown={e => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
        if (e.key === 'Escape') { setText(props.value ?? ''); setTimeout(() => (e.target as HTMLInputElement).blur()) }
      }}
    />
  )
}

export function Toggle(props: { value: boolean | undefined; onChange: (v: boolean) => void; label?: ReactNode; title?: string; indeterminate?: boolean }) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { if (ref.current) ref.current.indeterminate = !!props.indeterminate }, [props.indeterminate])
  return (
    <span className="toggle" title={props.title}>
      <input ref={ref} type="checkbox" checked={!!props.value} onChange={e => props.onChange(e.target.checked)} />
      {props.label && <span>{props.label}</span>}
    </span>
  )
}

export interface Opt { value: string; label?: string; hint?: string }

export function Select(props: { value: string | undefined; options: (Opt | string)[]; onChange: (v: string) => void; allowCustom?: boolean; placeholder?: string }) {
  const opts = props.options.map(o => (typeof o === 'string' ? { value: o } : o))
  const known = props.value === undefined || opts.some(o => o.value === props.value)
  return (
    <select className="select" value={props.value ?? ''} onChange={e => props.onChange(e.target.value)}>
      {props.value === undefined && <option value="" disabled>{props.placeholder ?? '—'}</option>}
      {!known && <option value={props.value}>{tr("{0} (неизвестно)", [props.value])}</option>}
      {opts.map(o => <option key={o.value} value={o.value} title={o.hint}>{o.label ?? o.value}</option>)}
    </select>
  )
}

/** Free-text input with a filtered suggestion list. */
export function Combo(props: {
  value: string | undefined
  options: (Opt | string)[]
  onChange: (v: string) => void
  placeholder?: string
  mono?: boolean
  clearOnPick?: boolean
  autoFocus?: boolean
  invalid?: boolean
  onCancel?: () => void
}) {
  const [text, setText] = useState(props.value ?? '')
  const [open, setOpen] = useState(false)
  const [hi, setHi] = useState(0)
  const listId = useId()
  const wrap = useRef<HTMLSpanElement>(null)
  useEffect(() => { if (!open) setText(props.value ?? '') }, [props.value, open])
  const opts = useMemo(() => props.options.map(o => (typeof o === 'string' ? { value: o } : o)), [props.options])
  const filtered = useMemo(() => {
    const q = text.trim().toLowerCase()
    if (!q || q === (props.value ?? '').toLowerCase()) return opts.slice(0, 300)
    const words = q.split(/[\s_]+/).filter(Boolean)
    return opts.filter(o => {
      const hay = (o.value + ' ' + (o.label ?? '')).toLowerCase()
      return words.every(w => hay.includes(w))
    }).slice(0, 300)
  }, [text, opts, props.value])

  const pick = (v: string) => {
    props.onChange(v)
    setOpen(false)
    setText(props.clearOnPick ? '' : v)
  }
  return (
    <span className="combo" ref={wrap}>
      <input
        className={'text' + (props.mono !== false ? ' mono' : '') + (props.invalid ? ' invalid' : '')}
        value={text}
        placeholder={props.placeholder}
        autoFocus={props.autoFocus}
        spellCheck={false}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        onFocus={() => { setOpen(true); setHi(0) }}
        onBlur={e => {
          if (wrap.current?.contains(e.relatedTarget as Node)) return
          setOpen(false)
          const t = text.trim()
          if (!props.clearOnPick && t !== (props.value ?? '') && t) props.onChange(t)
          if (!t && props.onCancel) props.onCancel()
        }}
        onChange={e => { setText(e.target.value); setOpen(true); setHi(0) }}
        onKeyDown={e => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => Math.min(filtered.length - 1, h + 1)) }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(0, h - 1)) }
          else if (e.key === 'Enter') {
            e.preventDefault()
            const t = text.trim()
            // Enter takes the highlighted suggestion; with no suggestions the typed text is used as-is.
            if (open && filtered[hi]) pick(filtered[hi].value)
            else if (t) pick(t)
          } else if (e.key === 'Escape') { setOpen(false); setText(props.value ?? ''); props.onCancel?.() }
        }}
      />
      {open && filtered.length > 0 && (
        <ul className="combo-list" id={listId} role="listbox">
          {filtered.map((o, i) => (
            <li
              key={o.value}
              role="option"
              aria-selected={i === hi}
              className={i === hi ? 'hi' : ''}
              tabIndex={-1}
              onMouseDown={e => { e.preventDefault(); pick(o.value) }}
              onMouseEnter={() => setHi(i)}
            >
              {o.label ? <><span>{o.label}</span><code>{o.value}</code></> : <code>{o.value}</code>}
            </li>
          ))}
        </ul>
      )}
    </span>
  )
}

/** Editable list of identifiers shown as compact chips. */
export function ChipList(props: { value: string[]; onChange: (v: string[]) => void; options?: (Opt | string)[]; placeholder?: string; labelOf?: (v: string) => string | undefined; hintOf?: (v: string) => string | undefined; invalid?: (v: string) => boolean }) {
  const [adding, setAdding] = useState(false)
  const opts = useMemo(() => (props.options ?? []).filter(o => !props.value.includes(typeof o === 'string' ? o : o.value)), [props.options, props.value])
  return (
    <div className="chips">
      {props.value.map((v, i) => {
        const label = props.labelOf?.(v)
        return (
          <span key={v + i} className={'chip' + (props.invalid?.(v) ? ' chip-bad' : '')} title={[label ? v : '', props.hintOf?.(v) ?? ''].filter(Boolean).join('\n') || undefined}>
            {label ?? <code>{v}</code>}
            <button type="button" aria-label={tr("Убрать {0}", [v])} onClick={() => props.onChange(props.value.filter((_, j) => j !== i))}>×</button>
          </span>
        )
      })}
      {adding ? (
        <Combo value="" options={opts} clearOnPick autoFocus placeholder={props.placeholder ?? tr("идентификатор…")}
          onChange={v => { if (v && !props.value.includes(v)) props.onChange([...props.value, v]) }}
          onCancel={() => setAdding(false)} />
      ) : (
        <button type="button" className="chip-add" onClick={() => setAdding(true)}>{tr("+ добавить")}</button>
      )}
    </div>
  )
}

export function Section(props: { title: ReactNode; children: ReactNode; aside?: ReactNode; defaultOpen?: boolean; id?: string }) {
  const [open, setOpen] = useState(props.defaultOpen ?? true)
  return (
    <section className={'sec' + (open ? '' : ' sec-closed')} id={props.id}>
      <header className="sec-head">
        <button type="button" className="sec-toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
          <span className="caret" aria-hidden>{open ? '▾' : '▸'}</span>
          {props.title}
        </button>
        {props.aside && <span className="sec-aside">{props.aside}</span>}
      </header>
      {open && <div className="sec-body">{props.children}</div>}
    </section>
  )
}

export function Help({ children }: { children: ReactNode }) {
  return <p className="help">{children}</p>
}

/** Renders children only in the detailed ("expert") mode. */
export function Expert({ children }: { children: ReactNode }) {
  const expert = useEditor(s => s.expert)
  return expert ? <>{children}</> : null
}

/** Small note for fields community tests found to have no observable effect. */
export function NoEffect() {
  return <span className="no-effect" title={tr("По тестам сообщества игра это поле, похоже, не читает. Оно сохраняется для совместимости.")}>{tr("эффект не подтверждён")}</span>
}

/** Multi-line text (long descriptions written as literal text instead of localisation keys). */
export function TextArea(props: { value: string | undefined; onChange: (v: string, coalesce: string) => void; rows?: number; mono?: boolean }) {
  const ck = useCoalesceKey()
  const [text, setText] = useState(props.value ?? '')
  const [focused, setFocused] = useState(false)
  useEffect(() => { if (!focused) setText(props.value ?? '') }, [props.value, focused])
  const rows = props.rows ?? Math.min(8, Math.max(2, Math.ceil((text.length || 1) / 70)))
  return (
    <textarea className={'text' + (props.mono ? ' mono' : '')} rows={rows} value={text} spellCheck={false}
      onFocus={() => { setFocused(true); ck.reset() }} onBlur={() => setFocused(false)}
      onChange={e => { setText(e.target.value); props.onChange(e.target.value, ck.key()) }} />
  )
}
