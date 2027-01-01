// What stands in an area, drawn quietly on the outlined map: at rest an area
// shows at most two things — a "site" and its stack tokens — and the detail
// comes on hover or selection (the hover card, a fanned-out stack).
//
//  - The site: a small ring with the city value (a star for a capital). A fort
//    squares it off (a fort without a city is a small square bastion); its
//    artefacts are one diamond at the top right in the artefact's colour (a
//    number for two or more); a temple a small disc at the bottom left in its
//    religion's colour with the religion's sign (./religionSigns.tsx; its name
//    when close); disorder turns it dashed and grey. Nothing there, no
//    site.
//  - The stack tokens: one per empire in the area, side by side. A token is
//    the stack's top counter — the only one the other players may see (RULES:
//    16 mm counters; GameData.stackTops) — in the empire's colour with its
//    unit-class emblem, thin layers underneath for the height, and the height
//    as a number once there are two or more. Leaders (13 mm pieces, public)
//    are small counters on its right side — grey from the cup, blue when named,
//    their abilities' letters on them (LeaderCounter); a leader alone is
//    just its counter.
//
// Level of detail follows the zoom: 'far' — the site's value only and a dot
// with the height per stack; 'normal' — as above; 'close' — glyphs labelled
// and the top counter's values.

import type { ReactNode } from 'react'
import { ARTEFACT_BY_ID } from '../data/artefacts.ts'
import { ARTEFACT_COLOUR } from './ArtefactBadge.tsx'
import { HIDDEN_UNIT, stackOf, statsOf, UNIT_TYPE } from '../engine/query.ts'
import { leaderAbbr, leaderTypesText } from './LeaderTags.tsx'
import type { AreaId, EmpireId, GameData, Leader, MapArea, PlayerId, Religion, Unit } from '../types.ts'
import { unitColour } from './Board.tsx'
import { landMarks, LandMarkSign, markAsleep } from './landMarks.tsx'
import { RELIGION_COLOUR } from './religionColours.ts'
import { ReligionSign } from './religionSigns.tsx'
import { UnitGlyph } from './unitIcons.tsx'
import { Painted, stripesOf } from './counterStripes.tsx'

export type Detail = 'far' | 'normal' | 'close'

export interface Layers {
  units: boolean
  cities: boolean
  /** Forts, disorder where no city shows it, and forests that are something else to their holder. */
  sites: boolean
  artefacts: boolean
  /** Grain and oil, as printed on the map (./landMarks.tsx). */
  resources: boolean
  /** With `resources`: also the grain and oil no use to anyone concerned yet (./landNow.ts, resourceIdle). */
  idleResources: boolean
  /** The religions' holy sites. */
  holySites: boolean
  homelands: boolean
}

export const DEFAULT_LAYERS: Layers = { units: true, cities: true, sites: true, artefacts: true, resources: true, idleResources: true, holySites: true, homelands: true }

/** Whether the layers shown leave an area anything for its row of sites (SiteRow). */
export function hasSiteRow(g: GameData | undefined, area: MapArea, layers: Layers): boolean {
  const st = g?.areas[area.id]
  return landMarks(g, area, layers).length > 0 || Boolean(st && ((layers.cities && st.city) || (layers.sites && (st.fort || st.disordered)) || (layers.artefacts && (st.artefacts.length || st.temple))))
}

export { RELIGION_COLOUR }

/** "Islam", "Pantheism"… — a religion's name for a label. */
export const religionName = (r: Religion): string => r[0].toUpperCase() + r.slice(1)


/** One empire's stack in an area, as the viewer may know it. */
export interface StackInfo {
  empireId: EmpireId | 'kingdom'
  colour: string
  name: string
  /** Top counter first; an own stack's land units aboard its ships come last, drawn like any other unit (Lior, 1 Jan 2027). Another's cargo shows nowhere. */
  units: Unit[]
  leaders: Leader[]
  mine: boolean
}

