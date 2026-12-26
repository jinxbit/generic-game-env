// The unit icons of the maps, the counters and the grid map's Contents mode: the weapon, machine or animal
// each unit type is named for, one flat shape that still reads at 14 px (Lior
// chose the "weapons" style, 15 Dec 2026). Drawn for this game, so no licence
// or credit goes with them.
//
// Each icon is SVG markup on a 32-unit square, drawn in the ink colour; `k` is
// the counter's own colour, for cut-outs, and `i` the ink, for strokes. Both
// come from the fixed counter palette, never from player input, which is what
// makes the inner HTML below safe.

import { memo } from 'react'
import { Painted, stripesOf } from './counterStripes.tsx'

type Draw = (k: string, i: string) => string

const wheel = (x: number, y: number, r: number, k: string) => `<circle cx="${x}" cy="${y}" r="${r + 1.5}" fill="${k}"/><circle cx="${x}" cy="${y}" r="${r}"/><circle cx="${x}" cy="${y}" r="${r * 0.36}" fill="${k}"/>`

/** A wooden wheel: ring, hub and spokes. */
const spoked = (x: number, y: number, r: number, i: string, k: string) =>
  `<circle cx="${x}" cy="${y}" r="${r + 1.3}" fill="${k}"/><circle cx="${x}" cy="${y}" r="${r - 1.1}" fill="none" stroke="${i}" stroke-width="2.2"/><path d="M${x - r + 1} ${y}h${2 * r - 2}M${x} ${y - r + 1}v${2 * r - 2}" stroke="${i}" stroke-width="1.6"/><circle cx="${x}" cy="${y}" r="${r * 0.24}"/>`

/** A horse's head, for light horse and (smaller) the mounted archers and guns. */
const horse = (k: string) => `<path d="M4 32C2.5 20 5 9 13.5 4.5L14-.5l4.2 4C23 5.5 26.5 11 30.5 17c1.3 2.7-.8 5.6-3.7 5L23.5 20.3c-2 .5-4 .2-5.7-.4C18 24 22 27 22 32z"/><circle cx="19.5" cy="10.5" r="1.5" fill="${k}"/>`

/** One blade of the radiation sign, centred on angle `a`. */
const blade = (a: number) => {
  const at = (r: number, deg: number) => `${(16 + r * Math.cos((deg * Math.PI) / 180)).toFixed(2)} ${(16 + r * Math.sin((deg * Math.PI) / 180)).toFixed(2)}`
  return `<path d="M${at(6, a - 30)}L${at(17, a - 30)}A17 17 0 0 1 ${at(17, a + 30)}L${at(6, a + 30)}A6 6 0 0 0 ${at(6, a - 30)}z"/>`
}

