// The world map, drawn from the map data's area positions (MapArea.x/y on the
// map's canvas, 1000×600 unless the map says otherwise). A map with traced
// outlines (view/mapShapes.ts, e.g. the CE world map) is drawn as its areas,
// filled by terrain, with each area's marker at its label point; rivers run
// along the two areas' shared edge (MAP_EDGES), and crossing arrows and
// canals span the narrowest gap between the two areas (MAP_LINKS).
// Any other map is drawn
// as nodes joined by its borders (rivers blue, crossing arrows dashed, canals
// gold). Seas are blue. Units are coloured
// pips by counter set; cities, capitals, forts, temples, leaders, artefacts
// and disorder are marked on the node. Clicking an area selects it.
// Areas that are part of the current choice (where you can build, a card's
// start areas) are outlined in pink, finished ones in grey; the "dim others"
// mode darkens every other area, and a focus list scrolls the map to them.
//
// An outlined map is big and dense, so it sits in a scrollable viewport:
// zoom continuously with the wheel or a trackpad pinch (around the pointer)
// or the buttons (on a touch screen, a two-finger pinch), pan by dragging, a sideways swipe or the scrollbars (a drag
// never counts as a click on an area). From the keyboard, the arrow keys pan
// (held, the map keeps gliding; two at once go diagonally) and + / − zoom
// around the middle — not while typing or under a modal window
// (./keyHints.tsx keyBlocked). The zoom is remembered per browser.
//
// On the map table (MapTable.tsx) the map fills its container (`fill`) and
// takes overlays from the table's map modes: `tint`
// washes areas in a colour (religion), `shade` tones them (range), `badges` label them ("2 left",
// a movement cost), `fade` greys them out. Hovering an area reports it
// (`onHover`) for the hover card. Planned moves are arrows: red ones end in a
// conflict; clicking one picks its units again, and its head can be dragged
// onto another area to send them there instead.

import { memo, useEffect, useImperativeHandle, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type Ref } from 'react'
import { parseCounterSet, COLOUR_HEX } from '../data/units.ts'
import type { AreaId, GameData, MapArea, MapData, PlayerId } from '../types.ts'
import { useShiftHeld } from './tooltip.tsx'
import { keyBlocked } from './keyHints.tsx'
import { DEFAULT_LAYERS, hasSiteRow, homelandsOf, LEADER_SIDE, RELIGION_COLOUR, SiteRow, siteRowWidth, StackFan, StackPeek, stacksIn, StackToken, TOKEN, type Detail, type Layers, type StackInfo } from './MapPieces.tsx'
import { frontierPath } from './realmFrontier.ts'
import { FRONT_BED, headPath, sharedLine, type FrontLine, type MapFront } from './fronts.ts'
import { MAP_EDGES, MAP_LINKS, MAP_SHAPES, MAP_WIDTH } from './mapShapes.ts'
import { blockSpot } from './areaBlock.ts'
import { realmLabels, type RealmLabel } from './realmLabels.ts'
import { turnedFrom, terrainNow } from './landNow.ts'
import { FertileSign, landMarks, LandMarkSign, markAsleep } from './landMarks.tsx'
import { ReligionSign } from './religionSigns.tsx'
import { pinchZoom } from './pinch.ts'
import { boxEdge, middle } from './grid/moveLine.ts'
import { offMiddle, whenStill } from './grid/whenStill.ts'
import { mixColour } from './mixColour.ts'
import { Figure, figureWidth, type MapFigure } from './mapFigure.tsx'
import { Painted, paintOf, StripePaint, stripesOf } from './counterStripes.tsx'

export const TERRAIN_FILL: Record<string, string> = {
  fertile: '#4d7c0f',
  forest: '#166534',
  jungle: '#065f46',
  mountain: '#78716c',
  steppe: '#a3a35a',
  tundra: '#cbd5e1',
  desert: '#d6a85c',
}

/** An area's type as one colour, for a mark outside the map: its terrain's, or the sea's or ocean's blue. */
export const areaTypeColour = (a: { kind: string; terrain?: string | null }) => (a.kind === 'land' ? TERRAIN_FILL[a.terrain ?? 'fertile'] : a.kind === 'ocean' ? '#0c4a6e' : '#0369a1')

/** Land that no longer counts as its printed terrain (./landNow.ts): what it counts as, with stripes of what is printed, so forest turned fertile still shows it was forest (Lior, 26 Dec 2026). */
const turnedId = (from: string, to: string) => `turned-${from}-${to}`

/** The stripes for every area of `game` that has turned, as SVG patterns to go in the map's <defs>; `step` = line spacing in map units. */
export function TurnedTerrain({ map, game, step }: { map: MapProps['map']; game: GameData | undefined; step: number }) {
  const pairs = new Set(map.areas.flatMap((a) => (turnedFrom(game, a) ? [`${a.terrain}|${terrainNow(game, a)}`] : [])))
  return [...pairs].map((p) => {
    const [from, to] = p.split('|')
    return (
      <pattern key={p} id={turnedId(from, to)} width={step} height={step} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width={step} height={step} fill={TERRAIN_FILL[to]} />
        <line x1={step / 2} y1={0} x2={step / 2} y2={step} stroke={TERRAIN_FILL[from]} strokeWidth={step * 0.36} />
      </pattern>
    )
  })
}

/** A land area's terrain as an SVG fill: its colour, or the stripes of land that has turned (needs TurnedTerrain in the same drawing). */
export function terrainPaint(game: GameData | undefined, a: MapArea): string {
  const from = turnedFrom(game, a)
  return from ? `url(#${turnedId(from, terrainNow(game, a))})` : TERRAIN_FILL[a.terrain ?? 'fertile']
}

/** Neutral land on the political map: its terrain colour greyed and darkened, so the empires stand out (Lior, 17 Dec 2026). */
export const MUTED_TERRAIN_FILL: Record<string, string> = Object.fromEntries(Object.entries(TERRAIN_FILL).map(([k, c]) => [k, mixColour(c, '#475569', 0.6)]))

/** Kingdom land on the political map: one opaque warm grey, each kingdom's border kept (Lior, 17 Dec 2026: "show neutral kingdoms"); hatched, and lighter than any muted terrain, so it is taken neither for a grey empire nor for empty land. */
export const KINGDOM_FILL = '#a8a294'
/** The hatching's lines on KINGDOM_FILL. */
export const KINGDOM_HATCH = '#7f7a6d'

/** The hatched Neutral fill, as an SVG pattern (id `neutral-hatch`); `step` = line spacing in map units. */
export function NeutralHatch({ step }: { step: number }) {
  return (
    <pattern id="neutral-hatch" width={step} height={step} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width={step} height={step} fill={KINGDOM_FILL} />
      <line x1={0} y1={0} x2={0} y2={step} stroke={KINGDOM_HATCH} strokeWidth={step / 3} />
    </pattern>
  )
}

/** An empire's sea on the political map: the water finely hatched in its colour (id `sea-<kind>-<holder>`), so it still reads as water and keeps its islands; thin lines close together, not thick stripes (Lior, 20 Dec 2026: the thick ones were too loud). */
export function HeldSeaStripes({ kind, holder, colour, step = 2.6 }: { kind: string; holder: string; colour: string; step?: number }) {
  return (
    <pattern id={`sea-${kind}-${holder}`} width={step} height={step} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width={step} height={step} fill={kind === 'ocean' ? '#0c4a6e' : '#0369a1'} />
      <line x1={0} y1={0} x2={0} y2={step} stroke={colour} strokeOpacity={0.75} strokeWidth={step * 0.23} />
    </pattern>
  )
}

/** The thick line in an empire's colour just inside the edge of its sea, over the thin stripes, so the owner reads at a glance (Lior, 20 Dec 2026); half of it shows, the rest is clipped away. */
export const HELD_SEA_LINE = 4

/** Across a light and a dark stripe of a striped empire's land on the political map. */
export const REALM_STRIPE = 12

/** A realm's frontier on the political map: its colour darkened, so it shows on the realm's own opaque wash. */
export const frontierColour = (colour: string) => mixColour(colour, '#0b1220', 0.45)

/** A counter set's colour as one value; a striped set's stands for its stripes, so paint with counterStripes.tsx (swatch, Painted) rather than with it. */
export function unitColour(set: string): string {
  if (set === 'kingdom') return COLOUR_HEX.kingdom.striped
  const { colour, shade } = parseCounterSet(set)
  return COLOUR_HEX[colour]?.[shade] ?? '#999999'
}

/** Range mode's tones: in-range areas deepened, the rest washed pale, so the terrain still shows through. */
export const SHADE = { dark: { fill: '#000000', opacity: 0.25 }, light: { fill: '#ffffff', opacity: 0.6 } } as const

/** A river on both maps: lighter than any empire's blue and the seas, on a dark edge that parts it from the outlines beside it (Lior, 24 Dec 2026). */
export const RIVER_COLOUR = '#67e8f9'
export const RIVER_EDGE = '#0b1220'

/** A planned move's line on every map: white like the outline of the area it goes to, or red when it ends in a conflict, on a solid dark edge so it reads over sea and land alike (Lior, 25 Dec 2026: the pale blue was lost on the seas). */
export const MOVE_COLOUR = { plain: '#ffffff', danger: '#f87171' } as const
export const MOVE_EDGE = '#020617'