/** Every stack in an area (leaders count as a stack of their own when alone), own first. */
export function stacksIn(g: GameData, area: AreaId, me: PlayerId | null | undefined): StackInfo[] {
  const empires = new Set<EmpireId | 'kingdom'>()
  for (const u of Object.values(g.units)) if (u.area === area && !u.aboard) empires.add(u.empireId)
  for (const l of Object.values(g.leaders)) if (l.area === area) empires.add(l.empireId)
  const out: StackInfo[] = [...empires].map((id) => {
    const e = id === 'kingdom' ? null : g.empires[id]
    const mine = Boolean(me && e && e.owner === me)
    return {
      empireId: id,
      colour: id === 'kingdom' ? unitColour('kingdom') : e ? unitColour(e.counterSet) : '#9ca3af',
      name: id === 'kingdom' ? 'Neutral kingdom' : (e?.name ?? 'Fallen empire'),
      units: mine ? [...stackOf(g, area, id), ...Object.values(g.units).filter((u) => u.area === area && u.empireId === id && u.aboard)] : stackOf(g, area, id),
      leaders: Object.values(g.leaders).filter((l) => l.area === area && l.empireId === id),
      mine,
    }
  })
  return out.sort((a, b) => Number(b.mine) - Number(a.mine))
}

/** What the viewer may read of another player's stack: its top counter and its height (never the rest). */
export function stackSummary(s: StackInfo): string {
  const top = s.units[0]
  const name = top ? (UNIT_TYPE[top.type]?.name ?? top.type) : null
  const parts = [top ? `Top: ${name}` : null, s.units.length ? `${s.units.length} counter${s.units.length === 1 ? '' : 's'}` : null, s.leaders.length ? `leaders: ${s.leaders.map((l) => `${l.name} (${l.types.map(leaderAbbr).join(' ') || 'no ability'})`).join(', ')}` : null]
  return parts.filter(Boolean).join(' · ')
}

/** A stack's units grouped by type with counts: "Spearman ×2, Swordsman" (own stacks only). */
export function stackContents(units: Unit[]): { type: string; count: number }[] {
  const out: { type: string; count: number }[] = []
  for (const u of units) {
    const hit = out.find((x) => x.type === u.type)
    if (hit) hit.count++
    else out.push({ type: u.type, count: 1 })
  }
  return out
}

/** Size of a stack token, in map units. */
export const TOKEN = 9
/** Across a light and a dark stripe of a striped set's counters. */
const STRIPE = 4.5

export function ink(hex: string): string {
  if (stripesOf(hex)) return '#111827'
  const n = parseInt(hex.replace('#', ''), 16)
  if (Number.isNaN(n)) return '#fff'
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#111827' : '#ffffff'
}

/** Leader counters: grey for one drawn from the cup, blue for a named leader. */
export const LEADER_FILL = { named: '#2563eb', unnamed: '#9ca3af' }

/**
 * A leader counter (the 13 mm piece), top-left at (x, y): grey or blue, its
 * abilities' letters on it (Ta, St…) — zoomed out, just the coloured square.
 */
export function LeaderCounter({ leader, x, y, size, detail }: { leader: Pick<Leader, 'name' | 'types' | 'named'>; x: number; y: number; size: number; detail: Detail }) {
  const fill = leader.named ? LEADER_FILL.named : LEADER_FILL.unnamed
  const fg = leader.named ? '#ffffff' : '#111827'
  const types = leader.types.slice(0, 3)
  const fs = size * (types.length > 2 ? 0.27 : 0.34)
  return (
    <g>
      <title>{`${leader.named ? leader.name : 'Leader'} — ${leaderTypesText(leader.types)}`}</title>
      <rect x={x} y={y} width={size} height={size} rx={size * 0.12} fill={fill} stroke="#0b0f17" strokeWidth={Math.max(0.25, size * 0.06)} />
      {detail !== 'far' &&
        types.map((t, i) => (
          <text key={t} x={x + size / 2} y={y + size / 2 + (i - (types.length - 1) / 2) * fs * 1.05 + fs * 0.36} textAnchor="middle" fontSize={fs} fontWeight={800} fill={fg}>
            {leaderAbbr(t)}
          </text>
        ))}
    </g>
  )
}

