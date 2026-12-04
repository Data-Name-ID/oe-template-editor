import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useEditor, type Point } from '../core/store'
import { autoLayout, CANVAS } from '../core/layout'
import type { Connection, Variant, Zone } from '../core/types'
import { addConnection, addZone, deleteSelection } from '../core/ops'
import { zoneRole, playerIndex, connectionStyle, BIOMES } from '../core/model'
import { issuesFor } from '../core/validate'
import { tr } from '../i18n'

type Drag =
  | { kind: 'pan'; sx: number; sy: number; vx: number; vy: number }
  | { kind: 'move'; zones: string[]; start: Point; orig: Record<string, Point>; moved: boolean }
  | { kind: 'link'; from: string; to: Point; over: string | null }
  | { kind: 'box'; a: Point; b: Point }
  | null

const EMPTY: Record<string, string> = {}

export type Overlay = 'none' | 'guarded' | 'resources' | 'guard' | 'biome' | 'split'

const fmtK = (n: number | undefined) =>
  n === undefined ? '' : n >= 1_000_000 ? (n / 1_000_000).toFixed(n % 1_000_000 ? 1 : 0) + 'M' : n >= 1000 ? Math.round(n / 100) / 10 + 'k' : String(n)

export function nodeRadius(z: Zone) {
  return 44 + 18 * Math.sqrt(Math.max(0.2, z.size ?? 1))
}

