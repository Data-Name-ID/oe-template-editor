import { useEffect, useState } from 'react'
import { Plus, LayoutGrid, Maximize, Image, FlipHorizontal2 } from 'lucide-react'
import { SymmetryDialog } from './SymmetryDialog'
import { PreviewDialog } from './PreviewDialog'
import { MapCanvas, type Overlay } from './MapCanvas'
import { addZone, relayout } from '../core/ops'
import { useEditor } from '../core/store'
import { tr, trn } from '../i18n'
import { Dropdown } from './Dropdown'

export function MapView() {
  const [sym, setSym] = useState(false)
  const [preview, setPreview] = useState(false)
  const [overlay, setOverlay] = useState<Overlay>(() => (localStorage.getItem('oe-overlay') as Overlay) || 'none')
  useEffect(() => { localStorage.setItem('oe-overlay', overlay) }, [overlay])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable], .dd') || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.code === 'KeyN') { const n = addZone(); if (n) useEditor.getState().select({ kind: 'zone', name: n }) }
      if (e.code === 'KeyL') relayout()
      if (e.code === 'KeyD') {
        const s = useEditor.getState().selection
        if (s?.kind === 'zone') { const n = addZone(s.name); if (n) useEditor.getState().select({ kind: 'zone', name: n }) }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <>
      <MapCanvas overlay={overlay} />
      <div className="canvas-tools">
        <button className="btn small" onClick={() => { const n = addZone(); if (n) useEditor.getState().select({ kind: 'zone', name: n }) }} title={tr("Новая зона (N или двойной щелчок по пустому месту)")}><Plus aria-hidden />{tr("Зона")}</button>
        <button className="btn small" onClick={() => relayout()} title={tr("Расставить зоны автоматически (L)")}><LayoutGrid aria-hidden />{tr("Расставить")}</button>
        <button className="btn small icon" onClick={() => window.dispatchEvent(new Event('oe:fit'))} title={tr("Показать всё (F)")}><Maximize aria-label={tr("Показать всё")} /></button>
        <button className="btn small" title={tr("Картинка для списка шаблонов в игре: посмотреть и сохранить")} onClick={() => setPreview(true)}><Image aria-hidden />{tr("Превью")}</button>
        <button className="btn small" title={tr("Сравнить парные зоны игроков (A ↔ B)")} onClick={() => setSym(true)}><FlipHorizontal2 aria-hidden />{tr("Симметрия")}</button>
        <Dropdown className="small" value={overlay} onChange={v => setOverlay(v as Overlay)} ariaLabel={tr("Подсветка зон")} title={tr("Чем раскрасить зоны")} listWidth={220} options={[
          { value: 'none', label: tr("Подсветка: роль зоны") },
          { value: 'guarded', label: tr("Ценность охраняемого") },
          { value: 'resources', label: tr("Ценность ресурсов") },
          { value: 'guard', label: tr("Множитель охраны") },
          { value: 'biome', label: tr("Биом") },
          { value: 'split', label: tr("Части для одновременных ходов") },
        ]} />
      </div>
      {sym && <SymmetryDialog onClose={() => setSym(false)} />}
      {preview && <PreviewDialog onClose={() => setPreview(false)} />}
      <div className="canvas-hint">{trn("Тянуть за край зоны — новая связь · {0}+рамка — выделение · колесо — масштаб · {1} удалить · {2} копия зоны", [<kbd>Shift</kbd>, <kbd>Del</kbd>, <kbd>D</kbd>])}</div>
    </>
  )
}
