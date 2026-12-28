// What makes the computer player quick must not change a thing it says: the
// quick copy of the game (engine/context.ts cloneGame), the questions
// asked of a position sorted by area (sorted), and what the evaluator keeps
// of an empire's holdings from one position to the next (ai/evaluate.ts). Each is
// held here against the same asked the plain way, along a game it plays itself.

import { beforeAll, describe, expect, it } from 'vitest'
import { Evaluator } from '../ai/evaluate.ts'
import { chooseMove } from '../ai/player.ts'
import { cloneGame, sorted, type Ctx } from '../engine/context.ts'
import { harvestScoring, religiousValue } from '../engine/harvest.ts'
import { areasOf, empiresInRange, poolLeft, religionsOf } from '../engine/query.ts'
import { NEW_ROOM_OPTIONS, contextFor, pendingOf, readingContext, type GameState } from '../rules.ts'
import { newGame, play, testRandom } from '../testing.ts'
import type { GameData } from '../types.ts'

const positions: GameState[] = []

beforeAll(() => {
  const random = testRandom(5)
  let s = newGame({ players: 3, seed: 5, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, endAfterTurn: 4 } })
  for (let i = 0; i < 1000 && s.status === 'active'; i++) {
    if (i % 12 === 0) positions.push(s)
    s = play(s, chooseMove(s, pendingOf(s.game)[0]), random)
  }
  positions.push(s)
}, 120_000)

/** The objects two copies have in common, by the path to them. */
function shared(a: unknown, b: unknown, path = ''): string[] {
  if (a === null || typeof a !== 'object') return []
  if (a === b) return [path]
  return Object.keys(a).flatMap((k) => shared((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${path}/${k}`))
}

describe('the quick copy of the game', () => {
  it('is what a JSON round trip makes, keys in the same order, and shares nothing a handler changes', () => {
    for (const { game } of positions) {
      const copy = cloneGame(game)
      expect(JSON.stringify(copy)).toBe(JSON.stringify(game))
      // The map never changes; a log's entries don't either once written.
      const common = shared(copy.areas, game.areas).concat(shared(copy.units, game.units), shared(copy.empires, game.empires), shared(copy.players, game.players), shared(copy.step, game.step), shared(copy.markers, game.markers))
      expect(common).toEqual([])
    }
  })

  it('leaves out what is undefined, of the game and of an empire', () => {
    const { game } = positions.at(-1)!
    const id = Object.keys(game.empires)[0]
    const gaps = { ...game, window: undefined, empires: { ...game.empires, [id]: { ...game.empires[id], eventEffects: undefined } } } as unknown as GameData
    const copy = cloneGame(gaps)
    expect('window' in copy).toBe(false)
    expect(copy.empires).toStrictEqual(JSON.parse(JSON.stringify(gaps.empires)))
  })
})

describe('a position sorted by area', () => {
  it('answers as the plain one does, asked once or again', () => {
    for (const s of positions) {
      const plain = readingContext(s)
      const quick = sorted(plain)
      const ask = (ctx: Ctx) =>
        Object.values(ctx.g.empires).map((e) => {
          const others = Object.values(ctx.g.empires).filter((x) => x.id !== e.id)
          const lines = [...new Set(Object.values(ctx.g.units).map((u) => u.type))]
          return {
            areas: areasOf(ctx, e.id),
            near: empiresInRange(ctx, e, others).map((x) => x.id),
            left: lines.map((line) => poolLeft(ctx, e, line)),
            temples: religionsOf(e).map((r) => religiousValue(ctx, e, r)),
          }
        })
      const answers = ask(plain)
      expect(ask(quick)).toEqual(answers)
      expect(ask(quick)).toEqual(answers)
      expect(harvestScoring(quick)).toEqual(harvestScoring(plain))
    }
  })

  it('is not taken for the plain one made of it', () => {
    const quick = sorted(contextFor(positions.at(-1)!, null))
    const e = Object.values(quick.g.empires).find((x) => areasOf(quick, x.id).length)!
    const plain: Ctx = { ...quick, unitsByArea: undefined }
    for (const u of Object.values(quick.g.units)) if (u.empireId === e.id) delete quick.g.units[u.id]
    expect(areasOf(plain, e.id)).toEqual([])
  })
})

describe('the evaluator', () => {
  it('says of a position changed in place what one that never saw another says', () => {
    for (const s of positions) {
      const base = contextFor(s, null)
      const kept = new Evaluator(base, 'p1')
      const ctx = contextFor(s, null)
      const same = () => expect([...kept.parts(ctx)]).toEqual([...new Evaluator(base, 'p1').parts(ctx)])
      same()
      for (const e of Object.values(ctx.g.empires)) {
        const units = Object.values(ctx.g.units).filter((u) => u.empireId === e.id)
        const mine = areasOf(ctx, e.id)
        if (!units.length || !mine.length) continue
        const [area, from, { level, money, elites }] = [ctx.g.areas[mine[0]], units[0].area, e]
        const { city, disordered } = area
        // Each change alone and on top of the ones before, then all taken back.
        for (const change of [
          () => (area.city = city ? 0 : 2),
          () => (area.disordered = !disordered),
          () => (e.level = level + 3),
          () => (e.money = money + 11),
          () => (e.elites = elites + 1),
          () => (units[0].area = Object.keys(ctx.g.areas).find((a) => !ctx.g.areas[a].heldBy && a !== from)!),
          () => delete ctx.g.units[units[0].id],
        ]) {
          change()
          same()
        }
        ctx.g.units[units[0].id] = units[0]
        units[0].area = from
        Object.assign(area, { city, disordered })
        Object.assign(e, { level, money, elites })
        same()
      }
    }
  })
})
