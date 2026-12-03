import { useMemo, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { useEditor } from '../../core/store'
import { parseTemplateText, serializeTemplate } from '../../core/format'
import { validateShape } from '../../core/files'
import type { Template } from '../../core/types'

/** Raw view of exactly what will be written to disk; edits can be applied back (as one undo step). */
export function JsonPage() {
  const doc = useEditor(s => s.doc)!
  const text = useMemo(() => serializeTemplate(doc).replace(/\r\n/g, '\n'), [doc])
  const [draft, setDraft] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const value = draft ?? text
  const apply = () => {
    try {
      const t = validateShape(parseTemplateText(value))
      useEditor.getState().edit('Правка JSON', () => t as unknown as Template)
      setDraft(null)
      setErr(null)
      useEditor.getState().notify('JSON применён')
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  return (
    <div className="json-view">
      <div className="json-bar">
        <b style={{ font: '600 15px var(--font-head)', color: 'var(--text-hi)' }}>JSON шаблона</b>
        <span className="muted">{(text.length / 1024).toFixed(0)} КБ · так файл будет записан (табуляция, CRLF)</span>
        <span className="spacer" />
        {err && <span className="msg">{err}</span>}
        <button className="btn small" onClick={() => { navigator.clipboard.writeText(value); useEditor.getState().notify('Скопировано') }}><Copy aria-hidden />Копировать</button>
        {draft !== null && <button className="btn small" onClick={() => { setDraft(null); setErr(null) }}>Отменить правку</button>}
        <button className="btn small primary" disabled={draft === null} onClick={apply}><Check aria-hidden />Применить</button>
      </div>
      <textarea value={value} spellCheck={false} onChange={e => setDraft(e.target.value)} aria-label="JSON шаблона" />
    </div>
  )
}
