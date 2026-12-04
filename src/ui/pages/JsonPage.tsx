import { useMemo, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { useEditor } from '../../core/store'
import { parseTemplateText, serializeTemplate } from '../../core/format'
import { validateShape } from '../../core/files'
import type { Template } from '../../core/types'
import { diff } from '../../core/diff'
import { Seg } from '../editors'
import { tr } from '../../i18n'

/** Raw view of exactly what will be written to disk; edits can be applied back (as one undo step). */
export function JsonPage() {
  const doc = useEditor(s => s.doc)!
  const text = useMemo(() => serializeTemplate(doc).replace(/\r\n/g, '\n'), [doc])
  const [draft, setDraft] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [tab, setTab] = useState<'json' | 'changes'>('json')
  const base = useEditor(s => s.base)
  const changes = useMemo(() => (base && tab === 'changes' ? diff(base, doc) : []), [base, doc, tab])
  const value = draft ?? text
  const apply = () => {
    try {
      const t = validateShape(parseTemplateText(value))
      useEditor.getState().edit(tr("Правка JSON"), () => t as unknown as Template)
      setDraft(null)
      setErr(null)
      useEditor.getState().notify(tr("JSON применён"))
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  return (
    <div className="json-view">
      <div className="json-bar">
        <b style={{ font: '600 15px var(--font-head)', color: 'var(--text-hi)' }}>{tr("JSON шаблона")}</b>
        <Seg value={tab} options={[{ value: 'json', label: tr("Файл") }, { value: 'changes', label: tr("Изменения") }]} onChange={setTab} />
        <span className="muted">{tab === 'json' ? tr("{0} КБ · так файл будет записан (табуляция, CRLF)", [(text.length / 1024).toFixed(0)]) : tr("с момента открытия или последнего сохранения")}</span>
        <span className="spacer" />
        {err && <span className="msg">{err}</span>}
        <button className="btn small" onClick={() => { navigator.clipboard.writeText(value); useEditor.getState().notify(tr("Скопировано")) }}><Copy aria-hidden />{tr("Копировать")}</button>
        {draft !== null && <button className="btn small" onClick={() => { setDraft(null); setErr(null) }}>{tr("Отменить правку")}</button>}
        <button className="btn small primary" disabled={draft === null} onClick={apply}><Check aria-hidden />{tr("Применить")}</button>
      </div>
      {tab === 'json' ? (
        <textarea value={value} spellCheck={false} onChange={e => setDraft(e.target.value)} aria-label={tr("JSON шаблона")} />
      ) : (
        <div style={{ overflow: 'auto', borderTop: '1px solid var(--line)', padding: '8px 16px' }}>
          {!changes.length ? <p className="empty-note">{tr("Изменений нет.")}</p> : (
            <table className="tbl">
              <thead><tr><th style={{ width: 90 }}>{tr("Что")}</th><th>{tr("Где")}</th><th>{tr("Было")}</th><th>{tr("Стало")}</th></tr></thead>
              <tbody>
                {changes.map((c, i) => (
                  <tr key={i}>
                    <td className={c.kind === 'removed' ? 'err-text' : c.kind === 'added' ? '' : 'muted'}>{c.kind === 'added' ? tr("+ добавлено") : c.kind === 'removed' ? tr("− удалено") : tr("изменено")}</td>
                    <td className="mono" style={{ fontSize: 11.5 }}>{c.path}</td>
                    <td className="mono muted" style={{ fontSize: 11.5, maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.from === undefined ? '' : JSON.stringify(c.from)}</td>
                    <td className="mono" style={{ fontSize: 11.5, maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.to === undefined ? '' : JSON.stringify(c.to)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  )
}
