import { create } from 'zustand'
import { produce, type Draft } from 'immer'
import type { Template } from './types'
import { followRules } from './rules'

export type Selection =
  | { kind: 'zone'; name: string }
  | { kind: 'connection'; index: number }
  | { kind: 'multi'; zones: string[] }
  | null

export type Section = 'map' | 'summary' | 'rules' | 'bans' | 'content' | 'layouts' | 'overrides' | 'description' | 'json'

export interface Point { x: number; y: number }

interface HistoryEntry { doc: Template; label: string }

interface EditorState {
  doc: Template | null
  fileName: string
  dirty: boolean
  past: HistoryEntry[]
  future: HistoryEntry[]
  /** label of the last edit; consecutive edits with the same coalesce key merge into one undo step */
  lastCoalesce: string | null
  section: Section
  variant: number
  selection: Selection
  /** node positions keyed by variant index → zone name; normalised 0..1000 canvas units */
  positions: Record<number, Record<string, Point>>
  /** editor-only display captions for zones (e.g. "Ведьмина топь"); never written into the template */
  captions: Record<number, Record<string, string>>
  setCaption(variant: number, zone: string, caption: string): void
  toast: { text: string; tone: 'info' | 'error' } | null
  /** document as it was loaded or last saved; used for the change list */
  base: Template | null
  /** show JSON keys and rarely used / preserve-only fields */
  expert: boolean
  setExpert(v: boolean): void

  load(doc: Template, fileName: string): void
  edit(label: string, recipe: (d: Draft<Template>) => void, coalesce?: string): void
  undo(): void
  redo(): void
  markSaved(fileName?: string): void
  setSection(s: Section): void
  setVariant(i: number): void
  select(s: Selection): void
  /** manual: true when the user placed the zones (drag, loaded scheme), false for a fresh auto layout. */
  setPositions(variant: number, p: Record<string, Point>, persist?: boolean, manual?: boolean): void
  moveNode(variant: number, zone: string, p: Point): void
  notify(text: string, tone?: 'info' | 'error'): void
}

const HISTORY_LIMIT = 300

export const useEditor = create<EditorState>((set, get) => ({
  doc: null,
  fileName: '',
  dirty: false,
  past: [],
  future: [],
  lastCoalesce: null,
  section: 'map',
  variant: 0,
  selection: null,
  positions: {},
  captions: {},
  toast: null,
  base: null,
  expert: (() => { try { return localStorage.getItem('oe-expert') === '1' } catch { return false } })(),
  setExpert(expert) { set({ expert }); try { localStorage.setItem('oe-expert', expert ? '1' : '0') } catch { /* ignore */ } },

  load(doc, fileName) {
    set({
      doc, base: doc, fileName, dirty: false, past: [], future: [], lastCoalesce: null,
      variant: 0, selection: null, section: 'map', positions: loadPositions(doc.name), captions: loadCaptions(doc.name),
    })
  },

  edit(label, recipe, coalesce) {
    const { doc, past, lastCoalesce } = get()
    if (!doc) return
    const next = followRules(doc, produce(doc, recipe))
    if (next === doc) return
    const merge = coalesce !== undefined && coalesce === lastCoalesce
    set({
      doc: next,
      dirty: true,
      past: merge ? past : [...past.slice(-HISTORY_LIMIT + 1), { doc, label }],
      future: [],
      lastCoalesce: coalesce ?? null,
    })
  },

  undo() {
    const { past, doc, future } = get()
    if (!past.length || !doc) return
    const prev = past[past.length - 1]
    set({ doc: prev.doc, past: past.slice(0, -1), future: [{ doc, label: prev.label }, ...future], dirty: true, lastCoalesce: null })
    fixSelection()
  },

  redo() {
    const { past, doc, future } = get()
    if (!future.length || !doc) return
    const nxt = future[0]
    set({ doc: nxt.doc, future: future.slice(1), past: [...past, { doc, label: nxt.label }], dirty: true, lastCoalesce: null })
    fixSelection()
  },

  markSaved(fileName) {
    set(s => ({ dirty: false, base: s.doc, fileName: fileName ?? s.fileName }))
  },

  setSection(section) { set({ section }) },

  setVariant(variant) { set({ variant, selection: null }) },

  select(selection) { set({ selection, lastCoalesce: null }) },

  setPositions(variant, p, persist = true, manual) {
    if (manual === true) manualVariants.add(variant)
    if (manual === false) manualVariants.delete(variant)
    set(s => ({ positions: { ...s.positions, [variant]: p } }))
    if (persist) savePositions()
  },

  setCaption(variant, zone, caption) {
    set(s => {
      const cur = { ...(s.captions[variant] ?? {}) }
      if (caption.trim()) cur[zone] = caption.trim(); else delete cur[zone]
      return { captions: { ...s.captions, [variant]: cur } }
    })
    const { doc, captions } = get()
    if (doc) try { localStorage.setItem(CAP_KEY + doc.name, JSON.stringify(captions)) } catch { /* ignore */ }
  },

  moveNode(variant, zone, p) {
    manualVariants.add(variant)
    set(s => ({ positions: { ...s.positions, [variant]: { ...s.positions[variant], [zone]: p } } }))
    savePositions()
  },

  notify(text, tone = 'info') {
    set({ toast: { text, tone } })
    const t = text
    setTimeout(() => { if (get().toast?.text === t) set({ toast: null }) }, tone === 'error' ? 6000 : 2600)
  },
}))