/** Where a planned move's unit count goes: `by` off the middle of its first leg, above it or to its right, so the line doesn't cross it. */
export function besideLeg(a: { x: number; y: number }, b: { x: number; y: number }, by: number) {
  const [ux, uy] = [b.x - a.x, b.y - a.y]
  const len = Math.hypot(ux, uy) || 1
  const side = Math.abs(ux) > Math.abs(uy) ? -Math.sign(ux) : -Math.sign(uy)
  return { x: (a.x + b.x) / 2 - (uy / len) * by * side, y: (a.y + b.y) / 2 + (ux / len) * by * side }
}

/** How wide a map is drawn: its outlines' width where it has them. */
const widthOf = (map: MapData) => MAP_WIDTH[map.id] ?? map.width ?? 1000

/** The small arrowhead at the end of a planned move's line, sized by the line's width. */
export function MoveHead({ id, colour }: { id: string; colour: string }) {
  return (
    <marker id={id} viewBox="-1 -1 12 12" refX="9" refY="5" markerWidth="4.6" markerHeight="4.6" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill={colour} stroke={MOVE_EDGE} strokeWidth={1.4} strokeLinejoin="round" />
    </marker>
  )
}

/** A planned move's line, `width` thick (a wider invisible one takes the taps); `dot` where it starts, when none of its units are left there to start from. */
export function MoveLine({ pts, count, danger, head, width, dot, dashed }: { pts: { x: number; y: number }[]; count: number; danger?: boolean; head: string; width: number; dot?: boolean; dashed?: boolean }) {
  const colour = danger ? MOVE_COLOUR.danger : MOVE_COLOUR.plain
  const d = pts.map((p, j) => `${j ? 'L' : 'M'}${+p.x.toFixed(2)} ${+p.y.toFixed(2)}`).join(' ')
  return (
    <>
      <path d={d} fill="none" stroke="transparent" strokeWidth={width * 3.4} strokeLinecap="round" strokeLinejoin="round" />
      <path d={d} fill="none" stroke={MOVE_EDGE} strokeWidth={width * 1.9} strokeLinecap="round" strokeLinejoin="round" opacity={0.85} />
      {dot && <circle data-move-start cx={pts[0].x} cy={pts[0].y} r={width * 1.3} fill={colour} stroke={MOVE_EDGE} strokeWidth={width * 0.45} />}
      <path d={d} fill="none" stroke={colour} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dashed ? `${width * 2.1} ${width * 1.6}` : undefined} markerEnd={`url(#${head}${danger ? '-danger' : ''})`} />
      {count > 1 && (
        <text {...besideLeg(pts[0], pts[1], width * 2.9)} dy={width * 1.3} textAnchor="middle" fontSize={width * 3.6} fontWeight={700} fill="#ffffff" stroke={MOVE_EDGE} strokeWidth={width * 0.6} paintOrder="stroke">
          {count}
        </text>
      )}
    </>
  )
}

/** The arrowhead of a move that was made, again over what the map writes and draws there (Lior, 30 Dec 2026: "Why no arrows for movement?"). */
export function MoveTip({ pts, danger, head, width }: { pts: { x: number; y: number }[]; danger?: boolean; head: string; width: number }) {
  const [a, b] = pts.slice(-2)
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
  const back = Math.min(1, (width * 3) / len)
  return <path data-move-tip d={`M${+(b.x + (a.x - b.x) * back).toFixed(2)} ${+(b.y + (a.y - b.y) * back).toFixed(2)}L${+b.x.toFixed(2)} ${+b.y.toFixed(2)}`} stroke={danger ? MOVE_COLOUR.danger : MOVE_COLOUR.plain} strokeWidth={width} markerEnd={`url(#${head}${danger ? '-danger' : ''})`} pointerEvents="none" />
}

/** Round a counter a planned move has put where it stands, in the line's colour: `width` showing past the counter drawn over it. */
export function MoveRing({ x, y, w, h, danger, width }: { x: number; y: number; w: number; h: number; danger?: boolean; width: number }) {
  return <rect data-moved x={x - width} y={y - width} width={w + width * 2} height={h + width * 2} rx={w * 0.14 + width} fill={danger ? MOVE_COLOUR.danger : MOVE_COLOUR.plain} stroke={MOVE_EDGE} strokeWidth={width * 0.5} />
}

/** The outline of the area units are being sent to, told apart from the areas they come from (amber once picked, pink before; Lior, 24 Dec 2026). White on a dark edge: a blue is lost beside the rivers and the seas, a green on the land. */
export const DESTINATION_COLOUR = '#ffffff'
export const DESTINATION_EDGE = '#020617'

/** Glides to `area` if it is out of view or far from the middle (grid/whenStill.ts offMiddle) and calls `then` once the map has come to rest there; returns how to call that off, or null (and does nothing) when it is already near the middle. */
export type Reach = (area: AreaId, then: () => void) => (() => void) | null

/** A planned move on the map: whose units, and each one's type with the sea whose coast it lies on (ships beside a closed canal, engine/coasts.ts) where it starts and where it ends. */
export type PlannedArrow = { from: AreaId; path: AreaId[]; count: number; danger?: boolean; empireId?: string; units?: { type: string; from?: AreaId; to?: AreaId }[]; /** Already sent: shown, but not to be changed. */ sent?: boolean; /** Told, not planned ("What happened"): its arrowhead goes over the names and units, so that where it went can't be missed. */ done?: boolean }

export type MapProps = { map: MapData; game?: GameData; selected?: AreaId | null; onSelect?: (id: AreaId) => void; highlight?: AreaId[]; dimmed?: AreaId[]
  /** Darken every area that isn't highlighted, dimmed (done) or selected. */
  dimOthers?: boolean
  /** Highlighted areas outlined together, with no lines between neighbours (where you can build; Lior, 15 Dec 2026). Grid maps and the globe only. */
  mergeHighlight?: AreaId[]
  /** Areas picked together (several to build in at once), each outlined like the selected one. */
  picked?: AreaId[]
  /** The area units are being sent to: outlined in DESTINATION_COLOUR, over any other outline. */
  destination?: AreaId
  /** Areas given a faint ring under any highlight (e.g. where a Manoeuvre can still start). */
  rings?: AreaId[]
  /** Areas to scroll into view; `focusKey` changes each time it should happen again. */
  focus?: AreaId[]
  focusKey?: number
  /** Filled with a way to glide to an area before something is shown there (the History map). */
  reach?: Ref<Reach>
  /** Planned moves, drawn as arrows from the units that move to where the plan puts them; `danger` (red) = it ends in a conflict. */
  arrows?: PlannedArrow[]
  /** Clicking an arrow (default: selects its end area). */
  onArrowClick?: (index: number) => void
  /** An arrow's head dragged and dropped on an area. */
  onArrowDrop?: (index: number, area: AreaId) => void
  /** SVG drawn on top of the map, centred on an area (e.g. a radial menu); `k` is the map's marker scale. */
  overlay?: { area: AreaId; render: (k: number) => ReactNode }
  /** Political map mode: each realm tinted in its colour, with a bold frontier and its name across it. */
  political?: boolean
  /** Areas washed in a colour (the religion map mode). */
  tint?: Record<AreaId, string>
  /** With `tint`: land it leaves out shows muted terrain (MUTED_TERRAIN_FILL) and the wash is near opaque, so the colours stand out like the political map's realms (religion and zones maps). */
  muted?: boolean
  /** With `tint`: a name for tinted areas, written across each connected group of land sharing it, like the political map's realm names (the religion map's faiths). */
  tintNames?: Record<AreaId, string>
  /** A figure on an area, where its units would stand (the Income, Development and Strength modes, which draw no units). */
  figures?: Record<AreaId, MapFigure>
  /** Each empire's land outlined in its colour, over any tint: on the modes that don't colour land by who holds it (Lior, 29 Dec 2026: "In the map modes where empires are not clear, add borders"). */
  outlined?: boolean
  /** Borders between rivals, coloured by how uneven the two sides are, with an arrowhead into the weaker one (the Balance mode). */
  fronts?: MapFront[]
  /** Range map mode: areas emphasised by tone, not colour: 'dark' areas deepened, 'light' ones washed pale (Lior, 20 Dec 2026). */
  shade?: Record<AreaId, 'dark' | 'light'>
  /** Areas greyed out (out of range, nothing to do there). */
  fade?: AreaId[]
  /**
   * Contents map mode (grid maps and the globe only): every square drawn as a short list of
   * what is in it — one line per stack, a line for the city, fort, temple and
   * artefacts — instead of counters (grid/GridMap.tsx ContentsList).
   */
  contents?: boolean
  /** A small label on an area: "2 left", "$4", a movement cost. */
  badges?: Record<AreaId, { text: string; tone?: 'ok' | 'off' | 'info' | 'danger'; /** The green field sign before the words: Urbanise can build in two of these areas. */ fertile?: boolean; /** An event's number in "What happened" (table/recap.ts eventNumbers): bigger, amber, off the pieces. */ number?: boolean }>
  /** The pointer entered (an area) or left (null) an area. */
  onHover?: (area: AreaId | null) => void
  /** Fill the container's height (the map table). */
  fill?: boolean
  /** Hide the − / + / Fit buttons (the map table: pinch or wheel zooms; Lior, 13 and 19 Dec 2026). */
  noZoomButtons?: boolean
  /** The viewer: their own stacks fan out on hover; the others' show only their top counter. */
  me?: PlayerId | null
  /** Which kinds of piece to draw (map-mode bar). */
  layers?: Layers
  /** Keep the viewer's own stacks fanned out. */
  openStacks?: boolean
  /** Level of detail; the scrollable map sets it from its zoom. */
  detail?: Detail
}