/** How much room the leader counters take on the right of a stack token. */
export const LEADER_SIDE = 5.2

/** Leader counters on the right of a stack token (x, y: its top-right corner): one or two counters, three or more as a pile with a count. */
function LeaderSide({ leaders, x, y, detail }: { leaders: Leader[]; x: number; y: number; detail: Detail }) {
  const size = 4.4
  if (leaders.length <= 2) {
    return (
      <g>
        {leaders.map((l, i) => (
          <LeaderCounter key={l.id} leader={l} x={x + 0.4} y={y + i * (size + 0.3)} size={size} detail={detail} />
        ))}
      </g>
    )
  }
  return (
    <g>
      {[2, 1].map((n) => (
        <rect key={n} x={x + 0.4 + n * 0.6} y={y + n * 0.6} width={size} height={size} rx={0.5} fill={leaders[n].named ? LEADER_FILL.named : LEADER_FILL.unnamed} stroke="#0b0f17" strokeWidth={0.25} />
      ))}
      <LeaderCounter leader={leaders[0]} x={x + 0.4} y={y} size={size} detail={detail} />
      <rect x={x + 0.4} y={y + size + 0.6} width={3.4} height={3} rx={1} fill="#0b0f17" />
      <text x={x + 2.1} y={y + size + 2.9} textAnchor="middle" fontSize={2.4} fontWeight={800} fill="#f8fafc">
        {leaders.length}
      </text>
    </g>
  )
}

/** One stack token, its top-left corner at (x, y). */
export function StackToken({ s, x, y, detail, onEnter, onLeave }: { s: StackInfo; x: number; y: number; detail: Detail; onEnter?: () => void; onLeave?: () => void }) {
  const top = s.units[0]
  const height = s.units.length
  const fg = ink(s.colour)
  const handlers = { onMouseEnter: onEnter, onMouseLeave: onLeave, 'data-stack': s.empireId, 'data-mine': String(s.mine) }
  if (!top) {
    // Leaders on their own: the leader counter itself (more of them on its side).
    return (
      <g {...handlers}>
        <LeaderCounter leader={s.leaders[0]} x={x + 1} y={y + 1} size={TOKEN - 2} detail={detail} />
        {s.leaders.length > 1 && <LeaderSide leaders={s.leaders.slice(1)} x={x + TOKEN - 1} y={y + 1} detail={detail} />}
      </g>
    )
  }
  if (detail === 'far') {
    return (
      <g {...handlers}>
        <Painted colour={s.colour} step={3}>{(paint) => <circle cx={x + TOKEN / 2} cy={y + TOKEN / 2} r={3} fill={paint} stroke="#0b0f17" strokeWidth={0.6} />}</Painted>
        {height > 1 && (
          <text x={x + TOKEN / 2} y={y + TOKEN / 2 + 1.5} textAnchor="middle" fontSize={4} fontWeight={800} fill={fg}>
            {height}
          </text>
        )}
        {s.leaders.length > 0 && <rect x={x + 0.2} y={y + 1.2} width={2.4} height={2.4} rx={0.3} fill={s.leaders.some((l) => l.named) ? LEADER_FILL.named : LEADER_FILL.unnamed} stroke="#0b0f17" strokeWidth={0.3} />}
      </g>
    )
  }
  const hidden = top.type === HIDDEN_UNIT
  const t = UNIT_TYPE[top.type]
  const layers = Math.min(3, height - 1)
  const stats = statsOf(top)
  return (
    <g {...handlers}>
      <Painted colour={s.colour} step={STRIPE}>
        {(paint) => (
          <>
            {Array.from({ length: layers }, (_, i) => layers - i).map((n) => (
              <rect key={n} x={x + n * 0.9} y={y + n * 0.9} width={TOKEN} height={TOKEN} rx={1} fill={paint} stroke="#0b0f17" strokeWidth={0.4} opacity={0.85} />
            ))}
            <rect x={x} y={y} width={TOKEN} height={TOKEN} rx={1} fill={paint} stroke="#0b0f17" strokeWidth={0.6} />
          </>
        )}
      </Painted>
      <rect x={x + 0.7} y={y + 0.7} width={TOKEN - 1.4} height={TOKEN - 1.4} rx={0.7} fill="none" stroke={fg} strokeOpacity={0.35} strokeWidth={0.3} />
      {hidden || !t ? (
        <text x={x + TOKEN / 2} y={y + (detail === 'close' ? 5 : 6.3)} textAnchor="middle" fontSize={detail === 'close' ? 4.4 : 5.4} fill={fg}>
          ?
        </text>
      ) : (
        <UnitGlyph type={t.id} x={x + TOKEN / 2 - (detail === 'close' ? 2.7 : 3.4)} y={y + (detail === 'close' ? 0.7 : TOKEN / 2 - 3.4)} size={detail === 'close' ? 5.4 : 6.8} fill={s.colour} ink={fg} />
      )}
      {detail === 'close' && !hidden && (
        <text x={x + TOKEN / 2} y={y + 8.2} textAnchor="middle" fontSize={2.6} fontWeight={800} fill={fg}>
          {stats.front}·{stats.support}
        </text>
      )}
      {height > 1 && (
        <g>
          <rect x={x + TOKEN - 3.2} y={y + TOKEN - 2.6} width={4.4} height={3.6} rx={1.2} fill="#0b0f17" stroke={s.colour} strokeWidth={0.4} />
          <text x={x + TOKEN - 1} y={y + TOKEN - 0.05} textAnchor="middle" fontSize={3} fontWeight={800} fill="#f8fafc">
            {height}
          </text>
        </g>
      )}
      {s.leaders.length > 0 && <LeaderSide leaders={s.leaders} x={x + TOKEN + (layers ? layers * 0.9 : 0)} y={y} detail={detail} />}
    </g>
  )
}

