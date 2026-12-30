// What the computer player asks a sorted position many thousand times a move is looked up once there (engine/context.ts `known`), and what it worked out for a
// position is told again when the same one comes up (ai/memo.ts): the same answers as without, as its moves depend on them.

import { beforeAll, describe, expect, it } from 'vitest'
import { onceFor } from '../ai/memo.ts'
import { tuned } from '../ai/weights.ts'
import { simplestMove } from '../bots.ts'
import { cloneGame, sorted, type Ctx } from '../engine/context.ts'
import { ambitionStanding, categoriesGlory, categoryGlory, gloryCategoriesOf, scoreEmpire } from '../engine/harvest.ts'
import { areaIncome } from '../engine/production.ts'
import { areasOf, hasEffect, landAreasOf, unitsOf } from '../engine/query.ts'
import { NEW_ROOM_OPTIONS, readingContext, type GameState } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'

let plain: Ctx
beforeAll(() => {
  let s: GameState = newGame({ players: 4, seed: 5, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, endAfterTurn: 14 } })
  for (let i = 0; !(s.game.turn >= 6 && s.game.step.kind === 'markers' && !s.game.window) && i < 4000; i++) s = play(s, simplestMove(s, 5), i)
  // Two empires in one area, and wonders and irrigation somewhere.
  s = arrange(s, (g) => {
    const [a, b] = Object.values(g.empires)
    const [first, second] = [landAreasOf(readingContext(s), a.id), landAreasOf(readingContext(s), b.id)]
    g.areas[first[0]].artefacts.push({ id: 'colossus', empireId: a.id }, { id: 'irrigation', empireId: a.id })
    g.areas[second[0]].artefacts.push({ id: 'greatLibrary', empireId: b.id })
    Object.values(g.units).find((u) => u.empireId === b.id && u.area === second[0])!.area = first[0]
  })
  plain = readingContext(s)
}, 60_000)

describe('a sorted position', () => {
  it('answers as the position itself does, however often it is asked', () => {
    const at = sorted(plain)
    for (let twice = 0; twice < 2; twice++) for (const e of Object.values(plain.g.empires)) {
      expect(unitsOf(at, e.id)).toEqual(unitsOf(plain, e.id))
      expect(areasOf(at, e.id)).toEqual(areasOf(plain, e.id))
      expect(gloryCategoriesOf(at, e)).toEqual(gloryCategoriesOf(plain, e))
      for (const id of ['colossus', 'greatLibrary', 'irrigation', 'hangingGardens']) expect(hasEffect(at, e.id, id)).toBe(hasEffect(plain, e.id, id))
      for (const a of landAreasOf(plain, e.id)) expect(areaIncome(at, e, a)).toBe(areaIncome(plain, e, a))
    }
    expect(unitsOf(at, 'nobody')).toEqual([])
    expect(areasOf(at, 'nobody')).toEqual([])
  })

  it('sees a city that grows or a temple built while it is asked', () => {
    const at = sorted({ ...plain, g: cloneGame(plain.g) })
    const e = Object.values(at.g.empires)[0]
    const [area] = landAreasOf(at, e.id)
    const before = areaIncome(at, e, area)
    at.g.areas[area].city += 2
    expect(areaIncome(at, e, area)).toBeGreaterThan(before)
    expect(areaIncome(at, e, area)).toBe(areaIncome({ ...at, unitsByArea: undefined }, e, area))
  })

  it('counts the glory of the categories as the Harvest does', () => {
    for (const e of Object.values(plain.g.empires)) {
      expect(categoriesGlory(plain, e)).toBe(scoreEmpire(plain, e).reduce((n, l) => n + l.glory, 0))
      for (const c of gloryCategoriesOf(plain, e)) {
        const { glory, most } = ambitionStanding(plain, e, c)
        expect(categoryGlory(plain, e, c)).toEqual({ glory, most })
      }
    }
  })
})

describe('what was worked out for a position', () => {
  it('is told again for the same position, question and weights only', () => {
    let worked = 0
    const ask = (ctx: Ctx, asked: unknown[] = ['test', 1]) => onceFor(ctx, asked, () => ++worked)
    expect(ask(plain)).toBe(1)
    expect(ask({ ...plain, g: cloneGame(plain.g) })).toBe(1)
    expect(ask(plain, ['test', 2])).toBe(2)
    expect(tuned({ city: 7 }, () => ask(plain))).toBe(3)
    // One unit that has moved a step makes another position.
    const g = cloneGame(plain.g)
    Object.values(g.units)[0].mp += 1
    expect(ask({ ...plain, g })).toBe(4)
    // So does one event more in the chronicle, and it isn't taken for another decision.
    const told = cloneGame(plain.g)
    told.chronicle.push({ ...told.chronicle[0] })
    expect(ask({ ...plain, g: told })).toBe(5)
    expect(ask(plain)).toBe(1)
  })
})
