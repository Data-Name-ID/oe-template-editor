import { useEffect, useMemo, useState } from 'react'
import {
  Map as MapIcon, Scale, Ban, Package, Mountain, Coins, ScrollText, Braces,
  FolderOpen, Save, Undo2, Redo2, FilePlus2, Search, Sun, Moon, PanelLeftClose, CircleAlert, Check, X, CircleHelp, ChevronLeft,
} from 'lucide-react'
import { useEditor, type Section } from '../core/store'
import { issuesFor, type Issue } from '../core/validate'
import { openFromDisk, openFromFile, saveToDisk, saveScheme, loadScheme } from '../core/files'
import { addVariant, deleteVariant, relayout, addZone } from '../core/ops'
import { StartScreen } from './StartScreen'
import { MapView } from './MapView'
import { Outline } from './Outline'
import { Inspector } from './Inspector'
import { RulesPage } from './pages/RulesPage'
import { BansPage } from './pages/BansPage'
import { ContentPage } from './pages/ContentPage'
import { LayoutsPage } from './pages/LayoutsPage'
import { OverridesPage } from './pages/OverridesPage'
import { DescriptionPage } from './pages/DescriptionPage'
import { JsonPage } from './pages/JsonPage'
import { CommandPalette, type Command } from './CommandPalette'
import { NewTemplateDialog } from './NewTemplateDialog'
import { MOD, jumpToIssue } from './nav'
import { HelpDialog } from './HelpDialog'
import { startAutosave, goHome } from '../core/session'

const SECTIONS: { id: Section; label: string; icon: typeof MapIcon; key: string }[] = [
  { id: 'map', label: 'Карта зон', icon: MapIcon, key: '1' },
  { id: 'rules', label: 'Правила и игроки', icon: Scale, key: '2' },
  { id: 'bans', label: 'Запреты', icon: Ban, key: '3' },
  { id: 'content', label: 'Наполнение', icon: Package, key: '4' },
  { id: 'layouts', label: 'Ландшафт зон', icon: Mountain, key: '5' },
  { id: 'overrides', label: 'Охрана объектов', icon: Coins, key: '6' },
  { id: 'description', label: 'Карточка в игре', icon: ScrollText, key: '7' },
  { id: 'json', label: 'JSON', icon: Braces, key: '8' },
]