export function MapCanvas({ overlay }: { overlay: Overlay }) {
  const doc = useEditor(s => s.doc)!
  const vi = useEditor(s => s.variant)
  const selection = useEditor(s => s.selection)
  const positionsAll = useEditor(s => s.positions)
  const captions = useEditor(s => s.captions[s.variant] ?? EMPTY)
  const v = doc.variants[vi]
  const svgRef = useRef<SVGSVGElement>(null)
  const [view, setView] = useState({ x: -40, y: -40, w: CANVAS + 80, h: CANVAS + 80 })
  const [drag, setDrag] = useState<Drag>(null)
  const [hover, setHover] = useState<string | null>(null)
  const nodeScaleRef = useRef(1)

  // Positions: stored ones, completed by auto-layout for zones that have none.
  const positions = positionsAll[vi]
  useEffect(() => {
    if (!v) return
    const have = positions ?? {}
    const missing = v.zones.some(z => !have[z.name])
    if (missing) useEditor.getState().setPositions(vi, autoLayout(v, have), !!positions)
  }, [v, vi, positions])
  const pos = positions ?? {}

  const toWorld = useCallback((cx: number, cy: number): Point => {
    const svg = svgRef.current!
    const r = svg.getBoundingClientRect()
    const scale = Math.max(view.w / r.width, view.h / r.height)
    const ox = view.x + (view.w - r.width * scale) / 2, oy = view.y + (view.h - r.height * scale) / 2
    return { x: ox + (cx - r.left) * scale, y: oy + (cy - r.top) * scale }
  }, [view])

  const fit = useCallback(() => {
    const pts = Object.values(pos)
    if (!pts.length) { setView({ x: -40, y: -40, w: CANVAS + 80, h: CANVAS + 80 }); return }
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y)
    // Generous margins: discs grow at overview zoom, and the tool bar covers the top edge of the canvas.
    let minX = Math.min(...xs) - 130, maxX = Math.max(...xs) + 130, minY = Math.min(...ys) - 200, maxY = Math.max(...ys) + 150
    // Never zoom in past ~1 screen pixel per unit, so small maps keep normal-sized nodes.
    const r = svgRef.current?.getBoundingClientRect()
    if (r) {
      const minW = r.width / 1.05, minH = r.height / 1.05
      if (maxX - minX < minW) { const c = (minX + maxX) / 2; minX = c - minW / 2; maxX = c + minW / 2 }
      if (maxY - minY < minH) { const c = (minY + maxY) / 2; minY = c - minH / 2; maxY = c + minH / 2 }
    }
    setView({ x: minX, y: minY, w: maxX - minX, h: maxY - minY })
  }, [pos])

  // Fit when the variant changes or a document is loaded.
  const fitKey = doc.name + ':' + vi + ':' + (positions ? 'p' : '-')
  const lastFit = useRef('')
  useEffect(() => { if (positions && lastFit.current !== fitKey) { lastFit.current = fitKey; fit() } }, [fitKey, positions, fit])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, select, [contenteditable], .dd')) return
      if (e.key === 'f' || e.key === 'F' || e.key === 'а' || e.key === 'А') fit()
      if ((e.key === 'Delete' || e.key === 'Backspace') && useEditor.getState().selection) { e.preventDefault(); deleteSelection() }
      if (e.key === 'Escape') useEditor.getState().select(null)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('oe:fit', fit)
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('oe:fit', fit) }
  }, [fit])

  const onWheel = (e: React.WheelEvent) => {
    const p = toWorld(e.clientX, e.clientY)
    const k = Math.exp(Math.max(-0.5, Math.min(0.5, e.deltaY * (e.ctrlKey ? 0.01 : 0.0015))))
    setView(vw => {
      // Zoom out at least far enough to see the whole map twice over, however large it is.
      const pts = Object.values(pos)
      const span = pts.length ? Math.max(Math.max(...pts.map(q => q.x)) - Math.min(...pts.map(q => q.x)), (Math.max(...pts.map(q => q.y)) - Math.min(...pts.map(q => q.y))) * (vw.w / vw.h)) : 0
      const w = Math.max(150, Math.min(Math.max(4000, span * 2 + 600), vw.w * k)), h = vw.h * (w / vw.w)
      return { x: p.x - (p.x - vw.x) * (w / vw.w), y: p.y - (p.y - vw.y) * (h / vw.h), w, h }
    })
  }

  const zoneAt = (p: Point): string | null => {
    for (const z of [...v.zones].reverse()) {
      const q = pos[z.name]
      if (q && Math.hypot(q.x - p.x, q.y - p.y) <= nodeRadius(z) * nodeScaleRef.current + 4) return z.name
    }
    return null
  }

  const selectedZones = new Set(selection?.kind === 'zone' ? [selection.name] : selection?.kind === 'multi' ? selection.zones : [])

  const onDown = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.button !== 1) return
    ;(e.target as Element).setPointerCapture?.(e.pointerId)
    const p = toWorld(e.clientX, e.clientY)
    const hit = zoneAt(p)
    if (e.button === 1 || (!hit && !e.shiftKey && e.target === svgRef.current) || (!hit && !e.shiftKey && (e.target as Element).classList.contains('bg'))) {
      setDrag({ kind: 'pan', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y })
      if (e.button === 0) useEditor.getState().select(null)
      return
    }
    if (!hit) {
      if (e.shiftKey) setDrag({ kind: 'box', a: p, b: p })
      return
    }
    const z = v.zones.find(z => z.name === hit)!
    const c = pos[hit]
    const onRim = Math.hypot(c.x - p.x, c.y - p.y) > nodeRadius(z) * nodeScaleRef.current * 0.72
    if (onRim || e.altKey) {
      setDrag({ kind: 'link', from: hit, to: p, over: null })
      return
    }
    const st = useEditor.getState()
    let group = selectedZones.has(hit) ? [...selectedZones] : [hit]
    if (e.shiftKey) {
      const set = new Set(selectedZones)
      set.has(hit) ? set.delete(hit) : set.add(hit)
      group = [...set]
      st.select(group.length === 1 ? { kind: 'zone', name: group[0] } : group.length ? { kind: 'multi', zones: group } : null)
    } else if (!selectedZones.has(hit)) {
      st.select({ kind: 'zone', name: hit })
    }
    setDrag({ kind: 'move', zones: group, start: p, orig: Object.fromEntries(group.map(n => [n, pos[n]])), moved: false })
  }

  const onMove = (e: React.PointerEvent) => {
    if (!drag) {
      const p = toWorld(e.clientX, e.clientY)
      setHover(zoneAt(p))
      return
    }
    if (drag.kind === 'pan') {
      const r = svgRef.current!.getBoundingClientRect()
      const scale = Math.max(view.w / r.width, view.h / r.height)
      setView(vw => ({ ...vw, x: drag.vx - (e.clientX - drag.sx) * scale, y: drag.vy - (e.clientY - drag.sy) * scale }))
      return
    }
    const p = toWorld(e.clientX, e.clientY)
    if (drag.kind === 'move') {
      const dx = p.x - drag.start.x, dy = p.y - drag.start.y
      if (!drag.moved && Math.hypot(dx, dy) < 3) return
      const next = { ...pos }
      for (const n of drag.zones) next[n] = { x: Math.round(drag.orig[n].x + dx), y: Math.round(drag.orig[n].y + dy) }
      useEditor.getState().setPositions(vi, next, false)
      if (!drag.moved) setDrag({ ...drag, moved: true })
    } else if (drag.kind === 'link') {
      const over = zoneAt(p)
      setDrag({ ...drag, to: p, over: over !== drag.from ? over : null })
    } else if (drag.kind === 'box') {
      setDrag({ ...drag, b: p })
    }
  }

  const onUp = () => {
    if (drag?.kind === 'move' && drag.moved) useEditor.getState().setPositions(vi, { ...pos }, true, true)
    if (drag?.kind === 'link' && drag.over) {
      addConnection(drag.from, drag.over)
    }
    if (drag?.kind === 'box') {
      const x1 = Math.min(drag.a.x, drag.b.x), x2 = Math.max(drag.a.x, drag.b.x)
      const y1 = Math.min(drag.a.y, drag.b.y), y2 = Math.max(drag.a.y, drag.b.y)
      const inside = v.zones.filter(z => { const q = pos[z.name]; return q && q.x >= x1 && q.x <= x2 && q.y >= y1 && q.y <= y2 }).map(z => z.name)
      useEditor.getState().select(inside.length === 1 ? { kind: 'zone', name: inside[0] } : inside.length ? { kind: 'multi', zones: inside } : null)
    }
    setDrag(null)
  }

  const onDouble = (e: React.MouseEvent) => {
    const p = toWorld(e.clientX, e.clientY)
    if (zoneAt(p)) return
    const name = addZone(undefined, p)
    if (name) useEditor.getState().select({ kind: 'zone', name })
  }

  const bundles = useMemo(() => bundleConnections(v?.connections ?? []), [v])
  // Draw layout-only links underneath passages, and bend straight links that would cross a third zone.
  // Links that would pass through another disc bend round it, with room for the guard chip; sizes are
  // the drawn ones (discs grow at overview zoom).
  const route = (ns: number, ls: number) => {
    const rank = (t: string) => (t === 'Proximity' ? 0 : t === 'Portal' ? 1 : 2)
    const zr = new Map((v?.zones ?? []).map(z => [z.name, nodeRadius(z)]))
    return bundles.filter(b => pos[b.from] && pos[b.to]).sort((a, b) => rank(a.type) - rank(b.type)).map(b => {
      const a = pos[b.from], q = pos[b.to]
      const dx = q.x - a.x, dy = q.y - a.y, L2 = dx * dx + dy * dy || 1
      let push = 0
      for (const [name, p] of Object.entries(pos)) {
        if (name === b.from || name === b.to) continue
        const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2
        if (t <= 0.08 || t >= 0.92) continue
        const cx = a.x + t * dx, cy = a.y + t * dy
        const d = Math.hypot(p.x - cx, p.y - cy)
        const need = (zr.get(name) ?? 30) * ns + 12 * ls + 6
        if (d < need) {
          const side = ((p.x - a.x) * dy - (p.y - a.y) * dx) > 0 ? 1 : -1
          const amount = (need - d + 8) * side
          if (Math.abs(amount) > Math.abs(push)) push = amount
        }
      }
      return push ? { ...b, offset: push + b.offset } : b
    })
  }
  const metric = useMemo(() => overlayValues(v, overlay), [v, overlay])
  const issues = issuesFor(doc)
  const zoneIssues = new Set(issues.filter(i => i.zone && i.variant === vi && i.level === 'error').map(i => i.zone!))

  if (!v) return null
  const r = svgRef.current?.getBoundingClientRect()
  const pxPerUnit = r ? Math.min(r.width / view.w, r.height / view.h) : 1
  const showDetails = pxPerUnit > 0.12
  // Guard chips on every edge unless zoomed far out; then just around the hovered / selected zone.
  const allEdgeLabels = pxPerUnit > 0.14
  const focusZones = new Set<string>([...(hover ? [hover] : []), ...selectedZones])
  // Labels keep a constant, readable on-screen size (≈11.5 px) at any zoom.
  // Guard chips keep ≈11 px on screen; discs (with names inside) keep at least ≈26 px radius.
  const labelScale = Math.min(3.6, Math.max(1, 0.95 / pxPerUnit))
  const nodeScale = Math.min(1.6, Math.max(1, 0.5 / pxPerUnit))
  nodeScaleRef.current = nodeScale
  const biomes = zoneBiomes(v)
  const zoneByName = new Map(v.zones.map(z => [z.name, z]))
  const discs = v.zones.filter(z => pos[z.name]).map(z => ({ x: pos[z.name].x, y: pos[z.name].y, r: nodeRadius(z) * nodeScale + 4 }))
  const routed = route(nodeScale, labelScale)
  const chips = placeChips(routed, pos, zoneByName, discs, nodeScale, labelScale)
  const degree = new Map<string, number>()
  for (const c of v.connections) if (c.connectionType !== 'Proximity') { degree.set(c.from, (degree.get(c.from) ?? 0) + 1); degree.set(c.to, (degree.get(c.to) ?? 0) + 1) }

  return (
    <div className="canvas-wrap">
      <svg
        ref={svgRef}
        className={'canvas' + (drag?.kind === 'pan' ? ' panning' : '') + (drag?.kind === 'link' ? ' linking' : '')}
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        onWheel={onWheel}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerLeave={() => setHover(null)}
        onDoubleClick={onDouble}
        role="application"
        aria-label={tr("Граф зон и связей")}
      >
        <defs>
          <pattern id="grid" width="50" height="50" patternUnits="userSpaceOnUse">
            <path d="M50 0H0V50" fill="none" className="grid-line" />
          </pattern>
        </defs>
        <rect className="bg" x={view.x - view.w} y={view.y - view.h} width={view.w * 3} height={view.h * 3} fill="url(#grid)" />

        <g className="edges">
          {routed.map(b => (
            <Edge key={b.key} part="line" b={b} cs={v.connections} a={pos[b.from]} b2={pos[b.to]} offset={b.offset} selected={selection?.kind === 'connection' && b.indices.includes(selection.index)}
              showLabel={showDetails} ls={labelScale} dim={!!hover && b.from !== hover && b.to !== hover} />
          ))}
        </g>
        <g className="edge-labels">
          {routed.map(b => (
            <Edge key={b.key} part="label" chip={chips.get(b.key)} b={b} cs={v.connections} a={pos[b.from]} b2={pos[b.to]} offset={b.offset}
              discs={discs}
              ra={(zoneByName.get(b.from) ? nodeRadius(zoneByName.get(b.from)!) : 40) * nodeScale} rb={(zoneByName.get(b.to) ? nodeRadius(zoneByName.get(b.to)!) : 40) * nodeScale} selected={selection?.kind === 'connection' && b.indices.includes(selection.index)}
              showLabel={showDetails && (allEdgeLabels || focusZones.has(b.from) || focusZones.has(b.to) || (selection?.kind === 'connection' && b.indices.includes(selection.index)))} ls={labelScale} dim={!!hover && b.from !== hover && b.to !== hover} />
          ))}
        </g>

        <g className="nodes">
          {v.zones.map(z => {
            const p = pos[z.name]
            if (!p) return null
            return <Node key={z.name} z={z} p={p} selected={selectedZones.has(z.name)} hover={hover === z.name}
              metric={metric?.get(z.name)} error={zoneIssues.has(z.name)} showDetails={showDetails} showRole={false} labelScale={labelScale}
              biome={biomes.get(z.name)} deadEnd={(degree.get(z.name) ?? 0) <= 1} ns={nodeScale} caption={captions[z.name]} />
          })}
        </g>

        {drag?.kind === 'link' && pos[drag.from] && (
          <line className="link-preview" x1={pos[drag.from].x} y1={pos[drag.from].y}
            x2={drag.over ? pos[drag.over].x : drag.to.x} y2={drag.over ? pos[drag.over].y : drag.to.y} />
        )}
        {drag?.kind === 'box' && (
          <rect className="box-select" x={Math.min(drag.a.x, drag.b.x)} y={Math.min(drag.a.y, drag.b.y)}
            width={Math.abs(drag.a.x - drag.b.x)} height={Math.abs(drag.a.y - drag.b.y)} />
        )}
      </svg>
      {metric && <Legend overlay={overlay} metric={metric} />}
    </div>
  )
}

