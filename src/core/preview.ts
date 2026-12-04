// Renders the 700×700 preview picture the game shows next to a template in the picker
// (<name>.png in map_templates), in the manner of the built-in previews: mottled parchment,
// maroon links, players as numbered maroon-and-gold medallions, towns as slate discs with a
// house, treasure zones as gold discs, other zones as plain rings. Drawn from scratch, no game assets.
import type { Variant } from './types'
import type { Point } from './store'
import { zoneRole } from './model'
import { tr } from '../i18n'

export const PREVIEW_SIZE = 700
const SIZE = PREVIEW_SIZE

export interface PreviewOptions {
  /** Text under the discs: none, the editor captions, or zone names. */
  labels: 'none' | 'captions' | 'names'
  /** Draw portal links (dotted). */
  portals: boolean
  /** Seed for the parchment stains (the template name keeps a picture stable). */
  seed?: string
}

export const DEFAULT_PREVIEW: PreviewOptions = { labels: 'none', portals: true }

const INK = '#3b1416'
const INK_DARK = '#2a0d0f'

function hashSeed(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return (h >>> 0) || 1
}

function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Smooth value noise in [0, 1]: a random grid, bilinear with smoothstep. */
function noiseField(cells: number, rand: () => number) {
  const g = Array.from({ length: (cells + 1) * (cells + 1) }, rand)
  return (x: number, y: number) => {
    const fx = x * cells, fy = y * cells
    const ix = Math.min(cells - 1, Math.floor(fx)), iy = Math.min(cells - 1, Math.floor(fy))
    const tx = fx - ix, ty = fy - iy
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty)
    const at = (i: number, j: number) => g[j * (cells + 1) + i]
    const a = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * sx
    const b = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * sx
    return a + (b - a) * sy
  }
}

const parchmentCache = new Map<number, ImageData>()

/** Mottled parchment: two tones, pale stains, fine grain, darker edges (cached per seed). */
function parchment(g: CanvasRenderingContext2D, seed: number) {
  const cached = parchmentCache.get(seed)
  if (cached) { g.putImageData(cached, 0, 0); return }
  const rand = rng(seed)
  const big = noiseField(4, rand), mid = noiseField(11, rand), stain = noiseField(8, rand), fine = noiseField(48, rand), speck = noiseField(30, rand)
  const img = g.createImageData(SIZE, SIZE)
  const d = img.data
  const dark = [118, 98, 70], light = [160, 141, 106], pale = [184, 170, 135]
  for (let y = 0; y < SIZE; y++) {
    const v = y / SIZE
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE
      const n = big(u, v) * 0.55 + mid(u, v) * 0.3 + fine(u, v) * 0.15
      let r = dark[0] + (light[0] - dark[0]) * n, gg = dark[1] + (light[1] - dark[1]) * n, b = dark[2] + (light[2] - dark[2]) * n
      // Pale water stains with soft edges.
      const s = stain(u, v) * 0.75 + speck(u, v) * 0.25
      const k = Math.max(0, Math.min(1, (s - 0.58) / 0.16)) * 0.42
      r += (pale[0] - r) * k; gg += (pale[1] - gg) * k; b += (pale[2] - b) * k
      // Grain and vignette.
      const grain = (rand() - 0.5) * 9
      const dx = u - 0.5, dy = v - 0.5
      const vig = 1 - 0.42 * Math.pow(Math.min(1, (dx * dx + dy * dy) * 2.2), 1.6)
      const i = (y * SIZE + x) * 4
      d[i] = (r + grain) * vig; d[i + 1] = (gg + grain) * vig; d[i + 2] = (b + grain * 0.8) * vig; d[i + 3] = 255
    }
  }
  g.putImageData(img, 0, 0)
  if (parchmentCache.size > 8) parchmentCache.clear()
  parchmentCache.set(seed, img)
}

function disc(g: CanvasRenderingContext2D, p: Point, r: number, fill: string | CanvasGradient) {
  g.beginPath(); g.arc(p.x, p.y, r, 0, Math.PI * 2); g.fillStyle = fill; g.fill()
}


const NUMERAL_FONT = '"Cinzel", "Alegreya SC", Georgia, serif'

