import { useMemo, useState } from 'react'
import { useEditor } from '../core/store'
import { tr } from '../i18n'

export interface Command { id: string; group: string; label: string; shortcut?: string; run: () => void; needsDoc?: boolean }

/** Ctrl/Cmd+K: search every action, plus zones and connections of the current variant. */
export function CommandPalette({ commands, onClose }: { commands: Command[]; onClose: () => void }) {
  const doc = useEditor(s => s.doc)
  const vi = useEditor(s => s.variant)
  const [q, setQ] = useState('')
  const [hi, setHi] = useState(0)

  const all = useMemo(() => {
    const list = commands.filter(c => !c.needsDoc || doc)
    const v = doc?.variants[vi]
    if (v) {
      for (const z of v.zones) list.push({ id: 'z-' + z.name, group: tr("Зона"), label: z.name, run: () => { const s = useEditor.getState(); s.setSection('map'); s.select({ kind: 'zone', name: z.name }) } })
      v.connections.forEach((c, i) => list.push({ id: 'c-' + i, group: tr("Связь"), label: `${c.name ?? tr("(без имени)")}  ${c.from} → ${c.to}`, run: () => { const s = useEditor.getState(); s.setSection('map'); s.select({ kind: 'connection', index: i }) } }))
    }
    return list
  }, [commands, doc, vi])

  const filtered = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    if (!words.length) return all.filter(c => c.group !== tr("Зона") && c.group !== tr("Связь"))
    return all.filter(c => words.every(w => (c.label + ' ' + c.group).toLowerCase().includes(w))).slice(0, 80)
  }, [q, all])

  const run = (c: Command | undefined) => { if (!c) return; onClose(); c.run() }

  return (
    <div className="overlay" onMouseDown={onClose}>
      <div className="palette" role="dialog" aria-label={tr("Все команды")} onMouseDown={e => e.stopPropagation()}>
        <input
          autoFocus
          placeholder={tr("Команда, зона или связь…")}
          value={q}
          onChange={e => { setQ(e.target.value); setHi(0) }}
          onKeyDown={e => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => Math.min(filtered.length - 1, h + 1)) }
            if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(0, h - 1)) }
            if (e.key === 'Enter') run(filtered[hi])
            if (e.key === 'Escape') onClose()
          }}
        />
        <ul role="listbox">
          {filtered.map((c, i) => (
            <li key={c.id} role="option" aria-selected={i === hi} className={i === hi ? 'hi' : ''} onMouseEnter={() => setHi(i)} onMouseDown={() => run(c)}>
              <span className="grp">{c.group}</span>
              <span>{c.label}</span>
              {c.shortcut && <kbd className="sc">{c.shortcut}</kbd>}
            </li>
          ))}
          {!filtered.length && <li className="muted">{tr("Ничего не найдено")}</li>}
        </ul>
      </div>
    </div>
  )
}
