// The moves only religions and governments need, and the shapes their cases share.

import { battleOver, by, cardId, check, endMovement, flip, march, Name, noPower, placeName, play, until, type Check, type Move, type ScriptStep, type Seat } from '../kit.ts'

export const adopt = (seat: Seat, artefact: string, from: Seat, order?: string[]): Move => by(seat, { type: 'ADOPT', artefact, fromEmpireId: from, ...(order ? { order } : {}) })
/** A Religious leader starts a religion. */
export const startFaith = (seat: Seat, artefact: string): Move => by(seat, { type: 'FOUND_RELIGION', artefact })
export const discardFaith = (seat: Seat, artefact: string, withCard = false): Move => by(seat, { type: 'DISCARD_FAITH', artefact, ...(withCard ? { cardId: cardId(artefact) } : {}) })
/** Christians before their action: a unit of `from` into a neutral area next to it. */
export const convert = (seat: Seat, from: string, area: string): Move =>
  by(seat, (s) => ({ type: 'PRE_ACTION', power: 'christianityConvert', area, unitId: Object.values(s.game.units).find((u) => u.empireId === seat && u.area === from)!.id }))
/** Christians before their action: disorder next door. */
export const spark = (seat: Seat, area: string): Move => by(seat, { type: 'PRE_ACTION', power: 'christianityDisorder', area })

export const isDisordered = (area: string, yes = true): Check => check(`${placeName(area)} is ${yes ? 'in disorder' : 'calm'}`, (s) => s.game.areas[area].disordered, yes)
export const dominant = (seat: Seat, artefact: string) => check(`Its first religion is ${Name(artefact)}`, (s) => s.game.empires[seat].cardArtefacts[0], artefact)
export const acting = (kind: string, text: string) => check(text, (s) => s.game.step.kind, kind)
export const inHand = (seat: Seat, n: number) => check(`${Name(seat)}’s player holds ${n} card${n === 1 ? '' : 's'}`, (s) => s.game.players[s.game.empires[seat].owner].hand.length, n)

/**
 * A Manoeuvre that takes areas: seven units of eight go from each `from` to
 * its `to`, and the battles are fought out. `asked` is for Christians, who may
 * use their power first.
 */
export function takes(seat: Seat, moves: [from: string, to: string, why: string][], done: string, checks: Check[], asked = false): ScriptStep[] {
  return [
    play(`${Name(seat)} manoeuvres.`, flip(seat, 'manoeuvre')),
    ...(asked ? [play('It uses no power of its religion first.', noPower(seat))] : []),
    ...moves.map(([from, to, why]) => play(`Seven units go to ${placeName(to)}: ${why}`, march(seat, from, [to], { count: 7 }))),
    play(`${Name(seat)} has finished moving.`, endMovement(seat)),
    until(done, battleOver, ...moves.map(([, to]) => check(`${Name(seat)} holds ${placeName(to)}`, (s) => s.game.areas[to].heldBy === seat)), ...checks),
  ]
}

export const eight = (...areas: string[]): Record<string, [string, number][]> => Object.fromEntries(areas.map((a) => [a, [['spear', 8]]]))
