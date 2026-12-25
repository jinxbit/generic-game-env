// An empire's place by glory income, on its card in the Empires dock: what a
// Harvest now would pay each empire (../engine/harvest.ts gloryIncomePlaces).

import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { gloryIncomePlaces, harvestScoring, type HarvestLine } from '../engine/harvest.ts'
import { contextFor } from '../rules.ts'
import { play, scenarioGame } from '../testing.ts'
import type { GameData } from '../types.ts'

function midGame() {
  let s = scenarioGame('standard', { players: 3, options: { artefactEffects: true, deusVult: true } })
  for (let i = 0; i < 400; i++) s = play(s, simplestMove(s, 1), i)
  return s
}

describe('places by glory income', () => {
  const s = midGame()
  const check = (mods?: GameData['gloryMods']) => {
    const ctx = contextFor(structuredClone(s), null)
    if (mods) ctx.g.gloryMods = mods
    const before = structuredClone(ctx.g)
    const places = gloryIncomePlaces(ctx)
    expect(ctx.g).toEqual(before)
    harvestScoring(ctx)
    const lines = ctx.g.chronicle.findLast((e) => e.kind === 'harvest')!.data!.lines as HarvestLine[]
    const ids = Object.keys(before.empires)
    expect(ids.length).toBeGreaterThan(2)
    const paid = (id: string) => lines.filter((l) => l.empireId === id).reduce((n, l) => n + l.glory, 0)
    for (const id of ids) expect(places.get(id)).toEqual({ income: paid(id), rank: 1 + ids.filter((x) => paid(x) > paid(id)).length, of: ids.length })
    return places
  }

  it('are what the Harvest then pays, and change nothing', () => {
    check()
  })

  it('count the glory cards played this turn', () => {
    const turn = s.game.turn
    check({ turn, glorious: true })
    expect([...check({ turn, humbug: true }).values()].every((p) => p.income === 0 && p.rank === 1)).toBe(true)
  })
})