export function App() {
  const doc = useEditor(s => s.doc)
  const section = useEditor(s => s.section)
  const toast = useEditor(s => s.toast)
  const expert = useEditor(s => s.expert)
  const [theme, setTheme] = useState<'dark' | 'parchment'>(() => (localStorage.getItem('oe-theme') as 'dark' | 'parchment') || 'dark')
  const [minimal, setMinimal] = useState(false)
  const [palette, setPalette] = useState(false)
  const [newDlg, setNewDlg] = useState(false)
  const [help, setHelp] = useState(false)
  const [problemsOpen, setProblemsOpen] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [confirmSave, setConfirmSave] = useState<Issue[] | null>(null)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('oe-theme', theme)
  }, [theme])

  useEffect(() => startAutosave(), [])

  useEffect(() => {
    const onBefore = (e: BeforeUnloadEvent) => { if (useEditor.getState().dirty) { e.preventDefault() } }
    window.addEventListener('beforeunload', onBefore)
    return () => window.removeEventListener('beforeunload', onBefore)
  }, [])

  const commands = useCommands({ setPalette, setNewDlg, setTheme, setMinimal, setProblemsOpen, requestSave })

  async function requestSave(saveAs = false, force = false) {
    const { doc, fileName } = useEditor.getState()
    if (!doc) return
    const errors = issuesFor(doc).filter(i => i.level === 'error')
    if (errors.length && !force) { setConfirmSave(errors); return }
    try {
      const name = await saveToDisk(doc, fileName, saveAs)
      if (name) { useEditor.getState().markSaved(name); useEditor.getState().notify(`Сохранено: ${name}`) }
    } catch (e) {
      useEditor.getState().notify('Не удалось сохранить: ' + (e as Error).message, 'error')
    }
  }

  // Global shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey
      const inField = (e.target as HTMLElement).closest('input, textarea, select, [contenteditable]')
      const st = useEditor.getState()
      if (mod && e.code === 'KeyK') { e.preventDefault(); setPalette(p => !p); return }
      if (mod && e.code === 'KeyO') { e.preventDefault(); commands.find(c => c.id === 'open')?.run(); return }
      if (mod && e.code === 'KeyS') { e.preventDefault(); if (st.doc) requestSave(e.shiftKey); return }
      if (!st.doc) return
      if (mod && e.code === 'KeyZ' && !inField) { e.preventDefault(); e.shiftKey ? st.redo() : st.undo(); return }
      if (mod && e.code === 'KeyY' && !inField) { e.preventDefault(); st.redo(); return }
      if (inField || mod || e.altKey) return
      const sec = SECTIONS.find(s => s.key === e.key)
      if (sec) { st.setSection(sec.id); return }
      if (e.key === '\\') { setMinimal(m => !m); return }
      if (e.key === '?') { setHelp(h => !h); return }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [commands])

  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    const f = e.dataTransfer.files?.[0]
    if (!f) return
    if (useEditor.getState().dirty && !confirm('Есть несохранённые изменения. Открыть другой файл?')) return
    try {
      const r = await openFromFile(f)
      useEditor.getState().load(r.doc, r.fileName)
    } catch (err) {
      useEditor.getState().notify('Не удалось открыть: ' + (err as Error).message, 'error')
    }
  }

  const dropProps = {
    onDragOver: (e: React.DragEvent) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDragOver(true) } },
    onDragLeave: (e: React.DragEvent) => { if (e.currentTarget === e.target) setDragOver(false) },
    onDrop,
  }

  if (!doc) {
    return (
      <div className={'start-wrap' + (dragOver ? ' app-drop' : '')} style={{ height: '100%' }} {...dropProps}>
        <StartScreen onNew={() => setNewDlg(true)} onOpen={() => commands.find(c => c.id === 'open')?.run()} theme={theme} setTheme={setTheme} />
        {newDlg && <NewTemplateDialog onClose={() => setNewDlg(false)} />}
        {palette && <CommandPalette commands={commands} onClose={() => setPalette(false)} />}
        {toast && <div className={'toast ' + toast.tone} role="status">{toast.text}</div>}
      </div>
    )
  }

  const showRight = section === 'map'
  return (
    <div className={'app' + (expert ? '' : ' simple') + (showRight ? '' : ' no-right') + (minimal ? ' minimal' : '') + (dragOver ? ' app-drop' : '')} {...dropProps}>
      <TopBar
        onOpen={() => commands.find(c => c.id === 'open')?.run()}
        onSave={() => requestSave(false)}
        onNew={() => setNewDlg(true)}
        onPalette={() => setPalette(true)}
        onHelp={() => setHelp(true)}
        onProblems={() => setProblemsOpen(o => !o)}
        theme={theme}
        setTheme={setTheme}
        setMinimal={setMinimal}
      />
      <aside className="left" aria-label="Разделы шаблона">
        <nav className="nav">
          {SECTIONS.map(s => (
            <button key={s.id} className={section === s.id ? 'on' : ''} onClick={() => useEditor.getState().setSection(s.id)} title={`Клавиша ${s.key}`}>
              <s.icon aria-hidden />
              {s.label}
              <SectionCount id={s.id} />
            </button>
          ))}
        </nav>
        <Outline />
      </aside>
      <main className="main">
        {section === 'map' && <MapView />}
        {section === 'rules' && <RulesPage />}
        {section === 'bans' && <BansPage />}
        {section === 'content' && <ContentPage />}
        {section === 'layouts' && <LayoutsPage />}
        {section === 'overrides' && <OverridesPage />}
        {section === 'description' && <DescriptionPage />}
        {section === 'json' && <JsonPage />}
      </main>
      {showRight && <aside className="right" aria-label="Свойства"><Inspector /></aside>}
      {problemsOpen && <ProblemsPanel onClose={() => setProblemsOpen(false)} />}
      {palette && <CommandPalette commands={commands} onClose={() => setPalette(false)} />}
      {newDlg && <NewTemplateDialog onClose={() => setNewDlg(false)} />}
      {help && <HelpDialog onClose={() => setHelp(false)} />}
      {confirmSave && (
        <div className="overlay" onMouseDown={() => setConfirmSave(null)}>
          <div className="dialog" role="alertdialog" aria-labelledby="cs-title" onMouseDown={e => e.stopPropagation()}>
            <h2 id="cs-title">В шаблоне есть ошибки</h2>
            <p className="muted">Игра, скорее всего, не сможет сгенерировать карту по этому шаблону:</p>
            <ul className="problems" style={{ maxHeight: 220 }}>
              {confirmSave.slice(0, 12).map((i, k) => <li key={k}><span className="lvl error">!</span>{i.text}</li>)}
              {confirmSave.length > 12 && <li className="muted">…и ещё {confirmSave.length - 12}</li>}
            </ul>
            <div className="actions">
              <button className="btn secondary" onClick={() => { setConfirmSave(null); setProblemsOpen(true) }}>Показать проблемы</button>
              <button className="btn primary" onClick={() => { setConfirmSave(null); requestSave(false, true) }}>Всё равно сохранить</button>
            </div>
          </div>
        </div>
      )}
      {toast && <div className={'toast ' + toast.tone} role="status">{toast.text}</div>}
    </div>
  )
}