/** The site of an area — city, capital, fort, artefacts, temple, disorder — centred on (cx, cy); null when there's nothing to show. */
export function Site({ g, area, cx, cy, detail, layers }: { g: GameData; area: MapArea; cx: number; cy: number; detail: Detail; layers: Layers }): ReactNode {
  const st = g.areas[area.id]
  if (!st) return null
  const artefacts = layers.artefacts ? st.artefacts : []
  const temple = layers.artefacts ? st.temple : null
  if (!st.city && !st.fort && !artefacts.length && !temple && !st.disordered) return null
  const holder = st.heldBy && st.heldBy !== 'kingdom' ? g.empires[st.heldBy] : null
  const ring = st.disordered ? '#9ca3af' : holder ? unitColour(holder.counterSet) : '#e2e8f0'
  const r = 3.6
  const glyphs = detail !== 'far'
  return (
    <g pointerEvents="none">
      {st.fort ? (
        <rect x={cx - r - 0.6} y={cy - r - 0.6} width={2 * r + 1.2} height={2 * r + 1.2} fill="#0f172a" fillOpacity={st.city ? 0.55 : 0.35} stroke={ring} strokeWidth={0.9} strokeDasharray={st.disordered ? '1.2 0.8' : '2.2 0.6'} />
      ) : st.city ? (
        <circle cx={cx} cy={cy} r={r} fill="#0f172a" fillOpacity={0.5} stroke={ring} strokeOpacity={0.85} strokeWidth={0.6} strokeDasharray={st.disordered ? '1 0.8' : undefined} />
      ) : st.disordered ? (
        <circle cx={cx} cy={cy} r={2.2} fill="none" stroke="#9ca3af" strokeWidth={0.6} strokeDasharray="1 0.8" />
      ) : (
        <circle cx={cx} cy={cy} r={1.6} fill="#0f172a" fillOpacity={0.4} stroke={ring} strokeWidth={0.4} />
      )}
      {st.city > 0 && (
        <text x={cx} y={cy + 1.7} textAnchor="middle" fontSize={4.6} fontWeight={700} fill={st.capitalOf ? '#fde047' : st.disordered ? '#d1d5db' : '#fff'}>
          {st.capitalOf && detail !== 'far' ? `★${st.city}` : st.city}
        </text>
      )}
      {glyphs && artefacts.length > 0 && (
        <g>
          <path d={`M${cx + r} ${cy - r - 1.6} l1.6 1.6 l-1.6 1.6 l-1.6 -1.6 z`} fill={ARTEFACT_COLOUR[ARTEFACT_BY_ID[artefacts[0].id]?.colour ?? 'green'] ?? '#34d399'} stroke="#0b0f17" strokeWidth={0.3} />
          {(artefacts.length > 1 || detail === 'close') && (
            <text x={cx + r + 2.3} y={cy - r + 0.6} fontSize={2.6} fontWeight={800} fill="#ecfdf5" stroke="#0b0f17" strokeWidth={0.25} paintOrder="stroke">
              {detail === 'close' ? artefacts.map((a) => (ARTEFACT_BY_ID[a.id]?.name ?? a.id).slice(0, 2)).join(' ') : artefacts.length}
            </text>
          )}
        </g>
      )}
      {glyphs && temple && (
        <g>
          <circle cx={cx - r - 0.6} cy={cy + r} r={2.5} fill={RELIGION_COLOUR[temple.religion]} stroke="#0b0f17" strokeWidth={0.35} />
          <ReligionSign religion={temple.religion} cx={cx - r - 0.6} cy={cy + r} size={3.5} back={RELIGION_COLOUR[temple.religion]} />
          {detail === 'close' && (
            <text x={cx - r - 0.6} y={cy + r + 4.6} textAnchor="middle" fontSize={2.2} fontWeight={700} fill="#fef3c7" stroke="#0b0f17" strokeWidth={0.25} paintOrder="stroke">
              {religionName(temple.religion)}
            </text>
          )}
        </g>
      )}
      {detail === 'close' && st.fort && (
        <text x={cx} y={cy - r - 1.4} textAnchor="middle" fontSize={2.4} fontWeight={700} fill="#e5e7eb">
          fort
        </text>
      )}
    </g>
  )
}