/** By unit type id (data/units.ts UNIT_TYPES). */
export const UNIT_ICONS: Record<string, Draw> = {
  spear: () => `<g transform="rotate(42 16 16)"><path d="M14.7 10h2.6v23h-2.6z"/><path d="M16-3.5c4 4.5 5 9 2.2 13.5h-4.4C11 5.5 12 1 16-3.5z"/><path d="M12.8 11h6.4v2.2h-6.4z"/></g>`,
  sword: () => `<g transform="rotate(42 16 16)"><path d="M16-3l3.3 4.5V19h-6.6V1.5z"/><path d="M8.5 19.8h15v3.2h-15z"/><path d="M14.4 23h3.2v5.5h-3.2z"/><circle cx="16" cy="30.5" r="2.7"/></g>`,
  rifle: () => `<g transform="rotate(-38 16 16)"><path d="M13 12.8h21v2.2H13z"/><path d="M-2 15.5L8 12.5h18v4.8H13.5l-2.5 1.5L-1 23.5z"/><path d="M11.5 17.5h1.8v2.7h3.2v-2.7h1.6v4.3h-6.6z"/><path d="M12.5 9.8h2.2v3h-2.2z"/><path d="M30 10.5h1.8v3H30z"/></g>`,
  motorised: (k) => `<path d="M1 8.5q8.5-3 17 0V22H1z"/><path d="M19.5 11h6l3.5 5.5 2 1V22H19.5z"/><path d="M21.5 13h3.2l2 3.5h-5.2z" fill="${k}"/><path d="M6.3 8v10.5M12.5 8v10.5" stroke="${k}" stroke-width="1.1"/>${wheel(7.5, 23.5, 3.8, k)}${wheel(24.5, 23.5, 3.8, k)}`,
  archer: (_k, i) => `<g transform="rotate(-45 16 16)"><path d="M15 -1C26 5 26 27 15 33" fill="none" stroke="${i}" stroke-width="3"/><path d="M15-1L10 16l5 17" fill="none" stroke="${i}" stroke-width="1.2"/><path d="M4 14.9h24v2.2H4z"/><path d="M34 16l-8-4v8z"/><path d="M0 12.5h4.5l3 3.5-3 3.5H0L3 16z"/></g>`,
  catapult: (k, i) => `<path d="M1 21h30v3.5H1z"/><path d="M15.5 21L20 8.5l3 1L19.5 21zM28 21l-6.5-11 2.5-1.5L31 21z"/><path d="M24 20.5L7 6.5" stroke="${i}" stroke-width="2.8"/><path d="M1.5 5.5C1 11 8 13 10.5 8.5z"/><circle cx="6.5" cy="3" r="3.8"/>${wheel(7, 26.5, 3.6, k)}${wheel(25, 26.5, 3.6, k)}`,
  cannon: (k, i) => `<g transform="rotate(-20 14 14)"><path d="M3 9.5L29 11v7L3 19.5Q0 14.5 3 9.5z"/><path d="M28 9.5h3.5v10H28z"/><circle cx="-.5" cy="14.5" r="2.2"/></g><path d="M14 18L0 29.5h6L18 22z"/>${spoked(16, 22, 7.5, i, k)}`,
  artillery: (k) => `<g transform="rotate(-33 13 19)"><path d="M12 17.3h26v2.6H12z"/><path d="M6 15.5h17v6H6z"/><path d="M34 16.3h4v4.6h-4z"/></g><path d="M16 8.5l3.5-.5 2 17h-4z" stroke="${k}" stroke-width=".9"/><path d="M14 22L-1.5 29.5l1 2L16 26z"/>${wheel(15.5, 25, 5, k)}`,
  knight: (k) => `<path d="M17.5 5C16-2 25-4 31 1c-5-.5-8 2-9 5z"/><path d="M6 10C6 3 26 3 26 10l1 14.5Q22 32 16 32T5 24.5z"/><path d="M6.5 12.8h8.3v2.6H6.5zM17.2 12.8h8.3v2.6h-8.3z" fill="${k}"/><path d="M15.3 5h1.4v26h-1.4z" fill="${k}"/><circle cx="10" cy="21" r="1.2" fill="${k}"/><circle cx="10" cy="25" r="1.2" fill="${k}"/><circle cx="22" cy="21" r="1.2" fill="${k}"/><circle cx="22" cy="25" r="1.2" fill="${k}"/>`,
  chariot: (k, i) => `<path d="M1 6.5q5-2.5 7 1l1 6.5h11.5V21H3.5z"/><path d="M17 18.5C24 20 26 14 33 13.5" fill="none" stroke="${i}" stroke-width="2.4"/><path d="M31 8.5h2.5v9.5H31z"/>${spoked(12, 22.5, 8, i, k)}`,
  ltHorse: (k) => horse(k),
  hsArcher: (k, i) => `<g transform="translate(-3.5 4.5) scale(.82)">${horse(k)}</g><g fill="none"><path d="M19-1C34 1 36 20 26.5 31" stroke="${k}" stroke-width="5.5"/><path d="M19-.5C33 2 35 19 26.5 31" stroke="${i}" stroke-width="2.7"/><path d="M19-.5L26.5 31" stroke="${k}" stroke-width="3.5"/><path d="M19-.5L26.5 31" stroke="${i}" stroke-width="1.2"/></g>`,
  horseArtillery: (k, i) => `<g transform="translate(-3 -2) scale(.8)">${horse(k)}</g><g transform="rotate(-16 20 22)"><path d="M8 17h25.5v9H8z" fill="${k}"/><path d="M10 18.3L32 19v5.5L10 25.5Q8 22 10 18.3z"/><path d="M31 17.8h3v7.9h-3z"/></g>${spoked(19, 26, 5.8, i, k)}`,
  tank: (k) => `<path d="M9.5 7.5h10.5l2.5 6.5H7.5z"/><path d="M20 8.8h14v2.5H20z"/><path d="M1 14.5h28l2 4H0z"/><path d="M4.5 19.5h22q5 0 5 4.5t-5 4.5h-22q-5 0-5-4.5t5-4.5z"/>${[5, 11.8, 18.8, 25.6].map((x) => `<circle cx="${x}" cy="24" r="2.2" fill="${k}"/>`).join('')}`,
  galley: (k, i) => `<path d="M14.8 1h2.4v19h-2.4z"/><path d="M6.5 3.5h19q-2.5 6 0 12h-19q2.5-6 0-12z"/><path d="M-1 19.5h27l3-5.5q4.5 1.5 2 6.5l3.5 2.5-5.5 1Q27 26.5 23 26.5H6Q0 26 -1 19.5z"/><path d="M7 24l-3.5 8M12.5 24L9 32M18 24l-3.5 8M23.5 24L20 32" stroke="${i}" stroke-width="1.7"/><path d="M4 22h19" stroke="${k}" stroke-width="1"/>`,
  shipOfTheLine: (k) => `<path d="M6.5-1H8v22H6.5zM15.2-3h1.6v24h-1.6zM24-1h1.5v22H24z"/><path d="M4 1h6.5l1 6.5H3zM3 8.7h8.5l1 8H2zM13-1h6l1 7.5h-8zM12 8h8l1 8.7H11zM21.5 1H28l1 6.5h-8.5zM20.5 8.7H29l1 8H19.5z"/><path d="M-2 17.5l4 1.5h26l6-3-3.5 12q-1 2-4 2H4Q0 30-2 17.5z"/><path d="M3 22.5h25M4 26h23" stroke="${k}" stroke-width="1.7" stroke-dasharray="2 2"/>`,
  cruiser: () => `<path d="M-2 19h36l-3.5 8.5H2z"/><path d="M8 14.5h15V19H8z"/><path d="M17.5 9.5h5v5h-5z"/><path d="M11 5.5h4v9h-4z"/><path d="M10.5 5C6 5 6 1 1-1c6-1.5 12 1 14 6z"/><path d="M20 3h1.4v7H20z"/><path d="M25 15.5h4V19h-4z"/><path d="M28 15.8h5.5v1.5H28z"/>`,
  battleship: (k) => `<path d="M-2.5 20h37l-4 9H2z"/><path d="M11.5 13h9.5v7h-9.5z"/><path d="M13 6.5h6.5V13H13z"/><path d="M15.2 2h2v5h-2zM11 1h10.5v2.4H11z"/><path d="M22 14.5h6.5V20H22zM4 14.5h6.5V20H4z"/><path d="M27 13.6l7-3 .8 1.9-7 3zM5.5 13.6l-7-3-.8 1.9 7 3z"/><path d="M4 24h24" stroke="${k}" stroke-width="1.3"/>`,
  fighter: (k) => `<g transform="rotate(42 16 16)"><path d="M16-3q2.7 3 2.7 10L33 14v4.5l-14.4-1L17.8 27h-3.6l-.8-9.5L-1 18.5V14L13.3 7q0-7 2.7-10z"/><path d="M9 28.5l7-4 7 4V31H9z"/><path d="M14.8 7.5q1.2-2 2.4 0V12h-2.4z" fill="${k}"/></g>`,
  bomber: (k) => `<path d="M16-2.5q3 2 3 8V10L34.5 15v4L19 18l-1 8 5.5 2.5V31h-15v-2.5L14 26l-1-8-15.5 1v-4L13 10V5.5q0-6 3-8z"/><path d="M3 9h3.4v7H3zM8.3 7.5h3.4v7H8.3zM20.3 7.5h3.4v7h-3.4zM25.6 9H29v7h-3.4z"/><path d="M14.3 2q1.7-1.5 3.4 0v2.5h-3.4z" fill="${k}"/>`,
  elephant: (k, i) => `<path d="M1 29V15C1 7 8 5 15 5.5 19 1.5 29 3 30 11v13.5q0 2 2 2v3.2c-4 .6-5.5-1.7-5.5-5V19l-3-.5V29h-6v-6.5H8V29z"/><path d="M16 8q6-.5 6 5.5t-4 5q-3.5-2-3-6" fill="none" stroke="${k}" stroke-width="1.4"/><circle cx="25.5" cy="9.5" r="1.2" fill="${k}"/><path d="M23.5 17.5q2 4.5 7.5 3" fill="none" stroke="${k}" stroke-width="3.6"/><path d="M23 16.5q2 5 8.5 3.5" fill="none" stroke="${i}" stroke-width="1.8"/>`,
  nuke: () => `${blade(-150)}${blade(-30)}${blade(90)}<circle cx="16" cy="16" r="3.6"/>`,
  starwars: (k, i) => `<g transform="rotate(-35 15 12)"><path d="M11 6.5h8v11h-8z"/><path d="M-4 7.5H8.5v9H-4zM21.5 7.5H34v9H21.5z"/><path d="M8 11h14v2H8z"/><path d="M0 7.5v9M4.3 7.5v9M25.7 7.5v9M30 7.5v9" stroke="${k}" stroke-width="1"/><path d="M12 18.5h6l1.5 3h-9z"/></g><path d="M21 22l9.5 11" stroke="${i}" stroke-width="2.6" stroke-dasharray="4.5 1.8"/>`,
}