function SectionCount({ id }: { id: Section }) {
  const doc = useEditor(s => s.doc)!
  const vi = useEditor(s => s.variant)
  const n = useMemo(() => {
    switch (id) {
      case 'map': return `${doc.variants[vi]?.zones.length ?? 0}`
      case 'bans': { const b = doc.globalBans; return String((b.heroes?.length ?? 0) + (b.skills?.length ?? 0) + (b.magics?.length ?? 0) + (b.items?.length ?? 0) + (b.units?.length ?? 0)) }
      case 'content': return String(doc.mandatoryContent.length + doc.contentCountLimits.length)
      case 'layouts': return String(doc.zoneLayouts.length)
      case 'overrides': return String(doc.valueOverrides.length)
      default: return ''
    }
  }, [doc, vi, id])
  return n ? <span className="count">{n}</span> : null
}

function TopBar(props: { onOpen: () => void; onSave: () => void; onNew: () => void; onPalette: () => void; onHelp: () => void; onProblems: () => void; theme: string; setTheme: (t: 'dark' | 'parchment') => void; setMinimal: (f: (m: boolean) => boolean) => void }) {
  const doc = useEditor(s => s.doc)!
  const fileName = useEditor(s => s.fileName)
  const dirty = useEditor(s => s.dirty)
  const past = useEditor(s => s.past)
  const future = useEditor(s => s.future)
  const variant = useEditor(s => s.variant)
  const expertOn = useEditor(s => s.expert)
  const issues = issuesFor(doc)
  const errors = issues.filter(i => i.level === 'error').length
  const warns = issues.filter(i => i.level === 'warning').length
  return (
    <header className="top">
      <button className="brand" onClick={goHome} title="К списку шаблонов. Открытый шаблон сохранится, его можно будет продолжить"><ChevronLeft aria-hidden className="brand-back" />Olden Era <small>·</small> шаблоны</button>
      <button className="btn icon" onClick={props.onNew} title="Новый шаблон"><FilePlus2 aria-label="Новый" /></button>
      <button className="btn icon" onClick={props.onOpen} title={`Открыть (${MOD}O)`}><FolderOpen aria-label="Открыть" /></button>
      <button className="btn" onClick={props.onSave} title={`Сохранить (${MOD}S), сохранить как — ${MOD}⇧S`}><Save aria-hidden />Сохранить</button>
      <span className="sep" />
      <button className="btn icon" disabled={!past.length} onClick={() => useEditor.getState().undo()} title={past.length ? `Отменить: ${past[past.length - 1].label} (${MOD}Z)` : 'Нечего отменять'}><Undo2 aria-label="Отменить" /></button>
      <button className="btn icon" disabled={!future.length} onClick={() => useEditor.getState().redo()} title={future.length ? `Повторить: ${future[0].label} (${MOD}⇧Z)` : 'Нечего повторять'}><Redo2 aria-label="Повторить" /></button>
      <span className="sep" />
      <div className="docname" title={fileName || 'Файл ещё не сохранён'}>
        {dirty && <span className="dirty-dot" title="Есть несохранённые изменения" />}
        <b>{doc.name || 'Без имени'}</b>
        <span>{doc.sizeX}×{doc.sizeZ} · {doc.spawnInfos.length} игр. · {doc.gameMode === 'SingleHero' ? 'один герой' : 'классика'}</span>
      </div>
      <span className="sep" />
      <div className="variant-tabs" role="tablist" aria-label="Варианты карты">
        {doc.variants.map((_, i) => (
          <button key={i} role="tab" aria-selected={i === variant} className={'btn' + (i === variant ? ' on' : '')}
            onClick={() => useEditor.getState().setVariant(i)} title="Генератор выбирает один из вариантов случайно">
            Вариант {i + 1}
          </button>
        ))}
        <button className="btn small" onClick={() => addVariant(variant)} title="Добавить вариант (копия текущего)">+</button>
        {doc.variants.length > 1 && (
          <button className="btn small icon" title="Удалить текущий вариант" onClick={() => { if (confirm(`Удалить вариант ${variant + 1}? Это можно отменить.`)) deleteVariant(variant) }}><X aria-label="Удалить вариант" /></button>
        )}
      </div>
      <span className="spacer" />
      <button className="btn problems-btn" onClick={props.onProblems} title="Проверка шаблона">
        {errors ? <><CircleAlert aria-hidden className="e" /><span className="e">{errors}</span></> : <Check aria-hidden className="ok" />}
        {warns > 0 && <span className="w">{warns} предупр.</span>}
        {!errors && !warns && <span className="ok">без ошибок</span>}
      </button>
      <button className={'btn' + (expertOn ? ' on' : '')} onClick={() => useEditor.getState().setExpert(!expertOn)} aria-pressed={expertOn}
        title="Подробный режим: ключи JSON, редкие и служебные поля, поля движка">Подробно</button>
      <button className="btn" onClick={props.onPalette} title="Все команды"><Search aria-hidden /><kbd>{MOD}K</kbd></button>
      <button className="btn icon" onClick={props.onHelp} title="Справка (?)"><CircleHelp aria-label="Справка" /></button>
      <button className="btn icon" onClick={() => props.setMinimal(m => !m)} title="Скрыть боковые панели ( \\ )"><PanelLeftClose aria-label="Скрыть панели" /></button>
      <button className="btn icon" onClick={() => props.setTheme(props.theme === 'dark' ? 'parchment' : 'dark')} title={props.theme === 'dark' ? 'Светлая тема «Пергамент»' : 'Тёмная тема'}>
        {props.theme === 'dark' ? <Sun aria-label="Светлая тема" /> : <Moon aria-label="Тёмная тема" />}
      </button>
    </header>
  )
}