/** A fort as a round icon: a grey disc with a crenellated tower (Lior, 17 Dec 2026), for compact site rows. */
export function FortIcon({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  const u = r / 10
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill="#cbd5e1" stroke="#0b0f17" strokeWidth={r * 0.14} />
      <path
        transform={`translate(${cx - 6 * u} ${cy - 6.5 * u}) scale(${u})`}
        d="M0 0h2.4v2h2.4V0h2.4v2h2.4V0H12v4.6h-1.2V13H1.2V4.6H0z"
        fill="#0b0f17"
      />
      <path transform={`translate(${cx - 1.4 * u} ${cy + 1.8 * u}) scale(${u})`} d="M0 4.7V1.4a1.4 1.4 0 0 1 2.8 0v3.3z" fill="#cbd5e1" />
    </g>
  )
}

/** Disorder in the Contents rows: red, so it stands out (Lior, 19 Dec 2026). */
const DISORDER_RED = '#ef4444'

/**
 * What stands in an area as a compact row of icons, `h` high and centred on
 * (cx, cy): the city ring with its value (★ a capital, dashed red when
 * disordered, so disorder stands out in Contents: Lior, 19 Dec 2026), the round fort, the temple disc with its religion's sign and
 * the artefacts' diamond — the same pieces the map draws (Site), for the grid
 * map's Contents squares (Lior, 17 Dec 2026) — and first of all what the map
 * prints there: grain, oil and holy sites (./landMarks.tsx). Smaller when it
 * would run past `max`. Returns null when there's nothing to show.
 */
export function SiteRow({ g, area, cx, cy, h: full, max = Infinity, layers }: { g: GameData; area: MapArea; cx: number; cy: number; h: number; max?: number; layers: Layers }): ReactNode {
  const h = full * Math.min(1, max / siteRowWidth(g, area, full, layers))
  const { items, gap, width } = siteItems(g, area, cy, h, layers)
  if (!items.length) return null
  let x = cx - width / 2
  return (
    <g pointerEvents="none">
      {items.map((it) => {
        const el = it.draw(x)
        x += it.w + gap
        return el
      })}
    </g>
  )
}