const MAX_ZOOM = 16
const ZOOM_KEY = 'seven-ages:mapZoom'
/** Wheel pixels to zoom factor: one mouse-wheel notch (~100 px) is about ×1.2. */
const WHEEL_RATE = 0.0018
/** The +/− buttons' factor. */
const STEP = 1.5

function savedZoom(): number {
  try {
    const z = Number(localStorage.getItem(ZOOM_KEY))
    return z > 0 && z <= MAX_ZOOM ? z : 2
  } catch {
    return 2
  }
}

/** The height of an area's row of city, fort, temple and disorder markers on the outlined map. */
const SITE_ROW_H = 4.4
/** A figure's height (./mapFigure.tsx). */
const FIGURE_H = 6.4

/** Level of detail for a zoom (1 = the map as wide as the viewport); 'far' shows no area names (Lior, 21 Dec 2026). */
function detailAt(zoom: number): Detail {
  return zoom < 1.3 ? 'far' : zoom >= 2.75 ? 'close' : 'normal'
}

/** The map: an outlined map in a scrollable, zoomable viewport; a schematic map as is. */
export function MapSvg(props: MapProps) {
  if (!MAP_SHAPES[props.map.id]) return props.fill ? <div className="flex h-full items-center justify-center overflow-hidden bg-sky-950"><div className="max-h-full w-full max-w-full"><MapDrawing {...props} /></div></div> : <MapDrawing {...props} />
  return <ScrollableMap {...props} />
}

/**
 * Continuous zoom. The wheel (and a trackpad pinch, which arrives as a
 * Ctrl+wheel) zooms around the pointer — a mouse-wheel notch glides there
 * (each notch moves the target of an eased glide), a trackpad follows 1:1;
 * a sideways trackpad swipe pans. While
 * the wheel turns, only the drawing's width and the scroll position change,
 * straight on the DOM — React (and the hundreds of areas in the drawing)
 * catch up once it stops, which is when the level of detail follows. The
 * buttons animate the same way. The smallest zoom shows the whole map.
 */
