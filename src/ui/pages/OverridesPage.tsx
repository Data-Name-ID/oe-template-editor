import type { Draft } from 'immer'
import { Plus, Trash2 } from 'lucide-react'
import { useEditor } from '../../core/store'
import type { Template } from '../../core/types'
import { Combo, NumInput, Help } from '../fields'
import { VariantSelect } from '../editors'
import { V, nameOf } from '../../core/vocab'
import { BANK_GUARD_OVERRIDES } from '../../core/presets'
import { tr } from '../../i18n'

const edit = (label: string, fn: (d: Draft<Template>) => void, c?: string) => useEditor.getState().edit(label, fn, c)

export function OverridesPage() {
  const doc = useEditor(s => s.doc)!
  const list = doc.valueOverrides
  const key = (o: { sid: string; variant?: number }) => `${o.sid}|${o.variant ?? -1}`
  const dup = new Set(list.map(key).filter((k, i, a) => a.indexOf(k) !== i))
  return (
    <div className="page">
      <div className="page-inner">
        <h1>{tr("Охрана объектов")}</h1>
        <p className="lead">{tr("Своя сила охраны для конкретных объектов по всей карте — например, сделать Утопию драконов сильнее или жилища 7 уровня слабее.")}</p>
        <div className="row" style={{ marginBottom: 10, flexWrap: 'wrap' }}>
          <button className="btn small secondary" onClick={() => edit(tr("Новая запись"), d => { d.valueOverrides.push({ sid: 'dragon_utopia', variant: -1, guardValue: 25000 }) })}><Plus aria-hidden />{tr("Запись")}</button>
          <button className="btn small secondary" title={tr("Как в 17 встроенных шаблонах: банки существ по биомам")} onClick={() => edit(tr("Охрана банков существ"), d => {
            for (const o of BANK_GUARD_OVERRIDES) if (!d.valueOverrides.some(x => x.sid === o.sid && (x.variant ?? -1) === o.variant)) d.valueOverrides.push({ ...o })
          })}>{tr("+ Банки существ (6000 / 7500)")}</button>
          <button className="btn small secondary" title={tr("Как в Sprint: охрана жилищ по уровням")} onClick={() => edit(tr("Охрана жилищ"), d => {
            [1000, 2000, 3000, 4000, 5000, 7000, 9000].forEach((g, i) => { if (!d.valueOverrides.some(x => x.sid === `random_hire_${i + 1}`)) d.valueOverrides.push({ sid: `random_hire_${i + 1}`, variant: -1, guardValue: g }) })
          })}>{tr("+ Жилища 1–7 уровня")}</button>
        </div>
        <div className="tbl-wrap" style={{ maxWidth: 760 }}>
          <table className="tbl">
            <thead><tr><th>{tr("Объект")}</th><th style={{ width: 110 }}>{tr("Вариант")}</th><th style={{ width: 140 }}>{tr("Сила охраны")}</th><th style={{ width: 36 }} /></tr></thead>
            <tbody>
              {list.map((o, i) => (
                <tr key={i} className={dup.has(key(o)) ? 'err-text' : ''}>
                  <td>
                    <div className="row"><span style={{ flex: 1 }}><Combo value={o.sid} options={V.contentSid()} onChange={v => edit(tr("Объект"), d => { d.valueOverrides[i].sid = v })} /></span>
                      <span className="muted" title={nameOf(o.sid) || undefined} style={{ fontSize: 11.5, whiteSpace: 'nowrap', width: 170, flex: 'none', overflow: 'hidden', textOverflow: 'ellipsis' }}>{nameOf(o.sid)}</span></div>
                  </td>
                  <td><VariantSelect sid={o.sid} value={o.variant} emptyLabel={tr("все")} onChange={n => edit(tr("Вариант"), d => { const x = d.valueOverrides[i]; if (n === undefined) delete x.variant; else x.variant = n })} /></td>
                  <td><NumInput value={o.guardValue} int min={0} step={1000} onChange={(n, c) => edit(tr("Сила охраны"), d => { d.valueOverrides[i].guardValue = n ?? 0 }, c)} /></td>
                  <td><button className="btn icon small" title={tr("Удалить")} onClick={() => edit(tr("Удалить запись"), d => { d.valueOverrides.splice(i, 1) })}><Trash2 aria-label={tr("Удалить")} /></button></td>
                </tr>
              ))}
              {!list.length && <tr><td colSpan={4} className="muted">{tr("Записей нет — объекты охраняются по правилам генератора.")}</td></tr>}
            </tbody>
          </table>
        </div>
        {dup.size > 0 && <p className="err-text">{tr("Есть повторяющиеся пары «объект + вариант».")}</p>}
        <Help>{tr("Вариант −1 — все варианты объекта (так записано в 17 встроенных шаблонах; по отдельным тестам сообщества надёжнее указывать конкретный вариант). Например, у Утопии драконов варианты 0–3 — разные размеры охраны, у ящика Пандоры номер варианта задаёт награду.")}</Help>
      </div>
    </div>
  )
}