/** How wide an area's SiteRow is at height `h`. */
export const siteRowWidth = (g: GameData, area: MapArea, h: number, layers: Layers): number => siteItems(g, area, 0, h, layers).width

/** The markers of a SiteRow, left to right: each one's width, and how it is drawn with its left edge at x. */
function siteItems(g: GameData, area: MapArea, cy: number, h: number, layers: Layers): { items: { w: number; draw: (x: number) => ReactNode }[]; gap: number; width: number } {
  const r = h / 2
  const gap = h * 0.25
  const items: { w: number; draw: (x: number) => ReactNode }[] = []
  const done = () => ({ items, gap, width: items.reduce((t, it) => t + it.w, 0) + gap * Math.max(0, items.length - 1) })
  const st = g.areas[area.id]
  // A little larger than the rest: they are looked for across the whole map.
  for (const mark of landMarks(g, area, layers)) items.push({ w: h * 1.2, draw: (x) => <LandMarkSign key={mark} mark={mark} cx={x + h * 0.6} cy={cy} size={h * 1.25} asleep={markAsleep(g, area, mark)} /> })
  if (!st) return done()
  const city = layers.cities && st.city > 0
  if (layers.cities || layers.sites) {
    const holder = st.heldBy && st.heldBy !== 'kingdom' ? g.empires[st.heldBy] : null
    const ring = st.disordered ? DISORDER_RED : holder ? unitColour(holder.counterSet) : '#e2e8f0'
    if (city) {
      const label = st.capitalOf ? `★${st.city}` : `${st.city}`
      const w = Math.max(h, label.length * h * 0.6 + h * 0.35)
      items.push({
        w,
        draw: (x) => (
          <g key="city">
            <rect x={x} y={cy - r} width={w} height={h} rx={r} fill="#0f172a" fillOpacity={0.75} stroke={ring} strokeWidth={h * 0.11} strokeDasharray={st.disordered ? `${h * 0.25} ${h * 0.18}` : undefined} />
            <text x={x + w / 2} y={cy + h * 0.29} textAnchor="middle" fontSize={h * 0.78} fontWeight={700} fill={st.capitalOf ? '#fde047' : st.disordered ? '#fca5a5' : '#fff'}>
              {label}
            </text>
          </g>
        ),
      })
    } else if (layers.sites && st.disordered) {
      items.push({ w: h * 0.8, draw: (x) => <circle key="dis" cx={x + h * 0.4} cy={cy} r={h * 0.34} fill="none" stroke={DISORDER_RED} strokeWidth={h * 0.11} strokeDasharray={`${h * 0.2} ${h * 0.15}`} /> })
    }
    if (layers.sites && st.fort) items.push({ w: h, draw: (x) => <FortIcon key="fort" cx={x + r} cy={cy} r={r} /> })
  }
  if (layers.artefacts) {
    const temple = st.temple
    if (temple) {
      items.push({
        w: h,
        draw: (x) => (
          <g key="temple">
            <circle cx={x + r} cy={cy} r={r} fill={RELIGION_COLOUR[temple.religion]} stroke="#0b0f17" strokeWidth={h * 0.07} />
            <ReligionSign religion={temple.religion} cx={x + r} cy={cy} size={h * 0.7} back={RELIGION_COLOUR[temple.religion]} />
          </g>
        ),
      })
    }
    if (st.artefacts.length) {
      const n = st.artefacts.length
      const w = n > 1 ? h * 1.45 : h * 0.8
      items.push({
        w,
        draw: (x) => (
          <g key="art">
            <path d={`M${x + h * 0.4} ${cy - r}l${h * 0.4} ${r}l${-h * 0.4} ${r}l${-h * 0.4} ${-r}z`} fill={ARTEFACT_COLOUR[ARTEFACT_BY_ID[st.artefacts[0].id]?.colour ?? 'green'] ?? '#34d399'} stroke="#0b0f17" strokeWidth={h * 0.07} />
            {n > 1 && (
              <text x={x + h * 0.88} y={cy + h * 0.3} fontSize={h * 0.75} fontWeight={800} fill="#ecfdf5" stroke="#0b0f17" strokeWidth={h * 0.08} paintOrder="stroke">
                {n}
              </text>
            )}
          </g>
        ),
      })
    }
  }
  return done()
}

