// What the event cases share: playing an event, answering one, and the shapes
// most of them have — an event in Civilise, one in Production, one at another
// player's moment.

import { ownerOf, by, cardId, check, flip, Name, placeName, play, world, type Check, type EffectCase, type Move, type ScriptStep, type Seat, type WorldSpec } from '../kit.ts'
import { cardById } from '../../src/data/cards/index.ts'
import type { GameState } from '../../src/rules.ts'
import type { Empire, GameData, MarkerFace } from '../../src/types.ts'

/** The player of a seat, as an event's target ("play on a player"). */
export const player = (seat: Seat) => `p${['red', 'blue', 'green', 'orange'].indexOf(seat) + 1}`

/** Play an event by its name (or printed number, where several cards have it) on an empire (its seat), a player or an area. */
export const event = (seat: Seat, name: string | number, target?: string, choice?: string): Move =>
  by(seat, { type: 'PLAY_EVENT', cardId: cardId(name), ...(target ? { target } : {}), ...(choice ? { choice } : {}) })
/** Answer the event just played with a card, or let it happen (no card). */
export const react = (seat: Seat, name?: string | number, target?: string, choice?: string): Move =>
  by(seat, { type: 'REACT', ...(name === undefined ? {} : { cardId: cardId(name) }), ...(target ? { target } : {}), ...(choice ? { choice } : {}) })
/** Asked whether to play a card at this moment, the seat's player doesn't. */
export const passWindow = (seat: Seat): Move => by(seat, { type: 'PASS_WINDOW' })
/** Place the markers of a new turn: one on each empire of the player's, and any more in front of them. */
export const placeMarkers = (seat: Seat, faces: Partial<Record<Seat, MarkerFace>>, loose: MarkerFace[] = []): Move =>
  by(seat, (s) => ({ type: 'PLACE_MARKERS', prompt: s.game.step.kind === 'markers' ? s.game.step.prompt : 0, placements: [...Object.entries(faces).map(([empireId, face]) => ({ empireId, face })), ...loose.map((face) => ({ empireId: null, face }))] }))
/** Carry a Plague on to an area. */
export const chooseArea = (seat: Seat, area: string): Move => by(seat, { type: 'PLAGUE_AREA', area })
/** Keep the card picked for an assassination or an uprising, or throw it back for another. */
export const assassinPick = (seat: Seat, keep: boolean): Move => by(seat, { type: 'ASSASSIN_PICK', keep })

/** An edit of a position: a neutral kingdom's units in an area (Option 10). */
export const kingdom = (area: string, type: string, count: number) => (g: GameData): void => {
  g.areas[area].heldBy = 'kingdom'
  for (let i = 1; i <= count; i++) g.units[`kingdom-${area}-${i}`] = { id: `kingdom-${area}-${i}`, empireId: 'kingdom', type, set: 'kingdom', area, mp: 0 }
}

// ------------------------------------------------------------ checks

export const ownedBy = (empire: Seat, seat: Seat): Check => check(`${Name(empire)}’s empire belongs to ${Name(seat)}’s player`, (s) => ownerOf(s.game, empire), player(seat))
/** Who picks a card for an assassination or uprising now; null when it is settled. */
export const picking = (seat: Seat | null): Check => check(seat ? `${Name(seat)} picks` : 'Both have their card, and it is settled', (s) => (s.game.step.kind === 'civilise' && s.game.step.assassination ? s.pendingPlayerIds[0] : null), seat ? player(seat) : null)

/** The value of the card lying before one side of an assassination or uprising. */
export const picked = (side: 'assassin' | 'target', value: number): Check =>
  check(`The card in front of the ${side === 'assassin' ? 'attacker' : 'defender'} is a ${value}`, (s) => {
    const card = s.game.step.kind === 'civilise' ? s.game.step.assassination?.[side].card : null
    return card ? cardById(card).value : null
  }, value)
export const assassinate = (seat: Seat, victim: string): Move => by(seat, { type: 'ASSASSINATE', leaderId: victim })
export const leadersAre = (seat: Seat, ...want: string[]): Check =>
  check(`${Name(seat)}’s leaders: ${want.length ? want.join(', ') : 'none'}`, (s) => Object.values(s.game.leaders).filter((l) => l.empireId === seat).map((l) => l.name).sort(), [...want].sort())
export const leaderAt = (seat: Seat, name: string, area: string): Check =>
  check(`${Name(seat)}’s ${name} is in ${placeName(area)}`, (s) => Object.values(s.game.leaders).some((l) => l.empireId === seat && l.name === name && l.area === area))

export const inHand = (seat: Seat, card: string | number, yes = true): Check =>
  check(`${Name(seat)}’s player ${yes ? 'holds' : 'no longer holds'} ${cardName(card)}`, (s) => s.game.players[ownerOf(s.game, seat)].hand.includes(cardId(card)), yes)
