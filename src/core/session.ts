// Keeps the open document in localStorage so a reload or crash does not lose work.
import { useEditor } from './store'
import type { Template } from './types'

const KEY = 'oe-template-editor:session'

export interface SavedSession { doc: Template; fileName: string; dirty: boolean; at: number }

export function readSession(): SavedSession | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as SavedSession) : null
  } catch {
    return null
  }
}

export function clearSession() {
  try { localStorage.removeItem(KEY) } catch { /* ignore */ }
}

function writeSession() {
  const { doc, fileName, dirty } = useEditor.getState()
  if (!doc) return
  try { localStorage.setItem(KEY, JSON.stringify({ doc, fileName, dirty, at: Date.now() })) } catch { /* quota exceeded: skip */ }
}

/** Back to the start screen. The open template is saved first, so it can be continued from there. */
export function goHome() {
  writeSession()
  useEditor.setState({ doc: null, dirty: false, selection: null })
}

let timer: ReturnType<typeof setTimeout> | undefined
export function startAutosave() {
  return useEditor.subscribe((s, prev) => {
    if (s.doc === prev.doc && s.dirty === prev.dirty) return
    // Leaving to the start screen keeps the saved work there ("Незакрытая работа → Продолжить").
    if (!s.doc) { clearTimeout(timer); return }
    clearTimeout(timer)
    timer = setTimeout(writeSession, 800)
  })
}