/**
 * An own stack fanned out: its counters grouped by type with counts, and its
 * leaders — drawn above the token on hover, pinned while the area is
 * selected or "Show my stacks open" is on.
 */
export function StackFan({ s, x, y }: { s: StackInfo; x: number; y: number }) {
  const groups = stackContents(s.units)
  const w = 11
  const width = Math.max(groups.length * w + s.leaders.length * 8, 12) + 2
  const left = x - width / 2
  return (
    <g pointerEvents="none">
      <rect x={left} y={y - 15} width={width} height={14} rx={1.6} fill="#020617" fillOpacity={0.88} stroke={s.colour} strokeWidth={0.5} />
      {groups.map((gr, i) => {
        const t = UNIT_TYPE[gr.type]
        const gx = left + 1 + i * w
        const stats = statsOf(s.units.find((u) => u.type === gr.type)!)
        return (
          <g key={gr.type}>
            <Painted colour={s.colour} step={STRIPE}>{(paint) => <rect x={gx + 1} y={y - 14} width={9} height={9} rx={1} fill={paint} stroke="#0b0f17" strokeWidth={0.4} />}</Painted>
            {t ? (
              <UnitGlyph type={gr.type} x={gx + 2.8} y={y - 13.5} size={5.4} fill={s.colour} ink={ink(s.colour)} />
            ) : (
              <text x={gx + 5.5} y={y - 8.2} textAnchor="middle" fontSize={4.4} fill={ink(s.colour)}>
                ?
              </text>
            )}
            <text x={gx + 5.5} y={y - 5.8} textAnchor="middle" fontSize={2.3} fontWeight={800} fill={ink(s.colour)}>
              {stats.front}·{stats.support}
            </text>
            <text x={gx + 5.5} y={y - 2.2} textAnchor="middle" fontSize={2.6} fontWeight={700} fill="#f8fafc">
              {(t?.name ?? gr.type).slice(0, 7)}
              {gr.count > 1 ? ` ×${gr.count}` : ''}
            </text>
          </g>
        )
      })}
      {s.leaders.map((l, i) => (
        <g key={l.id}>
          <LeaderCounter leader={l} x={left + 1 + groups.length * w + i * 8 + 0.5} y={y - 13.5} size={7} detail="close" />
          <text x={left + 1 + groups.length * w + 4 + i * 8} y={y - 2.2} textAnchor="middle" fontSize={2.3} fill={l.named ? '#bfdbfe' : '#d1d5db'}>
            {l.named ? l.name.slice(0, 8) : 'leader'}
          </text>
        </g>
      ))}
    </g>
  )
}

/** Another player's stack on hover: its top counter, height and leaders — never the rest. */
export function StackPeek({ s, x, y }: { s: StackInfo; x: number; y: number }) {
  const text = stackSummary(s)
  const width = text.length * 2.05 + 4
  return (
    <g pointerEvents="none">
      <rect x={x - width / 2} y={y - 7.5} width={width} height={6} rx={1.5} fill="#020617" fillOpacity={0.9} stroke={s.colour} strokeWidth={0.5} />
      <text x={x} y={y - 3.3} textAnchor="middle" fontSize={3.4} fill="#f8fafc">
        {text}
      </text>
    </g>
  )
}

/** Homeland areas: a dotted inner edge in the empire's colour. */
export function homelandsOf(g: GameData): { area: AreaId; colour: string; name: string }[] {
  return Object.values(g.empires)
    .filter((e) => e.homeland)
    .map((e) => ({ area: e.homeland!, colour: unitColour(e.counterSet), name: e.name }))
}
