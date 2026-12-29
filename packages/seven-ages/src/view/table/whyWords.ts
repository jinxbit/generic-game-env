// The words for why a computer player did something (../../ai/thoughts.ts),
// shared by the board's Why (./Why.tsx) and the lab's page of what each action
// did to the glory, so that both say the same thing the same way.
import { GOALS } from '../../ai/goals/index.ts'
import type { Change, Choice } from '../../ai/player.ts'

/** What each part of a position's worth is called, and how a rise and a fall in it read. */
const PARTS: Record<string, [name: string, more: string, less: string]> = {
  glory: ['Glory in hand', 'glory at once', 'glory lost at once'],
  harvests: ['Glory at the coming Harvests', 'more glory at the coming Harvests', 'less glory at the coming Harvests'],
  reach: ['Free areas in reach', 'having units beside free areas that its card scores', 'having fewer units beside free areas that its card scores'],
  approach: ['Nearer to scoring', 'getting nearer to places on its card', 'falling back from places on its card'],
  rivals: ['What rivals earn', 'less glory for its rivals', 'more glory for its rivals'],
  land: ['Land', 'more land', 'less land'],
  cities: ['Cities', 'bigger cities', 'smaller cities'],
  income: ['Income', 'more income', 'less income'],
  units: ['Units', 'a stronger army', 'a weaker army'],
  progress: ['Progress', 'more progress', 'less progress'],
  leaders: ['Leaders', 'more leaders', 'fewer leaders'],
  elites: ['Elite markers', 'better troops', 'fewer elite markers'],
  artefacts: ['Artefacts', 'more artefacts', 'fewer artefacts'],
  disorder: ['Disorder', 'less disorder', 'more disorder'],
  capital: ['Capital', 'a safer capital', 'a capital at risk'],
  money: ['Money', 'more money', 'the money it costs'],
  room: ['Room for another empire', 'room for another empire', 'no room for another empire'],
  cards: ['Cards in hand', 'more cards', 'fewer cards'],
  security: ['Threats', 'fewer threats', 'more threats'],
  opportunities: ['Opportunities', 'better chances to take land', 'chances used up'],
  runaway: ['Runaway empire', 'holds a runaway empire back', 'leaves a runaway empire to it'],
}
/** Its name, and how a rise and a fall in it read. */
export const named = (part: string) => PARTS[part] ?? [GOALS.find((x) => x.id === part)?.name ?? part, part, `less ${part}`]

const tenths = (n: number) => Math.round(10 * n) / 10
/** "+1.5", "−0.3", "0". */
export const signed = (n: number) => (tenths(n) === 0 ? '0' : tenths(n) > 0 ? `+${tenths(n)}` : `−${-tenths(n)}`)
/** "a, b and c". */
export const list = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0])

/** What it expected, in a sentence. */
export function sentence({ options, because, secret }: Choice): string {
  const worth = options.filter((o) => o.chosen).reduce((n, o) => n + o.worth, 0)
  const [first, second] = options.filter((o) => !o.chosen)
  // Only the choice of markers goes past a better option: there is one of each to go round.
  const shared = secret && first && first.worth - worth >= 0.1 ? ' Its markers go round all its empires, so this one didn’t get the action worth most to it.' : ''
  if (worth < 0.05 && !shared) return first && first.worth >= 0.05 ? 'It took what was left to it.' : 'It saw nothing to gain here.'
  const total = because.reduce((n, c) => n + Math.max(0, c.glory), 0)
  const gains = because.filter((c) => c.glory > 0 && c.glory >= total / 5).slice(0, 3)
  const costs = because.filter((c) => c.glory <= -total / 5).slice(0, 2)
  const words = (cs: Change[], up: boolean) => list(cs.map((c) => named(c.part)[up ? 1 : 2]))
  const why = gains.length ? `, for ${words(gains, true)}${costs.length ? `, against ${words(costs, false)}` : ''}` : ''
  const close = first && options.filter((o) => o.chosen).length === 1 && worth - first.worth < 0.1 * worth && worth >= first.worth
  return `It expected ${signed(worth)} glory${why}.${shared}${close ? ` It was a close choice${second && worth - second.worth < 0.1 * worth ? ' between several' : ''}.` : ''}`
}