function ProblemsPanel({ onClose }: { onClose: () => void }) {
  const doc = useEditor(s => s.doc)!
  const issues = issuesFor(doc)
  const [onlyErrors, setOnlyErrors] = useState(false)
  const list = onlyErrors ? issues.filter(i => i.level === 'error') : issues
  return (
    <section className="bottom" aria-label="Проблемы">
      <div className="bottom-head">
        Проверка шаблона
        <span className="muted" style={{ font: '12px var(--font-ui)' }}>
          {issues.filter(i => i.level === 'error').length} ошибок, {issues.filter(i => i.level === 'warning').length} предупреждений, {issues.filter(i => i.level === 'info').length} замечаний
        </span>
        <span className="spacer" />
        <label className="toggle" style={{ font: '12px var(--font-ui)' }}><input type="checkbox" checked={onlyErrors} onChange={e => setOnlyErrors(e.target.checked)} />только ошибки</label>
        <button className="btn icon" onClick={onClose} title="Закрыть"><X aria-label="Закрыть" /></button>
      </div>
      {list.length === 0 ? (
        <p className="empty-note" style={{ padding: '8px 12px' }}>Проблем не найдено. Помните, что окончательно шаблон проверяет только игра.</p>
      ) : (
        <ul className="problems">
          {list.map((i, k) => (
            <li key={k} onClick={() => jumpToIssue(i)}>
              <span className={'lvl ' + i.level}>{i.level === 'error' ? '!' : i.level === 'warning' ? '•' : 'i'}</span>
              <span>{i.text}</span>
              {i.variant !== undefined && doc.variants.length > 1 && <span className="where">вариант {i.variant + 1}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function useCommands(o: {
  setPalette: (v: boolean) => void
  setNewDlg: (v: boolean) => void
  setTheme: (f: (t: 'dark' | 'parchment') => 'dark' | 'parchment') => void
  setMinimal: (f: (m: boolean) => boolean) => void
  setProblemsOpen: (f: (m: boolean) => boolean) => void
  requestSave: (saveAs?: boolean) => void
}): Command[] {
  return useMemo(() => {
    const st = () => useEditor.getState()
    const open = async () => {
      if (st().dirty && !confirm('Есть несохранённые изменения. Открыть другой файл?')) return
      try {
        const r = await openFromDisk()
        if (r) st().load(r.doc, r.fileName)
      } catch (e) { st().notify('Не удалось открыть: ' + (e as Error).message, 'error') }
    }
    const list: Command[] = [
      { id: 'new', group: 'Файл', label: 'Новый шаблон…', run: () => o.setNewDlg(true) },
      { id: 'open', group: 'Файл', label: 'Открыть файл…', shortcut: `${MOD}O`, run: open },
      { id: 'save', group: 'Файл', label: 'Сохранить', shortcut: `${MOD}S`, run: () => o.requestSave(false), needsDoc: true },
      { id: 'saveas', group: 'Файл', label: 'Сохранить как…', shortcut: `${MOD}⇧S`, run: () => o.requestSave(true), needsDoc: true },
      { id: 'close', group: 'Файл', label: 'К списку шаблонов (работа сохранится)', run: goHome, needsDoc: true },
      { id: 'undo', group: 'Правка', label: 'Отменить', shortcut: `${MOD}Z`, run: () => st().undo(), needsDoc: true },
      { id: 'redo', group: 'Правка', label: 'Повторить', shortcut: `${MOD}⇧Z`, run: () => st().redo(), needsDoc: true },
      { id: 'problems', group: 'Вид', label: 'Показать проверку шаблона', run: () => o.setProblemsOpen(() => true), needsDoc: true },
      { id: 'theme', group: 'Вид', label: 'Переключить тему (тёмная / пергамент)', run: () => o.setTheme(t => (t === 'dark' ? 'parchment' : 'dark')) },
      { id: 'expert', group: 'Вид', label: 'Подробный режим (ключи JSON, редкие поля)', run: () => st().setExpert(!st().expert) },
      { id: 'minimal', group: 'Вид', label: 'Скрыть/показать боковые панели', shortcut: '\\', run: () => o.setMinimal(m => !m), needsDoc: true },
      { id: 'fit', group: 'Карта', label: 'Показать всю карту', shortcut: 'F', run: () => { st().setSection('map'); setTimeout(() => window.dispatchEvent(new Event('oe:fit'))) }, needsDoc: true },
      { id: 'relayout', group: 'Карта', label: 'Расставить зоны автоматически', shortcut: 'L', run: () => relayout(), needsDoc: true },
      { id: 'addzone', group: 'Карта', label: 'Добавить зону', shortcut: 'N', run: () => { const n = addZone(); if (n) { st().setSection('map'); st().select({ kind: 'zone', name: n }) } }, needsDoc: true },
      { id: 'scheme-save', group: 'Карта', label: 'Сохранить схему (положения и подписи зон) в .editor.json', run: () => { saveScheme().then(n => n && st().notify('Схема сохранена: ' + n)) }, needsDoc: true },
      { id: 'scheme-load', group: 'Карта', label: 'Загрузить схему из .editor.json', run: () => { loadScheme().then(n => n && st().notify('Схема загружена: ' + n)).catch(e => st().notify((e as Error).message, 'error')) }, needsDoc: true },
      { id: 'addvariant', group: 'Карта', label: 'Добавить вариант карты (копия текущего)', run: () => addVariant(st().variant), needsDoc: true },
    ]
    for (const s of SECTIONS) list.push({ id: 'go-' + s.id, group: 'Разделы', label: s.label, shortcut: s.key, run: () => st().setSection(s.id), needsDoc: true })
    return list
  }, [o])
}
