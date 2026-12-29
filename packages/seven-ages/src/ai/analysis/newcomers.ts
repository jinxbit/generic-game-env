// Where empires nobody has seen yet could start. In 27 games of the computer
// player with itself (29 Dec 2026) a third of all capitals that fell were taken
// by an empire that had started that turn or up to two turns before, most of
// all the capital on Mesopotamia by the Sumerians and the one on Oxiana by the
// Aryans, and nothing had counted that danger: only empires on the map did.

import type { Ctx } from '../../engine/context.ts'
import { areasOf, empiresOf } from '../../engine/query.ts'
import { startAge } from '../../engine/start.ts'
import { maxEmpires } from '../../engine/turn.ts'
import { cardById } from '../../data/cards/index.ts'
import type { AreaId, EmpireId, PlayerId } from '../../types.ts'

/** Of the places the other players have free, the share filled within three turns (156 games: 7.7 starts after turn 2, 1.9 after turn 5). */
const FILLED = 0.8
/** Of the cards that could start on an area somebody holds, how often one does compared with any card: with a lone unit there, and with more (1,300 capitals). */
const ALONE = 0.6
const GUARDED = 0.25

/** By empires on the map and cards laid aside, for one deck: every position thought through in a turn asks the same. */
const KNOWN = new WeakMap<readonly number[], Map<string, Map<AreaId, number>>>()

/**
 * For every start area, how many of the cards that could start now would start there. Nothing is read from anybody's hand, the player's own included: what is
 * worked out here also stands behind the goals everybody can see.
 */
function startsNow(ctx: Ctx): { by: Map<AreaId, number>; cards: number } {
  const { g } = ctx
  const gone = new Set([...g.discard, ...Object.values(g.empires).map((e) => e.cardId)])
  const key = `${g.turn} ${[...gone].join()}`
  let decks = KNOWN.get(g.cardIds)
  if (!decks) KNOWN.set(g.cardIds, (decks = new Map()))
  let by = decks.get(key)
  if (!by) {
    by = new Map([['', 0]])
    for (const id of g.cardIds) {
      if (gone.has(id)) continue
      const card = cardById(id)
      try {
        if ('problem' in startAge(ctx, card)) continue
      } catch {
        continue
      }
      by.set('', by.get('')! + 1)
      for (const a of card.empire.starts) by.set(a, (by.get(a) ?? 0) + 1 / card.empire.starts.length)
    }
    decks.set(key, by)
  }
  return { by, cards: by.get('')! }
}

/** The chance that an empire yet to start takes an area of this one within so many turns. */
export function newcomers(ctx: Ctx, id: EmpireId): (area: AreaId, turns: number) => number {
  const { owner } = ctx.g.empires[id]
  const { by, cards } = startsNow(ctx)
  const places = (Object.keys(ctx.g.players) as PlayerId[]).filter((p) => p !== owner).reduce((n, p) => n + Math.max(0, maxEmpires(ctx) - empiresOf(ctx, p).length), 0)
  const own = new Set(areasOf(ctx, id))
  return (area, turns) => {
    const there = own.has(area) ? (by.get(area) ?? 0) : 0
    if (!there || !places) return 0
    const guards = Object.values(ctx.g.units).filter((u) => u.area === area && u.empireId === id).length
    return Math.min(0.5, there * Math.min(1, (FILLED * places) / cards) * (guards > 1 ? GUARDED : ALONE) * Math.min(1, turns / 3))
  }
}
