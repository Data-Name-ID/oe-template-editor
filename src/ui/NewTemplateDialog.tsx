import { useState } from 'react'
import { useEditor } from '../core/store'
import { createTemplate, type NewOptions, type Topology } from '../core/newTemplate'
import { forgetHandle } from '../core/files'
import { Field, NumInput, Select, TextInput } from './fields'
import { Seg } from './editors'
import { tr } from '../i18n'

const TOPOLOGIES: { value: Topology; label: string; hint: string }[] = [
  { value: 'duel', label: tr("Сокровищницы и центр"), hint: tr("Старт → своя сокровищница → общий центр") },
  { value: 'ring', label: tr("Кольцо"), hint: tr("Старты по кругу через сокровищницы, плюс короткий путь через центр") },
  { value: 'hub', label: tr("Звезда"), hint: tr("Все старты соединены только с центром (как Jebus)") },
  { value: 'blank', label: tr("Только старты"), hint: tr("Цепочка стартовых зон — дальше рисуйте сами") },
]

export function NewTemplateDialog({ onClose }: { onClose: () => void }) {
  const [o, setO] = useState<NewOptions>({ name: tr("Мой шаблон"), players: 2, size: 128, mode: 'Classic', topology: 'duel', treasuresPerPlayer: 1 })
  const create = () => {
    if (useEditor.getState().dirty && !confirm(tr("Есть несохранённые изменения. Создать новый шаблон?"))) return
    const { doc, positions } = createTemplate({ ...o, description: TOPOLOGIES.find(t => t.value === o.topology)?.hint })
    forgetHandle()
    useEditor.getState().load(doc, '')
    useEditor.setState({ dirty: true })
    useEditor.getState().setPositions(0, positions)
    useEditor.getState().setSection('map')
    onClose()
    setTimeout(() => window.dispatchEvent(new Event('oe:fit')), 50)
  }
  return (
    <div className="overlay" onMouseDown={onClose} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }}>
      <form className="dialog" role="dialog" aria-labelledby="nt-title" onMouseDown={e => e.stopPropagation()} onSubmit={e => { e.preventDefault(); create() }} style={{ display: 'grid', gap: 8 }}>
        <h2 id="nt-title">{tr("Новый шаблон")}</h2>
        <Field label={tr("Название")}><TextInput value={o.name} onChange={v => setO({ ...o, name: v })} /></Field>
        <Field label={tr("Игроков")}><NumInput value={o.players} int min={2} max={8} onChange={n => setO({ ...o, players: n ?? 2 })} /></Field>
        <Field label={tr("Размер карты")}>
          <Select value={String(o.size)} options={[80, 96, 112, 128, 144, 160, 176, 192, 208, 240].map(s => ({ value: String(s), label: `${s} × ${s}` }))} onChange={v => setO({ ...o, size: Number(v) })} />
        </Field>
        <Field label={tr("Режим")}>
          <Seg value={o.mode} options={[{ value: 'Classic', label: tr("Классика") }, { value: 'SingleHero', label: tr("Один герой") }]} onChange={m => setO({ ...o, mode: m })} />
        </Field>
        <Field label={tr("Схема")} wide>
          <div style={{ display: 'grid', gap: 4 }}>
            {TOPOLOGIES.map(t => (
              <label key={t.value} className="toggle" style={{ alignItems: 'flex-start' }}>
                <input type="radio" name="topology" checked={o.topology === t.value} onChange={() => setO({ ...o, topology: t.value })} style={{ borderRadius: '50%', marginTop: 2 }} />
                <span><b style={{ color: 'var(--text-hi)', fontWeight: 600 }}>{t.label}</b> <span className="muted">— {t.hint}</span></span>
              </label>
            ))}
          </div>
        </Field>
        {(o.topology === 'duel' || o.topology === 'ring') && (
          <Field label={tr("Сокровищниц на игрока")}><NumInput value={o.treasuresPerPlayer} int min={o.topology === 'ring' ? 1 : 0} max={4} onChange={n => setO({ ...o, treasuresPerPlayer: n ?? 1 })} /></Field>
        )}
        <p className="help">{tr("Получится рабочая заготовка: зоны, связи с дорогами, ландшафты, наборы шахт и лимитов, правила и карточка. Всё можно изменить.")}</p>
        <div className="actions">
          <button type="button" className="btn secondary" onClick={onClose}>{tr("Отмена")}</button>
          <button type="submit" className="btn primary">{tr("Создать")}</button>
        </div>
      </form>
    </div>
  )
}
