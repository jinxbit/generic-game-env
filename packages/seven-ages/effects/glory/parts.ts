// The shapes the Harvest's cases share. Almost every case is a position whose
// turn is played to its Harvest; what makes it a case is who gets what.

import { by, cardId, check, harvested, Name, nextTurn, ownerOf, play, until, world, type Check, type EffectCase, type Move, type ScriptStep, type Seat, type WorldSpec } from '../kit.ts'

/** The position of a case: Blue in Greece unless it says otherwise, and one plain action left in the turn. */
export type Position = Omit<WorldSpec, 'blue' | 'markers'> & Partial<Pick<WorldSpec, 'blue' | 'markers'>>

export const position = (o: Position) => world({ blue: { areas: ['greece'] }, markers: [['green', 'destiny']], ...o })

/** The turn is played to its Harvest, and the checks hold after it. */
export function harvest(id: string, title: string, covers: string[], start: Position, say: string, ...checks: Check[]): EffectCase {
  return { id, title, covers, start: () => position(start), script: [until(`The turn is played to its Harvest. ${say}`, nextTurn, ...checks)] }
}

/** Glory each empire took for one category or religion, in one check: `paid('cities', { red: 2, blue: 1, green: 0 })`. */
export const paid = (what: string, want: Record<string, number>): Check[] => Object.entries(want).map(([seat, n]) => harvested(seat, what, n))

/** All the glory of a seat's player from the last Harvest: what its empires took and what it bought. */
export const harvestTotal = (seat: Seat, n: number) => check(`${Name(seat)}’s player gets ${n} glory from this Harvest`, (s) => s.game.lastHarvest?.[ownerOf(s.game, seat)], n)
export const gloryIs = (seat: Seat, n: number) => check(`${Name(seat)}’s player has ${n} glory`, (s) => s.game.players[ownerOf(s.game, seat)].glory, n)

/** The turn is played until glory may be bought. */
export const toBuying = (...checks: Check[]): ScriptStep => until('The turn is played to its end. Before the Harvest is counted, glory may be bought.', (s) => s.game.step.kind === 'buyGlory', ...checks)
export const buyGlory = (seat: Seat, purchases: Record<string, number>): Move => by(seat, { type: 'BUY_GLORY', purchases })
/** The turn is played to the start of its Harvest, where its cards are played. */
export const toHarvestCards = until('The turn is played to the start of its Harvest, when glory cards may be played.', (s) => s.game.window?.moment === 'harvest')
export const playCard = (seat: Seat, card: string, on?: Seat): Move => by(seat, { type: 'PLAY_EVENT', cardId: cardId(card), ...(on ? { target: on } : {}) })
export const sell = (seat: Seat, sales: Record<string, number>): Move => by(seat, { type: 'HOCK', sales })
export const counted = (say: string, ...checks: Check[]): ScriptStep => until(say, nextTurn, ...checks)
export const winners = (...seats: Seat[]) => check(`${seats.map(Name).join(' and ')} win${seats.length === 1 ? 's' : ''} the game`, (s) => [...s.winnerPlayerIds].sort(), seats.map((x) => `p${['red', 'blue', 'green', 'orange'].indexOf(x) + 1}`).sort())
export const over = (yes = true) => check(yes ? 'The game is over' : 'The game goes on', (s) => s.game.step.kind === 'gameOver', yes)
export { play }
