// An empire's own moves played several turns deep while the map stands still
// (ai/solo.ts): it finds marches and battles that only pay together.

import { beforeAll, describe, expect, it } from 'vitest'
import { SOLO } from '../ai/player.ts'
import { soloMoves, soloPlans } from '../ai/solo.ts'
import { Evaluator } from '../ai/evaluate.ts'
import { tuned } from '../ai/weights.ts'
import { simplestMove } from '../bots.ts'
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

/** The same place before the markers are placed. */
const placing = (s: GameState, me: string): GameState => arrange(s, (g) => void (g.step = { kind: 'markers', waiting: [me] } as unknown as GameData['step']))

describe('its own moves played ahead while the map stands still', { timeout: 60_000 }, () => {
  // In one move the rules refuse it ("would leave it empty"), so no army ever set out across empty land.
  it('leaves a unit behind in empty land on its way to a capital two marches away', () => {
    const { s, me, empireId, way, prize } = line(spears(8), spears(1))
    const found = tuned({ solo: 2 }, () => soloMoves(s, me, empireId, SOLO)).find((x) => x.aim === prize)
    if (found?.move.type !== 'MOVES') throw new Error('no march on it')
    const then = play(s, found.move, 0)
    const at = Object.values(then.game.units).filter((u) => u.empireId === empireId).map((u) => u.area)
    expect(at.filter((a) => a === way).length).toBe(6)
    expect(new Set(at).size).toBe(3)
  })

  it('has more to gain the further it looks', () => {
    const { s, me, empireId } = line(spears(8), spears(1))
    const gained = (solo: number) => Math.max(...tuned({ solo }, () => soloPlans(placing(s, me), me, empireId, SOLO)).map((x) => x.paid.at(-1)!))
    expect(gained(2)).toBeGreaterThan(gained(1))
  })

  it('plays every way of a march on, and always comes to the same', () => {
    const { s, me, empireId } = line(spears(8), spears(1))
    const go = () => tuned({ solo: 2 }, () => soloMoves(s, me, empireId, SOLO))
    const ways = go()
    expect(ways.length).toBeGreaterThan(1)
    expect(ways.every(({ steps }) => steps.length === 2)).toBe(true)
    expect(go()).toEqual(ways)
  })
})
