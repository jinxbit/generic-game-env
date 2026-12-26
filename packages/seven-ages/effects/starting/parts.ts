// What the cases about starting and ending empires share. Red's player has a
// Start empire marker and no empire; Blue is the most advanced empire; Green
// stays out of the way.

import { cardById } from '../../src/data/cards/index.ts'
import { ageOf } from '../../src/data/progress.ts'
import type { GameState } from '../../src/rules.ts'
import type { GameData, MarkerFace } from '../../src/types.ts'
import { by, cardId, check, empireOf, flip, placeName, play, world, type Check, type EmpireSpec, type Move, type ScriptStep, type Seat, type WorldSpec } from '../kit.ts'

/** A level for the most advanced empire in each age: late enough that a set-up number behind it mostly stays off level 1, and never a Dark age. */
export const TOP: Record<number, number> = { 1: 6, 2: 12, 3: 20, 4: 28, 5: 32, 6: 40, 7: 48 }

const FAR = ['tasmania', 'newZealand', 'hawaii', 'falklandIs']
/** Islands nobody in these cases is near. */
export const far = (n: number, taken: string[] = []) => FAR.filter((a) => !taken.includes(a))[n]

export interface Before {
  /** The cards in Red's hand, by printed number. */
  cards: number[]
  /** The most advanced empire's level. */
  top: number
  /** Where the new empire starts, so nobody else is put there. */
  at?: string[]
  blue?: Partial<EmpireSpec>
  green?: Partial<EmpireSpec>
  /** Areas a neutral kingdom stands in, with one Spear. */
  kingdoms?: string[]
  spec?: Partial<WorldSpec>
  edit?: (g: GameData) => void
}

/** A neutral kingdom of these units in an area. */
export function kingdom(g: GameData, area: string, ...types: string[]): void {
  g.areas[area].heldBy = 'kingdom'
  for (const [i, type] of (types.length ? types : ['spear']).entries()) g.units[`k-${area}-${i}`] = { id: `k-${area}-${i}`, empireId: 'kingdom', type, set: 'kingdom', area, mp: 0 }
}

/** Takes every empire off the map: a game nobody has started yet. */
export function nobody(g: GameData): void {
  g.empires = {}
  g.units = {}
  for (const a of Object.values(g.areas)) Object.assign(a, { heldBy: null, capitalOf: null, city: 0 })
  g.markers = g.markers.filter((m) => m.empireId === null)
}

/** Red is about to turn over its Start empire marker. */
export function before(o: Before): GameState {
  const taken = [...(o.at ?? []), ...(o.blue?.areas ?? []), ...(o.green?.areas ?? [])]
  return world({
    blue: { areas: [far(0, taken)], level: o.top, ...o.blue },
    green: { areas: [far(1, taken)], level: o.top, ...o.green },
    markers: [['red', 'start'], ['green', 'discard']],
    hands: { red: o.cards },
    ...o.spec,
    edit: (g) => {
      for (const a of o.kingdoms ?? []) kingdom(g, a)
      o.edit?.(g)
    },
  })
}

export const turnOver = play('Red turns over its Start empire marker.', flip('red', 'start'))
interface StartOptions { starts?: string[]; beside?: Seat; startsWith?: string; colour?: string }
export const start = (no: number, o: StartOptions = {}): Move =>
  by('red', (s) => ({ type: 'START_EMPIRE', cardId: cardId(no), counterSet: o.colour ?? 'red-dark', ...(o.starts ? { starts: o.starts } : {}), ...(o.startsWith ? { startsWith: o.startsWith } : {}), ...(o.beside ? { beside: empireOf(s.game, o.beside).id } : {}) }))
export const capital = (area: string): Move => by('red', { type: 'SETUP_CAPITAL', area })
export const fort = (seat: Seat, area: string): Move => by(seat, { type: 'BUILD_FORT', area })
export const leader = (name: string, area: string): Move => by('red', { type: 'SETUP_LEADER', name, area })

/** Everyone is about to place action markers. */
export function placing(g: GameData): void {
  g.markers = []
  g.promptSeq += 1
  g.openPrompts = [g.promptSeq]
  g.step = { kind: 'markers', prompt: g.promptSeq, waiting: ['p1', 'p2', 'p3'] }
}
/** The seat's player puts these markers on its empires, and these in front of it. */
export const placeMarkers = (seat: Seat, on: Partial<Record<Seat, MarkerFace>>, ...loose: MarkerFace[]): Move =>
  by(seat, (s) => ({
    type: 'PLACE_MARKERS',
    prompt: s.game.step.kind === 'markers' ? s.game.step.prompt : -1,
    placements: [...Object.entries(on).map(([x, face]) => ({ empireId: empireOf(s.game, x as Seat).id, face: face! })), ...loose.map((face) => ({ empireId: null, face }))],
  }))

/** The set-up is over: the free Manoeuvres, or the next marker. */
export const setUp = (s: GameState) => s.game.step.kind !== 'setup' && s.game.step.kind !== 'conflicts'

export const levelIs = (seat: Seat, level: number, why = '') => check(`${seat[0].toUpperCase()}${seat.slice(1)} is at level ${level}, in age ${ageOf(level)}${why ? `: ${why}` : ''}`, (s) => empireOf(s.game, seat).level, level)
export const moneyIs = (seat: Seat, money: number, why = '') => check(`${seat[0].toUpperCase()}${seat.slice(1)} has ${money} money${why ? `: ${why}` : ''}`, (s) => empireOf(s.game, seat).money, money)
export const capitalIn = (seat: Seat, area: string | null) => check(area ? `${placeName(area)} is ${seat[0].toUpperCase()}${seat.slice(1)}’s capital` : `${seat[0].toUpperCase()}${seat.slice(1)} has no capital`, (s) => empireOf(s.game, seat).capital, area)
export const hasFort = (area: string, yes = true) => check(`${placeName(area)} has ${yes ? 'a' : 'no'} fort`, (s) => s.game.areas[area].fort, yes)
export const gone = (seat: Seat, yes = true) => check(`${seat[0].toUpperCase()}${seat.slice(1)} is ${yes ? 'gone from' : 'still on'} the map`, (s) => !s.game.empires[seat], yes)
export const heldByNobody = (area: string) => check(`Nobody holds ${placeName(area)}`, (s) => s.game.areas[area].heldBy, null)
export const discarded = (no: number) => check(`The ${cardById(cardId(no)).empire.name}’s card is in the discard pile`, (s) => s.game.discard.includes(cardId(no)))
export const inHand = (no: number, yes = true) => check(`The ${cardById(cardId(no)).empire.name}’s card is ${yes ? 'in' : 'no longer in'} Red’s hand`, (s) => s.game.players.p1.hand.includes(cardId(no)), yes)
/** Where the units may be set up: exactly these areas. */
export const startsIn = (...areas: string[]): Check => check(`It sets up in ${areas.map(placeName).join(' and ')}`, (s) => {
  const e = empireOf(s.game, 'red')
  return [...(e.starts ?? cardById(e.cardId).empire.starts)].sort()
}, [...areas].sort())

export type Steps = ScriptStep[]