function ScrollableMap(props: MapProps) {
  const box = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const readout = useRef<HTMLSpanElement>(null)
  const [zoom, setZoom] = useState(savedZoom)
  // The zoom on screen, ahead of `zoom` while a gesture runs.
  const live = useRef(zoom)
  const settle = useRef<number | null>(null)
  const anim = useRef<number | null>(null)
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null)
  const swallowClick = useRef(false)
  const W = widthOf(props.map)
  const H = props.map.height ?? 600
  /** The zoom at which the whole map is in view. */
  const fitZoom = () => {
    const el = box.current
    if (!el || !el.clientWidth || !el.clientHeight) return 1
    return Math.min(1, (el.clientHeight * W) / (H * el.clientWidth))
  }
  const clamp = (z: number) => Math.max(fitZoom(), Math.min(MAX_ZOOM, z))
  /** Show zoom `next` now, keeping the map point at viewport point (vx, vy) where it is. */
  const apply = (next: number, vx?: number, vy?: number) => {
    const el = box.current
    const inn = inner.current
    if (!el || !inn) return
    const z = clamp(next)
    const b = el.getBoundingClientRect()
    const r = inn.getBoundingClientRect()
    const cx = b.left + (vx ?? el.clientWidth / 2)
    const cy = b.top + (vy ?? el.clientHeight / 2)
    const fx = r.width ? (cx - r.left) / r.width : 0.5
    const fy = r.height ? (cy - r.top) / r.height : 0.5
    live.current = z
    inn.style.width = `${z * 100}%`
    const r2 = inn.getBoundingClientRect()
    el.scrollLeft += r2.left - (cx - fx * r2.width)
    el.scrollTop += r2.top - (cy - fy * r2.height)
    if (readout.current) readout.current.textContent = `${z.toFixed(1)}×`
  }
  /** React catches up with the zoom on screen. */
  const commit = () => {
    settle.current = null
    setZoom(live.current)
  }
  const later = () => {
    if (settle.current !== null) window.clearTimeout(settle.current)
    settle.current = window.setTimeout(commit, 140)
  }
  /** Glide to a zoom (the buttons, Fit). */
  const animateTo = (target: number, vx?: number, vy?: number) => {
    glide.current = null
    if (anim.current !== null) cancelAnimationFrame(anim.current)
    const from = live.current
    const to = clamp(target)
    const t0 = performance.now()
    const frame = (now: number) => {
      const p = Math.min(1, (now - t0) / 180)
      const ease = 1 - (1 - p) ** 3
      apply(from * (to / from) ** ease, vx, vy)
      if (p < 1) anim.current = requestAnimationFrame(frame)
      else {
        anim.current = null
        commit()
      }
    }
    anim.current = requestAnimationFrame(frame)
  }

  // The wheel needs a non-passive listener to keep the page from scrolling.
  const latestWheel = useRef<(e: WheelEvent) => void>(() => {})
  latestWheel.current = (e: WheelEvent) => {
    const el = box.current
    if (!el) return
    // A sideways trackpad swipe (no Ctrl) pans.
    if (!e.ctrlKey && !e.metaKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) return
    e.preventDefault()
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1
    // A pinch sends small deltas: give it more weight.
    const rate = e.ctrlKey ? WHEEL_RATE * 5 : WHEEL_RATE
    const b = el.getBoundingClientRect()
    if (anim.current !== null) {
      cancelAnimationFrame(anim.current)
      anim.current = null
    }
    const vx = e.clientX - b.left
    const vy = e.clientY - b.top
    const factor = Math.exp(-e.deltaY * unit * rate)
    // A mouse-wheel notch (a big step, or lines/pages) glides there; a trackpad (small pixel steps, a pinch) follows 1:1.
    const notch = e.deltaMode !== 0 || (!e.ctrlKey && Math.abs(e.deltaY) >= 40)
    if (!notch) {
      glide.current = null
      apply(live.current * factor, vx, vy)
      later()
      return
    }
    const to = clamp((glide.current?.to ?? live.current) * factor)
    const running = glide.current !== null
    glide.current = { to, vx, vy, last: glide.current?.last ?? performance.now() }
    if (!running) requestAnimationFrame(glideFrame)
  }
  // The wheel's glide: the zoom eases toward its target (each notch moves the target), ~120 ms to settle.
  const glide = useRef<{ to: number; vx: number; vy: number; last: number } | null>(null)
  const glideFrame = (now: number) => {
    const g = glide.current
    if (!g) return
    const dt = Math.max(0, now - g.last)
    g.last = now
    const gap = Math.log(g.to / live.current)
    if (Math.abs(gap) < 0.003) {
      apply(g.to, g.vx, g.vy)
      glide.current = null
      later()
      return
    }
    apply(live.current * Math.exp(gap * (1 - Math.exp(-dt / 45))), g.vx, g.vy)
    requestAnimationFrame(glideFrame)
  }
  // Two fingers pinch (and pan) round their midpoint, drawn as a transform until they lift (./pinch.ts); passive touch events; the browser's own page zoom stays out by touch-action. One finger scrolls natively.
  const pinchFns = useRef({ clamp, apply, later })
  pinchFns.current = { clamp, apply, later }
  const pinchRef = useRef<((e: TouchEvent) => void) | null>(null)
  pinchRef.current ??= pinchZoom({
    box: () => box.current,
    inner: () => inner.current,
    zoom: () => live.current,
    clamp: (z) => pinchFns.current.clamp(z),
    apply: (z, x, y) => pinchFns.current.apply(z, x, y),
    done: () => pinchFns.current.later(),
  })
  const latestTouch = useRef<(e: TouchEvent) => void>(() => {})
  latestTouch.current = (e: TouchEvent) => pinchRef.current?.(e)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const onWheel = (e: WheelEvent) => latestWheel.current(e)
    const onTouch = (e: TouchEvent) => latestTouch.current(e)
    el.addEventListener('wheel', onWheel, { passive: false })
    // Passive, so a one-finger scroll never waits for the page (../pinch.ts).
    el.addEventListener('touchstart', onTouch, { passive: true })
    el.addEventListener('touchmove', onTouch, { passive: true })
    el.addEventListener('touchend', onTouch, { passive: true })
    el.addEventListener('touchcancel', onTouch, { passive: true })
    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('touchstart', onTouch)
      el.removeEventListener('touchmove', onTouch)
      el.removeEventListener('touchend', onTouch)
      el.removeEventListener('touchcancel', onTouch)
    }
  }, [])
  useEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => {
      // A bigger viewport may need a bigger smallest zoom.
      if (live.current < fitZoom()) apply(fitZoom())
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  useEffect(
    () => () => {
      if (settle.current !== null) window.clearTimeout(settle.current)
      if (anim.current !== null) cancelAnimationFrame(anim.current)
    },
    [],
  )
  // The keyboard: arrows held pan (a glide per frame, about a screen width a
  // second), + / − zoom. Only a map on screen listens.
  useEffect(() => {
    const el = box.current
    if (!el) return
    const held = new Set<string>()
    let frame: number | null = null
    let last = 0
    const shown = () => {
      const check = (el as HTMLElement & { checkVisibility?: () => boolean }).checkVisibility
      return el.clientWidth > 0 && (typeof check !== 'function' || check.call(el))
    }
    const step = (now: number) => {
      const dt = Math.min(50, now - last)
      last = now
      const dx = (held.has('ArrowRight') ? 1 : 0) - (held.has('ArrowLeft') ? 1 : 0)
      const dy = (held.has('ArrowDown') ? 1 : 0) - (held.has('ArrowUp') ? 1 : 0)
      if (!dx && !dy) {
        frame = null
        return
      }
      const speed = Math.max(500, el.clientWidth) / 1000
      el.scrollLeft += dx * speed * dt
      el.scrollTop += dy * speed * dt
      frame = requestAnimationFrame(step)
    }
    const down = (e: KeyboardEvent) => {
      if (keyBlocked(e) || !shown()) return
      if (e.key.startsWith('Arrow')) {
        e.preventDefault()
        held.add(e.key)
        if (frame === null) {
          last = performance.now() - 16
          frame = requestAnimationFrame(step)
        }
      } else if ((e.key === '+' || e.key === '=') && !e.repeat) {
        e.preventDefault()
        animateTo(live.current * STEP)
      } else if ((e.key === '-' || e.key === '_') && !e.repeat) {
        e.preventDefault()
        animateTo(live.current / STEP)
      }
    }
    const up = (e: KeyboardEvent) => {
      held.delete(e.key)
    }
    const stop = () => held.clear()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', stop)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', stop)
      if (frame !== null) cancelAnimationFrame(frame)
    }
  }, [])
  /** The scroll position that puts a point (fractions of the map) in the middle of the view. */
  const middleAt = (fx: number, fy: number) => {
    const el = box.current
    const inn = inner.current
    if (!el || !inn) return null
    const b = el.getBoundingClientRect()
    const r = inn.getBoundingClientRect()
    return { left: el.scrollLeft + r.left - b.left + fx * r.width - el.clientWidth / 2, top: el.scrollTop + r.top - b.top + fy * r.height - el.clientHeight / 2 }
  }
  const panTo = (fx: number, fy: number) => {
    const to = middleAt(fx, fy)
    if (to) box.current?.scrollTo?.({ ...to, behavior: 'smooth' })
  }

  useImperativeHandle(props.reach, () => (area, then) => {
    const el = box.current
    const a = props.map.areas.find((x) => x.id === area)
    const to = a && middleAt(a.x / W, a.y / H)
    if (!el || !to || !offMiddle(el, to)) return null
    panTo(a.x / W, a.y / H)
    return whenStill(el, then)
  })

  useEffect(() => {
    try {
      localStorage.setItem(ZOOM_KEY, String(zoom))
    } catch {
      // private mode: the zoom just isn't remembered
    }
  }, [zoom])

  // Scroll the map to the focus areas (a hand card's start areas, the empire whose turn it is), zooming out to fit them.
  const latest = useRef(props)
  latest.current = props
  useEffect(() => {
    const el = box.current
    const { focus, map } = latest.current
    const areas = (focus ?? []).map((id) => map.areas.find((a) => a.id === id)).filter((a) => a !== undefined)
    if (!el || areas.length === 0) return
    const w = widthOf(map)
    const h = map.height ?? 600
    const xs = areas.map((a) => a.x)
    const ys = areas.map((a) => a.y)
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    // Fit them all (the middle of their bounds in the middle): zoom out if they don't fit, never in.
    // Area points are centres, so leave a margin round them.
    const inn = inner.current
    const shown = inn?.getBoundingClientRect().width ?? 0
    if (shown && el.clientWidth && el.clientHeight) {
      const perUnit = shown / w
      const need = Math.min(el.clientWidth / (x1 - x0 + w * 0.12), el.clientHeight / (y1 - y0 + h * 0.12))
      if (need < perUnit) {
        apply(live.current * (need / perUnit))
        later()
      }
    }
    // Bring the map on screen first (a second smooth scroll would cancel the first), then pan inside it.
    el.scrollIntoView?.({ block: 'nearest' }) // absent in jsdom
    panTo((x0 + x1) / 2 / w, (y0 + y1) / 2 / h)
  }, [props.focusKey])

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return // touch scrolls natively
    const el = e.currentTarget
    drag.current = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop, moved: false }
  }
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (!d.moved && Math.abs(dx) + Math.abs(dy) < 5) return
    if (!d.moved) e.currentTarget.setPointerCapture(e.pointerId)
    d.moved = true
    e.currentTarget.scrollLeft = d.left - dx
    e.currentTarget.scrollTop = d.top - dy
  }
  const onPointerUp = () => {
    swallowClick.current = drag.current?.moved ?? false
    drag.current = null
  }
  const button = 'h-8 min-w-8 rounded bg-neutral-800 px-2 text-sm text-neutral-100 hover:bg-neutral-700 disabled:opacity-40'
  return (
    <div className={`relative ${props.fill ? 'h-full' : ''}`}>
      <div
        ref={box}
        className={`${props.fill ? 'h-full' : 'max-h-[75vh] rounded-lg'} flex cursor-grab overflow-auto overscroll-contain bg-sky-950 active:cursor-grabbing`}
        style={{ touchAction: 'pan-x pan-y' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClickCapture={(e) => {
          if (swallowClick.current) {
            e.stopPropagation()
            swallowClick.current = false
          }
        }}
      >
        {/* Auto margins centre a map smaller than the viewport, and give way when it is bigger. */}
        <div ref={inner} className="m-auto shrink-0" style={{ width: `${zoom * 100}%` }}>
          <MemoDrawing {...props} focus={undefined} focusKey={undefined} reach={undefined} detail={detailAt(zoom)} />
        </div>
      </div>
      <div hidden={props.noZoomButtons} className={`absolute ${props.fill ? 'top-2 right-2' : 'top-2 right-4'} flex items-center gap-1 rounded bg-neutral-900/80 p-1`}>
        <button type="button" className={button} onClick={() => animateTo(live.current / STEP)} aria-label="Zoom out">
          −
        </button>
        <span ref={readout} className="w-10 text-center text-xs text-neutral-300 tabular-nums">
          {zoom.toFixed(1)}×
        </span>
        <button type="button" className={button} onClick={() => animateTo(live.current * STEP)} aria-label="Zoom in">
          +
        </button>
        <button type="button" className={button} onClick={() => animateTo(fitZoom())}>
          Fit
        </button>
      </div>
    </div>
  )
}

/** The drawing re-renders only when its props change: not on every scroll or zoom tick, nor when the map glides somewhere (`focus`, which is ScrollableMap's). */
const MemoDrawing = memo(function MemoDrawing(props: MapProps) {
  return <MapDrawing {...props} />
})

/** A border between rivals on the outlined map: along the areas' shared edge, else along their crossing, else from one to the other. */
function FrontOnMap({ f, shapes, link, at }: { f: MapFront; shapes?: Record<string, string>; link?: string; at: (id: AreaId) => { x: number; y: number } }) {
  const [from, into] = f.into?.area === f.a ? [f.b, f.a] : [f.a, f.b]
  const line = useMemo((): FrontLine => {
    const shared = shapes?.[from] && shapes[into] ? sharedLine(shapes, from, into) : null
    if (shared) return shared
    const [p, q] = [at(from), at(into)]
    const n = (link?.match(/-?[\d.]+/g) ?? [p.x, p.y, q.x, q.y]).map(Number)
    const [x1, y1, x2, y2] = [n[0], n[1], n[n.length - 2], n[n.length - 1]]
    // A crossing's line may start on either side: the arrowhead points towards the weaker area.
    const turned = Math.hypot(x2 - q.x, y2 - q.y) > Math.hypot(x1 - q.x, y1 - q.y) ? -1 : 1
    const len = (Math.hypot(x2 - x1, y2 - y1) || 1) * turned
    return { d: `M${x1} ${y1} ${x2} ${y2}`, at: [(x1 + x2) / 2, (y1 + y2) / 2], to: [(x2 - x1) / len, (y2 - y1) / len] }
  }, [shapes, link, from, into]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <g data-front={`${f.a}|${f.b}`} data-into={f.into?.area}>
      <path d={line.d} stroke={FRONT_BED} strokeWidth={3.6} />
      <path d={line.d} stroke={f.colour} strokeWidth={2.2} />
      {f.into && <path d={headPath(line.at, line.to, 5.5)} fill={stripesOf(f.into.colour)?.under ?? f.into.colour} stroke={FRONT_BED} strokeWidth={0.7} />}
    </g>
  )
}

function MapDrawing({ map, game, selected, picked, destination, onSelect, highlight, dimmed, rings, dimOthers, arrows, overlay, political, tint, muted, tintNames, figures, fronts, outlined, shade, fade, badges, onHover, onArrowClick, onArrowDrop, me, layers = DEFAULT_LAYERS, openStacks, detail = 'normal' }: MapProps) {
  // The stack under the pointer: an own one fans out, another player's shows its top counter and height.
  const [hoverStack, setHoverStack] = useState<{ area: AreaId; empireId: string } | null>(null)
  const shiftHeld = useShiftHeld()
  const fans: ReactNode[] = []
  // Map mode: darken everything that isn't part of the current choice.
  /** On the political map an empire's land shows as one realm: no dark lines between its areas (Lior, 15 Dec 2026). Kingdoms stay apart. */
  const inRealm = (id: AreaId) => {
    const h = political && game?.areas[id]?.heldBy
    return Boolean(h && h !== 'kingdom' && game?.empires[h])
  }
  /**
   * A sea's colour; an empire's sea on the political map is striped in the
   * empire's colour here, with a thick edge (HeldSeaLine), under the land, rather than in Realms on top: a
   * sea's outline is traced with its islands filled in, so an opaque wash
   * over it would hide them (Corsica & Sardinia, the Balearics).
   */
  const heldSea = (a: MapData['areas'][number]) => {
    const h = game?.areas[a.id]?.heldBy
    return inRealm(a.id) && h ? `url(#sea-${a.kind}-${h})` : a.kind === 'ocean' ? '#0c4a6e' : '#0369a1'
  }
  // Each empire's areas, so a sea's coloured edge leaves out where it meets more of the same realm.
  const realmOf = useMemo(() => {
    const by = new Map<string, Set<string>>()
    if (political && game)
      for (const a of map.areas) {
        const h = game.areas[a.id]?.heldBy
        if (h && h !== 'kingdom' && game.empires[h]) by.set(h, (by.get(h) ?? new Set()).add(a.id))
      }
    return by
  }, [political, game, map])
  // Water striped in the holder's colour (mixing the two read as land: orange into blue made brown), with a thick edge in it (HeldSeaLine).
  const seaHolders = political && game ? [...new Set(map.areas.filter((a) => a.kind !== 'land' && inRealm(a.id)).map((a) => `${a.kind}|${game.areas[a.id]!.heldBy}`))] : []
  const faded = (id: AreaId) => Boolean(fade?.includes(id)) || Boolean(dimOthers && (highlight?.length || dimmed?.length) && id !== selected && !highlight?.includes(id) && !dimmed?.includes(id))
  /** What runs between two areas (a river, a sea border, a crossing) is darkened with them, but not along an area that stays lit (Lior, 1 Jan 2027: the rivers outshone a highlighted list). */
  const quiet = (l: { a: AreaId; b: AreaId }) => faded(l.a) && faded(l.b)
  // An arrow head being dragged to another area: where it is now.
  const [dragging, setDragging] = useState<{ index: number; x: number; y: number } | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const toMap = (clientX: number, clientY: number) => {
    const svg = svgRef.current
    const ctm = svg?.getScreenCTM()
    if (!svg || !ctm) return null
    const pt = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse())
    return { x: pt.x, y: pt.y }
  }
  const hover = (id: AreaId | null) => onHover?.(id)
  const pos = new Map(map.areas.map((a) => [a.id, a]))
  const shapes = MAP_SHAPES[map.id]
  const edges = MAP_EDGES[map.id]
  const links = MAP_LINKS[map.id]
  // Outlined maps are dense: smaller markers and labels.
  const k = shapes ? 0.45 : 1
  /** The outlined map: where an area's name, markers and stacks go. */
  const place = (a: MapArea) => {
    const st = game?.areas[a.id]
    const stacks = game && layers.units ? stacksIn(game, a.id, me) : []
    const hasSite = hasSiteRow(game, a, layers)
    const isSel = selected === a.id
    const nameless = Boolean(political && st?.heldBy && st.heldBy !== 'kingdom' && game?.empires[st.heldBy]) || Boolean(tintNames?.[a.id])
    const figure = figures?.[a.id]
    const busy = hasSite || stacks.length > 0 || Boolean(figure)
    // Each stack's slot: the token, and its leader counters on the right when it has units too.
    const slot = (sk: StackInfo) => TOKEN + 2.5 + (sk.units.length && sk.leaders.length ? LEADER_SIDE : 0)
    const xs: number[] = []
    stacks.reduce((at, sk) => (xs.push(at), at + slot(sk)), 0)
    const width = figure ? figureWidth(figure, FIGURE_H) : stacks.reduce((t, sk) => t + slot(sk), 0)
    const unitsH = figure ? FIGURE_H : stacks.length ? TOKEN : 0
    // Stacked down from the top part of the area (./areaBlock.ts): the name, right under it the city,
    // fort, temple and disorder markers in a row (as in Contents: SiteRow), then the units (Lior, 21 Dec
    // 2026). Seas keep their label point: a sea's outline takes in its islands.
    const named = !nameless && (isSel || detail !== 'far')
    // The name's room stays when zoomed out, so nothing jumps as the names come and go.
    const nameH = nameless ? 0 : busy ? 4.2 : 5
    const siteW = hasSite && game ? siteRowWidth(game, a, SITE_ROW_H, layers) : 0
    const blockW = Math.max(nameless ? 0 : a.name.length * nameH * 0.55, siteW, width)
    const blockH = (nameH && busy ? nameH + 0.8 : nameH) + (hasSite ? SITE_ROW_H + (unitsH ? 0.8 : 0) : 0) + unitsH
    const spot = a.kind === 'land' && blockH ? blockSpot(shapes, a.id, a.x, a.y, blockW, blockH) : null
    // Never past the map's edge, where it would be cut off.
    const bx = Math.max(blockW / 2 + 1, Math.min(widthOf(map) - blockW / 2 - 1, spot?.x ?? a.x))
    const blockTop = spot?.top ?? a.y - blockH / 2
    const nameY = blockTop + nameH * 0.8
    const siteY = blockTop + (nameH ? nameH + 0.8 : 0) + SITE_ROW_H / 2
    const stackX = bx - (width - 2.5) / 2
    const stackY = blockTop + (nameH ? nameH + 0.8 : 0) + (hasSite ? SITE_ROW_H + 0.8 : 0)
    return { figure, stacks, hasSite, isSel, busy, xs, named, bx, nameY, siteY, stackX, stackY }
  }
  /** The stack token of a planned move's empire in an area (outlined maps). */
  const tokenOf = (a: MapArea, empireId: string | undefined) => {
    if (!shapes || !empireId) return null
    const { stacks, xs, stackX, stackY } = place(a)
    const i = stacks.findIndex((sk) => sk.empireId === empireId)
    return i < 0 ? null : { x: stackX + xs[i], y: stackY + (i % 2) * 1.2, w: TOKEN, h: TOKEN }
  }
  // Planned moves: from the empire's stack (or the area's middle, when none is left there) to its stack where the plan puts it, by the middles of the areas passed.
  const moves = (arrows ?? []).flatMap((ar, i) => {
    const stops = [ar.from, ...ar.path].map((id) => pos.get(id)).filter((a) => a !== undefined)
    if (stops.length < 2) return []
    const n = stops.length - 1
    const [first, ring] = [tokenOf(stops[0], ar.empireId), tokenOf(stops[n], ar.empireId)]
    const mid = stops.slice(1, -1).map((p) => ({ x: p.x, y: p.y }))
    const start = first ? middle(first) : { x: stops[0].x, y: stops[0].y }
    const tip = boxEdge(ring ? middle(ring) : { x: stops[n].x, y: stops[n].y }, mid[mid.length - 1] ?? start, ring ?? { w: 0, h: 0 }, 2 * k)
    const drag = dragging?.index === i ? { x: dragging.x, y: dragging.y } : null
    return [{ ar, i, stops, end: stops[n], tip, ring, bare: !first, line: [start, ...mid, drag ?? tip], colour: ar.danger ? MOVE_COLOUR.danger : MOVE_COLOUR.plain }]
  })
  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${widthOf(map)} ${map.height ?? 600}`}
      className="block h-auto w-full rounded-lg bg-sky-950"
      role="img"
      aria-label={`Map: ${map.name}`}
      onMouseLeave={() => hover(null)}
      onPointerMove={(e) => {
        if (!dragging) return
        const p = toMap(e.clientX, e.clientY)
        if (p) setDragging({ ...dragging, ...p })
      }}
      onPointerUp={(e) => {
        if (!dragging) return
        const target = (e.target as Element | null)?.closest?.('[data-area]')?.getAttribute('data-area') ?? document.elementsFromPoint?.(e.clientX, e.clientY).map((el) => el.getAttribute('data-area')).find(Boolean)
        const index = dragging.index
        setDragging(null)
        if (target) onArrowDrop?.(index, target)
      }}
    >
      <defs>
        <TurnedTerrain map={map} game={game} step={4} />
      </defs>
      {seaHolders.length > 0 && (
        <defs>
          {seaHolders.map((k) => {
            const [kind, h] = k.split('|')
            return <HeldSeaStripes key={k} kind={kind} holder={h} colour={unitColour(game!.empires[h].counterSet)} />
          })}
        </defs>
      )}
      {shapes &&
        // Seas first: a sea's outline is traced with its islands filled in,
        // so drawn after an island it would paint over it.
        [...map.areas].sort((a, b) => Number(a.kind === 'land') - Number(b.kind === 'land')).map((a) =>
          shapes[a.id] ? (
            <g key={`shape-${a.id}`}>
            <path
              d={shapes[a.id]}
              fill={a.kind === 'land' ? (political && !inRealm(a.id)) || (muted && !tint?.[a.id]) ? MUTED_TERRAIN_FILL[terrainNow(game, a)] : terrainPaint(game, a) : heldSea(a)}
              stroke={destination === a.id ? DESTINATION_COLOUR : selected === a.id ? '#fbbf24' : highlight?.includes(a.id) ? '#f472b6' : dimmed?.includes(a.id) ? '#9ca3af' : inRealm(a.id) ? TERRAIN_FILL[terrainNow(game, a)] : '#0f172a'}
              strokeWidth={destination === a.id || selected === a.id || highlight?.includes(a.id) || dimmed?.includes(a.id) ? 1.5 : 0.4}
              strokeDasharray={dimmed?.includes(a.id) && selected !== a.id ? '2 1.5' : undefined}
              opacity={faded(a.id) ? 0.2 : a.kind === 'land' ? 0.85 : inRealm(a.id) ? 0.95 : 0.7}
              data-area={a.id}
              onClick={() => onSelect?.(a.id)}
              onMouseEnter={() => hover(a.id)}
              style={{ cursor: onSelect ? 'pointer' : undefined }}
            />
            {a.kind !== 'land' && inRealm(a.id) && game && (
              <HeldSeaLine id={a.id} shapes={shapes} realm={realmOf.get(game.areas[a.id]!.heldBy!)!} colour={unitColour(game.empires[game.areas[a.id]!.heldBy!].counterSet)} faded={faded(a.id)} />
            )}
            </g>
          ) : null,
        )}
      {/* On top of every shape, so a neighbour drawn later doesn't cut into it. */}
      {shapes && picked?.length ? (
        <g pointerEvents="none">
          {picked.map((id) => (shapes[id] ? <path key={id} data-picked={id} d={shapes[id]} fill="none" stroke="#fbbf24" strokeWidth={1.5} /> : null))}
        </g>
      ) : null}
      {shapes && destination && shapes[destination] ? (
        <g pointerEvents="none" fill="none" strokeLinejoin="round">
          <path d={shapes[destination]} stroke={DESTINATION_EDGE} strokeWidth={3.4} />
          <path data-destination={destination} d={shapes[destination]} stroke={DESTINATION_COLOUR} strokeWidth={1.8} />
        </g>
      ) : null}
      {political && shapes && game && <Realms map={map} game={game} shapes={shapes} />}
      {rings?.length ? (
        <g pointerEvents="none">
          {rings
            .filter((id) => id !== selected && !highlight?.includes(id))
            .map((id) => {
              if (shapes?.[id]) return <path key={id} d={shapes[id]} fill="none" stroke="#f9a8d4" strokeOpacity={0.75} strokeWidth={1.1} strokeDasharray="2 1.2" />
              const a = pos.get(id)
              return a ? <circle key={id} cx={a.x} cy={a.y} r={22 * k} fill="none" stroke="#f9a8d4" strokeOpacity={0.55} strokeWidth={1.5 * k} strokeDasharray="4 3" /> : null
            })}
        </g>
      ) : null}
      {tint && shapes && (
        <g pointerEvents="none">
          {Object.entries(tint).map(([id, colour]) => (shapes[id] ? <path key={id} d={shapes[id]} fill={colour} opacity={muted ? 0.8 : 0.55} /> : null))}
        </g>
      )}
      {outlined && shapes && game && (
        <g pointerEvents="none">
          {[...realmsOf(map, game, shapes)].filter(([h]) => h !== 'kingdom').map(([h, areas]) => <RealmOutline key={h} areas={areas.filter((a) => a.kind === 'land')} shapes={shapes} colour={unitColour(game.empires[h].counterSet)} />)}
        </g>
      )}
      {tint && tintNames && shapes && game && <TintNames map={map} game={game} shapes={shapes} tint={tint} names={tintNames} />}
      {shade && shapes && (
        <g pointerEvents="none">
          {Object.entries(shade).map(([id, tone]) => (shapes[id] ? <path key={id} d={shapes[id]} {...SHADE[tone]} /> : null))}
        </g>
      )}
      {/* Under the markers, so cities, leaders and stacks stay readable. */}
      {political && shapes && game && <RealmNames map={map} game={game} shapes={shapes} />}
      {/* The rivers' dark edges, all before the first river, so none cuts into one it joins. */}
      {map.borders.map((b, i) => {
        const edge = b.river && !b.wrap ? (edges?.[`${b.a}|${b.b}`] ?? edges?.[`${b.b}|${b.a}`]) : undefined
        return edge ? <path key={`bed-${i}`} d={edge} opacity={quiet(b) ? 0.3 : undefined} stroke={RIVER_EDGE} strokeWidth={2.6} fill="none" strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" /> : null
      })}
      {map.borders.map((b, i) => {
        const a = pos.get(b.a)
        const c = pos.get(b.b)
        if (!a || !c || b.wrap) return null
        if (shapes && !b.river && !b.arrow && !b.canal) return null
        const stroke = b.canal ? '#facc15' : b.river ? RIVER_COLOUR : b.arrow ? '#e5e7eb' : '#475569'
        // A river on an outlined map runs along the two areas' shared edge.
        const edge = b.river ? (edges?.[`${b.a}|${b.b}`] ?? edges?.[`${b.b}|${b.a}`]) : undefined
        if (edge) return <path key={i} data-river={i} d={edge} opacity={quiet(b) ? 0.3 : undefined} stroke={stroke} strokeWidth={1.6} fill="none" strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />
        // A crossing or canal spans the narrowest gap between the two areas.
        const link = !b.river ? (links?.[`${b.a}|${b.b}`] ?? links?.[`${b.b}|${b.a}`]) : undefined
        if (link) return <path key={i} d={link} opacity={quiet(b) ? 0.3 : undefined} stroke={stroke} strokeWidth={b.canal ? 2.5 : 1.8} fill="none" strokeLinecap="round" strokeDasharray={b.arrow ? '3 2' : undefined} pointerEvents="none" />
        return <line key={i} x1={a.x} y1={a.y} x2={c.x} y2={c.y} stroke={stroke} strokeWidth={b.river || b.canal ? 3 : 1.5} strokeDasharray={b.arrow ? '6 4' : undefined} opacity={quiet(b) ? 0.25 : 0.8} />
      })}
      {fronts && fronts.length > 0 && (
        <g pointerEvents="none" fill="none" strokeLinecap="round" strokeLinejoin="round">
          {fronts.map((f) => <FrontOnMap key={`${f.a}|${f.b}`} f={f} shapes={shapes} link={links?.[`${f.a}|${f.b}`] ?? links?.[`${f.b}|${f.a}`]} at={(id) => pos.get(id)!} />)}
        </g>
      )}
      {shapes && game && layers.homelands && political && (
        <g pointerEvents="none">
          {homelandsOf(game).map((h, i) => (shapes[h.area] ? <path key={`${h.area}-${i}`} d={shapes[h.area]} fill="none" stroke={h.colour} strokeWidth={0.8} strokeDasharray="0.1 1.5" strokeLinecap="round" /> : null))}
        </g>
      )}
      {/* Planned moves: under the names and units (Lior, 24 Dec 2026), so a line comes out from under the stack it moves. */}
      {moves.length > 0 && (
        <g>
          <defs>
            <MoveHead id="move-head" colour={MOVE_COLOUR.plain} />
            <MoveHead id="move-head-danger" colour={MOVE_COLOUR.danger} />
          </defs>
          {moves.map(({ ar, i, stops, end, line, bare }) => {
            const drag = dragging?.index === i
            return (
              <g key={i} data-move={i} onClick={() => (onArrowClick ? onArrowClick(i) : onSelect?.(end.id))} style={{ cursor: 'pointer' }} pointerEvents={drag ? 'none' : undefined}>
                <title>{`${ar.count} unit${ar.count === 1 ? '' : 's'}: ${stops.map((p) => p.name).join(' → ')}${ar.danger ? ' — ends in a conflict' : ''} — ${ar.sent ? 'already sent' : `click to change${onArrowDrop ? ', or drag its head to another area' : ''}`}`}</title>
                <MoveLine pts={line} count={ar.count} danger={ar.danger} head="move-head" width={2.4 * k} dot={bare} dashed={drag} />
              </g>
            )
          })}
        </g>
      )}
      {/* The stacks the plan has moved units to, ringed in their line's colour; under the counters, so their numbers stay whole. */}
      <g pointerEvents="none">{moves.map(({ ar, i, ring }) => ring && <MoveRing key={i} {...ring} danger={ar.danger} width={0.8} />)}</g>
      {map.areas.map((a) => {
        const st = game?.areas[a.id]
        if (shapes) {
          // The outlined map: a quiet site and one token per stack (./MapPieces.tsx); details on hover.
          const { figure, stacks, hasSite, isSel, busy, xs, named, bx, nameY, siteY, stackX, stackY } = place(a)
          stacks.forEach((sk: StackInfo, i) => {
            // Pinned (selected, or kept open) fans stay; a hovered one is a tooltip, shut while Shift is held.
            const open = (sk.mine && (openStacks || isSel)) || (!shiftHeld && hoverStack?.area === a.id && hoverStack.empireId === sk.empireId)
            if (!open || detail === 'far') return
            const cx = stackX + xs[i] + TOKEN / 2
            fans.push(sk.mine ? <StackFan key={`fan-${a.id}-${sk.empireId}`} s={sk} x={cx} y={stackY} /> : <StackPeek key={`peek-${a.id}-${sk.empireId}`} s={sk} x={cx} y={stackY} />)
          })
          return (
            <g key={a.id} data-area={a.id} onClick={() => onSelect?.(a.id)} onMouseEnter={() => hover(a.id)} style={{ cursor: onSelect ? 'pointer' : undefined }} opacity={faded(a.id) ? 0.3 : undefined}>
              {named && (
                <text x={bx} y={nameY} textAnchor="middle" fontSize={busy ? 4.2 : 5} fill="#e2e8f0" pointerEvents="none" opacity={busy ? 0.85 : 1} {...(political ? { stroke: '#0b1220', strokeWidth: 0.6, strokeOpacity: 0.8, paintOrder: 'stroke' } : {})}>
                  {a.name}
                </text>
              )}
              {hasSite && game && <SiteRow g={game} area={a} cx={bx} cy={siteY} h={SITE_ROW_H} layers={layers} />}
              {figure && <Figure f={figure} cx={bx} y={stackY} h={FIGURE_H} />}
              {stacks.map((sk, i) => (
                <StackToken key={sk.empireId} s={sk} x={stackX + xs[i]} y={stackY + (i % 2) * 1.2} detail={detail} onEnter={() => setHoverStack({ area: a.id, empireId: sk.empireId })} onLeave={() => setHoverStack(null)} />
              ))}
            </g>
          )
        }
        const units = game ? Object.values(game.units).filter((u) => u.area === a.id) : []
        const leaders = game ? Object.values(game.leaders).filter((l) => l.area === a.id) : []
        const isSel = selected === a.id
        // Political map: inside a realm its name says enough.
        const nameless = Boolean(political && st?.heldBy && st.heldBy !== 'kingdom' && game?.empires[st.heldBy]) || Boolean(tintNames?.[a.id])
        const r = (a.kind === 'land' ? 16 : 20) * k
        if (shapes && !st?.city && !units.length && !leaders.length && !st?.heldBy && !isSel && !highlight?.includes(a.id) && !dimmed?.includes(a.id)) {
          return (
            <text key={a.id} x={a.x} y={a.y} textAnchor="middle" fontSize={5} fill="#e2e8f0" pointerEvents="none" opacity={faded(a.id) ? 0.3 : undefined}>
              {a.name}
            </text>
          )
        }
        const fill = a.kind === 'land' ? terrainPaint(game, a) : areaTypeColour(a)
        const holder = st?.heldBy && st.heldBy !== 'kingdom' ? game?.empires[st.heldBy] : null
        return (
          <g key={a.id} data-area={a.id} onClick={() => onSelect?.(a.id)} onMouseEnter={() => hover(a.id)} style={{ cursor: onSelect ? 'pointer' : undefined }} opacity={faded(a.id) ? 0.25 : undefined}>
            <title>{`${a.name} (${a.grid}) — ${a.kind === 'land' ? `${a.terrain}${turnedFrom(game, a) ? `, now ${terrainNow(game, a)}` : ''}` : a.kind}${a.resources?.length ? `, ${a.resources.join(', ')}` : ''}${a.religiousSite ? `, holy site of ${a.religiousSite}` : ''}${holder ? `\nheld by the ${holder.name}` : ''}${units.length ? `\n${units.length} unit(s)` : ''}`}</title>
            {shapes ? (
              // On an outlined map the area itself is the shape: the marker is just a small, quiet disc for the city value.
              st && st.city > 0 ? <circle cx={a.x} cy={a.y} r={10 * k} fill="#0f172a" fillOpacity={0.45} stroke={holder ? unitColour(holder.counterSet) : '#e2e8f0'} strokeOpacity={0.7} strokeWidth={1.2 * k} /> : null
            ) : (
              <circle data-ring={a.id} cx={a.x} cy={a.y} r={r} fill={fill} stroke={destination === a.id ? DESTINATION_COLOUR : isSel || picked?.includes(a.id) ? '#fbbf24' : highlight?.includes(a.id) ? '#f472b6' : dimmed?.includes(a.id) ? '#9ca3af' : holder ? unitColour(holder.counterSet) : '#1e293b'} strokeWidth={(isSel || destination === a.id || picked?.includes(a.id) ? 4 : holder ? 3 : 1.5) * k} opacity={a.kind === 'land' ? 1 : 0.6} />
            )}
            {st?.disordered && <circle cx={a.x} cy={a.y} r={r + 4 * k} fill="none" stroke="#ef4444" strokeWidth={2 * k} strokeDasharray="3 3" />}
            {figures?.[a.id] && <Figure f={figures[a.id]} cx={a.x} y={a.y + r + 4 * k} h={14 * k} />}
            {st && st.city > 0 && (
              <text x={a.x} y={a.y + 4 * k} textAnchor="middle" fontSize={11 * k} fontWeight={700} fill={st.capitalOf ? '#fde047' : '#fff'}>
                {st.capitalOf ? `★${st.city}` : st.city}
              </text>
            )}
            {st?.fort && <rect x={a.x - r - 2 * k} y={a.y - r - 2 * k} width={7 * k} height={7 * k} fill="#e5e7eb" />}
            {st?.temple && (
              <g>
                <circle cx={a.x + r + 2 * k} cy={a.y - r + 1 * k} r={6 * k} fill={RELIGION_COLOUR[st.temple.religion]} stroke="#0b0f17" strokeWidth={0.6 * k} />
                <ReligionSign religion={st.temple.religion} cx={a.x + r + 2 * k} cy={a.y - r + 1 * k} size={8 * k} back={RELIGION_COLOUR[st.temple.religion]} />
              </g>
            )}
            {!!st?.artefacts.length && <text x={a.x - r - 4 * k} y={a.y + r + 2 * k} fontSize={10 * k} fill="#a7f3d0">◆{st.artefacts.length}</text>}
            {landMarks(game, a, layers).map((mark, i) => (
              <LandMarkSign key={mark} mark={mark} cx={a.x + r + (2 + i * 13) * k} cy={a.y + r - 2 * k} size={12 * k} asleep={markAsleep(game, a, mark)} />
            ))}
            {leaders.length > 0 && <text x={a.x - 4 * k} y={a.y - r - 3 * k} fontSize={10 * k} fill="#fbbf24">{'♛'.repeat(Math.min(3, leaders.length))}</text>}
            {units.slice(0, 8).map((u, i) => (
              <rect key={u.id} x={a.x + (-16 + (i % 4) * 8) * k} y={a.y + r + (4 + Math.floor(i / 4) * 8) * k} width={7 * k} height={7 * k} fill={unitColour(u.set)} stroke="#000" strokeWidth={0.5} />
            ))}
            {units.length > 8 && <text x={a.x + 18 * k} y={a.y + r + 12 * k} fontSize={9 * k} fill="#fff">+{units.length - 8}</text>}
            {!nameless && <text x={a.x} y={a.y - r - (leaders.length ? 13 : 3) * k} textAnchor="middle" fontSize={9 * k} fill="#e2e8f0">{a.name}</text>}
          </g>
        )
      })}
      {moves.map(({ ar, i, line }) => ar.done && <MoveTip key={`tip-${i}`} pts={line} danger={ar.danger} head="move-head" width={2.4 * k} />)}
      {fans}
      {badges && (
        <g pointerEvents="none">
          {Object.entries(badges).map(([id, b]) => {
            const a = pos.get(id)
            if (!a) return null
            const h = 9 * (shapes ? 1 : 1.6)
            const w = Math.max(14, b.text.length * 4.6 + 6) * (shapes ? 1 : 1.6) + (b.fertile ? h * 0.6 : 0)
            const amber = b.number && b.tone === 'ok'
            const fill = amber ? '#fcd34d' : b.tone === 'off' ? '#374151' : b.tone === 'danger' ? '#b91c1c' : b.tone === 'info' ? '#0c4a6e' : '#9d174d'
            return (
              <g key={id} transform={`translate(${a.x} ${a.y - 14 * (shapes ? 1 : 1.6)})`}>
                <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={h / 2} fill={fill} stroke="#fdf2f8" strokeOpacity={b.tone === 'off' ? 0.3 : 0.8} strokeWidth={0.6} />
                {b.fertile && <FertileSign cx={-w / 2 + h * 0.65} cy={0} size={h * 0.8} />}
                <text x={b.fertile ? h * 0.4 : 0} y={h * 0.28} textAnchor="middle" fontSize={6.2 * (shapes ? 1 : 1.6)} fontWeight={800} fill={amber ? '#0a0a0a' : b.tone === 'off' ? '#9ca3af' : '#fff'}>
                  {b.text}
                </text>
              </g>
            )
          })}
        </g>
      )}
      {/* The drag handles on the moves' heads, over the pieces so they can always be grabbed. */}
      {onArrowDrop &&
        moves.map(({ ar, i, end, tip, colour }) =>
          dragging?.index !== i && !ar.sent ? (
            <circle
              key={i}
              cx={tip.x}
              cy={tip.y}
              r={6 * k}
              fill={colour}
              fillOpacity={0.12}
              style={{ cursor: 'grab' }}
              onPointerDown={(e) => {
                e.stopPropagation()
                const p = toMap(e.clientX, e.clientY)
                if (p) setDragging({ index: i, ...p })
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <title>{`Drag to send these units somewhere other than ${end.name}`}</title>
            </circle>
          ) : null,
        )}
      {overlay && pos.get(overlay.area) && <g transform={`translate(${pos.get(overlay.area)!.x} ${pos.get(overlay.area)!.y})`}>{overlay.render(k)}</g>}
    </svg>
  )
}

/**
 * The political map: every realm's areas tinted in its counter colour, a bold
 * frontier around the realm as a whole (Frontier: only the parts of its
 * areas' outlines that border no other area of it, so borders between its
 * own areas vanish),
 * and the realm's name spread across it along its longest axis (RealmNames,
 * drawn under the markers; the areas' own names are left out inside realms).
 * The wash is opaque (Lior, 17 Dec 2026: terrain showing through made one
 * realm look several shades) and the frontier a darker shade of it; land no
 * empire holds keeps its terrain, muted (MUTED_TERRAIN_FILL), an empire's
 * seas are water thinly striped in its colour with a thick edge in it
 * (HeldSeaStripes, HeldSeaLine), drawn under the land, and kingdom
 * areas are one opaque neutral grey (KINGDOM_FILL) with their own borders,
 * named Neutral.
 */
function realmsOf(map: MapData, game: GameData, shapes: Record<string, string>): Map<string, MapData['areas']> {
  const realms = new Map<string, MapData['areas']>()
  for (const a of map.areas) {
    const holder = game.areas[a.id]?.heldBy
    if (!holder || !shapes[a.id] || (holder !== 'kingdom' && !game.empires[holder])) continue
    realms.set(holder, [...(realms.get(holder) ?? []), a])
  }
  return realms
}

/** The realms' names, one on each separate piece of a realm — drawn above the wash and under the markers (see Realms), solid at every zoom (Lior, 17 Dec 2026: faded, they looked buried under the colour). */
function RealmNames({ map, game, shapes }: { map: MapData; game: GameData; shapes: Record<string, string> }) {
  const labels = useMemo(() => realmLabels(map, game, (id) => Boolean(shapes[id]), shapes), [map, game, shapes])
  return (
    <g pointerEvents="none">
      {labels.map((l) => (
        <RealmName key={`${l.empireId}:${l.areas[0]}`} label={l} colour={l.empireId === 'kingdom' ? KINGDOM_FILL : unitColour(game.empires[l.empireId].counterSet)} />
      ))}
    </g>
  )
}

/** Names across groups of tinted land (`tintNames`: the religion map's faiths, the zones map's regions), placed like the realms' names and lettered in the group's colour. */
function TintNames({ map, game, shapes, tint, names }: { map: MapData; game: GameData; shapes: Record<string, string>; tint: Record<AreaId, string>; names: Record<AreaId, string> }) {
  const labels = useMemo(() => realmLabels(map, game, (id) => Boolean(shapes[id]), shapes, { keyOf: (id) => names[id] ?? null, nameOf: (k) => k }), [map, game, shapes, names])
  return (
    <g pointerEvents="none">
      {labels.map((l) => (
        <RealmName key={`${l.empireId}:${l.areas[0]}`} label={l} colour={tint[l.areas[0]] ?? '#94a3b8'} />
      ))}
    </g>
  )
}

function Realms({ map, game, shapes }: { map: MapData; game: GameData; shapes: Record<string, string> }) {
  const realms = realmsOf(map, game, shapes)
  const colour = (holder: string) => (holder === 'kingdom' ? KINGDOM_FILL : unitColour(game.empires[holder].counterSet))
  const paint = (holder: string) => (holder === 'kingdom' ? 'url(#neutral-hatch)' : paintOf(colour(holder), `realm-stripes-${holder}`))
  return (
    <g pointerEvents="none">
      <defs>
        <NeutralHatch step={3} />
        {[...realms.keys()].map((h) => <StripePaint key={h} id={`realm-stripes-${h}`} colour={colour(h)} step={REALM_STRIPE} faint />)}
      </defs>
      {[...realms].map(([holder, areas]) => (
        <g key={holder}>
          {/* Opaque: a kingdom's keeps its areas' borders, an empire's is stroked in its own colour to close the seams between its areas. Seas are coloured under the land instead (heldSea in MapDrawing). */}
          {areas
            .filter((a) => a.kind === 'land')
            .map((a) => (
              <path key={a.id} d={shapes[a.id]} fill={paint(holder)} stroke={holder === 'kingdom' ? '#0f172a' : paint(holder)} strokeWidth={holder === 'kingdom' ? 0.4 : 0.6} strokeLinejoin="round" />
            ))}
          {holder !== 'kingdom' && <Frontier areas={areas} shapes={shapes} colour={frontierColour(colour(holder))} />}
        </g>
      ))}
    </g>
  )
}

/** An empire's sea: a thick line in its colour just inside the sea's edge, under the land, left out where the sea meets more of the same realm (a stroke clipped to the sea, like Frontier). */
function HeldSeaLine({ id, shapes, realm, colour, faded }: { id: string; shapes: Record<string, string>; realm: ReadonlySet<string>; colour: string; faded: boolean }) {
  const d = frontierPath(shapes, id, realm)
  if (!d) return null
  return (
    <g pointerEvents="none" opacity={faded ? 0.2 : 1}>
      <clipPath id={`held-sea-clip-${id}`}>
        <path d={shapes[id]} />
      </clipPath>
      <Painted colour={colour} step={4} strong>
        {(paint) => <path d={d} fill="none" stroke={paint} strokeWidth={HELD_SEA_LINE} strokeLinecap="round" strokeLinejoin="round" clipPath={`url(#held-sea-clip-${id})`} />}
      </Painted>
    </g>
  )
}