/** After undo/redo the selected zone or connection may no longer exist. */
function fixSelection() {
  const { doc, selection, variant } = useEditor.getState()
  if (!doc || !selection) return
  const v = doc.variants[variant]
  if (!v) { useEditor.setState({ variant: 0, selection: null }); return }
  if (selection.kind === 'zone' && !v.zones.some(z => z.name === selection.name)) useEditor.setState({ selection: null })
  if (selection.kind === 'connection' && !v.connections[selection.index]) useEditor.setState({ selection: null })
}

// ---- node positions live outside the template (the game format has no place for them) ----

const POS_KEY = 'oe-template-editor:positions:'
/** Bumped when the automatic layout (layout.ts) changes, so saved automatic layouts are drawn again. */
const LAYOUT_VERSION = 6
const CAP_KEY = 'oe-template-editor:captions:'

function loadCaptions(name: string): Record<number, Record<string, string>> {
  try { const raw = localStorage.getItem(CAP_KEY + name); return raw ? JSON.parse(raw) : {} } catch { return {} }
}

/** Variants whose zones the user placed by hand; their positions survive layout improvements. */
const manualVariants = new Set<number>()

function loadPositions(name: string): Record<number, Record<string, Point>> {
  manualVariants.clear()
  try {
    const raw = localStorage.getItem(POS_KEY + name)
    if (!raw) return {}
    const saved = JSON.parse(raw)
    // Older saves have no version: those were automatic layouts of an earlier algorithm, drawn again.
    if (typeof saved?.layout !== 'number') return {}
    const manual: number[] = Array.isArray(saved.manual) ? saved.manual : []
    manual.forEach(v => manualVariants.add(v))
    if (saved.layout === LAYOUT_VERSION) return saved.positions ?? {}
    return Object.fromEntries(Object.entries(saved.positions ?? {}).filter(([v]) => manualVariants.has(Number(v)))) as Record<number, Record<string, Point>>
  } catch {
    return {}
  }
}

let saveTimer: ReturnType<typeof setTimeout> | undefined
function savePositions() {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    const { doc, positions } = useEditor.getState()
    if (!doc) return
    try { localStorage.setItem(POS_KEY + doc.name, JSON.stringify({ layout: LAYOUT_VERSION, manual: [...manualVariants], positions })) } catch { /* storage full or disabled */ }
  }, 300)
}

export function currentVariant() {
  const { doc, variant } = useEditor.getState()
  return doc?.variants[variant]
}
