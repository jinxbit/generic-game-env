// The moves and checks only the disorder cases need.

import type { Religion } from '../../src/types.ts'
import { by, check, Name, placeName, type Check, type Move, type Seat } from '../kit.ts'

/** Puts an area in order in a Manoeuvre; `lose` is the type of unit it costs, picked by its player. */
export const restore = (seat: Seat, area: string, lose?: string, from = area): Move =>
  by(seat, (s) => ({ type: 'REMOVE_DISORDER', area, ...(lose ? { unitId: Object.values(s.game.units).find((u) => u.empireId === seat && u.area === from && u.type === lose)!.id } : {}) }))

/** Moves so many units of each type together: a landing. */
export const send = (seat: Seat, from: string, path: string[], army: [type: string, count: number][]): Move =>
  by(seat, (s) => ({
    type: 'MOVE',
    unitIds: army.flatMap(([type, n]) => Object.values(s.game.units).filter((u) => u.empireId === seat && u.area === from && u.type === type).slice(0, n).map((u) => u.id)),
    leaderIds: [],
    path,
  }))

/** Leaves so many units unpaid, by area. */
export const unpaid = (seat: Seat, areas: Record<string, number>): Move =>
  by(seat, (s) => ({ type: 'DISBAND', unitIds: Object.entries(areas).flatMap(([area, n]) => Object.values(s.game.units).filter((u) => u.empireId === seat && u.area === area).slice(0, n).map((u) => u.id)) }))

export const pay = (seat: Seat, ...areas: string[]): Move => by(seat, { type: 'PAY_DISORDER', areas })
export const urbanise = (seat: Seat, ...areas: string[]): Move => by(seat, { type: 'URBANISE', areas })
export const builder = (seat: Seat, area: string, what: 'fort' | 'city'): Move => by(seat, { type: 'BUILDER', area, what })
export const fort = (seat: Seat, area: string): Move => by(seat, { type: 'BUILD_FORT', area })
export const buildTemple = (seat: Seat, area: string, religion: Religion): Move => by(seat, { type: 'BUILD_TEMPLE', area, religion })
export const destroyTemple = (seat: Seat, area: string): Move => by(seat, { type: 'DESTROY_TEMPLE', area })

export const typeIn = (seat: Seat, area: string, type: string, n: number): Check =>
  check(`${Name(seat)} has ${n || 'no'} ${type}${n === 1 ? '' : 's'} in ${placeName(area)}`, (s) => Object.values(s.game.units).filter((u) => u.empireId === seat && u.area === area && u.type === type).length, n)
export const templeIn = (area: string, religion: Religion | null): Check => check(`${placeName(area)} has ${religion ? `a temple of ${Name(religion)}` : 'no temple'}`, (s) => s.game.areas[area].temple?.religion ?? null, religion)
/** No card was picked in this step: the discard pile is as it was. */
export const noCardPicked: Check = check('No card is picked', (now, before) => now.game.discard.length - before.game.discard.length, 0)
export const doing = (kind: string, text: string): Check => check(text, (s) => s.game.step.kind, kind)