/** What can be built besides units, drawn the same way: a fort, a crenellated tower with a gate (Lior, 15 Dec 2026). */
export const SITE_ICONS: Record<string, Draw> = {
  fort: (k) => `<path d="M4 30V8h5v4h4V8h6v4h4V8h5v22z"/><path d="M12.5 30v-7q3.5-4.5 7 0v7z" fill="${k}"/><path d="M9 16h3v4H9zM20 16h3v4h-3z" fill="${k}"/>`,
}

/** The icon itself. On a striped counter its cut-outs are the light stripes' colour, and so is a rim round it that keeps the stripes from running into the shape. */
function Drawing({ type, fill, ink }: { type: string; fill: string; ink: string }) {
  const light = stripesOf(fill)?.light
  const draw = UNIT_ICONS[type] ?? SITE_ICONS[type]
  if (!draw) return null
  return (
    <>
      {light && (
        // Kept inside the counter: some shapes reach its edge.
        <svg x={-2} y={-2} width={36} height={36} viewBox="-2 -2 36 36">
          <g fill={light} stroke={light} strokeWidth={4} strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: draw(light, light) }} />
        </svg>
      )}
      <g fill={ink} dangerouslySetInnerHTML={{ __html: draw(light ?? fill, ink) }} />
    </>
  )
}

