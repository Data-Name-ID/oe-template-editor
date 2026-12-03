// Structural diff between two template documents, for the "changes since open" list.
export interface Change { path: string; kind: 'changed' | 'added' | 'removed'; from?: unknown; to?: unknown }

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** Arrays of uniquely named objects are matched by name, so reordering or inserting zones reads naturally. */
function keyed(arr: unknown[]): Map<string, unknown> | null {
  if (!arr.length || !arr.every(x => isObj(x) && typeof x.name === 'string')) return null
  const m = new Map<string, unknown>()
  for (const x of arr) { const n = (x as Record<string, unknown>).name as string; if (m.has(n)) return null; m.set(n, x) }
  return m
}

export function diff(a: unknown, b: unknown, path = '', out: Change[] = [], limit = 600): Change[] {
  if (out.length >= limit || a === b) return out
  if (Array.isArray(a) && Array.isArray(b)) {
    const ka = keyed(a), kb = keyed(b)
    if (ka && kb) {
      for (const [n, x] of ka) { if (!kb.has(n)) out.push({ path: `${path}[${n}]`, kind: 'removed', from: x }); else diff(x, kb.get(n), `${path}[${n}]`, out, limit) }
      for (const [n, x] of kb) if (!ka.has(n)) out.push({ path: `${path}[${n}]`, kind: 'added', to: x })
      return out
    }
    if (a.every(x => typeof x !== 'object') && b.every(x => typeof x !== 'object')) {
      if (JSON.stringify(a) !== JSON.stringify(b)) out.push({ path, kind: 'changed', from: a, to: b })
      return out
    }
    const n = Math.max(a.length, b.length)
    for (let i = 0; i < n; i++) {
      if (i >= a.length) out.push({ path: `${path}[${i}]`, kind: 'added', to: b[i] })
      else if (i >= b.length) out.push({ path: `${path}[${i}]`, kind: 'removed', from: a[i] })
      else diff(a[i], b[i], `${path}[${i}]`, out, limit)
    }
    return out
  }
  if (isObj(a) && isObj(b)) {
    for (const k of Object.keys(a)) { if (!(k in b)) out.push({ path: path ? `${path}.${k}` : k, kind: 'removed', from: a[k] }); else diff(a[k], b[k], path ? `${path}.${k}` : k, out, limit) }
    for (const k of Object.keys(b)) if (!(k in a)) out.push({ path: path ? `${path}.${k}` : k, kind: 'added', to: b[k] })
    return out
  }
  if (JSON.stringify(a) !== JSON.stringify(b)) out.push({ path, kind: 'changed', from: a, to: b })
  return out
}

/** Finds keys that occur twice in one JSON object (JSON.parse silently keeps the last one). */
export function duplicateKeys(text: string): string[] {
  const found: string[] = []
  const stack: { obj: boolean; keys: Set<string>; path: string }[] = []
  let expectKey = false, lastKey = ''
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch === '"') {
      let j = i + 1
      while (j < text.length && text[j] !== '"') { if (text[j] === '\\') j++; j++ }
      const top = stack[stack.length - 1]
      if (expectKey && top?.obj) {
        const key = text.slice(i + 1, j)
        if (top.keys.has(key)) found.push(`${top.path}.${key}`)
        top.keys.add(key)
        lastKey = key
        expectKey = false
      }
      i = j
    } else if (ch === '{' || ch === '[') {
      const parent = stack[stack.length - 1]
      const path = !parent ? '$' : parent.obj ? `${parent.path}.${lastKey}` : `${parent.path}[]`
      stack.push({ obj: ch === '{', keys: new Set(), path })
      expectKey = ch === '{'
    } else if (ch === '}' || ch === ']') {
      stack.pop()
    } else if (ch === ',') {
      expectKey = !!stack[stack.length - 1]?.obj
    }
  }
  return found
}