/**
 * A band just inside the realm's outer edge: each area's frontier part of its
 * outline (./realmFrontier.ts), stroked and clipped to the area so only the
 * inner half shows. Strokes, not a filter: a filter made the zoomed-in map
 * scroll in jerks on a phone (Lior, 17 Dec 2026).
 */
function Frontier({ areas, shapes, colour, width = 1.6, part = '' }: { areas: MapData['areas']; shapes: Record<string, string>; colour: string; width?: number; part?: string }) {
  const realm = new Set(areas.map((a) => a.id))
  return (
    <g>
      {areas.map((a) => {
        const d = frontierPath(shapes, a.id, realm)
        if (!d) return null
        return (
          <g key={a.id}>
            <clipPath id={`frontier-clip-${part}${a.id}`}>
              <path d={shapes[a.id]} />
            </clipPath>
            <path d={d} fill="none" stroke={colour} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" clipPath={`url(#frontier-clip-${part}${a.id})`} />
          </g>
        )
      })}
    </g>
  )
}

/** An empire's land outlined in its own colour, on a dark line that parts it from whatever the mode paints there (`outlined`). */
function RealmOutline({ areas, shapes, colour }: { areas: MapData['areas']; shapes: Record<string, string>; colour: string }) {
  return (
    <g data-realm-outline>
      <Frontier areas={areas} shapes={shapes} colour={FRONT_BED} width={3.2} part="bed-" />
      <Painted colour={colour} step={3} strong>
        {(paint) => <Frontier areas={areas} shapes={shapes} colour={paint} width={2.2} />}
      </Painted>
    </g>
  )
}

