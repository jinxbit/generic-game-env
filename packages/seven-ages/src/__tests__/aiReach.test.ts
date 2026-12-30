// Units for the areas an empire's card scores (ai/reach.ts): a ship in port is
// worth more to an empire whose card scores sea zones.

import { beforeAll, expect, it } from 'vitest'
import { Evaluator, sorted } from '../ai/evaluate.ts'
import { Reach } from '../ai/reach.ts'
import { tuned } from '../ai/weights.ts'
import { simplestMove } from '../bots.ts'
import { CARD_SETS } from '../data/cards/index.ts'
import { gloryCategoriesOf } from '../engine/harvest.ts'
import { ix } from '../engine/query.ts'
import { contextFor, NEW_ROOM_OPTIONS, type GameState } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'
import type { EmpireId, UnitId } from '../types.ts'

let midGame: GameState
beforeAll(() => {
  let s = newGame({ players: 3, seed: 5, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, endAfterTurn: 14 } })
  for (let i = 0; !(s.game.turn >= 6 && s.game.step.kind === 'build') && i < 4000; i++) s = play(s, simplestMove(s, 5), i)
  midGame = s
}, 60_000)

/** What a second unit in a port adds to the empire's worth, as `reach`, on a map with nobody else but a rival in some areas: `theirs`. */
function reachOf(type: string, sea: boolean, theirs: 'none' | 'every sea zone' | 'two lands' = 'none'): number {
  const step = midGame.game.step
  if (step.kind !== 'build') throw new Error('no Production reached')
  const { player: me, empireId } = step
  const m = ix(contextFor(midGame, null))
  const water = (a: string) => m.area.get(a)!.kind !== 'land'
  const port = Object.keys(midGame.game.areas).find((a) => !water(a) && (m.neighbours.get(a) ?? []).some((b) => m.area.get(b)!.kind === 'sea'))!
  const card = CARD_SETS.ce.cards.find((c) => {
    const areas = c.empire.glory.filter((x) => x.kind === 'areas')
    return areas.length > 0 && areas.every((x) => (sea ? x.areaKind === 'sea' : x.areaKind === 'land') && (x.region ?? 'world') === 'world') && !c.empire.glory.some((x) => ['nonEuropean', 'resource', 'homeland'].includes(x.kind))
  })
  if (!card) throw new Error('no such card')
  const at = (types: string[]) => {
    const s = arrange(midGame, (g) => {
      g.units = {}
      g.leaders = {}
      for (const st of Object.values(g.areas)) Object.assign(st, { heldBy: null, city: 0, fort: false, disordered: false, temple: null, capitalOf: null, artefacts: [] })
      Object.assign(g.empires[empireId], { cardId: card.id })
      types.forEach((t, i) => (g.units[`u${i}` as UnitId] = { id: `u${i}` as UnitId, empireId, type: t, set: g.empires[empireId].counterSet, area: port, mp: 0 }))
      g.areas[port].heldBy = empireId
      const rival = Object.values(g.empires).find((e) => e.owner !== me)!
      const far = Object.keys(g.areas).filter((a) => !water(a) && a !== port && m.regionsOf.get(a) && !(m.neighbours.get(port) ?? []).includes(a)).slice(-2)
      for (const a of theirs === 'every sea zone' ? Object.keys(g.areas).filter(water) : theirs === 'two lands' ? far : []) {
        g.units[`r${a}` as UnitId] = { id: `r${a}` as UnitId, empireId: rival.id, type: water(a) ? 'galley' : 'spear', set: rival.counterSet, area: a, mp: 0 }
        g.areas[a].heldBy = rival.id
      }
    })
    const ctx = contextFor(s, null)
    expect(gloryCategoriesOf(ctx, ctx.g.empires[empireId]).some((c) => c.kind === 'areas')).toBe(true)
    // By the places alone: the ones it has already aren't taken off (WEIGHTS.won).
    return tuned({ reach: 1, won: 0 }, () => new Evaluator(ctx, me).parts(ctx).get('reach') ?? 0)
  }
  expect(at(['spear'])).toBe(0)
  return at(['spear', type])
}

it('counts a ship in port for the sea zones on the empire’s card, and a land unit not', () => {
  expect(reachOf('galley', true)).toBeGreaterThan(0.5)
  expect(reachOf('spear', true)).toBe(0)
})

it('counts a second land unit for the land beside it, where a rival has more', () => {
  expect(reachOf('spear', false, 'two lands')).toBeGreaterThan(0.3)
})

it('counts none where every sea zone is taken', () => {
  expect(reachOf('galley', true, 'every sea zone')).toBe(0)
})

it('counts none for more of what it already leads in', () => {
  expect(reachOf('spear', false)).toBeLessThan(0.1)
})

it('counts a land over the sea once for each ship with a unit to carry, one unit staying behind', () => {
  const { empireId } = midGame.game.step as { empireId: EmpireId }
  const lands = (types: string[], ferry = 2) => {
    const s = arrange(midGame, (g) => {
      g.units = {}
      g.leaders = {}
      for (const st of Object.values(g.areas)) Object.assign(st, { heldBy: null, city: 0, fort: false, disordered: false, temple: null, capitalOf: null, artefacts: [] })
      types.forEach((t, i) => (g.units[`u${i}` as UnitId] = { id: `u${i}` as UnitId, empireId, type: t, set: g.empires[empireId].counterSet, area: 'ireland', mp: 0 }))
      g.areas.ireland.heldBy = empireId
    })
    const ctx = sorted(contextFor(s, null))
    const land = (a: string) => (ix(ctx).area.get(a)!.kind === 'land' ? 1 : 0)
    return tuned({ ferry }, () => new Reach().within(ctx, ctx.g.empires[empireId], ['ireland'], land).length)
  }
  expect(lands(['spear', 'spear', 'spear'])).toBe(0)
  expect(lands(['spear', 'galley', 'galley'])).toBe(1)
  expect(lands(['spear', 'spear', 'galley', 'galley'])).toBe(1)
  expect(lands(['spear', 'spear', 'spear', 'galley', 'galley'])).toBe(2)
  // Off unless asked for: it cost glory in its own games (WEIGHTS.ferry).
  expect(lands(['spear', 'spear', 'spear', 'galley', 'galley'], 1)).toBe(0)
})
