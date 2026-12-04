// Lists every text the interface translates: first arguments of tr()/trn() in src, plus the group
// names of the game catalogue. Usage: node scripts/i18n-keys.mjs > keys.json
import { parse } from 'rolldown/experimental'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const files = []
const walkDir = d => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walkDir(p); else if (/\.tsx?$/.test(f.name)) files.push(p) } }
walkDir(path.join(root, 'src'))
const keys = new Set()
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8')
  if (!/\btrn?\(/.test(src)) continue
  const { program } = await parse(f, src)
  const walk = n => {
    if (!n || typeof n !== 'object') return
    if (Array.isArray(n)) { n.forEach(walk); return }
    if (n.type === 'CallExpression' && n.callee?.type === 'Identifier' && (n.callee.name === 'tr' || n.callee.name === 'trn')) {
      const a = n.arguments[0]
      if (a?.type === 'Literal' && typeof a.value === 'string') keys.add(a.value)
    }
    for (const [k, v] of Object.entries(n)) if (k !== 'parent' && v && typeof v === 'object') walk(v)
  }
  walk(program)
}
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'src/data/catalog.json'), 'utf8'))
for (const list of Object.values(catalog)) for (const e of list) if (e.group) keys.add(e.group)
process.stdout.write(JSON.stringify([...keys].sort(), null, 1))
