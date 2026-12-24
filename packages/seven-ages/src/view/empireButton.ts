// The look of a button that picks an empire: filled with that empire's colour
// (its counters', as on the map), so the choice is read by colour before it is
// read by name (Lior, 23 Dec 2026). The name is written in whichever of dark
// and white stands out more on it. Picked: an amber ring set off from the
// button, which shows on a yellow or orange empire too. Not pressable: greyed,
// faded, with a dashed edge, since a dark colour alone could pass for "off".
//
// Text inside at less than full strength, and coloured tags, must bring their
// own solid background: the fill can be anything from pale pink to dark green.

import type { AreaId, GameData } from '../types.ts'
import { KINGDOM_FILL, unitColour } from './Board.tsx'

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
export const inkOn = (fill: string) => (contrast(fill, DARK) >= contrast(fill, '#ffffff') ? DARK : '#ffffff')

/** Class and style of a button that picks the empire with this counter set; `on` = picked. The caller adds the size (padding, text). */
export function empireButton(counterSet: string, on = false): { className: string; style: { background: string; color: string } } {
  return filled(unitColour(counterSet), on)
}

/** The same look for a button that names an area, by who holds it (Lior, 24 Dec 2026): its empire's colour, the political map's grey for a neutral kingdom; null where nobody does, for the caller's plain look. */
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
    style: { background: fill, color: inkOn(fill) },
  }
}
