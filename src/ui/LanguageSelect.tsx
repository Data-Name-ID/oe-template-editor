import { Languages } from 'lucide-react'
import { LANGUAGES, language, setLanguage, tr } from '../i18n'
import { Dropdown } from './Dropdown'

/**
 * Interface language picker (the page reloads with the new language). Compact in the editor's top
 * bar: the icon and the language code; the list itself shows the full names.
 */
export function LanguageSelect(props: { compact?: boolean }) {
  const cur = language()
  return (
    <Dropdown className={'lang-select' + (props.compact ? ' compact' : '')} value={cur.code} onChange={setLanguage}
      ariaLabel={tr("Язык интерфейса")} title={tr("Язык интерфейса") + ' · ' + cur.name} listWidth={190}
      display={<><Languages aria-hidden className="lang-icon" />{props.compact ? cur.code.split('-')[0].toUpperCase() : cur.name}</>}
      options={LANGUAGES.map(l => ({ value: l.code, label: l.name }))} />
  )
}