/** Player medallion as in the game: dark outline, maroon band, gold ring, dark line, maroon centre, cream numeral. */
function spawnMedallion(g: CanvasRenderingContext2D, p: Point, r: number, label: string) {
  g.save()
  g.shadowColor = 'rgba(25, 8, 4, 0.5)'; g.shadowBlur = r * 0.3; g.shadowOffsetY = r * 0.06
  disc(g, p, r, INK_DARK)
  g.restore()
  disc(g, p, r * 0.95, '#5b1c20')
  const gold = g.createLinearGradient(p.x, p.y - r, p.x, p.y + r)
  gold.addColorStop(0, '#ecd497'); gold.addColorStop(0.45, '#cdaa62'); gold.addColorStop(1, '#9a7a3e')
  disc(g, p, r * 0.84, gold)
  disc(g, p, r * 0.75, INK_DARK)
  const inner = g.createRadialGradient(p.x - r * 0.18, p.y - r * 0.22, r * 0.05, p.x, p.y, r * 0.72)
  inner.addColorStop(0, '#5a2224'); inner.addColorStop(1, '#371214')
  disc(g, p, r * 0.72, inner)
  // Thin gold hairline just inside the dark gap.
  g.beginPath(); g.arc(p.x, p.y, r * 0.695, 0, Math.PI * 2)
  g.lineWidth = Math.max(0.8, r * 0.022); g.strokeStyle = 'rgba(205, 170, 98, 0.75)'; g.stroke()
  // Lining numeral, optically centred by its own ink box.
  g.font = `700 ${Math.round(r * 1.3)}px ${NUMERAL_FONT}`
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'
  const m = g.measureText(label)
  const y = p.y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2
  const x = p.x + (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2
  const tg = g.createLinearGradient(p.x, p.y - r * 0.45, p.x, p.y + r * 0.45)
  tg.addColorStop(0, '#fbefc8'); tg.addColorStop(1, '#d9bd84')
  g.lineWidth = Math.max(1.5, r * 0.07); g.strokeStyle = INK_DARK; g.lineJoin = 'round'
  g.strokeText(label, x, y)
  g.fillStyle = tg
  g.fillText(label, x, y)
}

function house(g: CanvasRenderingContext2D, p: Point, s: number) {
  const path = (k: number) => {
    g.beginPath()
    g.moveTo(p.x - s * k, p.y + s * 0.75 * k)
    g.lineTo(p.x - s * k, p.y - s * 0.15 * k)
    g.lineTo(p.x, p.y - s * k)
    g.lineTo(p.x + s * k, p.y - s * 0.15 * k)
    g.lineTo(p.x + s * k, p.y + s * 0.75 * k)
    g.closePath()
  }
  path(1); g.fillStyle = INK; g.fill()
  g.save(); g.translate(0, s * 0.18)
  path(0.42); g.fillStyle = '#8fa6a8'; g.fill()
  g.restore()
}

/** Town: slate disc with a maroon rim and a house. */
function townDisc(g: CanvasRenderingContext2D, p: Point, r: number) {
  disc(g, p, r, INK)
  const sl = g.createRadialGradient(p.x - r * 0.3, p.y - r * 0.35, r * 0.1, p.x, p.y, r * 0.9)
  sl.addColorStop(0, '#9fb3b6'); sl.addColorStop(1, '#5f777c')
  disc(g, p, r * 0.84, sl)
  house(g, p, r * 0.5)
}

function treasureDisc(g: CanvasRenderingContext2D, p: Point, r: number) {
  disc(g, p, r, INK)
  const gold = g.createRadialGradient(p.x - r * 0.3, p.y - r * 0.35, r * 0.1, p.x, p.y, r)
  gold.addColorStop(0, '#d6be7c'); gold.addColorStop(1, '#9c8045')
  disc(g, p, r * 0.86, gold)
}

/** Portal gate: an upright slate oval in a maroon frame. */
function portalGate(g: CanvasRenderingContext2D, p: Point, r: number, n?: number) {
  g.save()
  g.beginPath(); g.ellipse(p.x, p.y, r * 0.78, r, 0, 0, Math.PI * 2); g.fillStyle = INK; g.fill()
  const sl = g.createLinearGradient(p.x, p.y - r, p.x, p.y + r)
  sl.addColorStop(0, '#c2d4d6'); sl.addColorStop(1, '#6c8588')
  g.beginPath(); g.ellipse(p.x, p.y, r * 0.56, r * 0.76, 0, 0, Math.PI * 2); g.fillStyle = sl; g.fill()
  if (n !== undefined) {
    g.font = `700 ${Math.round(r * 1.05)}px ${NUMERAL_FONT}`
    g.textAlign = 'left'; g.textBaseline = 'alphabetic'
    const m = g.measureText(String(n))
    g.fillStyle = INK_DARK
    g.fillText(String(n), p.x + (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, p.y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2)
  }
  g.restore()
}

function ring(g: CanvasRenderingContext2D, p: Point, r: number) {
  g.beginPath(); g.arc(p.x, p.y, r * 0.89, 0, Math.PI * 2)
  g.lineWidth = r * 0.22; g.strokeStyle = INK; g.stroke()
}

export function renderPreview(v: Variant, pos: Record<string, Point>, captions: Record<string, string> = {}, opts: PreviewOptions = DEFAULT_PREVIEW): HTMLCanvasElement {
  const cv = document.createElement('canvas')
  cv.width = SIZE
  cv.height = SIZE
  const g = cv.getContext('2d')!
  parchment(g, hashSeed(opts.seed ?? 'olden-era'))
  // A worn dark edge, as on the game's cards.
  const edge = g.createRadialGradient(SIZE / 2, SIZE / 2, SIZE * 0.42, SIZE / 2, SIZE / 2, SIZE * 0.74)
  edge.addColorStop(0, 'rgba(40, 24, 12, 0)'); edge.addColorStop(1, 'rgba(40, 24, 12, 0.38)')
  g.fillStyle = edge; g.fillRect(0, 0, SIZE, SIZE)

  const names = v.zones.map(z => z.name).filter(n => pos[n])
  if (!names.length) return cv
  const xs = names.map(n => pos[n].x), ys = names.map(n => pos[n].y)
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys)
  const margin = opts.labels === 'none' ? 60 : 76
  // Fill the square: the shorter side may stretch up to 1.5× so wide schemes do not float in a band.
  const w = Math.max(maxX - minX, 1), h = Math.max(maxY - minY, 1)
  const kx0 = (SIZE - 2 * margin) / w, ky0 = (SIZE - 2 * margin) / h
  const base = Math.min(kx0, ky0)
  const kx = Math.min(kx0, base * 1.5), ky = Math.min(ky0, base * 1.5)
  const ox = (SIZE - w * kx) / 2, oy = (SIZE - h * ky) / 2
  const P = (n: string) => ({ x: ox + (pos[n].x - minX) * kx, y: oy + (pos[n].y - minY) * ky })

  // Disc size follows the typical spacing of linked zones.
  const gaps: number[] = []
  for (const c of v.connections) {
    if (!pos[c.from] || !pos[c.to] || c.from === c.to || c.connectionType === 'Proximity') continue
    const a = P(c.from), b = P(c.to)
    gaps.push(Math.hypot(a.x - b.x, a.y - b.y))
  }
  gaps.sort((a, b) => a - b)
  const typical = gaps.length ? gaps[Math.floor(gaps.length * 0.4)] : 200
  // Discs take about a quarter of a typical link, so links stay visible and zones do not huddle.
  const unit = Math.max(11, Math.min(30, typical * 0.26))
  const line = Math.max(2.2, Math.min(4.5, unit * 0.15))
  const kind = (zn: string) => {
    const z = v.zones.find(q => q.name === zn)!
    const role = zoneRole(z)
    const spawn = z.mainObjects?.find(o => o?.type === 'Spawn')
    const town = z.mainObjects?.some(o => o?.type === 'City' || o?.type === 'AbandonedOutpost')
    if (spawn) return { k: 'spawn' as const, r: Math.max(24, Math.min(36, unit * 1.45)), label: /(\d+)/.exec(spawn.spawn ?? '')?.[1] ?? '?' }
    if (town) return { k: 'town' as const, r: unit * (role === 'supertreasure' || role === 'center' ? 0.95 : 0.82) }
    if (role === 'supertreasure') return { k: 'gold' as const, r: unit * 0.76 }
    if (role === 'treasure') return { k: 'gold' as const, r: unit * 0.62 }
    return { k: 'ring' as const, r: unit * 0.62 }
  }
  const look = new Map(v.zones.filter(z => pos[z.name]).map(z => [z.name, kind(z.name)]))

  // Links: one stroke per linked pair; layout hints never drawn. Passages first, portals over them.
  const seen = new Set<string>()
  const portals: { a: Point; b: Point; c: Point; paired: boolean; short: boolean; za: string; zb: string }[] = []
  for (const c of v.connections) {
    if (c.connectionType === 'Proximity' || !pos[c.from] || !pos[c.to] || c.from === c.to) continue
    const isPortal = c.connectionType === 'Portal'
    if (isPortal && !opts.portals) continue
    const key = [c.from, c.to].sort().join('|') + (isPortal ? 'p' : '')
    if (seen.has(key)) continue
    seen.add(key)
    const a = P(c.from), b = P(c.to)
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
    const ra = look.get(c.from)!.r * 0.9, rb = look.get(c.to)!.r * 0.9
    if (len <= ra + rb) continue
    if (isPortal) {
      // A portal bends round the discs it would cross, so it never reads as a link between them.
      const others = v.zones.filter(z => pos[z.name] && z.name !== c.from && z.name !== c.to).map(z => ({ p: P(z.name), r: look.get(z.name)!.r + line * 2.5 }))
      const nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2
      const clear = (cx: number, cy: number) => {
        for (let i = 1; i < 24; i++) {
          const t = i / 24, q = 1 - t
          const x = q * q * a.x + 2 * q * t * cx + t * t * b.x, y = q * q * a.y + 2 * q * t * cy + t * t * b.y
          if (others.some(o => Math.hypot(x - o.p.x, y - o.p.y) < o.r)) return false
        }
        return true
      }
      // A short bend is drawn; a portal that would need a long detour gets matching numbered gates instead.
      let ctrl: Point | null = null
      for (const f of [0, 0.18, -0.18, 0.3, -0.3]) {
        const cx = mx + nx * f * len, cy = my + ny * f * len
        if (clear(cx, cy)) { ctrl = { x: cx, y: cy }; break }
      }
      portals.push({ a, b, c: ctrl ?? { x: mx, y: my }, paired: !ctrl, short: !!ctrl && len - ra - rb < unit * 2.6, za: c.from, zb: c.to })
      continue
    }
    const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len
    a.x += ux * ra; a.y += uy * ra; b.x -= ux * rb; b.y -= uy * rb
    g.save()
    g.lineCap = 'round'; g.strokeStyle = INK; g.lineWidth = line
    g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke()
    g.restore()
  }
  // Portals: a dotted arc and a small gate at each end, just outside the zone's disc. Paired gates
  // (no arc) carry the same number at both ends.
  const gates: { p: Point; n?: number }[] = []
  let pairNo = 0
  for (const pt of portals) {
    const at = (t: number) => { const q = 1 - t; return { x: q * q * pt.a.x + 2 * q * t * pt.c.x + t * t * pt.b.x, y: q * q * pt.a.y + 2 * q * t * pt.c.y + t * t * pt.b.y } }
    const n = pt.paired ? ++pairNo : undefined
    if (!pt.paired) {
      g.save()
      g.lineCap = 'round'; g.strokeStyle = INK; g.lineWidth = line * 0.75
      g.setLineDash([line * 0.15, line * 2.2])
      g.beginPath(); g.moveTo(pt.a.x, pt.a.y); g.quadraticCurveTo(pt.c.x, pt.c.y, pt.b.x, pt.b.y); g.stroke()
      g.restore()
    }
    // A short portal gets one gate in the middle; otherwise a gate sits where the arc leaves each disc.
    if (pt.short) { gates.push({ p: at(0.5) }); continue }
    if (pt.paired) {
      // A numbered gate attached to each zone on its emptiest side, away from every link.
      for (const zn of [pt.za, pt.zb]) {
        const o = P(zn), zr = look.get(zn)!.r
        const angles = v.connections.filter(c => c.connectionType !== 'Proximity' && (c.from === zn || c.to === zn) && c.from !== c.to && pos[c.from] && pos[c.to])
          .filter(c => c.connectionType !== 'Portal' || !opts.portals || !((c.from === pt.za && c.to === pt.zb) || (c.from === pt.zb && c.to === pt.za)))
          .map(c => { const q = P(c.from === zn ? c.to : c.from); return Math.atan2(q.y - o.y, q.x - o.x) }).sort((x, y) => x - y)
        let dir = -Math.PI / 4
        if (angles.length === 1) dir = angles[0] + Math.PI
        else if (angles.length > 1) {
          let best = -1
          for (let i = 0; i < angles.length; i++) {
            const a1 = angles[i], a2 = i + 1 < angles.length ? angles[i + 1] : angles[0] + Math.PI * 2
            if (a2 - a1 > best) { best = a2 - a1; dir = (a1 + a2) / 2 }
          }
        }
        const gr = Math.max(9, unit * 0.62)
        gates.push({ p: { x: o.x + Math.cos(dir) * (zr + gr * 0.85), y: o.y + Math.sin(dir) * (zr + gr * 0.85) }, n })
      }
      continue
    }
    for (const [end, from, to] of [[pt.a, 0, 0.5], [pt.b, 1, 0.5]] as [Point, number, number][]) {
      const zr = [...look.entries()].find(([nm]) => { const q = P(nm); return Math.abs(q.x - end.x) < 0.01 && Math.abs(q.y - end.y) < 0.01 })?.[1].r ?? unit
      let t: number = from
      for (let i = 0; i <= 40; i++) {
        const tt = from + (to - from) * (i / 40)
        const q = at(tt)
        if (Math.hypot(q.x - end.x, q.y - end.y) >= zr + unit * (n ? 0.5 : 0.42)) { t = tt; break }
      }
      gates.push({ p: at(t), n })
    }
  }

  // Discs, players last so they sit on top.
  const order = [...v.zones].filter(z => pos[z.name]).sort((a, b) => Number(look.get(a.name)!.k === 'spawn') - Number(look.get(b.name)!.k === 'spawn'))
  for (const z of order) {
    const p = P(z.name)
    const L = look.get(z.name)!
    const r = L.r
    if (L.k === 'spawn') spawnMedallion(g, p, r, L.label ?? '?')
    else if (L.k === 'town') townDisc(g, p, r)
    else if (L.k === 'gold') treasureDisc(g, p, r)
    else ring(g, p, r)

    const text = opts.labels === 'names' ? z.name : opts.labels === 'captions' ? captions[z.name] : undefined
    if (text) {
      const fs = Math.max(11, Math.min(15, unit * 0.5))
      g.font = `600 ${fs}px "Alegreya SC", Georgia, "Times New Roman", serif`
      g.textAlign = 'center'; g.textBaseline = 'top'
      g.lineWidth = 3.5; g.lineJoin = 'round'; g.strokeStyle = 'rgba(214, 198, 160, 0.92)'; g.fillStyle = INK_DARK
      const yy = p.y + r + 3
      g.strokeText(text, p.x, yy); g.fillText(text, p.x, yy)
    }
  }
  for (const q of gates) portalGate(g, q.p, q.n ? Math.max(9, unit * 0.62) : unit * 0.36, q.n)
  return cv
}

/** PNG of the preview (fonts are waited for, so the numerals use the bundled serif). */
/** Loads the fonts the picture uses (a web font is fetched only when something asks for it). */
export async function loadPreviewFonts() {
  try { await Promise.all([document.fonts.load('700 40px "Cinzel"', '0123456789'), document.fonts.load('600 14px "Alegreya SC"')]) } catch { /* fall back to serif */ }
}

export async function previewBlob(v: Variant, pos: Record<string, Point>, name: string, captions: Record<string, string> = {}, opts: PreviewOptions = DEFAULT_PREVIEW): Promise<Blob> {
  await loadPreviewFonts()
  const cv = renderPreview(v, pos, captions, { ...opts, seed: opts.seed ?? name })
  return new Promise(res => cv.toBlob(b => res(b!), 'image/png'))
}

export async function savePreview(v: Variant, pos: Record<string, Point>, name: string, captions: Record<string, string> = {}, opts: PreviewOptions = DEFAULT_PREVIEW) {
  const blob = await previewBlob(v, pos, name, captions, opts)
  const fileName = (name || 'template').replace(/[\\/:*?"<>|]+/g, '_') + '.png'
  const w = window as unknown as { showSaveFilePicker?: (o: unknown) => Promise<{ createWritable(): Promise<{ write(d: Blob): Promise<void>; close(): Promise<void> }> }> }
  if (w.showSaveFilePicker) {
    try {
      const h = await w.showSaveFilePicker({ suggestedName: fileName, types: [{ description: tr("Картинка шаблона"), accept: { 'image/png': ['.png'] } }] })
      const wr = await h.createWritable(); await wr.write(blob); await wr.close()
      return fileName
    } catch (e) {
      if ((e as Error).name === 'AbortError') return null
      throw e
    }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = fileName
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  return fileName
}
