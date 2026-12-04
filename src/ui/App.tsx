import { useEffect, useMemo, useState } from 'react'
import {
  Map as MapIcon, ChartColumn, Scale, Ban, Package, Mountain, Coins, ScrollText, Braces,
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
import { SummaryPage } from './pages/SummaryPage'
import { CommandPalette, type Command } from './CommandPalette'
import { NewTemplateDialog } from './NewTemplateDialog'
import { MOD, jumpToIssue } from './nav'
import { HelpDialog } from './HelpDialog'
import { startAutosave, goHome } from '../core/session'
import { tr, trn } from '../i18n'
import { LanguageSelect } from './LanguageSelect'

const SECTIONS: { id: Section; label: string; icon: typeof MapIcon; key: string }[] = [
  { id: 'map', label: tr("Карта зон"), icon: MapIcon, key: '1' },
  { id: 'summary', label: tr("Сводка"), icon: ChartColumn, key: '2' },
  { id: 'rules', label: tr("Правила и игроки"), icon: Scale, key: '3' },
  { id: 'bans', label: tr("Запреты"), icon: Ban, key: '4' },
  { id: 'content', label: tr("Наполнение"), icon: Package, key: '5' },
  { id: 'layouts', label: tr("Ландшафт зон"), icon: Mountain, key: '6' },
  { id: 'overrides', label: tr("Охрана объектов"), icon: Coins, key: '7' },
  { id: 'description', label: tr("Карточка в игре"), icon: ScrollText, key: '8' },
  { id: 'json', label: 'JSON', icon: Braces, key: '9' },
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
      if (name) { useEditor.getState().markSaved(name); useEditor.getState().notify(tr("Сохранено: {0}", [name])) }
    } catch (e) {
      useEditor.getState().notify(tr("Не удалось сохранить: {0}", [(e as Error).message]), 'error')
    }
  }

  // Global shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey
      const inField = (e.target as HTMLElement).closest('input, textarea, select, [contenteditable], .dd')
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
    if (useEditor.getState().dirty && !confirm(tr("Есть несохранённые изменения. Открыть другой файл?"))) return
    try {
      const r = await openFromFile(f)
      useEditor.getState().load(r.doc, r.fileName)
    } catch (err) {
      useEditor.getState().notify(tr("Не удалось открыть: {0}", [(err as Error).message]), 'error')
    }
  }

  const dropProps = { 'data-drop': tr("Отпустите файл, чтобы открыть шаблон"),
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
      <aside className="left" aria-label={tr("Разделы шаблона")}>
        <nav className="nav">
          {SECTIONS.map(s => (
            <button key={s.id} className={section === s.id ? 'on' : ''} onClick={() => useEditor.getState().setSection(s.id)} title={tr("Клавиша {0}", [s.key])}>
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
        {section === 'summary' && <SummaryPage />}
        {section === 'rules' && <RulesPage />}
        {section === 'bans' && <BansPage />}
        {section === 'content' && <ContentPage />}
        {section === 'layouts' && <LayoutsPage />}
        {section === 'overrides' && <OverridesPage />}
        {section === 'description' && <DescriptionPage />}
        {section === 'json' && <JsonPage />}
      </main>
      {showRight && <aside className="right" aria-label={tr("Свойства")}><Inspector /></aside>}
      {problemsOpen && <ProblemsPanel onClose={() => setProblemsOpen(false)} />}
      {palette && <CommandPalette commands={commands} onClose={() => setPalette(false)} />}
      {newDlg && <NewTemplateDialog onClose={() => setNewDlg(false)} />}
      {help && <HelpDialog onClose={() => setHelp(false)} />}
      {confirmSave && (
        <div className="overlay" onMouseDown={() => setConfirmSave(null)} onKeyDown={e => { if (e.key === 'Escape') setConfirmSave(null) }}>
          <div className="dialog" role="alertdialog" aria-labelledby="cs-title" onMouseDown={e => e.stopPropagation()}>
            <h2 id="cs-title">{tr("В шаблоне есть ошибки")}</h2>
            <p className="muted">{tr("Игра, скорее всего, не сможет сгенерировать карту по этому шаблону:")}</p>
            <ul className="problems" style={{ maxHeight: 220 }}>
              {confirmSave.slice(0, 12).map((i, k) => <li key={k}><span className="lvl error">!</span>{i.text}</li>)}
              {confirmSave.length > 12 && <li className="muted">{tr("…и ещё {0}", [confirmSave.length - 12])}</li>}
            </ul>
            <div className="actions">
              <button className="btn secondary" onClick={() => { setConfirmSave(null); setProblemsOpen(true) }}>{tr("Показать проблемы")}</button>
              <button className="btn primary" onClick={() => { setConfirmSave(null); requestSave(false, true) }}>{tr("Всё равно сохранить")}</button>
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
      <button className="brand" onClick={goHome} title={tr("К списку шаблонов. Открытый шаблон сохранится, его можно будет продолжить")}><ChevronLeft aria-hidden className="brand-back" />{trn("Olden Era {0} шаблоны", [<small>·</small>])}</button>
      <button className="btn icon" onClick={props.onNew} title={tr("Новый шаблон")}><FilePlus2 aria-label={tr("Новый")} /></button>
      <button className="btn icon" onClick={props.onOpen} title={tr("Открыть ({0}O)", [MOD])}><FolderOpen aria-label={tr("Открыть")} /></button>
      <button className="btn" onClick={props.onSave} title={tr("Сохранить ({0}S), сохранить как — {1}⇧S", [MOD, MOD])}><Save aria-hidden />{tr("Сохранить")}</button>
      <span className="sep" />
      <button className="btn icon" disabled={!past.length} onClick={() => useEditor.getState().undo()} title={past.length ? tr("Отменить: {0} ({1}Z)", [past[past.length - 1].label, MOD]) : tr("Нечего отменять")}><Undo2 aria-label={tr("Отменить")} /></button>
      <button className="btn icon" disabled={!future.length} onClick={() => useEditor.getState().redo()} title={future.length ? tr("Повторить: {0} ({1}⇧Z)", [future[0].label, MOD]) : tr("Нечего повторять")}><Redo2 aria-label={tr("Повторить")} /></button>
      <span className="sep" />
      <div className="docname" title={fileName || tr("Файл ещё не сохранён")}>
        {dirty && <span className="dirty-dot" title={tr("Есть несохранённые изменения")} />}
        <b>{doc.name || tr("Без имени")}</b>
        <span>{tr("{0}×{1} · {2} игр. · {3}", [doc.sizeX, doc.sizeZ, doc.spawnInfos.length, doc.gameMode === 'SingleHero' ? tr("один герой") : tr("классика")])}</span>
      </div>
      <span className="sep" />
      <div className="variant-tabs" role="tablist" aria-label={tr("Варианты карты")}>
        {doc.variants.map((_, i) => (
          <button key={i} role="tab" aria-selected={i === variant} className={'btn' + (i === variant ? ' on' : '')}
            onClick={() => useEditor.getState().setVariant(i)} title={tr("Генератор выбирает один из вариантов случайно")}>{tr("Вариант {0}", [i + 1])}</button>
        ))}
        <button className="btn small" onClick={() => addVariant(variant)} title={tr("Добавить вариант (копия текущего)")}>+</button>
        {doc.variants.length > 1 && (
          <button className="btn small icon" title={tr("Удалить текущий вариант")} onClick={() => { if (confirm(tr("Удалить вариант {0}? Это можно отменить.", [variant + 1]))) deleteVariant(variant) }}><X aria-label={tr("Удалить вариант")} /></button>
        )}
      </div>
      <span className="spacer" />
      <button className="btn problems-btn" onClick={props.onProblems} title={tr("Проверка шаблона")}>
        {errors ? <><CircleAlert aria-hidden className="e" /><span className="e">{errors}</span></> : <Check aria-hidden className="ok" />}
        {warns > 0 && <span className="w">{tr("{0} предупр.", [warns])}</span>}
        {!errors && !warns && <span className="ok">{tr("без ошибок")}</span>}
      </button>
      <button className={'btn' + (expertOn ? ' on' : '')} onClick={() => useEditor.getState().setExpert(!expertOn)} aria-pressed={expertOn}
        title={tr("Подробный режим: ключи JSON, редкие и служебные поля, поля движка")}>{tr("Подробно")}</button>
      <button className="btn" onClick={props.onPalette} title={tr("Все команды")}><Search aria-hidden /><kbd>{MOD}K</kbd></button>
      <button className="btn icon" onClick={props.onHelp} title={tr("Справка (?)")}><CircleHelp aria-label={tr("Справка")} /></button>
      <button className="btn icon" onClick={() => props.setMinimal(m => !m)} title={tr("Скрыть боковые панели ( \\\\ )")}><PanelLeftClose aria-label={tr("Скрыть панели")} /></button>
      <LanguageSelect compact />
      <button className="btn icon" onClick={() => props.setTheme(props.theme === 'dark' ? 'parchment' : 'dark')} title={props.theme === 'dark' ? tr("Светлая тема «Пергамент»") : tr("Тёмная тема")}>
        {props.theme === 'dark' ? <Sun aria-label={tr("Светлая тема")} /> : <Moon aria-label={tr("Тёмная тема")} />}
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
    <section className="bottom" aria-label={tr("Проблемы")}>
      <div className="bottom-head">{trn("Проверка шаблона{0}{1}", [<span className="muted" style={{ font: '12px var(--font-ui)' }}>{tr("{0} ошибок, {1} предупреждений, {2} замечаний", [issues.filter(i => i.level === 'error').length, issues.filter(i => i.level === 'warning').length, issues.filter(i => i.level === 'info').length])}</span>, <span className="spacer" />])}<label className="toggle" style={{ font: '12px var(--font-ui)' }}><input type="checkbox" checked={onlyErrors} onChange={e => setOnlyErrors(e.target.checked)} />{tr("только ошибки")}</label>
        <button className="btn icon" onClick={onClose} title={tr("Закрыть")}><X aria-label={tr("Закрыть")} /></button>
      </div>
      {list.length === 0 ? (
        <p className="empty-note" style={{ padding: '8px 12px' }}>{tr("Проблем не найдено. Помните, что окончательно шаблон проверяет только игра.")}</p>
      ) : (
        <ul className="problems">
          {list.map((i, k) => (
            <li key={k} onClick={() => jumpToIssue(i)}>
              <span className={'lvl ' + i.level}>{i.level === 'error' ? '!' : i.level === 'warning' ? '•' : 'i'}</span>
              <span>{i.text}</span>
              {i.variant !== undefined && doc.variants.length > 1 && <span className="where">{tr("вариант {0}", [i.variant + 1])}</span>}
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
      if (st().dirty && !confirm(tr("Есть несохранённые изменения. Открыть другой файл?"))) return
      try {
        const r = await openFromDisk()
        if (r) st().load(r.doc, r.fileName)
      } catch (e) { st().notify(tr("Не удалось открыть: {0}", [(e as Error).message]), 'error') }
    }
    const list: Command[] = [
      { id: 'new', group: tr("Файл"), label: tr("Новый шаблон…"), run: () => o.setNewDlg(true) },
      { id: 'open', group: tr("Файл"), label: tr("Открыть файл…"), shortcut: `${MOD}O`, run: open },
      { id: 'save', group: tr("Файл"), label: tr("Сохранить"), shortcut: `${MOD}S`, run: () => o.requestSave(false), needsDoc: true },
      { id: 'saveas', group: tr("Файл"), label: tr("Сохранить как…"), shortcut: `${MOD}⇧S`, run: () => o.requestSave(true), needsDoc: true },
      { id: 'close', group: tr("Файл"), label: tr("К списку шаблонов (работа сохранится)"), run: goHome, needsDoc: true },
      { id: 'undo', group: tr("Правка"), label: tr("Отменить"), shortcut: `${MOD}Z`, run: () => st().undo(), needsDoc: true },
      { id: 'redo', group: tr("Правка"), label: tr("Повторить"), shortcut: `${MOD}⇧Z`, run: () => st().redo(), needsDoc: true },
      { id: 'problems', group: tr("Вид"), label: tr("Показать проверку шаблона"), run: () => o.setProblemsOpen(() => true), needsDoc: true },
      { id: 'theme', group: tr("Вид"), label: tr("Переключить тему (тёмная / пергамент)"), run: () => o.setTheme(t => (t === 'dark' ? 'parchment' : 'dark')) },
      { id: 'expert', group: tr("Вид"), label: tr("Подробный режим (ключи JSON, редкие поля)"), run: () => st().setExpert(!st().expert) },
      { id: 'minimal', group: tr("Вид"), label: tr("Скрыть/показать боковые панели"), shortcut: '\\', run: () => o.setMinimal(m => !m), needsDoc: true },
      { id: 'fit', group: tr("Карта"), label: tr("Показать всю карту"), shortcut: 'F', run: () => { st().setSection('map'); setTimeout(() => window.dispatchEvent(new Event('oe:fit'))) }, needsDoc: true },
      { id: 'relayout', group: tr("Карта"), label: tr("Расставить зоны автоматически"), shortcut: 'L', run: () => relayout(), needsDoc: true },
      { id: 'addzone', group: tr("Карта"), label: tr("Добавить зону"), shortcut: 'N', run: () => { const n = addZone(); if (n) { st().setSection('map'); st().select({ kind: 'zone', name: n }) } }, needsDoc: true },
      { id: 'scheme-save', group: tr("Карта"), label: tr("Сохранить схему (положения и подписи зон) в .editor.json"), run: () => { saveScheme().then(n => n && st().notify(tr("Схема сохранена: {0}", [n]))) }, needsDoc: true },
      { id: 'scheme-load', group: tr("Карта"), label: tr("Загрузить схему из .editor.json"), run: () => { loadScheme().then(n => n && st().notify(tr("Схема загружена: {0}", [n]))).catch(e => st().notify((e as Error).message, 'error')) }, needsDoc: true },
      { id: 'addvariant', group: tr("Карта"), label: tr("Добавить вариант карты (копия текущего)"), run: () => addVariant(st().variant), needsDoc: true },
    ]
    for (const s of SECTIONS) list.push({ id: 'go-' + s.id, group: tr("Разделы"), label: s.label, shortcut: s.key, run: () => st().setSection(s.id), needsDoc: true })
    return list
  }, [o])
}
