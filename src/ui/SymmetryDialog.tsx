import { useMemo } from 'react'
import { useEditor } from '../core/store'
import { checkSymmetry } from '../core/symmetry'
import { tr, trn } from '../i18n'

/** Lists differences between mirrored zone pairs (Spawn-A ↔ Spawn-B, Treasure-1 ↔ Treasure-2…). */
export function SymmetryDialog({ onClose }: { onClose: () => void }) {
  const doc = useEditor(s => s.doc)!
  const vi = useEditor(s => s.variant)
  const r = useMemo(() => checkSymmetry(doc.variants[vi]), [doc, vi])
  const bad = r.pairs.filter(p => p.diffs.length)
  const go = (name: string) => { useEditor.getState().select({ kind: 'zone', name }); onClose() }
  return (
    <div className="overlay" onMouseDown={onClose} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }}>
      <div className="dialog" role="dialog" aria-labelledby="sym-title" style={{ width: 'min(720px, 94vw)', maxHeight: '76vh', overflow: 'auto' }} onMouseDown={e => e.stopPropagation()}>
        <h2 id="sym-title">{tr("Симметрия зон")}</h2>
        <p className="muted" style={{ marginTop: 0 }}>{tr("Пары найдены по именам (A ↔ B, C ↔ D, 1 ↔ 2). Сравниваются размер, ландшафт, бюджеты и пулы, охрана, наборы наполнения и лимитов, главные объекты и связи.")}</p>
        {!r.pairs.length && <p className="empty-note">{tr("Парных зон не найдено. Назовите зоны игроков по образцу «Spawn-A» и «Spawn-B».")}</p>}
        {r.pairs.length > 0 && !bad.length && <p>{trn("{0} Пары совпадают ({1}).", [<span className="ok-text">✓</span>, r.pairs.map(p => `${p.a} ↔ ${p.b}`).join(', ')])}</p>}
        {bad.map(p => (
          <div key={p.a} style={{ borderTop: '1px solid var(--line)', padding: '8px 0' }}>
            <div className="row">
              <button className="btn small" onClick={() => go(p.a)}>{p.a}</button><span className="muted">↔</span><button className="btn small" onClick={() => go(p.b)}>{p.b}</button>
            </div>
            <ul style={{ margin: '4px 0 0', paddingLeft: 20 }}>{p.diffs.map((d, i) => <li key={i}>{d}</li>)}</ul>
          </div>
        ))}
        {r.pairs.length - bad.length > 0 && bad.length > 0 && <p className="muted">{tr("Совпадают ещё {0} пар.", [r.pairs.length - bad.length])}</p>}
        {r.unpaired.length > 0 && <p className="muted">{tr("Без пары: {0}.", [r.unpaired.join(', ')])}</p>}
        <div className="actions"><button className="btn primary" onClick={onClose} autoFocus>{tr("Закрыть")}</button></div>
      </div>
    </div>
  )
}
