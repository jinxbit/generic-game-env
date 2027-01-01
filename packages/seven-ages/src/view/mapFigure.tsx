// A figure on an area of the map: what the Income, Development, Strength and
// Battles modes write there (./table/valueModes.tsx, ./table/battleMap.tsx), in the units' place. A counter in
// the holder's colour with the number, and beside it, dark, a second one with
// its sign: a shield (what defending there adds) or a blue artefact's diamond.
// Drawn the same on the outlined map, the grid and the globe, each giving the
// height that suits it.

import { ink } from './MapPieces.tsx'
import { stripesOf } from './counterStripes.tsx'

export interface MapFigure {
  text: string
  /** The holder's colour. */
  colour: string
  /** The second number and its sign. */
  extra?: { sign: 'shield' | 'blue'; text: string }
}

/** A bold digit's width as a share of the figure's height. */
const DIGIT = 0.44
const PAD = 0.24
const SIGN = 0.62

const textWidth = (s: string) => s.length * DIGIT

/** How wide a figure `h` high is. */
export function figureWidth(f: MapFigure, h: number): number {
  return h * (textWidth(f.text) + PAD * 2 + (f.extra ? textWidth(f.extra.text) + SIGN + PAD * 2 : 0))
}

/** The figure centred on `cx`, its top at `y`; smaller where `max` leaves less room. */
export function Figure({ f, cx, y, h: wanted, max = Infinity }: { f: MapFigure; cx: number; y: number; h: number; max?: number }) {
  const h = wanted * Math.min(1, max / figureWidth(f, wanted))
  const w = figureWidth(f, h)
  const [x, top] = [cx - w / 2, y + (wanted - h) / 2]
  // Dark ink on a striped set's darker stripe, flat: too small for stripes under a number.
  const fill = stripesOf(f.colour)?.under ?? f.colour
  const first = h * (textWidth(f.text) + PAD * 2)
  const base = top + h * 0.76
  const text = { fontSize: h * 0.74, fontWeight: 800, textAnchor: 'middle' as const }
  const sx = x + first + h * (PAD + SIGN / 2 - 0.05)
  const sy = top + h / 2
  const s = h * 0.28
  return (
    <g data-figure={f.text} data-extra={f.extra?.text}>
      <rect x={x} y={top} width={w} height={h} rx={h * 0.22} fill="#0b0f17" />
      <rect x={x} y={top} width={first} height={h} rx={h * 0.22} fill={fill} />
      <rect x={x} y={top} width={w} height={h} rx={h * 0.22} fill="none" stroke="#0b0f17" strokeWidth={h * 0.07} />
      <text x={x + first / 2} y={base} fill={stripesOf(f.colour) ? '#111' : ink(f.colour)} {...text}>
        {f.text}
      </text>
      {f.extra && (
        <>
          {f.extra.sign === 'shield' ? (
            <path d={`M${sx - s} ${sy - s} H${sx + s} V${sy} Q${sx + s} ${sy + s * 0.9} ${sx} ${sy + s * 1.3} Q${sx - s} ${sy + s * 0.9} ${sx - s} ${sy} Z`} fill="#cbd5e1" />
          ) : (
            <path d={`M${sx} ${sy - s * 1.15} L${sx + s * 1.15} ${sy} L${sx} ${sy + s * 1.15} L${sx - s * 1.15} ${sy} Z`} fill="#60a5fa" />
          )}
          <text x={x + first + h * (PAD + SIGN + textWidth(f.extra.text) / 2)} y={base} fill="#f8fafc" {...text}>
            {f.extra.text}
          </text>
        </>
      )}
    </g>
  )
}
