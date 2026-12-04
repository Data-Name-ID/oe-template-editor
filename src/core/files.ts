// Opening and saving template files. Uses the File System Access API where the browser has it
// (save back to the same file), and falls back to <input type=file> / download elsewhere.
import { parseTemplateText, serializeTemplate } from './format'
import type { Template } from './types'
import { duplicateKeys } from './diff'
import { useEditor } from './store'
import { tr } from '../i18n'

const builtinTexts = import.meta.glob('../../reference/builtin-templates/*.rmg.json', { query: '?raw', import: 'default' }) as Record<string, () => Promise<string>>
const builtinPreviews = import.meta.glob('../../reference/builtin-templates/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>

/** Whether the game's templates are bundled (they are not in the repository; a local copy in
 * reference/builtin-templates/ is picked up for development). */
export function hasBuiltin(file: string): boolean {
  return Object.keys(builtinTexts).some(k => k.endsWith('/' + file))
}

export interface BuiltinEntry { file: string; name: string; players: number; sizeX: number; sizeZ: number; gameMode: string; preview: boolean }

/** The game templates present locally, described from the files themselves (none in a normal build). */
export async function listBuiltins(): Promise<BuiltinEntry[]> {
  const out: BuiltinEntry[] = []
  for (const [key, load] of Object.entries(builtinTexts)) {
    try {
      const j = JSON.parse((await load()).replace(/^\uFEFF/, '')) as Partial<Template>
      const file = key.split('/').pop()!
      out.push({ file, name: j.name ?? file, players: j.spawnInfos?.length ?? 0, sizeX: j.sizeX ?? 0, sizeZ: j.sizeZ ?? 0, gameMode: j.gameMode ?? 'Classic', preview: !!builtinPreviewUrl(file) })
    } catch { /* unreadable file: leave it out */ }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name))
}

export function builtinPreviewUrl(file: string): string | undefined {
  const key = Object.keys(builtinPreviews).find(k => k.endsWith('/' + file.replace('.rmg.json', '.png')))
  return key ? builtinPreviews[key] : undefined
}

export async function loadBuiltin(file: string): Promise<Template> {
  const key = Object.keys(builtinTexts).find(k => k.endsWith('/' + file))
  if (!key) throw new Error(tr("Встроенный шаблон не найден: {0}", [file]))
  return validateShape(parseTemplateText(await builtinTexts[key]()))
}

/** Parses a file's text; warns about duplicate keys, which JSON.parse would silently collapse. */
function parseFile(text: string): Template {
  const doc = validateShape(parseTemplateText(text))
  const d = duplicateKeys(text)
  if (d.length) setTimeout(() => useEditor.getState().notify(tr("В файле повторяются ключи (взято последнее значение): {0}{1}", [d.slice(0, 4).join(', '), d.length > 4 ? '…' : '']), 'error'), 50)
  return doc
}

export function validateShape(j: unknown): Template {
  if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error(tr("Файл не похож на шаблон: ожидался JSON-объект"))
  const t = j as Template
  if (!Array.isArray(t.variants)) throw new Error(tr("В файле нет массива \"variants\": это не шаблон генератора карт (.rmg.json)"))
  // Fill containers the editor relies on, without touching anything else.
  t.zoneLayouts ??= []
  t.mandatoryContent ??= []
  t.contentCountLimits ??= []
  t.valueOverrides ??= []
  t.globalBans ??= { heroes: [], skills: [], magics: [], items: [], units: [] }
  t.gameRules ??= {}
  t.spawnInfos ??= []
  for (const v of t.variants) {
    v.zones ??= []
    v.connections ??= []
    for (const z of v.zones) z.mainObjects ??= []
  }
  return t
}

type FileHandle = { name: string; createWritable(): Promise<{ write(d: string): Promise<void>; close(): Promise<void> }>; getFile(): Promise<File> }
let currentHandle: FileHandle | null = null

const pickerTypes = [{ description: tr("Шаблон карты Olden Era"), accept: { 'application/json': ['.json'] } }]

export async function openFromDisk(): Promise<{ doc: Template; fileName: string } | null> {
  const w = window as unknown as { showOpenFilePicker?: (o: unknown) => Promise<FileHandle[]> }
  if (w.showOpenFilePicker) {
    try {
      const [h] = await w.showOpenFilePicker({ types: pickerTypes, multiple: false })
      const file = await h.getFile()
      const doc = parseFile(await file.text())
      currentHandle = h
      return { doc, fileName: file.name }
    } catch (e) {
      if ((e as Error).name === 'AbortError') return null
      throw e
    }
  }
  return new Promise((resolve, reject) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json,application/json'
    input.onchange = async () => {
      const f = input.files?.[0]
      if (!f) return resolve(null)
      try {
        currentHandle = null
        resolve({ doc: parseFile(await f.text()), fileName: f.name })
      } catch (e) { reject(e) }
    }
    input.click()
  })
}

export async function openFromFile(f: File): Promise<{ doc: Template; fileName: string }> {
  currentHandle = null
  return { doc: parseFile(await f.text()), fileName: f.name }
}

export function forgetHandle() { currentHandle = null }

export function suggestedFileName(doc: Template, current: string): string {
  if (current && current.endsWith('.rmg.json')) return current
  return (doc.name || 'template').replace(/[\\/:*?"<>|]+/g, '_') + '.rmg.json'
}

/** Saves to the open file handle if any; otherwise asks where to save (or downloads). Returns the file name or null if cancelled. */
export async function saveToDisk(doc: Template, fileName: string, saveAs = false): Promise<string | null> {
  const text = serializeTemplate(doc)
  const w = window as unknown as { showSaveFilePicker?: (o: unknown) => Promise<FileHandle> }
  if (currentHandle && !saveAs) {
    const wr = await currentHandle.createWritable()
    await wr.write(text)
    await wr.close()
    return currentHandle.name
  }
  const name = suggestedFileName(doc, fileName)
  if (w.showSaveFilePicker) {
    try {
      const h = await w.showSaveFilePicker({ suggestedName: name, types: pickerTypes })
      const wr = await h.createWritable()
      await wr.write(text)
      await wr.close()
      currentHandle = h
      return h.name
    } catch (e) {
      if ((e as Error).name === 'AbortError') return null
      throw e
    }
  }
  const blob = new Blob([text], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  return name
}

/** Editor-only scheme (zone positions and captions) as a sidecar file next to the template. */
export async function saveScheme(): Promise<string | null> {
  const { doc, positions, captions } = useEditor.getState()
  if (!doc) return null
  const text = JSON.stringify({ format: 'olden-era-template-editor/scheme', version: 1, template: doc.name, positions, captions }, null, 1)
  const name = (doc.name || 'template').replace(/[\\/:*?"<>|]+/g, '_') + '.editor.json'
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  return name
}

export function loadScheme(): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json,application/json'
    input.onchange = async () => {
      const f = input.files?.[0]
      if (!f) return resolve(null)
      try {
        const j = JSON.parse(await f.text())
        if (j?.format !== 'olden-era-template-editor/scheme') throw new Error(tr("Это не файл схемы редактора (.editor.json)"))
        const st = useEditor.getState()
        for (const [vi, p] of Object.entries(j.positions ?? {})) st.setPositions(Number(vi), p as Record<string, { x: number; y: number }>, true, true)
        for (const [vi, caps] of Object.entries(j.captions ?? {})) for (const [z, c] of Object.entries(caps as Record<string, string>)) st.setCaption(Number(vi), z, c)
        window.dispatchEvent(new Event('oe:fit'))
        resolve(f.name)
      } catch (e) { reject(e) }
    }
    input.click()
  })
}
