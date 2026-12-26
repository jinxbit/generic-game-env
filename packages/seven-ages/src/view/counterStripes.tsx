// How a striped counter set looks. An empire's counters are light, striped or
// dark (data/units.ts), and the striped set used to be drawn as one flat shade
// between the other two, so nothing said which one it was, and red's was all
// but its dark one (Lior, 26 Dec 2026: "very difficult to tell which one is
// the striped color"). It is now really striped, light and dark, wherever an
// empire's colour shows: swatches, side bands, counters, realms and outlines.
//
// Everything passes an empire's colour round as one hex value (Board.tsx
// unitColour), so that value is also how a drawing finds out that it stands
// for stripes: `stripesOf` knows the striped sets' values and answers null for
// any other colour. Only lines too thin for stripes keep the flat shade.
//
// The stripes lean the other way from the hatching of neutral kingdoms and of
// an empire's seas (Board.tsx), so a realm in stripes isn't taken for either.

import { useId, type ReactNode } from 'react'
import { COLOUR_HEX, COLOURS } from '../data/units.ts'

export interface Stripes {
  light: string
  /** The dark set's colour: the clearest stripes, where nothing is written on them. */
  dark: string
  /** Less dark, for stripes that carry an icon or text in dark ink. */
  under: string
}

/** Each colour's `under`: dark ink reads on it (counterStripes.test.ts), and it stands off from the light set's colour. */
const UNDER: Record<(typeof COLOURS)[number], string> = { red: '#f43f5e', orange: '#ea580c', brown: '#b07a3a', blue: '#3b82f6', green: '#16a34a', grey: '#8b929e', purple: '#a855f7' }

const STRIPES = new Map<string, Stripes>(COLOURS.map((c) => [COLOUR_HEX[c].striped, { light: COLOUR_HEX[c].light, dark: COLOUR_HEX[c].dark, under: UNDER[c] }]))

/** The stripes a striped counter set's colour stands for; null for any other colour. */
export const stripesOf = (colour: string): Stripes | null => STRIPES.get(colour) ?? null

const css = (a: string, b: string, width: number) => `repeating-linear-gradient(45deg, ${a} 0 ${width}px, ${b} ${width}px ${width * 2}px)`

/** An empire's colour as a CSS background, for a swatch or band with nothing written on it. */
export function swatch(colour: string): string {
  const s = stripesOf(colour)
  return s ? css(s.dark, s.light, 2.5) : colour
}

/** The same behind text, which is written in `inkOn` (dark on any stripes). */
export function fillUnderText(colour: string, width = 5): string {
  const s = stripesOf(colour)
  return s ? css(s.under, s.light, width) : colour
}

export interface StripeLook {
  colour: string
  /** Across a light and a dark stripe. */
  step: number
  /** The clearest stripes, where nothing is written on them. */
  strong?: boolean
  /** Standing up: for a graph stretched to its box, where slanted ones would smear and level ones look like more bands of it. */
  upright?: boolean
}

/** An SVG paint for a striped set: `step` across a light and a dark stripe, in the drawing's units, so neighbouring shapes run on into each other. Refer to it by `id`; nothing for a flat colour. */
export function StripePaint({ id, colour, step, strong = false, upright = false }: StripeLook & { id: string }) {
  const s = stripesOf(colour)
  if (!s) return null
  const [a, b] = [strong ? s.dark : s.under, s.light]
  const by = step * Math.SQRT1_2
  return (
    <linearGradient id={id} gradientUnits="userSpaceOnUse" {...(upright ? { x1: 0, y1: 0, x2: step, y2: 0 } : { x1: 0, y1: by, x2: by, y2: 0 })} spreadMethod="repeat">
      <stop offset={0} stopColor={a} />
      <stop offset={0.5} stopColor={a} />
      <stop offset={0.5} stopColor={b} />
      <stop offset={1} stopColor={b} />
    </linearGradient>
  )
}

/** What to paint with: the StripePaint of that id for a striped set, else the colour itself. */
export const paintOf = (colour: string, id: string) => (stripesOf(colour) ? `url(#${id})` : colour)

/** A counter or two in an empire's colour, drawn with the paint it is given; `step` as in StripePaint. */
export function Painted({ children, ...look }: StripeLook & { children: (paint: string) => ReactNode }) {
  const id = `stripes${useId().replace(/[^a-z0-9]/gi, '')}`
  return (
    <>
      <StripePaint id={id} {...look} />
      {children(paintOf(look.colour, id))}
    </>
  )
}
