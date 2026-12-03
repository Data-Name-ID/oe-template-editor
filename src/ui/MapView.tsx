import { useEffect, useState } from 'react'
import { Plus, LayoutGrid, Maximize, Image, FlipHorizontal2 } from 'lucide-react'
import { SymmetryDialog } from './SymmetryDialog'
import { savePreview } from '../core/preview'
import { MapCanvas, type Overlay } from './MapCanvas'
import { addZone, relayout } from '../core/ops'
import { useEditor } from '../core/store'

export function MapView() {
  const [sym, setSym] = useState(false)
  const [overlay, setOverlay] = useState<Overlay>(() => (localStorage.getItem('oe-overlay') as Overlay) || 'none')
  useEffect(() => { localStorage.setItem('oe-overlay', overlay) }, [overlay])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return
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
        <button className="btn small" onClick={() => { const n = addZone(); if (n) useEditor.getState().select({ kind: 'zone', name: n }) }} title="Новая зона (N или двойной щелчок по пустому месту)"><Plus aria-hidden />Зона</button>
        <button className="btn small" onClick={() => relayout()} title="Расставить зоны автоматически (L)"><LayoutGrid aria-hidden />Расставить</button>
        <button className="btn small icon" onClick={() => window.dispatchEvent(new Event('oe:fit'))} title="Показать всё (F)"><Maximize aria-label="Показать всё" /></button>
        <button className="btn small" title="Сохранить картинку-превью 700×700 для списка шаблонов в игре (Имя.png рядом с файлом шаблона)" onClick={async () => {
          const st = useEditor.getState()
          const v = st.doc?.variants[st.variant]
          if (!v || !st.doc) return
          try { const n = await savePreview(v, st.positions[st.variant] ?? {}, st.doc.name, st.captions[st.variant] ?? {}); if (n) st.notify('Картинка сохранена: ' + n) } catch (e) { st.notify('Не удалось сохранить картинку: ' + (e as Error).message, 'error') }
        }}><Image aria-hidden />Превью .png</button>
        <button className="btn small" title="Сравнить парные зоны игроков (A ↔ B)" onClick={() => setSym(true)}><FlipHorizontal2 aria-hidden />Симметрия</button>
        <select className="select" value={overlay} onChange={e => setOverlay(e.target.value as Overlay)} aria-label="Подсветка зон" title="Чем раскрасить зоны">
          <option value="none">Подсветка: роль зоны</option>
          <option value="guarded">Ценность охраняемого</option>
          <option value="resources">Ценность ресурсов</option>
          <option value="guard">Множитель охраны</option>
          <option value="biome">Биом</option>
          <option value="split">Части для одновременных ходов</option>
        </select>
      </div>
      {sym && <SymmetryDialog onClose={() => setSym(false)} />}
      <div className="canvas-hint">
        Тянуть за край зоны — новая связь · <kbd>Shift</kbd>+рамка — выделение · колесо — масштаб · <kbd>Del</kbd> удалить · <kbd>D</kbd> копия зоны
      </div>
    </>
  )
}
