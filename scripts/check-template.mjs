#!/usr/bin/env node
// Checks Olden Era random map templates (*.rmg.json) with the editor's own rules, from the command line.
//
//   npm run check -- path/to/Name.rmg.json [more files…] [--format] [--json] [--lang en]
//
// Prints the problems the editor would show (errors, warnings, notes), the zone symmetry check
// (Spawn-A ↔ Spawn-B, C ↔ D…: every field compared) and a short balance summary:
// zones, links, towns, mines, each player's share, and the way between every pair of players.
// --format  rewrites each file the way the game writes it (tabs, CRLF, key order, number style).
// --json    prints one machine-readable JSON object per file instead of text.
// Exit code: 1 if any file has errors (or cannot be read), 0 otherwise.
import fs from 'node:fs'
import path from 'node:path'
import { createServer } from 'vite'

const args = process.argv.slice(2)
const flag = name => { const i = args.indexOf(name); if (i < 0) return false; args.splice(i, 1); return true }
const option = name => { const i = args.indexOf(name); if (i < 0) return undefined; const v = args[i + 1]; args.splice(i, 2); return v }
const format = flag('--format')
const asJson = flag('--json')
const lang = option('--lang') ?? 'en'
const files = args.filter(a => !a.startsWith('--'))
if (!files.length || flag('--help')) {
  console.log('Usage: npm run check -- <file.rmg.json> [more files] [--format] [--json] [--lang en|ru|de|…]')
  process.exit(files.length ? 0 : 2)
}

// The editor's modules expect a browser; give them the little they touch.
const store = new Map([['oe-lang', lang]])
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) } })
globalThis.document ??= { documentElement: {} }

const root = path.resolve(import.meta.dirname, '..')
const server = await createServer({ root, configFile: false, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true, include: [] } })
let failed = false
try {
  const load = m => server.ssrLoadModule(m)
  const i18n = await load('/src/i18n/index.ts')
  await i18n.loadLanguage()
  const { parseTemplateText, serializeTemplate } = await load('/src/core/format.ts')
  const { validateShape } = await load('/src/core/files.ts')
  const { duplicateKeys } = await load('/src/core/diff.ts')
  const { validate } = await load('/src/core/validate.ts')
  const { summarize } = await load('/src/core/summary.ts')
  const { checkSymmetry } = await load('/src/core/symmetry.ts')

  for (const file of files) {
    const out = { file, errors: [], warnings: [], notes: [], symmetry: [], variants: [] }
    try {
      const text = fs.readFileSync(file, 'utf8')
      const t = validateShape(parseTemplateText(text))
      for (const k of duplicateKeys(text)) out.errors.push({ text: `Duplicate key (the last value wins): ${k}` })
      for (const i of validate(t)) {
        const where = [i.variant !== undefined && t.variants.length > 1 ? `variant ${i.variant + 1}` : '', i.zone && `zone ${i.zone}`, i.connection && `connection ${i.connection}`, i.section && `section ${i.section}`].filter(Boolean).join(', ')
        const item = { text: i.text, ...(where ? { where } : {}) }
        ;(i.level === 'error' ? out.errors : i.level === 'warning' ? out.warnings : out.notes).push(item)
      }
      t.variants.forEach((v, vi) => {
        // Zones paired by player letter (Spawn-A ↔ Spawn-B, C ↔ D…) must match field by field.
        const sym = checkSymmetry(v)
        const tag = t.variants.length > 1 ? `variant ${vi + 1}: ` : ''
        for (const p of sym.pairs) if (p.diffs.length) out.symmetry.push({ text: `${tag}${p.a} ↔ ${p.b}: ${p.diffs.join('; ')}` })
        if (sym.pairs.length && sym.unpaired.length) out.symmetry.push({ text: `${tag}no mirror zone for ${sym.unpaired.join(', ')}` })
        const s = summarize(t, vi)
        out.variants.push({
          variant: vi + 1, zones: s.zones, links: s.links, towns: s.towns, mines: s.mines.total, dwellings: s.dwellings.total, dwellingTiers: Object.fromEntries(s.dwellings.byTier.map(([t, n]) => ['T' + t, n])), dwellingsOtherOrRandom: s.dwellings.other,
          guards: { min: s.guards.min, median: s.guards.median, max: s.guards.max },
          imbalance: Math.round(s.imbalance * 100) / 100,
          players: s.players.map(p => ({ player: p.player, zone: p.zone, zones: p.zones, towns: p.towns, mines: p.mines, dwellings: p.dwellings, value: Math.round(p.value) })),
          shared: { zones: s.shared.zones, towns: s.shared.towns, mines: s.shared.mines, value: Math.round(s.shared.value) },
          routes: s.routes.map(r => ({ between: `${r.a} ↔ ${r.b}`, moves: r.hops, independentRoutes: r.routes, weakestGuardSum: r.guardSum })),
        })
      })
      if (format) {
        const written = serializeTemplate(JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text))
        if (written !== text) { fs.writeFileSync(file, written); out.formatted = true }
      }
    } catch (e) {
      out.errors.push({ text: String(e?.message ?? e) })
    }
    if (out.errors.length) failed = true
    if (asJson) { console.log(JSON.stringify(out)); continue }
    console.log(`\n${file}`)
    const list = (title, xs) => { if (xs.length) { console.log(`  ${title} (${xs.length})`); for (const x of xs) console.log(`    - ${x.text}${x.where ? `  [${x.where}]` : ''}`) } }
    list('ERRORS', out.errors); list('Warnings', out.warnings); list('Notes', out.notes)
    list('Symmetry (paired zones that differ)', out.symmetry)
    if (!out.errors.length && !out.warnings.length) console.log('  No errors or warnings.')
    if (!out.symmetry.length) console.log('  Paired zones match (or the template has no A/B-style pairs).')
    out.variants.forEach((v, i) => {
      const same = out.variants.findIndex(w => JSON.stringify({ ...w, variant: 0 }) === JSON.stringify({ ...v, variant: 0 }))
      if (same < i) { console.log(`  Variant ${v.variant}: same numbers as variant ${same + 1}`); return }
      const k = n => (n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(n))
      console.log(`  Variant ${v.variant}: ${v.zones} zones; links ${v.links.passage} passage / ${v.links.portal} portal / ${v.links.proximity} proximity / ${v.links.arena} arena; towns ${v.towns.spawn} start + ${v.towns.city} other; ${v.mines} mines; ${v.dwellings} dwellings (${[...Object.entries(v.dwellingTiers).map(([t, n]) => `${t}×${n}`), v.dwellingsOtherOrRandom ? `random tier or other×${v.dwellingsOtherOrRandom}` : ''].filter(Boolean).join(', ') || '—'}); guards ${k(v.guards.min)}–${k(v.guards.max)} (median ${k(v.guards.median)})`)
      console.log(`    Players (imbalance ${v.imbalance}; 0 = equal):`)
      for (const p of v.players) console.log(`      ${p.player} (${p.zone}): ${p.zones} zones, ${p.towns} towns, ${p.mines} mines, ${p.dwellings} dwellings, value ${k(p.value)}`)
      console.log(`      shared: ${v.shared.zones} zones, ${v.shared.towns} towns, ${v.shared.mines} mines, value ${k(v.shared.value)}`)
      for (const r of v.routes) console.log(`    ${r.between}: ${r.moves} moves, ${r.independentRoutes} independent routes, weakest guard sum ${k(r.weakestGuardSum)}`)
    })
    if (out.formatted) console.log('  Rewritten in the game\'s format.')
  }
} finally {
  await server.close()
}
process.exit(failed ? 1 : 0)