export interface Bundle { key: string; from: string; to: string; type: string; indices: number[]; offset: number }

/** Parallel connections of the same type between the same two zones are drawn as one line. */
export function bundleConnections(cs: Connection[]): Bundle[] {
  const by = new Map<string, Bundle>()
  cs.forEach((c, i) => {
    const [x, y] = [c.from, c.to].sort()
    const key = x + '\u0000' + y + '\u0000' + c.connectionType
    const b = by.get(key)
    if (b) b.indices.push(i)
    else by.set(key, { key, from: c.from, to: c.to, type: c.connectionType, indices: [i], offset: 0 })
  })
  // Different connection types between the same pair are fanned out.
  const pairs = new Map<string, Bundle[]>()
  for (const b of by.values()) {
    const k = [b.from, b.to].sort().join('\u0000')
    pairs.set(k, [...(pairs.get(k) ?? []), b])
  }
  for (const list of pairs.values()) list.forEach((b, i) => { b.offset = (i - (list.length - 1) / 2) * 30 * (b.from < b.to ? 1 : -1) })
  return [...by.values()]
}

function Edge(props: { part: 'line' | 'label'; chip?: { x: number; y: number }; ra?: number; rb?: number; discs?: { x: number; y: number; r: number }[]; b: Bundle; cs: Connection[]; a: Point; b2: Point; offset: number; selected: boolean; showLabel: boolean; dim: boolean; ls: number }) {
  const { b, a, b2: q, offset } = props
  const first = props.cs[b.indices[0]]
  const style = connectionStyle(first)
  const dx = q.x - a.x, dy = q.y - a.y
  const d = Math.hypot(dx, dy) || 1
  const nx = -dy / d, ny = dx / d
  const mx = (a.x + q.x) / 2 + nx * offset * 2, my = (a.y + q.y) / 2 + ny * offset * 2
  const path = offset ? `M${a.x},${a.y} Q${mx},${my} ${q.x},${q.y}` : `M${a.x},${a.y} L${q.x},${q.y}`
  // Chip sits in the middle of the visible gap between the two discs (not between their centres).
  const t0 = offset ? 0.5 : Math.min(0.75, Math.max(0.25, 0.5 + ((props.ra ?? 0) - (props.rb ?? 0)) / (2 * d)))
  const at = (t: number) => offset
    ? { x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * mx + t * t * q.x, y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * my + t * t * q.y }
    : { x: a.x + dx * t, y: a.y + dy * t }
  // If the chip would cover a disc, slide it along the link to the nearest free spot.
  const chipHalf = { w: 22 * props.ls, h: 10 * props.ls }
  const blocked = (p: { x: number; y: number }) => (props.discs ?? []).some(c => {
    const cx = Math.max(p.x - chipHalf.w, Math.min(c.x, p.x + chipHalf.w)), cy = Math.max(p.y - chipHalf.h, Math.min(c.y, p.y + chipHalf.h))
    return Math.hypot(cx - c.x, cy - c.y) < c.r
  })
  let best = props.chip ?? at(t0)
  if (!props.chip && props.part === 'label' && blocked(best)) {
    for (const dt of [0.05, -0.05, 0.1, -0.1, 0.15, -0.15, 0.2, -0.2, 0.25, -0.25]) {
      const t = t0 + dt
      if (t < 0.1 || t > 0.9) continue
      const p = at(t)
      if (!blocked(p)) { best = p; break }
    }
  }
  const lx = best.x, ly = best.y
  const select = (e: React.PointerEvent) => {
    e.stopPropagation()
    const cur = useEditor.getState().selection
    // Clicking a selected bundle again cycles through its members.
    let idx = b.indices[0]
    if (cur?.kind === 'connection' && b.indices.includes(cur.index)) idx = b.indices[(b.indices.indexOf(cur.index) + 1) % b.indices.length]
    useEditor.getState().select({ kind: 'connection', index: idx })
  }
  const guards = b.indices.map(i => props.cs[i].guardValue ?? 0)
  const gmin = Math.min(...guards), gmax = Math.max(...guards)
  let label = b.type === 'Proximity' ? '' : gmin === gmax ? fmtK(gmin) : fmtK(gmin) + '–' + fmtK(gmax)
  if (b.indices.length > 1) label = (label ? label + ' ' : '') + '×' + b.indices.length
  const roads = b.indices.some(i => props.cs[i].road !== false)
  const w = label.length * 7.4 + 14
  const tier = b.type === 'Proximity' ? '' : gmax <= 0 ? 'g0' : gmax <= 10000 ? 'g1' : gmax <= 30000 ? 'g2' : gmax <= 80000 ? 'g3' : gmax <= 150000 ? 'g4' : 'g5'
  const cls = `edge edge-${style.kind}${props.selected ? ' sel' : ''}${props.dim ? ' dim' : ''}${roads ? '' : ' noroad'}${b.indices.length > 1 ? ' multi' : ''}`
  if (props.part === 'line') {
    return (
      <g className={cls}>
        <path d={path} className="edge-hit" onPointerDown={select} />
        <path d={path} className="edge-line" />
      </g>
    )
  }
  return (
    <g className={cls}>
      {props.showLabel && label && (
        <g className={'edge-label ' + tier} transform={`translate(${lx},${ly}) scale(${props.ls})`} onPointerDown={select}>
          <rect x={-w / 2} y={-10} width={w} height={20} rx={3} />
          <text y={4.5}>{label}</text>
        </g>
      )}
      {b.type === 'Portal' && (
        <g className="edge-glyph" transform={`translate(${lx},${ly + (label && props.showLabel ? 20 * props.ls : 0)}) scale(${props.ls})`} onPointerDown={select}><ellipse rx={5} ry={8} /></g>
      )}
    </g>
  )
}