/** Relative luminance of a #rrggbb colour, 0 (black) to 1 (white). */
function luminance(hex: string): number {
  const [r, g, b] = [0, 1, 2].map((i) => {
    const c = parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** The lettering of the realms' names. */
export const REALM_FONT = "Georgia, 'Times New Roman', serif"

/** A deep or pale shade of a realm's colour, whichever reads on it, and its hairline halo's. */
export function realmInk(colour: string): { fill: string; stroke: string } {
  const light = luminance(colour) > 0.3
  return { fill: light ? mixColour(colour, '#0b1220', 0.72) : mixColour(colour, '#ffffff', 0.82), stroke: light ? mixColour(colour, '#ffffff', 0.35) : mixColour(colour, '#0b1220', 0.35) }
}

/**
 * A realm's name on one piece of it (realmLabels.ts places it), lettered like
 * an atlas: in a deep or pale shade of the realm's own colour, whichever
 * reads on it, with only a hairline halo — not cream with a heavy black
 * outline, which looked like a sticker (Lior, 17 Dec 2026).
 */
export function RealmName({ label, colour }: { label: RealmLabel; colour: string }) {
  // Neutral is background, not a power: smaller and quieter than the empires' names.
  const neutral = label.empireId === 'kingdom'
  const shrink = neutral ? 0.55 : 1
  const { x, y, angle } = label
  const size = label.fontSize * shrink
  const length = label.length * shrink
  const text = label.name.toUpperCase()
  // Over stripes: dark ink on a wider halo of the light ones, or they cut through the letters.
  const striped = stripesOf(colour)
  return (
    <text
      opacity={neutral ? 0.6 : 1}
      x={x}
      y={y}
      transform={`rotate(${angle} ${x} ${y})`}
      textAnchor="middle"
      dominantBaseline="central"
      fontSize={size}
      fontWeight={700}
      fontFamily={REALM_FONT}
      textLength={length}
      lengthAdjust="spacing"
      {...realmInk(striped?.faint ?? colour)}
      strokeOpacity={striped ? 0.95 : 0.7}
      strokeWidth={size * (striped ? 0.16 : 0.035)}
      paintOrder="stroke"
    >
      {text}
    </text>
  )
}
