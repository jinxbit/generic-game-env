// The moves only leaders need, and what the cases of their types share.

import type { HarvestContest } from '../../src/engine/harvest.ts'
import { by, check, Name, placeName, type Move, type Seat } from '../kit.ts'

export const promote = (name: string, area: string, seat: Seat = 'red'): Move => by(seat, { type: 'PROMOTE_NAMED', name, area })
/** Remove a leader of the seat's empire, by name. */
export const retire = (name: string, seat: Seat = 'red'): Move => by(seat, (s) => ({ type: 'REMOVE_LEADER', leaderId: Object.values(s.game.leaders).find((l) => l.name === name)?.id ?? '' }))
export const draw = (seat: Seat): Move => by(seat, { type: 'DRAW_LEADER' })
export const keepLeader = (seat: Seat, keep: boolean, area?: string): Move => by(seat, { type: 'KEEP_LEADER', keep, ...(area ? { area } : {}) })
export const builds = (area: string, what: 'fort' | 'city'): Move => by('red', { type: 'BUILDER', area, what })

export const leaderAt = (name: string, area: string | null) => check(area ? `The leader ${name} is in ${placeName(area)}` : `${name} is off the map`, (s) => Object.values(s.game.leaders).find((l) => l.name === name)?.area ?? null, area)
/** What an empire counted in a category at the last Harvest: its number, not the glory it brought. */
export const counted = (seat: Seat, what: string, n: number) =>
  check(`${Name(seat)} counts ${n} for ${Name(what)}`, (s) => {
    const contests = (s.game.chronicle.findLast((x) => x.kind === 'harvest')?.data?.contests ?? []) as HarvestContest[]
    return contests.find((c) => c.what === what)?.competitors.find((c) => c.empireId === seat)?.value ?? contests.map((c) => c.what)
  }, n)