/** Splits a zone name into ≤3 short lines at hyphens / spaces (A-Witch-Bog → A-Witch / Bog). */
export function wrapName(name: string, max = 10): string[] {
  // Break after hyphens/spaces and between CamelCase words (SuperTreasure → Super|Treasure).
  const tokens = name.split(/(?<=[-\s])|(?<=[a-zа-яё])(?=[A-ZА-ЯЁ])/)
  const lines: string[] = []
  let cur = ''
  for (const t of tokens) {
    if (cur && (cur + t).replace(/[-\s]$/, '').length > max) { lines.push(cur.replace(/\s$/, '')); cur = t } else cur += t
  }
  if (cur) lines.push(cur.replace(/\s$/, ''))
  // A one- or two-character tail ("-4") reads better on the previous line.
  if (lines.length > 1 && lines[lines.length - 1].length <= 2 && (lines[lines.length - 2] + lines[lines.length - 1]).length <= max) lines.splice(-2, 2, lines[lines.length - 2] + lines[lines.length - 1])
  if (lines.length > 4) return [lines[0], lines[1], lines[2], lines.slice(3).join('')]
  return lines
}

const PLAYER_RING = ['#2f5fa8', '#b8332e', '#3c8a46', '#c58a1b', '#7a4aa0', '#2c8c8c', '#b85a8a', '#5a5a5a']

