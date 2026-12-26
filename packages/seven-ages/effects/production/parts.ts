// The moves, checks and shapes only cases about Production and Trade need.

import { by, cardId, check, flip, Name, ownerOf, placeName, play, putUp, tradeWith, world, type Check, type EffectCase, type EmpireSpec, type Move, type ScriptStep, type Seat, type WorldSpec } from '../kit.ts'
import type { GameState } from '../../src/rules.ts'

export const fort = (seat: Seat, area: string): Move => by(seat, { type: 'BUILD_FORT', area })
export const elite = (seat: Seat): Move => by(seat, { type: 'BUILD_ELITE' })
/** Leave units unpaid: how many in each area, of a type where it matters. */
export const leave = (seat: Seat, unpaid: Record<string, number | [type: string, count: number][]>): Move =>
  by(seat, (s) => ({
    type: 'DISBAND',
    unitIds: Object.entries(unpaid).flatMap(([area, what]) => {
      const here = Object.values(s.game.units).filter((u) => u.empireId === seat && u.area === area)
      return (typeof what === 'number' ? [[null, what] as const] : what).flatMap(([type, n]) => here.filter((u) => !type || u.type === type).slice(0, n).map((u) => u.id))
    }),
  }))

interface Income { total: number; areas: { area: string; value: number }[] }
const income = (s: GameState, seat: Seat) => s.game.chronicle.findLast((x) => x.kind === 'income' && x.empires?.[0] === seat)?.data as Income | undefined
/** What the empire's last Production brought in, before its upkeep. */
export const earns = (seat: Seat, n: number) => check(`${Name(seat)}’s income is ${n}`, (s) => income(s, seat)?.total ?? 0, n)
/** What one of Red's areas paid of it, before the total is halved or rounded. */
export const pays = (area: string, n: number) => check(`${placeName(area)} pays ${n || 'nothing'}`, (s) => income(s, 'red')?.areas.find((x) => x.area === area)?.value ?? 0, n)
export const hasMoney = (seat: Seat, n: number) => check(`${Name(seat)} has ${n || 'no'} money`, (s) => s.game.empires[seat].money, n)
export const capitalIs = (seat: Seat, area: string | null) => check(area ? `Its capital is ${placeName(area)}` : `${Name(seat)} has no capital`, (s) => [s.game.empires[seat].capital, Object.keys(s.game.areas).filter((a) => s.game.areas[a].capitalOf === seat)], [area, area ? [area] : []])
export const holdsCards = (seat: Seat, text: string, ...cards: number[]) => check(text, (s) => [...s.game.players[ownerOf(s.game, seat)].hand].sort(), cards.map(cardId).sort())
export const handSize = (seat: Seat, n: number) => check(`${Name(seat)}’s player holds ${n} card${n === 1 ? '' : 's'}`, (s) => s.game.players[ownerOf(s.game, seat)].hand.length, n)
/** Elephants waiting in the empire's own Unit pool, from its trades. */
export const elephantsInPool = (seat: Seat, n: number) => check(`${Name(seat)} has ${n || 'no'} Elephant${n === 1 ? '' : 's'} in its own Unit pool`, (s) => s.game.empires[seat].elephants ?? 0, n)

/** An empire without a capital: the city stays a city, or goes too. */
export const noCapital = (seat: Seat, city = true): WorldSpec['edit'] => (g) => {
  const area = g.empires[seat].capital!
  g.empires[seat].capital = null
  g.areas[area].capitalOf = null
  if (!city) g.areas[area].city = 0
}

/** Red's Production: its income first, then the script. Blue is far enough off in Epirus, Green's marker keeps the turn going. */
export const production = (o: { id: string; title: string; covers: string[]; red: EmpireSpec; say: string; checks?: Check[]; script?: ScriptStep[]; more?: Partial<WorldSpec> }): EffectCase => ({
  id: o.id,
  title: o.title,
  covers: o.covers,
  start: () => world({ red: o.red, blue: { areas: ['epirus'] }, markers: [['red', 'production'], ['green', 'civilise']], ...o.more }),
  script: [play(`Red produces. ${o.say}`, flip('red', 'production'), ...(o.checks ?? [])), ...(o.script ?? [])],
})

/** Red looks for a partner to trade with. */
export const partners = (o: { id: string; title: string; covers: string[]; red: EmpireSpec; blue: EmpireSpec; script: ScriptStep[]; more?: Partial<WorldSpec> }): EffectCase => ({
  id: o.id,
  title: o.title,
  covers: o.covers,
  start: () => world({ red: o.red, blue: o.blue, markers: [['red', 'trade'], ['green', 'civilise']], hands: { red: [153], blue: [157], green: [157] }, ...o.more }),
  script: [play('Red trades.', flip('red', 'trade')), ...o.script],
})

/** A trade between Red and Blue up to where both cards are shown: what comes next is for each to settle. */
export const shown = (o: { red: number; blue: number; worth: [number, number] }): ScriptStep[] => [
  play('Red trades.', flip('red', 'trade')),
  play('With Blue.', tradeWith('red', 'blue')),
  play(`Red puts up a card worth ${o.worth[0]}.`, putUp('red', cardId(o.red))),
  play(`Blue puts up a card worth ${o.worth[1]}. Both are shown.`, putUp('blue', cardId(o.blue))),
]
export const settles = (seat: Seat, how: { gift?: number; advance?: number; keep?: (s: GameState) => number } = {}): Move =>
  by(seat, (s) => ({ type: 'TRADE_SETTLE', gift: how.gift ?? 0, ...(how.advance === undefined ? {} : { advance: how.advance }), ...(how.keep ? { keep: how.keep(s) } : {}) }))

/** Everyone puts a marker on each of their empires for the next turn: Production on `producer`, Civilise on the others. */
export const placeMarkers = (producer: Seat): ScriptStep[] =>
  (['The first', 'The second', 'The third'] as const).map((who, i) =>
    play(`${who} player places markers for the next turn${i === 0 ? `: Production on ${Name(producer)}` : ''}.`, (s) => ({
      type: 'PLACE_MARKERS' as const,
      playerId: `p${i + 1}`,
      prompt: s.game.step.kind === 'markers' ? s.game.step.prompt : -1,
      placements: Object.values(s.game.empires).filter((e) => e.owner === `p${i + 1}`).map((e) => ({ empireId: e.id, face: e.id === producer ? ('production' as const) : ('civilise' as const) })),
    })),
  )
