// Where empires nobody has seen yet could start. In 27 games of the computer
// player with itself (29 Dec 2026) a third of all capitals that fell were taken
// by an empire that had started that turn or up to two turns before, most of
// all the capital on Mesopotamia by the Sumerians and the one on Oxiana by the
// Aryans, and nothing had counted that danger: only empires on the map did.

import type { Ctx } from '../../engine/context.ts'
import { areasOf, empiresOf, ix } from '../../engine/query.ts'
import { startAge } from '../../engine/start.ts'
import { maxEmpires } from '../../engine/turn.ts'
import { cardById } from '../../data/cards/index.ts'
import type { AreaId, EmpireId, GloryCategory, PlayerId } from '../../types.ts'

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

/**
 * What an empire has of a thing at its first, second, … sixth Harvest: the tenth, quarter, half, three quarters and nine tenths of 600 empires started from
 * turn 2 on (50 games, 29 Dec 2026). Seas, ships and cavalry are left out, as nine of ten have none, and progress, which goes by when it starts.
 */
const HAS: Partial<Record<GloryCategory['kind'], number[][]>> = {
  areas: [[1, 1, 1, 1, 1], [1, 1, 3, 4, 5], [1, 2, 3, 4.5, 5], [1, 2, 4, 5, 7], [1, 2, 4, 6, 8], [1, 3, 5, 7, 9]],
  cities: [[0, 0, 1, 1, 3], [0, 0, 1, 1, 3], [0, 1, 1, 2, 3], [0, 1, 1, 2, 4], [0, 1, 1, 3, 4], [0, 1, 2, 3, 5]],
  artefacts: [[0, 0, 0, 0, 0], [0, 0, 0, 0, 1], [0, 0, 0, 1, 2], [0, 0, 0, 1, 2], [0, 0, 0, 2, 3], [0, 0, 1, 2, 3]],
  money: [[0, 0, 2, 4, 7], [0, 0, 2, 4, 7], [0, 0, 2, 3, 8], [0, 0, 1, 3, 8], [0, 0, 1, 3, 8], [0, 0, 1, 3, 10]],
  landUnits: [[3, 5, 5, 6, 7], [3, 5, 5, 6, 7], [3, 5, 5, 7, 9], [3, 5, 6, 8, 9], [4, 5, 7, 8, 10], [3, 5, 7, 9, 11]],
}
const PARTS = [0.175, 0.2, 0.25, 0.2, 0.175]
/** Of the places still free, the share filled each turn (4.3 of 10.2 after turn 2, 2.2 of 5.9, 1.6 of 3.8). */
const EACH_TURN = 0.42

/**
 * The rivals a contest is still to get, by turns from now: what they will have there and how many of them. Empires on the map were all the forecast knew, and
 * on turn 2, with five of fifteen started, it promised 1.8 glory for areas in the world where 0.8 came, and 1.3 for artefacts where 0.4 came (6,174 empires
 * a turn). `idle`: how many empires on the map have nothing of it yet; they come to it as new ones do.
 */
export function joining(ctx: Ctx, category: GloryCategory, idle: number, far: number): [number, number][][] {
  const has = category.areaKind === 'sea' ? undefined : HAS[category.kind]
  if (!has) return []
  const free = (Object.keys(ctx.g.players) as PlayerId[]).reduce((n, p) => n + Math.max(0, maxEmpires(ctx) - empiresOf(ctx, p).length), 0)
  let share = 1
  if (category.kind === 'areas' && category.region && category.region !== 'world') {
    const { by, cards } = startsNow(ctx)
    let there = 0
    for (const [a, n] of by) if (a && ix(ctx).area.get(a)?.regions.includes(category.region)) there += n
    share = cards ? there / cards : 0
  }
  return Array.from({ length: far + 1 }, (_, t) => {
    const sum = new Map<number, number>()
    const add = (age: number, n: number) => has[Math.min(age, has.length - 1)].forEach((v, i) => void (v && n && sum.set(v, (sum.get(v) ?? 0) + n * PARTS[i])))
    for (let j = 1; j <= t; j++) add(t - j, share * free * EACH_TURN * (1 - EACH_TURN) ** (j - 1))
    if (idle && category.kind !== 'areas') add(t, idle)
    return [...sum]
  })
}
