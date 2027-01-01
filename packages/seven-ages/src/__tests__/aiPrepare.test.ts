// An army on its way to a rival's best land (ai/analysis/prepare.ts): which
// areas are worth it, and that building and marching towards them counts by
// the odds and the marches still needed.

import { beforeAll, describe, expect, it } from 'vitest'
import { gloryNow } from '../ai/goals/sources.ts'
import { marksOf, prepared } from '../ai/analysis/prepare.ts'
import { Evaluator } from '../ai/evaluate.ts'
import { simplestMove } from '../bots.ts'
import { sorted, type Ctx } from '../engine/context.ts'
import { ix } from '../engine/query.ts'
import { contextFor, NEW_ROOM_OPTIONS, type GameState } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'
import type { AreaId, EmpireId, GameData, UnitId } from '../types.ts'

let midGame: GameState
beforeAll(() => {
  let s = newGame({ players: 3, seed: 5, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, endAfterTurn: 14 } })
  for (let i = 0; !(s.game.turn >= 6 && s.game.step.kind === 'build') && i < 4000; i++) s = play(s, simplestMove(s, 5), i)
  midGame = s
}, 60_000)

const put = (g: GameData, e: EmpireId, area: AreaId, types: string[]) => {
  types.forEach((type, i) => {
    const id = `${e}-${area}-${i}` as UnitId
    g.units[id] = { id, empireId: e, type, set: g.empires[e].counterSet, area, mp: 0 }
  })
  g.areas[area].heldBy = e
}

/** The player's army in one area, a rival's capital three away: too far for one Manoeuvre. `way` is next to the capital. */
function line(army: string[], garrison: string[], edit: (g: GameData, places: { home: AreaId; way: AreaId; prize: AreaId }) => void = () => {}) {
  const step = midGame.game.step
  if (step.kind !== 'build') throw new Error('no Production reached')
  const { player: me, empireId } = step
  const m = ix(contextFor(midGame, null))
  const land = (a: string) => m.area.get(a)!.kind === 'land'
  const round = (a: string) => (m.neighbours.get(a) ?? []).filter(land)
  const [home, way, prize] = Object.keys(midGame.game.areas).filter(land).flatMap((prize) => {
    const near = round(prize)
    const next = near.flatMap((way) => round(way).filter((a) => a !== prize && !near.includes(a)).map((a) => [a, way]))
    return next.flatMap(([a, way]) => round(a).filter((home) => home !== prize && !near.includes(home) && !next.some(([b]) => b === home)).map((home) => [home, way, prize]))
  })[0]
  const scene = (rival: EmpireId) => arrange(midGame, (g) => {
    g.units = {}
    g.leaders = {}
    for (const st of Object.values(g.areas)) Object.assign(st, { heldBy: null, city: 0, fort: false, disordered: false, temple: null, capitalOf: null, artefacts: [] })
    put(g, empireId, home, army)
    put(g, rival, prize, garrison)
    g.areas[prize].city = 1
    g.areas[prize].capitalOf = rival
    Object.assign(g.empires[rival], { capital: prize, homeland: prize })
    Object.assign(g.empires[empireId], { capital: home, homeland: home })
    g.step = { kind: 'move', marker: 'm', player: me, empireId, pass: 1, strategistOnly: false, specialLeft: 0, invaded: [], crossed: [], censured: false, startControl: [home] }
    edit(g, { home, way, prize })
  })
  // The one whose card scores most there.
  const earns = (id: EmpireId) => new Evaluator(contextFor(scene(id), null), me).harvest(contextFor(scene(id), null)).get(id) ?? 0
  const [rival] = Object.values(midGame.game.empires).filter((e) => e.owner !== me).map((e) => e.id).sort((a, b) => earns(b) - earns(a))
  const s = scene(rival)
  return { s, me, empireId, rival, home, way, prize }
}

const spears = (n: number) => Array<string>(n).fill('spear')

/** What the rival loses a Harvest against `s`, and what the army of `s` promises there over the turns left. */
function plan({ s, me, empireId, rival }: ReturnType<typeof line>, turns = 10) {
  const now = sorted(contextFor(s, null))
  const paid = (ctx: Ctx) => gloryNow(ctx, ctx.g.empires[rival])
  const marks = marksOf(now, me, empireId, (then) => paid(now) - paid(then))
  return { marks, of: (state: GameState) => prepared(contextFor(state, null), empireId, marks, turns) }
}

/** All but one unit one march further on. */
const marched = ({ s, empireId, home, way }: ReturnType<typeof line>) => arrange(s, (g) => {
  for (const u of Object.values(g.units).filter((u) => u.area === home).slice(1)) u.area = way
  g.areas[way].heldBy = empireId
})

describe('an attack prepared over several turns', () => {
  it('marks the land a rival lives on, and none of the player’s own', () => {
    const scene = line(spears(8), spears(1))
    const { marks } = plan(scene)
    expect(marks[0]).toMatchObject({ area: scene.prize, holder: scene.rival })
    expect(marks.map((x) => x.area)).not.toContain(scene.home)
  })

  it('counts for more the nearer the army stands, and for nothing without one', () => {
    const scene = line(spears(8), spears(1))
    const { of } = plan(scene)
    expect(of(scene.s)).toBeGreaterThan(0)
    expect(of(marched(scene))).toBeGreaterThan(of(scene.s))
    expect(of(arrange(scene.s, (g) => { for (const u of Object.values(g.units)) if (u.empireId === scene.empireId) delete g.units[u.id] }))).toBe(0)
  })

  it('counts for more the stronger the army is, and for little against a strong guard', () => {
    const [few, many, guarded] = [line(spears(3), spears(2)), line(spears(8), spears(2)), line(spears(3), spears(8))]
    const worth = (x: ReturnType<typeof line>) => plan(x).of(x.s)
    expect(worth(many)).toBeGreaterThan(worth(few))
    expect(worth(guarded)).toBeLessThan(worth(few) / 2)
  })

  it('promises nothing when the game ends before the army arrives', () => {
    const scene = line(spears(8), spears(1))
    expect(plan(scene, 1).of(scene.s)).toBe(0)
  })
})
