// Rules version 31 (GameData.sitesWithoutTemple, RULES.md AMBIG-43): with
// Deus Vult! an undisordered holy site pays without a temple that counts.

import { registerGame, replayActions } from '@game-platform/sdk'
import { expect, it } from 'vitest'
import { ambitionExtras, harvestScoring, type HarvestLine } from '../engine/harvest.ts'
import { contextFor, gameDefinitionV30 } from '../rules.ts'
import { newGame, play, scenarioGame } from '../testing.ts'

registerGame(gameDefinitionV30)

/** The Abbasids (Islam) hold Mecca; their temples are gone. */
function world(sitesWithoutTemple: boolean) {
  const ctx = contextFor(structuredClone(scenarioGame('deus-vult-ce', { players: 4 })), null)
  ctx.g.sitesWithoutTemple = sitesWithoutTemple || undefined
  const e = Object.values(ctx.g.empires).find((x) => x.cardArtefacts.includes('islam'))!
  for (const a of Object.values(ctx.g.areas)) if (a.heldBy === e.id) a.temple = null
  return { ctx, e }
}

/** What a Harvest pays the empire for Islam, by line. */
function harvest({ ctx, e }: ReturnType<typeof world>) {
  harvestScoring(ctx)
  const lines = ctx.g.chronicle.findLast((x) => x.kind === 'harvest')!.data!.lines as HarvestLine[]
  return lines.filter((l) => l.empireId === e.id && l.what.includes('islam')).map((l) => [l.what, l.glory])
}

it('pays the site, and still nothing for temples or the card’s icon', () => {
  const w = world(true)
  expect(ambitionExtras(w.ctx, w.e).find((x) => x.what === 'religious sites of islam')).toMatchObject({ glory: 1, most: 1 })
  expect(harvest(w)).toEqual([['islam', 0], ['temples of islam', 0], ['religious sites of islam', 1]])
})

it('pays nothing for a disordered site, nor under older rules', () => {
  const w = world(true)
  w.ctx.g.areas.mecca.disordered = true
  expect(harvest(w).map(([what]) => what)).not.toContain('religious sites of islam')
  expect(harvest(world(false)).map(([what]) => what)).not.toContain('religious sites of islam')
})

it('is on in new games, and in a running one from its rules change', () => {
  expect(newGame({}).game.sitesWithoutTemple).toBe(true)
  const old = newGame({ rulesVersion: 30 })
  expect(old.game.sitesWithoutTemple).toBeUndefined()
  const after = play(old, { type: 'CHANGE_RULES', playerId: null, rulesVersion: 31 } as never)
  expect(after.game.sitesWithoutTemple).toBe(true)
  expect(replayActions(old, after.actionHistory).game).toEqual(after.game)
})
