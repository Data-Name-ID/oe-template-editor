// Where the game reads templates from: its own folder and the player's folder in AppData.
import { Fragment } from 'react'
import { Copy } from 'lucide-react'
import { useEditor } from '../core/store'
import { tr, trn } from '../i18n'

export const GAME_FOLDER = String.raw`…\Heroes of Might and Magic Olden Era\HeroesOldenEra_Data\StreamingAssets\map_templates`
export const USER_FOLDER = String.raw`%USERPROFILE%\AppData\LocalLow\Unfrozen\HeroesOldenEra\users\Steam_<id>\my_map_templates`

/** The copy button copies what Explorer can open: the per-user path stops before the Steam account folder. */
function PathRow({ label, path, copyText = path }: { label: string; path: string; copyText?: string }) {
  const copy = () => navigator.clipboard?.writeText(copyText).then(() => useEditor.getState().notify(tr("Скопировано")), () => {})
  return (
    <>
      <dt>{label}</dt>
      <dd>
        <code>{path.split('\\').map((part, i) => <Fragment key={i}>{i > 0 && <>{'\\'}<wbr /></>}{part}</Fragment>)}</code>
        <button className="btn icon small" onClick={copy} title={tr("Скопировать путь")}><Copy aria-label={tr("Скопировать путь")} /></button>
      </dd>
    </>
  )
}

export function TemplateFolders() {
  return (
    <div className="folders">
      <dl>
        <PathRow label={tr("Ваши шаблоны")} path={USER_FOLDER} copyText={USER_FOLDER.slice(0, USER_FOLDER.indexOf('\\Steam_'))} />
        <PathRow label={tr("Шаблоны игры")} path={GAME_FOLDER} />
      </dl>
      <p>{trn("Положите шаблон в любую из этих папок вместе с картинкой {0} того же имени и перезапустите игру. Лучше в свою папку: так файлы игры остаются нетронутыми. {1} — папка вашего аккаунта Steam.", [<code>.png</code>, <code>Steam_&lt;id&gt;</code>])}</p>
    </div>
  )
}
