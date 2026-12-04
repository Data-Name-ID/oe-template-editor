// Preview of the picture the game shows next to the template in its list, before saving it.
import { useEffect, useMemo, useState } from 'react'
import { Download, X } from 'lucide-react'
import { useEditor } from '../core/store'
import { DEFAULT_PREVIEW, previewBlob, savePreview, type PreviewOptions } from '../core/preview'
import { builtinPreviewUrl } from '../core/files'
import { autoLayout } from '../core/layout'
import { Toggle } from './fields'
import { tr, trn } from '../i18n'

const KEY = 'oe-preview-options'

function loadOptions(): PreviewOptions {
  try { return { ...DEFAULT_PREVIEW, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return DEFAULT_PREVIEW }
}

/** Object URL of the preview picture for the current variant, rebuilt when the map or options change. */
export function usePreviewUrl(opts: PreviewOptions = loadOptions()): string | undefined {
  const doc = useEditor(s => s.doc)!
  const vi = useEditor(s => s.variant)
  const stored = useEditor(s => s.positions[s.variant])
  const captions = useEditor(s => s.captions[s.variant])
  const v = doc.variants[vi]
  // A variant that has not been shown on the map yet gets an automatic layout.
  const pos = useMemo(() => (stored && Object.keys(stored).length ? stored : autoLayout(v)), [stored, v])
  const [url, setUrl] = useState<string>()
  const key = JSON.stringify(opts)
  useEffect(() => {
    let alive = true, made: string | undefined
    previewBlob(v, pos, doc.name, captions ?? {}, JSON.parse(key)).then(b => {
      if (!alive) return
      made = URL.createObjectURL(b)
      setUrl(made)
    })
    return () => { alive = false; if (made) URL.revokeObjectURL(made) }
  }, [v, pos, captions, key, doc.name])
  return url
}

export function PreviewDialog({ onClose }: { onClose: () => void }) {
  const doc = useEditor(s => s.doc)!
  const vi = useEditor(s => s.variant)
  const pos = useEditor(s => s.positions[s.variant])
  const captions = useEditor(s => s.captions[s.variant])
  const fileName = useEditor(s => s.fileName)
  const [opts, setOpts] = useState<PreviewOptions>(loadOptions)
  const [busy, setBusy] = useState(false)
  const v = doc.variants[vi]
  const hasCaptions = Object.values(captions ?? {}).some(Boolean)
  const url = usePreviewUrl(opts)

  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(opts)) } catch { /* ignore */ } }, [opts])

  // The picture the game ships for a built-in template of the same name, for comparison.
  const gameUrl = useMemo(() => builtinPreviewUrl((fileName || doc.name).replace(/\.rmg\.json$/i, '') + '.rmg.json'), [fileName, doc.name])

  const save = async () => {
    setBusy(true)
    try {
      const n = await savePreview(v, pos ?? {}, doc.name, captions ?? {}, opts)
      if (n) useEditor.getState().notify(tr("Картинка сохранена: {0}", [n]))
    } catch (e) {
      useEditor.getState().notify(tr("Не удалось сохранить картинку: {0}", [String((e as Error).message ?? e)]), 'error')
    } finally { setBusy(false) }
  }

  return (
    <div className="overlay" onMouseDown={onClose} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }}>
      <div className="dialog preview-dialog" role="dialog" aria-labelledby="pv-title" onMouseDown={e => e.stopPropagation()}>
        <header className="preview-head">
          <h2 id="pv-title">{tr("Превью для списка шаблонов")}</h2>
          <button className="btn icon" onClick={onClose} title={tr("Закрыть")} autoFocus><X aria-label={tr("Закрыть")} /></button>
        </header>
        <div className="preview-body">
          <div className="preview-stage">
            {url ? <img src={url} width={520} height={520} alt={tr("Превью шаблона {0}", [doc.name])} /> : <div className="preview-wait" />}
          </div>
          <aside className="preview-side">
            <div className="preview-group">
              <div className="preview-label">{tr("Подписи зон")}</div>
              <div className="seg" role="radiogroup" aria-label={tr("Подписи зон")}>
                {([['none', tr("Нет")], ['captions', tr("Из схемы")], ['names', tr("Названия")]] as const).map(([val, label]) => (
                  <button key={val} role="radio" aria-checked={opts.labels === val} className={opts.labels === val ? 'on' : ''}
                    disabled={val === 'captions' && !hasCaptions} title={val === 'captions' && !hasCaptions ? tr("Подписей в схеме нет — их задают в инспекторе зоны") : undefined}
                    onClick={() => setOpts({ ...opts, labels: val })}>{label}</button>
                ))}
              </div>
            </div>
            <Toggle value={opts.portals} onChange={b => setOpts({ ...opts, portals: b })} label={tr("Порталы")} />
            <p className="help">{tr("Короткий портал — пунктир с вратами на концах; дальний — пара врат с одинаковым номером, без линии через всю карту.")}</p>
            <p className="help">{trn("Положение зон — как на карте; чтобы поправить картинку, передвиньте зоны. Игра показывает файл {0} рядом с шаблоном.", [<code>{(doc.name || 'template') + '.png'}</code>])}</p>
            {gameUrl && (
              <figure className="preview-game">
                <img src={gameUrl} width={150} height={150} alt="" />
                <figcaption>{tr("Сейчас в игре")}</figcaption>
              </figure>
            )}
            <div className="preview-actions">
              <button className="btn primary" onClick={save} disabled={busy || !url}><Download aria-hidden />{tr("Сохранить .png")}</button>
              <span className="muted">700 × 700</span>
            </div>
          </aside>
        </div>
      </div>
    </div>
  )
}
