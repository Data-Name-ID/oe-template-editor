// Drop-down list in the editor's own style (the system <select> pops up an OS menu that does not
// match the dark or parchment theme). Keyboard: arrows, Home/End, Enter/Space, Esc, type-ahead.
// The list is drawn in a layer over everything, below the field or above it when there is no room.
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown } from 'lucide-react'

export interface DropOpt { value: string; label?: ReactNode; text?: string; hint?: string; disabled?: boolean }

export function Dropdown(props: {
  value: string
  options: DropOpt[]
  onChange: (v: string) => void
  placeholder?: string
  ariaLabel?: string
  title?: string
  className?: string
  /** What the closed field shows (default: the label of the chosen option). */
  display?: ReactNode
  /** Minimum width of the open list. */
  listWidth?: number
}) {
  const { options: opts } = props
  const [open, setOpen] = useState(false)
  const [hi, setHi] = useState(-1)
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number; width: number; maxHeight: number } | null>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const typed = useRef({ s: '', at: 0 })
  const id = useId()
  const curIdx = opts.findIndex(o => o.value === props.value)
  const cur = opts[curIdx]
  const text = (o: DropOpt) => o.text ?? (typeof o.label === 'string' ? o.label : o.value)

  const place = () => {
    const r = btn.current?.getBoundingClientRect()
    if (!r) return
    const want = Math.min(320, opts.length * 28 + 10)
    const below = innerHeight - r.bottom - 8, above = r.top - 8
    const width = Math.max(r.width, props.listWidth ?? 160)
    const left = Math.max(8, Math.min(r.left, innerWidth - width - 8))
    if (below >= want || below >= above) setPos({ left, top: r.bottom + 3, width, maxHeight: Math.max(120, Math.min(320, below)) })
    else setPos({ left, bottom: innerHeight - r.top + 3, width, maxHeight: Math.max(120, Math.min(320, above)) })
  }
  const show = () => { if (!open) { place(); setHi(curIdx >= 0 ? curIdx : opts.findIndex(o => !o.disabled)); setOpen(true) } }
  const pick = (i: number) => { const o = opts[i]; if (!o || o.disabled) return; setOpen(false); if (o.value !== props.value) props.onChange(o.value) }
  const move = (from: number, step: number) => {
    for (let i = from + step, n = 0; n < opts.length; i += step, n++) {
      const k = (i + opts.length) % opts.length
      if (!opts[k].disabled) return k
    }
    return from
  }

  useLayoutEffect(() => {
    if (!open || hi < 0) return
    list.current?.querySelector<HTMLElement>(`[data-i="${hi}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [open, hi])
  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => { if (!btn.current?.contains(e.target as Node) && !list.current?.contains(e.target as Node)) setOpen(false) }
    const away = (e: Event) => { if (!(e.target instanceof Node) || !list.current?.contains(e.target)) setOpen(false) }
    document.addEventListener('pointerdown', down, true)
    window.addEventListener('scroll', away, true)
    window.addEventListener('resize', away)
    return () => { document.removeEventListener('pointerdown', down, true); window.removeEventListener('scroll', away, true); window.removeEventListener('resize', away) }
  }, [open])

  const onKey = (e: React.KeyboardEvent) => {
    const k = e.key
    if (!open) {
      if (k === 'ArrowDown' || k === 'ArrowUp' || k === 'Enter' || k === ' ') { e.preventDefault(); show() }
      return
    }
    if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false) }
    else if (k === 'ArrowDown') { e.preventDefault(); setHi(h => move(h, 1)) }
    else if (k === 'ArrowUp') { e.preventDefault(); setHi(h => move(h, -1)) }
    else if (k === 'Home') { e.preventDefault(); setHi(move(-1, 1)) }
    else if (k === 'End') { e.preventDefault(); setHi(move(opts.length, -1)) }
    else if (k === 'Enter' || k === ' ') { e.preventDefault(); pick(hi) }
    else if (k === 'Tab') setOpen(false)
    else if (k.length === 1) {
      const now = Date.now()
      typed.current = { s: (now - typed.current.at < 700 ? typed.current.s : '') + k.toLowerCase(), at: now }
      const i = opts.findIndex(o => !o.disabled && text(o).toLowerCase().startsWith(typed.current.s))
      if (i >= 0) setHi(i)
    }
  }

  return (
    <>
      <button ref={btn} type="button" className={'dd' + (props.className ? ' ' + props.className : '')} title={props.title}
        aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={props.ariaLabel}
        aria-activedescendant={open && hi >= 0 ? `${id}-${hi}` : undefined}
        onClick={() => (open ? setOpen(false) : show())} onKeyDown={onKey}>
        <span className={'dd-value' + (cur ? '' : ' ph')}>{props.display ?? (cur ? cur.label ?? cur.value : props.placeholder ?? '—')}</span>
        <ChevronDown className="dd-chev" aria-hidden />
      </button>
      {open && pos && createPortal(
        <ul ref={list} id={id} role="listbox" className="dd-list" aria-label={props.ariaLabel}
          style={{ left: pos.left, top: pos.top, bottom: pos.bottom, minWidth: pos.width, maxHeight: pos.maxHeight }}>
          {opts.map((o, i) => (
            <li key={o.value + i} id={`${id}-${i}`} data-i={i} role="option" aria-selected={i === curIdx} aria-disabled={o.disabled || undefined}
              title={o.hint} className={(i === hi ? 'hi' : '') + (i === curIdx ? ' sel' : '') + (o.disabled ? ' dis' : '')}
              onPointerMove={() => !o.disabled && setHi(i)} onPointerDown={e => e.preventDefault()} onClick={() => pick(i)}>
              <span className="dd-label">{o.label ?? o.value}</span>
              {i === curIdx && <Check className="dd-check" aria-hidden />}
            </li>
          ))}
        </ul>,
        document.body,
      )}
    </>
  )
}