/**
 * A unit type's icon on a chip in the counter colour, `size` wide and high, its corner at (x, y).
 * With a `count` above 1, how many there are sits on the icon itself as a round
 * badge on its bottom-right corner, rather than as text beside it (Lior, 20 Dec 2026).
 * The badge reaches a little past the chip, so the svg doesn't clip it.
 * With `more`, it is the top counter of someone else's stack: drawn as a pile, that many
 * counters under it on a "+8" badge (Lior, 25 Dec 2026; the plus says they needn't be the same unit).
 */
export const UnitIcon = memo(function UnitIcon({ type, x, y, size, fill, ink, count, more }: { type: string; x: number; y: number; size: number; fill: string; ink: string; count?: number; more?: number }) {
  return (
    <svg x={x} y={y} width={size} height={size} viewBox="-4 -4 40 40" overflow="visible" data-unit-icon={type}>
      <Painted colour={fill} step={19}>
        {(paint) => (
          <>
            {more ? [8, 4].map((d) => <rect key={d} x={-3 + d} y={-3 - d} width={38} height={38} rx={5} fill={paint} stroke="#d1d5db" strokeWidth={1.5} />) : null}
            <rect x={-3} y={-3} width={38} height={38} rx={5} fill={paint} stroke={more ? '#d1d5db' : '#0b0f17'} strokeWidth={more ? 1.5 : 2} />
          </>
        )}
      </Painted>
      <Drawing type={type} fill={fill} ink={ink} />
      {count !== undefined && count > 1 && <CountBadge count={count} />}
      {more ? <CountBadge count={more} plus /> : null}
    </svg>
  )
})

/** The count badge of UnitIcon, in its 40-unit viewBox: white on near-black, wider for two digits. */
function CountBadge({ count, plus = false }: { count: number; plus?: boolean }) {
  const text = `${plus ? '+' : ''}${count}`
  const r = 13
  const w = text.length > 1 ? 2 * r + 9 * (text.length - 1) : 2 * r
  // Centred on the right edge, a little above the bottom, so it hangs past the
  // chip sideways (where the layouts leave room) more than downwards.
  const cx = plus ? 41 : 35 // Further out when wider, clear of the icon.
  const cy = 30
  return (
    <g data-unit-count={plus ? undefined : count} data-units-more={plus ? count : undefined}>
      <rect x={cx - w / 2} y={cy - r} width={w} height={2 * r} rx={r} fill="#0b0f17" stroke="#f9fafb" strokeWidth={2} />
      <text x={cx} y={cy + 7.5} textAnchor="middle" fontSize={22} fontWeight={800} fill="#f9fafb">
        {text}
      </text>
    </g>
  )
}

/**
 * A unit type's icon alone, for a counter that draws its own background (`fill`
 * its colour, for the cut-outs). Every counter uses these rather than emoji,
 * which each device draws in its own style (Lior, 17 Dec 2026).
 */
export const UnitGlyph = memo(function UnitGlyph({ type, x, y, size, fill, ink }: { type: string; x: number; y: number; size: number; fill: string; ink: string }) {
  return (
    <svg x={x} y={y} width={size} height={size} viewBox="-4 -4 40 40" data-unit-icon={type}>
      <Drawing type={type} fill={fill} ink={ink} />
    </svg>
  )
})