function Node(props: { z: Zone; p: Point; selected: boolean; hover: boolean; metric?: { t: number; text: string; color?: string }; error: boolean; showDetails: boolean; showRole: boolean; labelScale: number; biome?: string; deadEnd: boolean; ns: number; caption?: string }) {
  const { z, p } = props
  const r = nodeRadius(z) * props.ns
  const role = zoneRole(z)
  const player = playerIndex(z)
  const towns = z.mainObjects.filter(o => o?.type === 'City').length
  const outposts = z.mainObjects.filter(o => o?.type === 'AbandonedOutpost').length
  const fill = props.metric ? (props.metric.color ?? `color-mix(in oklab, #c98f3a ${Math.round(props.metric.t * 100)}%, var(--paper-node))`)
    : props.biome ? `var(--paper-biome-${props.biome.toLowerCase()}, var(--paper-node))` : undefined
  const ring = role === 'spawn' && player ? PLAYER_RING[(player - 1) % 8] : undefined
  const lines = wrapName(props.caption || z.name, props.caption ? 9 : 7)
  const longest = Math.max(...lines.map(l => l.length), 1)
  const fs = Math.max(8, Math.min(r * 0.46, (1.8 * r) / (longest * 0.54)))
  const icon = role === 'spawn' ? 'crown' : towns ? 'town' : outposts ? 'outpost' : props.deadEnd && (z.mandatoryContent?.length ?? 0) > 0 ? 'chest' : null
  const iconY = -r * 0.55
  const textTop = (icon ? r * 0.02 : 0) - ((lines.length - 1) * fs * 1.05) / 2 + fs * 0.35
  return (
    <g className={`node node-${role}${props.selected ? ' sel' : ''}${props.hover ? ' hover' : ''}${props.error ? ' err' : ''}`} transform={`translate(${p.x},${p.y})`}>
      <title>{props.caption ? `${props.caption} (${z.name})` : z.name}</title>
      <circle className="node-rim" r={r + 6} />
      <circle className="node-body" r={r} style={{ ...(fill ? { fill } : {}), ...(ring ? { stroke: ring, strokeWidth: Math.max(4, r * 0.1) } : {}) }} />
      {icon && (
        <g className={'node-icon icon-' + icon} transform={`translate(0,${iconY}) scale(${r / 60})`}>
          {icon === 'crown' && <path d="M-11 6V-6L-5 0 0 -8 5 0 11 -6V6Z" />}
          {icon === 'town' && <path d="M-10 7V-2L0-10 10-2V7Z M-3 7V1H3V7" />}
          {icon === 'outpost' && <path d="M-10 7V-3H-5V1H0V-3H5V1H10V7Z M-7 -3V-12 M-7 -12L2 -9 -7 -6" />}
          {icon === 'chest' && <path d="M-10 7V-2H10V7Z M-10 -2Q0 -10 10 -2 M-2 1H2V4H-2Z" />}
        </g>
      )}
      {player && role === 'spawn' && (
        <g className="node-player" transform={`translate(${r * 0.72},${-r * 0.72})`}>
          <circle r={Math.max(9, r * 0.26)} style={{ fill: ring }} />
          <text y={Math.max(9, r * 0.26) * 0.38} style={{ fontSize: Math.max(10, r * 0.3) }}>{player}</text>
        </g>
      )}
      {towns > 1 && <text className="node-badge" x={-r * 0.78} y={-r * 0.62}>×{towns}</text>}
      <text className="node-name" style={{ fontSize: fs }}>
        {lines.map((l, i) => <tspan key={i} x={0} y={textTop + i * fs * 1.05}>{l}</tspan>)}
      </text>
      {props.metric && <text className="node-metric" y={r + 16 * props.labelScale} style={{ fontSize: 12 * props.labelScale }}>{props.metric.text}</text>}
    </g>
  )
}