export const discarded = (card: string | number): Check => check(`${cardName(card)} is on the discard pile`, (s) => s.game.discard.includes(cardId(card)))
/** The card has left Red's hand for the discard pile. */
export const used = (card: string | number, seat: Seat = 'red'): Check[] => [inHand(seat, card, false), discarded(card)]
const cardName = (card: string | number) => cardById(cardId(card)).event.name

/** Who is asked whether to answer the event just played; nobody when empty. */
export const mayAnswer = (...seats: Seat[]): Check =>
  check(seats.length ? `${seats.map(Name).join(' and ')} may answer it` : 'Nobody is asked to answer it', (s) => s.game.reaction?.asked ?? [], seats.map(player))
/** Who is asked whether to play a card at this moment; nobody when empty. */
export const mayPlay = (...seats: Seat[]): Check =>
  check(seats.length ? `${seats.map(Name).join(' and ')} may play a card now` : 'Nobody is asked to play a card', (s) => s.game.window?.asked ?? [], seats.map(player))
export const handOf = (seat: Seat, n: number): Check => check(`${Name(seat)}’s player holds ${n} card${n === 1 ? '' : 's'}`, (s) => s.game.players[ownerOf(s.game, seat)].hand.length, n)
export const levelIs = (seat: Seat, n: number): Check => check(`${Name(seat)} is at level ${n}`, (s) => s.game.empires[seat].level, n)
export const moneyIs = (seat: Seat, n: number): Check => check(`${Name(seat)} has ${n} money`, (s) => s.game.empires[seat].money, n)
/** The units of an empire's in an area, by type: `{ spear: 2 }`. */
export const armyIs = (seat: Seat, area: string, want: Record<string, number>, text: string): Check =>
  check(text, (s) => Object.fromEntries(Object.entries(armyOf(s, seat, area)).sort()), Object.fromEntries(Object.entries(want).sort()))
export function armyOf(s: GameState, seat: string, area: string): Record<string, number> {
  const out: Record<string, number> = {}
  for (const u of Object.values(s.game.units)) if (u.empireId === seat && u.area === area) out[u.type] = (out[u.type] ?? 0) + 1
  return out
}
/** The game's report of the step says this. */
export const told = (text: string, words: RegExp, yes = true): Check =>
  check(text, (now, before) => now.game.chronicle.slice(before.game.chronicle.length).some((x) => words.test(x.text)) || now.game.lastEvents.some((x) => words.test(x)), yes)

// ------------------------------------------------------------ shapes of cases

interface Spec {
  id: string
  title: string
  covers: string[]
  world: Omit<WorldSpec, 'markers' | 'hands'> & Partial<Pick<WorldSpec, 'hands'>>
  /** Red's cards. */
  hand: (string | number)[]
  /** More action markers on the table, after Red's. */
  later?: WorldSpec['markers']
  script: ScriptStep[]
}

const opening = (action: 'civilise' | 'production' | 'destiny', say: string) => (o: Spec): EffectCase => ({
  id: o.id,
  title: o.title,
  covers: o.covers,
  start: () => world({ ...o.world, markers: [['red', action], ...(o.later ?? [])], hands: { ...o.world.hands, red: o.hand } }),
  script: [play(say, flip('red', action)), ...o.script],
})

/** Red turns to Civilise with these cards in hand. */
export const civilising = opening('civilise', 'Red civilises.')
/** Red produces, and the income is in: cards of its own Production are played before it builds. */
export const producing = opening('production', 'Red produces: the income comes in and its units are paid.')
/** Red starts its Destiny. */
export const inDestiny = opening('destiny', 'Red turns to Destiny.')

/** Red has a Start empire marker in front of it, and flips it. Its cards are `hand`; its own empire is Red, in Rome or where the case puts it. */
export const starting = (o: Spec): EffectCase => ({
  id: o.id,
  title: o.title,
  covers: o.covers,
  start: () => world({ ...o.world, markers: [['red', 'start'], ...(o.later ?? [])], hands: { ...o.world.hands, red: o.hand }, edit: (g) => { g.markers[0].empireId = null; o.world.edit?.(g) } }),
  script: [play('Red turns over Start empire.', by('red', (s) => ({ type: 'FLIP', markerId: s.game.markers[0].id }))), ...o.script],
})
/** Choose the empire to start, by its card's number. */
export const raise = (card: number): Move => by('red', { type: 'START_EMPIRE', cardId: cardId(card), counterSet: 'red-light' })
/** The empire just started, or null when none was. */
export const newborn = (s: GameState): Empire | null => Object.values(s.game.empires).find((e) => !['red', 'blue', 'green', 'orange'].includes(e.id)) ?? null
/** Play an event on the empire being set up. */
export const onNewborn = (name: string | number, choice?: string): Move =>
  by('red', (s) => ({ type: 'PLAY_EVENT', cardId: cardId(name), target: newborn(s)?.id, ...(choice ? { choice } : {}) }))
export const newbornHas = (text: string, area: string, count: number): Check => check(text, (s) => Object.values(s.game.units).filter((u) => u.empireId === newborn(s)?.id && u.area === area).length, count)
