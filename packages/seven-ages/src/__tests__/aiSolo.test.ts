// An empire's own moves played several turns deep while the map stands still
// (ai/solo.ts): it finds marches and battles that only pay together.

import { beforeAll, describe, expect, it } from 'vitest'
import type { Outcome } from '../ai/ahead.ts'
import { chargedBy, markerPlans, SOLO } from '../ai/player.ts'
import { soloMoves, soloTogether, type Step } from '../ai/solo.ts'
import { Evaluator } from '../ai/evaluate.ts'
import { tuned } from '../ai/weights.ts'
import { simplestMove } from '../bots.ts'
import { ix } from '../engine/query.ts'
import { contextFor, NEW_ROOM_OPTIONS, type GameState } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'
import type { ActionKind, AreaId, EmpireId, GameData, UnitId } from '../types.ts'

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

  it('plays the lines of several empires side by side, each march for what it is meant for', () => {
    const { s, me, empireId, prize } = line(spears(8), spears(1))
    const other = Object.values(s.game.empires).find((e) => e.owner === me && e.id !== empireId)!.id
    const march: Step = { action: 'manoeuvre', aim: prize }
    const worth = (steps: Step[]) => tuned({ solo: 2 }, () => soloTogether(placing(s, me), me, [{ empireId, steps }, { empireId: other, steps: [{ action: 'destiny', aim: null }] }], SOLO))
    expect(worth([march, march])).toBeGreaterThan(worth([]))
  })

  // A march worth 100 glory more in three turns lost to a Destiny, as the glory potential let only a part of it count (2 Jan 2027).
  it('goes by its plans where the markers are placed, whatever they start with', () => {
    const { s, me, empireId } = line(spears(8), spears(1))
    const kinds: ActionKind[] = ['production', 'trade', 'manoeuvre', 'civilise', 'destiny']
    for (const best of kinds) {
      const plans = kinds.map((x): Outcome => ({ actions: [x], paid: [], others: [], total: x === best ? 100 : 0 }))
      const [{ action }] = tuned({ planned: 1 }, () => markerPlans(placing(s, me), me, new Map([[empireId, plans]])))
      const mine = action.type === 'PLACE_MARKERS' ? action.placements.find((x) => x.empireId === empireId) : undefined
      expect(mine?.plan ?? mine?.face).toBe(best)
    }
  })

  it('plays every way of a march on, and always comes to the same', () => {
    const { s, me, empireId } = line(spears(8), spears(1))
    const go = () => tuned({ solo: 2 }, () => soloMoves(s, me, empireId, SOLO))
    const ways = go()
    expect(ways.length).toBeGreaterThan(1)
    // Two turns, or the whole best line a turn later.
    expect(ways.every(({ steps }) => steps.length === 2 || steps.length === 3)).toBe(true)
    expect(go()).toEqual(ways)
  })

  // Empires of 8 to 14 areas were given up, as only the ways to go on were charged for where plans and first judgement disagreed (2 Jan 2027).
  it('does not give an empire up because its plans disagree with the first judgement', () => {
    const plan = (action: ActionKind, total: number): Outcome => ({ actions: [action], paid: [], others: [], total })
    const worth = new Map<ActionKind, number>([['production', 9], ['trade', 2], ['destiny', 1], ['discard', 6]])
    const { cost } = tuned({ planned: 1 }, () => chargedBy(worth, [plan('trade', 30), plan('destiny', 28), plan('production', 10)]))
    const after = (action: ActionKind) => worth.get(action)! - cost.get(action)!
    // The Trade is the best way to go on now, and giving up as far behind it as it was behind the Production.
    expect(after('trade')).toBe(2)
    expect(after('discard')).toBeLessThanOrEqual(-1)
    // With the Trade's marker on another empire, what is left still comes before giving up and before a marker that does nothing.
    expect(after('discard')).toBeLessThanOrEqual(after('production'))
    expect(-0.01 - cost.get('start')!).toBeLessThanOrEqual(after('destiny'))
  })
})
