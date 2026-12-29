// What the computer player expects an empire to earn (ai/analysis/potential.ts), where games showed it to be far off.

import { beforeAll, describe, expect, it } from 'vitest'
import { weakest } from '../ai/analysis/falls.ts'
import { joining } from '../ai/analysis/newcomers.ts'
import { potentialOf } from '../ai/analysis/potential.ts'
import { expectedPlaces } from '../ai/evaluate.ts'
import { stacksOf } from '../ai/goals/strike.ts'
import { tuned, WEIGHTS } from '../ai/weights.ts'
import { simplestMove } from '../bots.ts'
import { NEW_ROOM_OPTIONS, readingContext, type GameState } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'

/** Early on the second turn, with one empire each on the map. */
let early: GameState
beforeAll(() => {
  let s: GameState = newGame({ players: 5, seed: 5, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, deusVult: true, maxEmpires: 3, endAfterTurn: 14 } })
  for (let i = 0; !(s.game.turn >= 2 && s.game.step.kind === 'markers' && !s.game.window) && i < 4000; i++) s = play(s, simplestMove(s, 5), i)
  early = arrange(s, (g) => {
    g.leaders = {}
    for (const st of Object.values(g.areas)) st.disordered = false
    for (const e of Object.values(g.empires)) e.cardArtefacts = []
  })
}, 60_000)

const seen = (s: GameState, id: string) => tuned({ ...WEIGHTS, greedy: 1, sense: 1, whole: 1 }, () => potentialOf(readingContext(s), id, 6))

describe('units aboard a ship', () => {
  it('are no stack that could march', () => {
    const [id, unit] = Object.entries(early.game.units).find(([, u]) => u.empireId !== 'kingdom')!
    const s = arrange(early, (g) => {
      for (const u of Object.values(g.units)) if (u.empireId === unit.empireId) u.aboard = id
    })
    const stacks = stacksOf(readingContext(s))
    expect([...stacks.values()].flatMap((x) => [...x.values()]).every((x) => x.length > 0)).toBe(true)
    expect(stacks.has(unit.empireId)).toBe(false)
  })
})

describe('what an empire may expect', () => {
  it('counts the religion a Religious leader can start', () => {
    const id = Object.keys(early.game.empires)[0]
    const area = Object.entries(early.game.areas).find(([, a]) => a.heldBy === id)?.[0] ?? Object.values(early.game.units).find((u) => u.empireId === id)!.area
    const led = arrange(early, (g) => {
      g.leaders.moses = { id: 'moses', counter: 'moses', name: 'Moses', types: ['religious'], named: true, empireId: id, area }
    })
    const religion = (s: GameState) => seen(s, id).categories.find((c) => c.id === 'religion')?.potential ?? 0
    expect(religion(early)).toBe(0)
    expect(religion(led)).toBeGreaterThan(1)
  })

  it('counts empires yet to start among the rivals, more of them the further off', () => {
    const ctx = readingContext(early)
    const places = [0, 1, 3, 6].map((t) => expectedPlaces(3, [], 2, joining(ctx, { kind: 'areas', areaKind: 'all', region: 'world', n: 2 }, 0, 6)[t]))
    expect(places[0]).toBeCloseTo(2, 1)
    expect(places[2]).toBeLessThan(places[1])
    expect(places[3]).toBeLessThan(places[2])
    // With every place taken nobody is still to come.
    const full = readingContext(arrange(early, (g) => void (g.players = {})))
    expect(joining(full, { kind: 'cities', n: 1 }, 0, 6).flat()).toEqual([])
  })
})

describe('the danger to a capital', () => {
  // Under even odds one of ten capitals with other land beside them fell within three turns, where the forecast had said more than two of ten.
  it('is judged lower once everything that counts has gone into the odds', () => {
    let seen = 0
    let s = early
    for (let i = 0; !(s.game.turn >= 8 && s.game.step.kind === 'markers' && !s.game.window) && i < 6000; i++) s = play(s, simplestMove(s, 5), i)
    const ctx = readingContext(s)
    for (const e of Object.values(s.game.empires)) {
      const at = (whole: number) => tuned({ ...WEIGHTS, beside: 1, sense: 1, guard: 0, whole }, () => weakest(ctx, e.id, 6, 9)).find((x) => x.area === e.capital)
      const [before, now] = [at(0), at(1)]
      if (!before || !now || Object.values(s.game.areas).filter((a) => a.heldBy === e.id).length < 2 || !(before.by.odds > 0)) continue
      seen++
      expect(now.chance).toBeLessThan(before.chance)
    }
    expect(seen).toBeGreaterThan(0)
  }, 60_000)
})
