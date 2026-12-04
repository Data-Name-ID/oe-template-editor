import { useMemo, useState } from 'react'
import { useEditor } from '../core/store'
import { zoneRole, fmtShort, CONNECTION_TYPES } from '../core/model'
import { issuesFor } from '../core/validate'
import { tr, trn } from '../i18n'

const TYPE_GLYPH: Record<string, string> = { Direct: '—', Default: '–', Portal: '◌', Proximity: '┈', GladiatorArena: '◆' }

/** Left-dock list of zones and connections of the current variant (map section only). */
export function Outline() {
  const doc = useEditor(s => s.doc)!
  const vi = useEditor(s => s.variant)
  const section = useEditor(s => s.section)
  const selection = useEditor(s => s.selection)
  const captions = useEditor(s => s.captions[s.variant])
  const [q, setQ] = useState('')
  const v = doc.variants[vi]
  const issues = issuesFor(doc)
  const bad = useMemo(() => new Set(issues.filter(i => i.level === 'error' && i.variant === vi).map(i => i.zone ?? '#' + i.connection)), [issues, vi])
  if (section !== 'map' || !v) return null
  const ql = q.toLowerCase()
  const zones = v.zones.filter(z => !ql || z.name.toLowerCase().includes(ql) || (captions?.[z.name] ?? '').toLowerCase().includes(ql))
  const conns = v.connections.map((c, i) => ({ c, i })).filter(({ c }) => !ql || `${c.name ?? ''} ${c.from} ${c.to}`.toLowerCase().includes(ql))
  const selZones = new Set(selection?.kind === 'zone' ? [selection.name] : selection?.kind === 'multi' ? selection.zones : [])
  const st = useEditor.getState

  return (
    <div className="outline">
      <input className="text filter" placeholder={tr("Найти зону или связь")} value={q} onChange={e => setQ(e.target.value)} />
      <div className="outline-head">{trn("Зоны {0}", [<span className="muted">{v.zones.length}</span>])}</div>
      <ul>
        {zones.map(z => {
          const role = zoneRole(z)
          const towns = z.mainObjects.filter(o => o.type === 'City').length
          return (
            <li key={z.name} className={selZones.has(z.name) ? 'on' : ''} onClick={e => {
              if (e.shiftKey || e.metaKey || e.ctrlKey) {
                const set = new Set(selZones); set.has(z.name) ? set.delete(z.name) : set.add(z.name)
                const arr = [...set]
                st().select(arr.length === 1 ? { kind: 'zone', name: arr[0] } : arr.length ? { kind: 'multi', zones: arr } : null)
              } else st().select({ kind: 'zone', name: z.name })
            }}>
              <span className={'role-dot ' + (role === 'spawn' ? 'spawn' : towns ? 'town' : '')} />
              <span className="nm" title={captions?.[z.name] ? z.name : undefined}>{captions?.[z.name] ?? z.name}</span>
              {bad.has(z.name) && <span className="err" title={tr("Есть ошибки")}>!</span>}
              <span className="meta" title={tr("Ценность охраняемого наполнения")}>{fmtShort(z.guardedContentValue)}</span>
            </li>
          )
        })}
      </ul>
      <div className="outline-head">{trn("Связи {0}", [<span className="muted">{v.connections.length}</span>])}</div>
      <ul>
        {conns.map(({ c, i }) => (
          <li key={i} className={selection?.kind === 'connection' && selection.index === i ? 'on' : ''} onClick={() => st().select({ kind: 'connection', index: i })} title={`${c.from} → ${c.to} (${CONNECTION_TYPES.find(t => t.value === c.connectionType)?.label ?? c.connectionType})`}>
            <span className="conn-glyph">{TYPE_GLYPH[c.connectionType] ?? '?'}</span>
            <span className="nm">{c.name || <span className="muted">{c.from} — {c.to}</span>}</span>
            <span className="meta">{c.connectionType === 'Proximity' ? '' : fmtShort(c.guardValue)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