function overlayValues(v: Variant | undefined, overlay: Overlay) {
  if (!v || overlay === 'none') return null
  const vals = new Map<string, { t: number; text: string; color?: string }>()
  if (overlay === 'split') {
    // Connected components without layout-only links: players in different parts never meet on the map.
    const adj = new Map<string, string[]>()
    for (const c of v.connections) {
      if (c.connectionType === 'Proximity') continue
      adj.set(c.from, [...(adj.get(c.from) ?? []), c.to]); adj.set(c.to, [...(adj.get(c.to) ?? []), c.from])
    }
    const comp = new Map<string, number>()
    let n = 0
    for (const z of v.zones) {
      if (comp.has(z.name)) continue
      const q = [z.name]; comp.set(z.name, n)
      while (q.length) for (const w of adj.get(q.shift()!) ?? []) if (!comp.has(w)) { comp.set(w, n); q.push(w) }
      n++
    }
    const colors = ['#2f5d8a', '#8a3a2f', '#3f7a45', '#8a6d2f', '#5d3f8a', '#2f7a7a']
    for (const z of v.zones) { const k = comp.get(z.name)!; vals.set(z.name, { t: 0, text: n > 1 ? tr("часть {0}", [k + 1]) : '', color: colors[k % colors.length] }) }
    return vals
  }
  if (overlay === 'biome') {
    for (const z of v.zones) {
      const b = z.zoneBiome
      const lits = b?.args.filter(a => !a.startsWith('differentFrom')) ?? []
      const text = !b ? '—' : b.type === 'FromList' ? (lits.length ? lits.map(a => BIOMES.find(x => x.value.toLowerCase() === a.toLowerCase())?.label ?? a).join(', ') : tr("любой")) : b.type === 'MatchZone' ? tr("как у {0}", [(b.args[0] ?? '')]) : tr("как у города")
      const first = b?.type === 'FromList' && b.args.length === 1 ? b.args[0] : ''
      vals.set(z.name, { t: 0, text, color: first ? `var(--biome-${first.toLowerCase()}, var(--heat-lo))` : 'var(--heat-lo)' })
    }
    return vals
  }
  const get = (z: Zone) => overlay === 'guarded' ? z.guardedContentValue ?? 0 : overlay === 'resources' ? z.resourcesValue ?? 0 : z.guardMultiplier ?? 1
  const nums = v.zones.map(get)
  const max = Math.max(...nums), min = Math.min(...nums)
  for (const z of v.zones) {
    const n = get(z)
    vals.set(z.name, { t: max > min ? (n - min) / (max - min) : 0.5, text: overlay === 'guard' ? '×' + n : fmtK(n) })
  }
  return vals
}

