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

let timer: ReturnType<typeof setTimeout> | undefined
export function startAutosave() {
  return useEditor.subscribe((s, prev) => {
    if (s.doc === prev.doc && s.dirty === prev.dirty) return
    if (!s.doc) { clearTimeout(timer); clearSession(); return }
    clearTimeout(timer)
    timer = setTimeout(() => {
      const { doc, fileName, dirty } = useEditor.getState()
      if (!doc) { clearSession(); return }
      try { localStorage.setItem(KEY, JSON.stringify({ doc, fileName, dirty, at: Date.now() })) } catch { /* quota exceeded: skip */ }
    }, 800)
  })
}
