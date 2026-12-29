// What the computer player's religion forecast takes from the Harvest's own count in a shorter way (engine/harvest.ts `faithExtras`,
// `religionGlory`, `shareTemples`): the same answers, to the last place, as its moves depend on them.

import { beforeAll, describe, expect, it } from 'vitest'
import { Trial } from '../ai/goals/prize.ts'
import { simplestMove } from '../bots.ts'
import { sorted, type Ctx } from '../engine/context.ts'
import { ambitionExtras, extrasGlory, faithExtras, gloryCategoriesOf, religionGlory, religionIconsOf, shareTemples } from '../engine/harvest.ts'
import { landAreasOf } from '../engine/query.ts'
import { NEW_ROOM_OPTIONS, readingContext, type GameState } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'

let ctx: Ctx
beforeAll(() => {
  let s: GameState = newGame({ players: 4, seed: 5, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, deusVult: true, endAfterTurn: 14 } })
  for (let i = 0; !(s.game.turn >= 6 && s.game.step.kind === 'markers' && !s.game.window) && i < 4000; i++) s = play(s, simplestMove(s, 5), i)
  // Everybody follows Hinduism first, every other one Buddhism too; all but the last have a temple to each where they have the land.
  s = arrange(s, (g) => {
    const all = Object.values(g.empires)
    all.forEach((e, i) => {
      e.cardArtefacts = ['hinduism', ...(i % 2 ? ['buddhism'] : [])]
      const land = landAreasOf(readingContext(s), e.id)
      land.forEach((a, k) => Object.assign(g.areas[a], { disordered: k === 2, temple: i === all.length - 1 || k > 1 ? null : { religion: i % 2 && k ? 'buddhism' : 'hinduism', empireId: e.id } }))
    })
  })
  ctx = sorted(readingContext(s))
}, 60_000)

const empires = (at: Ctx) => Object.values(at.g.empires)

describe('the religion forecast’s short ways', () => {
  it('has temples to rank', () => {
    expect(empires(ctx).length).toBeGreaterThan(3)
    expect(empires(ctx).some((e) => faithExtras(ctx, e).some((x) => x.rows.length > 2))).toBe(true)
  })

  it('tells the same glory and rivals as the full count', () => {
    for (const e of empires(ctx)) {
      const full = ambitionExtras(ctx, e)
      const short = faithExtras(ctx, e)
      // Sites it could score but doesn't are only in the full one, for nothing.
      expect(short.map((x) => [x.what, x.glory])).toEqual(full.filter((x) => short.some((y) => y.what === x.what)).map((x) => [x.what, x.glory]))
      expect(full.filter((x) => !short.some((y) => y.what === x.what)).every((x) => x.glory === 0)).toBe(true)
      for (const x of short) if (x.rows.length) expect(x.rows).toEqual(full.find((y) => y.what === x.what)!.rows.map(({ empireId, value }) => ({ empireId, value })))
      expect(religionGlory(ctx, e)).toBe(extrasGlory(ctx, e).religion)
      expect(religionIconsOf(ctx, e)).toEqual(gloryCategoriesOf(ctx, e).filter((c) => c.kind === 'religion'))
    }
  })

  it('takes over what the others’ temples count for when one empire builds another', () => {
    for (const e of empires(ctx)) religionGlory(ctx, e)
    for (const e of empires(ctx)) {
      const site = landAreasOf(ctx, e.id).find((a) => !ctx.g.areas[a].temple)
      if (!site) continue
      const { ctx: trial } = new Trial(ctx)
      trial.g.areas[site].disordered = false
      trial.g.areas[site].temple = { religion: 'hinduism', empireId: e.id }
      const [shared, fresh] = [shareTemples(ctx, sorted(trial), e.id), sorted(trial)]
      for (const x of empires(trial)) expect(faithExtras(shared, x)).toEqual(faithExtras(fresh, x))
    }
  })
})