function Legend({ overlay, metric }: { overlay: Overlay; metric: Map<string, { t: number; text: string }> }) {
  const title = { guarded: tr("Ценность охраняемого наполнения"), resources: tr("Ценность ресурсов"), guard: tr("Множитель охраны"), biome: tr("Биом зоны"), split: tr("Части карты без «соседства»"), none: '' }[overlay]
  if (overlay === 'biome') return <div className="legend"><b>{title}</b></div>
  if (overlay === 'split') {
    const parts = new Set([...metric.values()].map(m => m.text)).size
    return <div className="legend"><b>{title}</b><span className="muted">{parts > 1 ? tr("{0} части: игроки из разных частей встречаются только в турнире или на арене", [parts]) : tr("карта связна — все игроки могут встретиться")}</span></div>
  }
  const texts = [...metric.values()].sort((a, b) => a.t - b.t)
  return (
    <div className="legend">
      <b>{title}</b>
      <span className="legend-scale"><span>{texts[0]?.text}</span><i /><span>{texts[texts.length - 1]?.text}</span></span>
    </div>
  )
}

/** Biome a zone will get when it is fixed by the template (single literal, or copied from such a zone). */
function zoneBiomes(v: Variant): Map<string, string> {
  const byName = new Map(v.zones.map(z => [z.name, z]))
  const out = new Map<string, string>()
  const resolve = (name: string, depth = 0): string | undefined => {
    const z = byName.get(name)
    const b = z?.zoneBiome
    if (!b || depth > 6) return undefined
    if (b.type === 'FromList') { const lit = b.args.filter(a => !a.startsWith('differentFrom')); return lit.length === 1 ? lit[0] : undefined }
    if (b.type === 'MatchZone' && b.args[0]) return resolve(b.args[0], depth + 1)
    return undefined
  }
  for (const z of v.zones) { const b = resolve(z.name); if (b) out.set(z.name, b) }
  return out
}

