// The look of a button that picks an empire: a plain dark button with a band of
// that empire's colour (its counters', as on the map) down its left side (Lior,
// 25 Dec 2026: "just as a band on the side"; filled buttons, as they were from
// 23 Dec, made lists hard to scan). Picked: amber, as any picked button. Not
// pressable: faded and grey, band included, with a dashed edge.
//
// A button that names an area (ownerButton) is still filled, with its holder's
// colour (in stripes for a striped set, ./counterStripes.tsx): its side band is the terrain (table/MoveTo.tsx). Its text is written
// in whichever of dark and white stands out more. Text on it at less than full
// strength, and coloured tags, must bring their own solid background: the fill
// can be anything from pale pink to dark green.

import type { CSSProperties } from 'react'
import type { AreaId, GameData } from '../types.ts'
import { KINGDOM_FILL, unitColour } from './Board.tsx'
import { fillUnderText, stripesOf, swatch } from './counterStripes.tsx'

const DARK = '#0b1220'

/** WCAG relative luminance of a #rrggbb colour. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** The contrast ratio of two #rrggbb colours (1 to 21). */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/** Dark or white, whichever reads better on `fill`. */
export const inkOn = (fill: string) => (stripesOf(fill) || contrast(fill, DARK) >= contrast(fill, '#ffffff') ? DARK : '#ffffff')

/** The band down the left side of an empire's button. A border can't be striped, so a striped set's is a clear one with the stripes behind it. */
export function empireBand(colour: string, width = 10): CSSProperties {
  if (!stripesOf(colour)) return { borderLeft: `${width}px solid ${colour}` }
  return { borderLeft: `${width}px solid transparent`, backgroundImage: swatch(colour), backgroundSize: `${width}px 100%`, backgroundRepeat: 'no-repeat', backgroundOrigin: 'border-box' }
}

/** Class and style of a button that picks the empire with this counter set; `on` = picked. The caller adds the size (padding, text). */
export function empireButton(counterSet: string, on = false): { className: string; style: CSSProperties } {
  return {
    className: `rounded border ${on ? 'border-amber-400 bg-amber-900/60 text-amber-100' : 'border-neutral-700 text-neutral-200 enabled:not-aria-disabled:hover:bg-neutral-800'} ${OFF}`,
    style: empireBand(unitColour(counterSet)),
  }
}

/** A button that names an area, filled by who holds it (Lior, 24 Dec 2026): its empire's colour, the political map's grey for a neutral kingdom; null where nobody does, for the caller's plain look. */
export function ownerButton(g: GameData, area: AreaId, on = false): ReturnType<typeof filled> | null {
  const holder = g.areas[area]?.heldBy
  if (!holder) return null
  if (holder === 'kingdom') return filled(KINGDOM_FILL, on)
  const set = g.empires[holder]?.counterSet
  return set ? filled(unitColour(set), on) : null
}

/** Not pressable: `disabled`, or `aria-disabled` for one that still opens its reason on a tap (table/WhyNot.tsx WhyNotButton). */
const OFF = 'disabled:cursor-not-allowed disabled:border-dashed disabled:opacity-40 disabled:grayscale aria-disabled:cursor-not-allowed aria-disabled:border-dashed aria-disabled:opacity-60 aria-disabled:grayscale'

function filled(fill: string, on: boolean): { className: string; style: { background: string; color: string } } {
  return {
    className: `rounded border border-white/40 font-semibold enabled:not-aria-disabled:hover:brightness-110 ${on ? 'ring-2 ring-amber-300 ring-offset-2 ring-offset-neutral-950' : ''} ${OFF}`,
    style: { background: fillUnderText(fill, 7), color: inkOn(fill) },
  }
}
