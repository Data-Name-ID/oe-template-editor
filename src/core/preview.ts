// Renders the 700×700 preview picture the game shows next to a template in the picker
// (<name>.png in map_templates). Drawn from scratch in the spirit of the built-in previews:
// parchment ground, numbered player discs, town markers, connection lines. No game assets.
import type { Variant } from './types'
import type { Point } from './store'
import { tr } from '../i18n'

const SIZE = 700

export function renderPreview(v: Variant, pos: Record<string, Point>, captions: Record<string, string> = {}): HTMLCanvasElement {
  const cv = document.createElement('canvas')
  cv.width = SIZE
  cv.height = SIZE
  const g = cv.getContext('2d')!

  // Parchment: flat base, soft vignette, a little deterministic grain.
  g.fillStyle = '#c8b48c'
  g.fillRect(0, 0, SIZE, SIZE)
  const vig = g.createRadialGradient(SIZE / 2, SIZE / 2, SIZE * 0.25, SIZE / 2, SIZE / 2, SIZE * 0.75)
  vig.addColorStop(0, 'rgba(236, 222, 190, 0.55)')
  vig.addColorStop(1, 'rgba(92, 66, 40, 0.55)')
  g.fillStyle = vig
  g.fillRect(0, 0, SIZE, SIZE)
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = `rgba(70, 48, 28, ${rnd() * 0.07})`
    g.fillRect(rnd() * SIZE, rnd() * SIZE, 1 + rnd() * 2, 1 + rnd() * 2)
  }

  // Fit zone positions into the picture with a margin.
  const names = v.zones.map(z => z.name).filter(n => pos[n])
  if (!names.length) return cv
  const xs = names.map(n => pos[n].x), ys = names.map(n => pos[n].y)
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys)
  const span = Math.max(maxX - minX, maxY - minY, 1)
  const k = (SIZE - 160) / span
  const ox = (SIZE - (maxX - minX) * k) / 2, oy = (SIZE - (maxY - minY) * k) / 2
  const P = (n: string) => ({ x: ox + (pos[n].x - minX) * k, y: oy + (pos[n].y - minY) * k })

  // Connections (layout-only "proximity" links are not drawn).
  const drawn = new Set<string>()
  for (const c of v.connections) {
    if (c.connectionType === 'Proximity' || !pos[c.from] || !pos[c.to]) continue
    const key = [c.from, c.to].sort().join('|') + c.connectionType
    if (drawn.has(key)) continue
    drawn.add(key)
    const a = P(c.from), b = P(c.to)
    g.save()
    g.strokeStyle = '#4a2a20'
    g.lineWidth = 3
    if (c.connectionType === 'Portal') g.setLineDash([3, 9])
    g.lineCap = 'round'
    g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke()
    g.restore()
  }

  for (const z of v.zones) {
    if (!pos[z.name]) continue
    const p = P(z.name)
    const spawn = z.mainObjects?.find(o => o?.type === 'Spawn')
    const towns = z.mainObjects?.filter(o => o?.type === 'City' || o?.type === 'AbandonedOutpost').length ?? 0
    if (spawn) {
      const n = /(\d+)/.exec(spawn.spawn ?? '')?.[1] ?? '?'
      disc(g, p, 36, '#4e1b1f', '#c9a463', 5)
      g.fillStyle = '#f0e2c0'
      g.font = '700 38px Georgia, "Times New Roman", serif'
      g.textAlign = 'center'; g.textBaseline = 'middle'
      g.fillText(n, p.x, p.y + 2)
    } else if (towns) {
      disc(g, p, 24, '#4e1b1f', '#b8935a', 4)
      house(g, p, 12, '#e7d3a6')
    } else {
      const big = /super|big/i.test(z.name)
      disc(g, p, big ? 15 : 11, big ? '#d9c07d' : '#8c8478', '#4a2a20', 3)
    }
    const cap = captions[z.name]
    if (cap) {
      g.font = '600 13px Georgia, "Times New Roman", serif'
      g.textAlign = 'center'; g.textBaseline = 'top'
      g.lineWidth = 4; g.strokeStyle = 'rgba(236,222,190,0.9)'; g.fillStyle = '#3a2418'
      const yy = p.y + (spawn ? 46 : towns ? 32 : 18)
      g.strokeText(cap, p.x, yy); g.fillText(cap, p.x, yy)
    }
  }
  return cv
}

function disc(g: CanvasRenderingContext2D, p: Point, r: number, fill: string, rim: string, w: number) {
  g.beginPath(); g.arc(p.x, p.y, r + w, 0, Math.PI * 2); g.fillStyle = '#2b1712'; g.fill()
  g.beginPath(); g.arc(p.x, p.y, r + w / 2, 0, Math.PI * 2); g.fillStyle = rim; g.fill()
  g.beginPath(); g.arc(p.x, p.y, r - w / 2, 0, Math.PI * 2); g.fillStyle = fill; g.fill()
}

function house(g: CanvasRenderingContext2D, p: Point, s: number, color: string) {
  g.save()
  g.translate(p.x, p.y)
  g.strokeStyle = color; g.lineWidth = 2.5; g.lineJoin = 'round'
  g.beginPath()
  g.moveTo(-s, s * 0.8); g.lineTo(-s, -s * 0.1); g.lineTo(0, -s); g.lineTo(s, -s * 0.1); g.lineTo(s, s * 0.8); g.closePath()
  g.moveTo(-s * 0.35, s * 0.8); g.lineTo(-s * 0.35, s * 0.15); g.lineTo(s * 0.35, s * 0.15); g.lineTo(s * 0.35, s * 0.8)
  g.stroke()
  g.restore()
}

export async function savePreview(v: Variant, pos: Record<string, Point>, name: string, captions: Record<string, string> = {}) {
  const cv = renderPreview(v, pos, captions)
  const blob: Blob = await new Promise(res => cv.toBlob(b => res(b!), 'image/png'))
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
