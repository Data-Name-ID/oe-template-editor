// Mirror check for competitive templates: pairs zones whose names differ only by the player
// letter/number (Spawn-A ↔ Spawn-B, Treasure-1 ↔ Treasure-2) and lists fields that differ.
import type { Variant, Zone } from './types'
import { asList } from './types'

export interface PairReport { a: string; b: string; diffs: string[] }

const LETTER_PAIRS: Record<string, string> = { A: 'B', B: 'A', C: 'D', D: 'C', E: 'F', F: 'E', G: 'H', H: 'G' }

/** Name of the mirrored zone: swaps player letters A↔B, C↔D, E↔F, G↔H (or 1↔2 when there are no letters). */
export function mirrorName(name: string): string | null {
  const s = name.replace(/(^|[-_ ])([A-H])(?=$|[-_ \d])/g, (_m, p: string, l: string) => p + LETTER_PAIRS[l])
  if (s !== name) return s
  const t = name.replace(/(^|[-_ ])([12])(?=$|[-_ ])/g, (_m, p: string, d: string) => p + (d === '1' ? '2' : '1'))
  return t !== name ? t : null
}

/** Mirrors identifiers inside set names, e.g. mandatory_content_spawn_A → _B. */
const mirrorId = (s: string) => s.replace(/_([A-H])(?=$|_)/g, (_m, l: string) => '_' + LETTER_PAIRS[l])

const FIELDS: [keyof Zone, string][] = [
  ['size', 'размер'], ['layout', 'ландшафт'],
  ['guardedContentValue', 'ценность под охраной'], ['guardedContentValuePerArea', 'под охраной на площадь'],
  ['unguardedContentValue', 'ценность без охраны'], ['unguardedContentValuePerArea', 'без охраны на площадь'],
  ['resourcesValue', 'ценность ресурсов'], ['resourcesValuePerArea', 'ресурсы на площадь'],
  ['guardMultiplier', 'множитель охраны'], ['guardCutoffValue', 'порог охраны'], ['guardWeeklyIncrement', 'рост охраны'],
  ['diplomacyModifier', 'дипломатия'], ['guardReactionDistribution', 'нрав охраны'],
  ['guardedContentPool', 'пул под охраной'], ['unguardedContentPool', 'пул без охраны'], ['resourcesContentPool', 'пул ресурсов'],
  ['randomHireInitialUnitIncrement', 'стартовый запас найма'], ['randomHireEnableWeeklyUnitIncrement', 'прирост найма'],
]

const show = (v: unknown) => (Array.isArray(v) ? v.join(', ') : String(v ?? '—'))

function objectsSignature(z: Zone): string {
  return z.mainObjects.map(o => `${o.type}:${o.guardValue ?? '-'}:${o.guardChance ?? '-'}:${o.buildingsConstructionSid ?? '-'}`).join(' | ')
}

export function checkSymmetry(v: Variant): { pairs: PairReport[]; unpaired: string[] } {
  const byName = new Map(v.zones.map(z => [z.name, z]))
  const seen = new Set<string>()
  const pairs: PairReport[] = []
  const unpaired: string[] = []
  for (const z of v.zones) {
    if (seen.has(z.name)) continue
    const m = mirrorName(z.name)
    if (!m) continue
    const w = byName.get(m)
    if (!w) { unpaired.push(z.name); continue }
    seen.add(z.name); seen.add(m)
    const diffs: string[] = []
    for (const [k, label] of FIELDS) {
      const a = JSON.stringify(z[k]), b = JSON.stringify(w[k])
      if (a !== b) diffs.push(`${label}: ${show(z[k])} ≠ ${show(w[k])}`)
    }
    const setsA = asList(z.mandatoryContent).map(mirrorId).join(','), setsB = asList(w.mandatoryContent).join(',')
    if (setsA !== setsB && asList(z.mandatoryContent).join(',') !== setsB) diffs.push(`обязательное наполнение: ${asList(z.mandatoryContent).join(', ')} ≠ ${setsB}`)
    const limA = asList(z.contentCountLimits).map(mirrorId).sort().join(','), limB = asList(w.contentCountLimits).sort().join(',')
    if (limA !== limB && asList(z.contentCountLimits).sort().join(',') !== limB) diffs.push('лимиты объектов отличаются')
    if (objectsSignature(z) !== objectsSignature(w)) diffs.push('главные объекты отличаются (тип, охрана или застройка)')
    const links = (n: string) => v.connections.filter(c => (c.from === n || c.to === n) && c.connectionType !== 'Proximity')
    const la = links(z.name), lb = links(w.name)
    if (la.length !== lb.length) diffs.push(`связей: ${la.length} ≠ ${lb.length}`)
    const ga = la.map(c => c.guardValue ?? 0).sort((x, y) => x - y).join(','), gb = lb.map(c => c.guardValue ?? 0).sort((x, y) => x - y).join(',')
    if (la.length === lb.length && ga !== gb) diffs.push(`охрана связей: ${ga} ≠ ${gb}`)
    pairs.push({ a: z.name, b: w.name, diffs })
  }
  return { pairs, unpaired }
}
