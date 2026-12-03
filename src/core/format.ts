// Serialises a template the way the game's own files are written:
// Allman braces, tab indentation, CRLF, short records and primitive lists inline,
// a blank line between top-level sections, and float fields always carrying a decimal point.
import numberKindsJson from '../data/numberKinds.json'

const numberKinds = numberKindsJson as Record<string, 'int' | 'float' | 'mixed'>

/** Extra float paths the editor can create that may not occur in built-ins. */
const EXTRA_FLOAT_PATHS = new Set<string>([])

function isPrimitive(v: unknown): boolean {
  return v === null || typeof v !== 'object'
}

function fmtNumber(v: number, path: string): string {
  if (!Number.isFinite(v)) return '0'
  const kind = numberKinds[path] ?? (EXTRA_FLOAT_PATHS.has(path) ? 'float' : undefined)
  if ((kind === 'float' || kind === 'mixed') && Number.isInteger(v)) return v.toFixed(1)
  // Avoid binary noise such as 0.30000000000000004 produced by UI arithmetic.
  const s = String(v)
  if (/\d{12,}/.test(s.split('.')[1] ?? '')) return String(Number(v.toPrecision(12)))
  return s
}

function fmtPrimitive(v: unknown, path: string): string {
  if (typeof v === 'number') return fmtNumber(v, path)
  return JSON.stringify(v)
}

function inlineArray(arr: unknown[], path: string): string {
  if (arr.length === 0) return '[ ]'
  return '[ ' + arr.map(v => fmtPrimitive(v, path + '[]')).join(', ') + ' ]'
}

/** One-line form for flat records (primitive values or primitive lists only). */
function tryInlineObject(obj: Record<string, unknown>, path: string, max: number): string | null {
  const parts: string[] = []
  for (const [k, v] of Object.entries(obj)) {
    if (isPrimitive(v)) parts.push(`${JSON.stringify(k)}: ${fmtPrimitive(v, path + '.' + k)}`)
    else if (Array.isArray(v) && v.every(isPrimitive)) parts.push(`${JSON.stringify(k)}: ${inlineArray(v, path + '.' + k)}`)
    else return null
  }
  const s = parts.length ? '{ ' + parts.join(', ') + ' }' : '{ }'
  return s.length <= max ? s : null
}

function write(v: unknown, path: string, depth: number): string {
  const ind = '\t'.repeat(depth)
  if (isPrimitive(v)) return fmtPrimitive(v, path)
  if (Array.isArray(v)) {
    if (v.every(isPrimitive)) return inlineArray(v, path)
    const items = v.map(item => {
      const child = path + '[]'
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        const inl = tryInlineObject(item as Record<string, unknown>, child, 160)
        if (inl) return ind + '\t' + inl
      }
      return ind + '\t' + write(item, child, depth + 1)
    })
    return '[\r\n' + items.join(',\r\n') + '\r\n' + ind + ']'
  }
  const obj = v as Record<string, unknown>
  const keys = Object.keys(obj)
  if (keys.length === 0) return '{ }'
  const lines = keys.map(k => {
    const val = obj[k]
    const child = path + '.' + k
    const head = ind + '\t' + JSON.stringify(k) + ':'
    if (isPrimitive(val) || (Array.isArray(val) && val.every(isPrimitive))) return head + ' ' + write(val, child, depth + 1)
    // Allman: the opening bracket goes on its own line.
    return head + '\r\n' + ind + '\t' + write(val, child, depth + 1)
  })
  const sep = depth === 0 ? ',\r\n\r\n' : ',\r\n'
  return '{\r\n' + lines.join(sep) + '\r\n' + ind + '}'
}

export function serializeTemplate(t: unknown): string {
  return write(t, '$', 0) + '\r\n'
}

/** Strict parse; strips a UTF-8 BOM and reports the line/column of syntax errors. */
export function parseTemplateText(text: string): unknown {
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  try {
    return JSON.parse(clean)
  } catch (e) {
    const msg = (e as Error).message
    const m = /position (\d+)/.exec(msg)
    if (m) {
      const pos = Number(m[1])
      const before = clean.slice(0, pos)
      const line = before.split('\n').length
      const col = pos - before.lastIndexOf('\n')
      throw new Error(`JSON syntax error at line ${line}, column ${col}: ${msg}`)
    }
    throw e
  }
}
