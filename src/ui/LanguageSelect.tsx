import { Languages } from 'lucide-react'
import { LANGUAGES, language, setLanguage, tr } from '../i18n'

/**
 * Interface language picker (the page reloads with the new language). Compact in the editor's top
 * bar: the icon and the language code; the list itself shows the full names.
 */
export function LanguageSelect(props: { compact?: boolean }) {
  const cur = language()
  return (
    <label className={'lang-select' + (props.compact ? ' compact' : '')} title={tr("Язык интерфейса") + ' · ' + cur.name}>
      <Languages aria-hidden />
      {props.compact && <span className="code" aria-hidden>{cur.code.split('-')[0].toUpperCase()}</span>}
      <select value={cur.code} aria-label={tr("Язык интерфейса")} onChange={e => setLanguage(e.target.value)}>
        {LANGUAGES.map(l => <option key={l.code} value={l.code}>{l.name}</option>)}
      </select>
    </label>
  )
}
