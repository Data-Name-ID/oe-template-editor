import { useMemo, useState } from 'react'
import { FilePlus2, FolderOpen, Sun, Moon } from 'lucide-react'
import index from '../data/builtinIndex.json'
import { builtinPreviewUrl, loadBuiltin, forgetHandle, type BuiltinEntry } from '../core/files'
import { useEditor } from '../core/store'
import { MOD } from './nav'
import { readSession, clearSession } from '../core/session'

const entries = index as BuiltinEntry[]

export function StartScreen(props: { onNew: () => void; onOpen: () => void; theme: string; setTheme: (t: 'dark' | 'parchment') => void }) {
  const [session, setSession] = useState(readSession)
  const [q, setQ] = useState('')
  const [players, setPlayers] = useState<number | 0>(0)
  const [mode, setMode] = useState<'' | 'Classic' | 'SingleHero'>('')
  const list = useMemo(() => entries.filter(e =>
    (!q || e.name.toLowerCase().includes(q.toLowerCase())) &&
    (!players || (players === 5 ? e.players >= 5 : e.players === players)) &&
    (!mode || e.gameMode === mode)), [q, players, mode])

  const open = async (e: BuiltinEntry) => {
    try {
      const doc = await loadBuiltin(e.file)
      forgetHandle()
      // Opened as a copy: saving asks for a location instead of touching the game's folder.
      useEditor.getState().load(doc, '')
    } catch (err) {
      useEditor.getState().notify((err as Error).message, 'error')
    }
  }

  return (
    <div className="start">
      <div className="start-inner">
        <div style={{ display: 'flex', alignItems: 'flex-start' }}>
          <h1 style={{ flex: 1 }}>
            Редактор шаблонов Olden Era
            <small>Шаблоны генератора случайных карт (*.rmg.json): зоны, связи, наполнение, правила победы.</small>
          </h1>
          <button className="btn icon" onClick={() => props.setTheme(props.theme === 'dark' ? 'parchment' : 'dark')} title="Сменить тему">
            {props.theme === 'dark' ? <Sun aria-label="Светлая тема" /> : <Moon aria-label="Тёмная тема" />}
          </button>
        </div>
        <div className="start-actions">
          <button className="btn primary" onClick={props.onNew}><FilePlus2 aria-hidden />Новый шаблон</button>
          <button className="btn secondary" onClick={props.onOpen}><FolderOpen aria-hidden />Открыть файл… <kbd>{MOD}O</kbd></button>
        </div>
        {session && (
          <div className="drop-hint" style={{ borderStyle: 'solid', display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ flex: 1 }}>
              Незакрытая работа: <b style={{ color: 'var(--text-hi)' }}>{session.doc.name}</b>
              {session.fileName && <> · <code>{session.fileName}</code></>} · {new Date(session.at).toLocaleString('ru-RU')}
              {session.dirty && <span className="warn-text"> · есть несохранённые изменения</span>}
            </span>
            <button className="btn primary" onClick={() => { useEditor.getState().load(session.doc, session.fileName); if (session.dirty) useEditor.setState({ dirty: true }) }}>Продолжить</button>
            <button className="btn" onClick={() => { clearSession(); setSession(null) }}>Забыть</button>
          </div>
        )}
        <p className="drop-hint">
          Файл можно перетащить в окно. Шаблоны игры лежат в папке <code>HeroesOldenEra_Data\StreamingAssets\map_templates</code>;
          свой шаблон положите туда вместе с картинкой <code>.png</code> того же имени и перезапустите игру.
        </p>

        <h2>Шаблоны игры <span className="muted" style={{ font: '12px var(--font-ui)' }}>— откройте любой как основу</span></h2>
        <div className="start-filters">
          <input className="text" placeholder="Поиск по названию" value={q} onChange={e => setQ(e.target.value)} />
          <div className="seg" role="group" aria-label="Игроков">
            {[0, 2, 3, 4, 5].map(n => (
              <button key={n} className={players === n ? 'on' : ''} onClick={() => setPlayers(n)}>{n === 0 ? 'Все' : n === 5 ? '5–8' : n}</button>
            ))}
          </div>
          <div className="seg" role="group" aria-label="Режим">
            {([['', 'Любой режим'], ['Classic', 'Классика'], ['SingleHero', 'Один герой']] as const).map(([v, l]) => (
              <button key={v} className={mode === v ? 'on' : ''} onClick={() => setMode(v)}>{l}</button>
            ))}
          </div>
          <span className="muted">{list.length} из {entries.length}</span>
        </div>
        <div className="tpl-grid">
          {list.map(e => {
            const url = builtinPreviewUrl(e.file)
            return (
              <button key={e.file} className="tpl" onClick={() => open(e)}>
                <div className="tpl-img">{url && <img src={url} alt="" loading="lazy" />}</div>
                <div className="tpl-name">{e.name}</div>
                <div className="tpl-meta">{e.players} игр. · {e.sizeX}×{e.sizeZ} · {e.gameMode === 'SingleHero' ? 'один герой' : 'классика'}</div>
              </button>
            )
          })}
        </div>
        <p className="muted" style={{ marginTop: 30, fontSize: 12 }}>
          Неофициальный инструмент сообщества. Heroes of Might and Magic: Olden Era — товарный знак Ubisoft; разработчик игры — Unfrozen.
        </p>
      </div>
    </div>
  )
}