/**
 * Places guard chips for all links at once: each chip starts in the middle of the visible gap between
 * the two discs and slides along its link until it covers neither a disc nor an already placed chip.
 */
function placeChips(bundles: Bundle[], pos: Record<string, Point>, zones: Map<string, Zone>, discs: { x: number; y: number; r: number }[], ns: number, ls: number) {
  const out = new Map<string, Point>()
  const placed: { x1: number; x2: number; y1: number; y2: number }[] = []
  const hw = 24 * ls, hh = 11 * ls
  for (const b of bundles) {
    const a = pos[b.from], q = pos[b.to]
    if (!a || !q || b.type === 'Proximity') continue
    const dx = q.x - a.x, dy = q.y - a.y, d = Math.hypot(dx, dy) || 1
    const nx = -dy / d, ny = dx / d
    const mx = (a.x + q.x) / 2 + nx * b.offset * 2, my = (a.y + q.y) / 2 + ny * b.offset * 2
    const ra = (zones.get(b.from) ? nodeRadius(zones.get(b.from)!) : 40) * ns, rb = (zones.get(b.to) ? nodeRadius(zones.get(b.to)!) : 40) * ns
    const t0 = b.offset ? 0.5 : Math.min(0.75, Math.max(0.25, 0.5 + (ra - rb) / (2 * d)))
    const at = (t: number) => b.offset
      ? { x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * mx + t * t * q.x, y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * my + t * t * q.y }
      : { x: a.x + dx * t, y: a.y + dy * t }
    const box = (p: Point) => ({ x1: p.x - hw, x2: p.x + hw, y1: p.y - hh, y2: p.y + hh })
    const free = (p: Point) => {
      const bx = box(p)
      if (placed.some(o => bx.x1 < o.x2 && o.x1 < bx.x2 && bx.y1 < o.y2 && o.y1 < bx.y2)) return false
      return !discs.some(c => Math.hypot(Math.max(bx.x1, Math.min(c.x, bx.x2)) - c.x, Math.max(bx.y1, Math.min(c.y, bx.y2)) - c.y) < c.r)
    }
    let best = at(t0)
    for (const dt of [0, 0.06, -0.06, 0.12, -0.12, 0.18, -0.18, 0.24, -0.24, 0.3, -0.3]) {
      const t = t0 + dt
      if (t < 0.08 || t > 0.92) continue
      const p = at(t)
      if (free(p)) { best = p; break }
    }
    out.set(b.key, best)
    placed.push(box(best))
  }
  return out
}
