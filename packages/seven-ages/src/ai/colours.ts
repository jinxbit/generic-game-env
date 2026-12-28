// The colours the computer player's empires wear: as near as can be to its own
// player colour, so that the map shows whose they are (Lior, 28 Dec 2026).
//
// Players have eight colours and the counters seven others, so some have no
// match (yellow, cyan, pink). A computer player that chooses early leaves a
// colour to whoever it suits better: yellow takes orange, unless an orange
// player is still to choose.

import { allowedCounterSets } from '../engine/start.ts'
import { availableColours } from '../engine/setup.ts'
import { COLOUR_HEX, parseCounterSet } from '../data/units.ts'
import { readingContext, type GameState } from '../rules.ts'
import type { PlayerId } from '../types.ts'

/** How much a difference in lightness counts beside one in hue: a dark and a light blue are both blue. */
const LIGHTNESS = 0.5

/** A #rrggbb colour in OKLab, where distances are about as large as they look; null for any other text. */
function oklab(hex: string): [number, number, number] | null {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return null
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

/** How unlike two colours look; 0 where one isn't a #rrggbb colour, so that nothing is preferred. */
function unlike(a: string, b: string): number {
  const [x, y] = [oklab(a), oklab(b)]
  return x && y ? Math.hypot(LIGHTNESS * (x[0] - y[0]), x[1] - y[1], x[2] - y[2]) : 0
}

const colourOf = (state: GameState, player: PlayerId): string => state.players.find((p) => p.id === player)?.color ?? ''

/** The counter colour to choose at the start: its share when every player still to choose gets the one that suits them best together. */
export function matchingColour(state: GameState, me: PlayerId): string | null {
  const { step } = state.game
  if (step.kind !== 'colour') return null
  const free = availableColours(readingContext(state))
  const waiting = [me, ...step.order.slice(step.order.indexOf(me) + 1)]
  const costs = waiting.map((p) => new Map(free.map((c) => [c, Math.min(...Object.values(COLOUR_HEX[c]).map((hex) => unlike(colourOf(state, p), hex)))])))
  let best: { total: number; mine: string | null } = { total: Infinity, mine: null }
  const share = (i: number, left: string[], mine: string | null, total: number): void => {
    if (total >= best.total) return
    if (i === waiting.length) best = { total, mine }
    else for (const c of left) share(i + 1, left.filter((x) => x !== c), mine ?? c, total + costs[i].get(c)!)
  }
  share(0, free, null, 0)
  return best.mine
}

/** The counter set for its next empire, of those it may use: the shade nearest its colour. The shades differ only by a point of strength here and there. */
export function matchingCounterSet(state: GameState, me: PlayerId): string | undefined {
  const mine = colourOf(state, me)
  const off = (set: string): number => {
    const { colour, shade } = parseCounterSet(set)
    return unlike(mine, COLOUR_HEX[colour][shade])
  }
  return allowedCounterSets(readingContext(state), me).sort((a, b) => off(a) - off(b))[0]
}
