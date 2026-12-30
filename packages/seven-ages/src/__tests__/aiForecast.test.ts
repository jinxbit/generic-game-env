// What the computer player expects an empire to earn (ai/analysis/potential.ts), where games showed it to be far off.

import { beforeAll, describe, expect, it } from 'vitest'
import { attackOn, movesBetween, urgency, weakest } from '../ai/analysis/falls.ts'
import { joining } from '../ai/analysis/newcomers.ts'
import { potentialOf } from '../ai/analysis/potential.ts'
import { expectedPlaces } from '../ai/evaluate.ts'
import { stacksOf } from '../ai/goals/strike.ts'
import { tuned, WEIGHTS } from '../ai/weights.ts'
import { simplestMove } from '../bots.ts'
import { ix } from '../engine/query.ts'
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

describe('who moves first next turn', () => {
  const seats = ['p1', 'p2', 'p3', 'p4', 'p5']
  const at = (firstPlayer: string, step: unknown = { kind: 'move' }) => (me: string, rival: string) => movesBetween({ seats, g: { firstPlayer, step } } as unknown as Parameters<typeof movesBetween>[0], me, rival)
  it('counts how often a rival marches before the player does again', () => {
    const moves = at('p2')
    // The First player goes last next turn: everybody has two moves in between, and the First player none in anybody else's.
    expect([moves('p2', 'p3'), moves('p2', 'p1'), moves('p3', 'p2'), moves('p1', 'p2')]).toEqual([2, 2, 0, 0])
    expect([moves('p3', 'p5'), moves('p5', 'p3')]).toEqual([1, 1])
    // Between two they take turns: two in a row, then two in a row.
    const duel = (first: string, me: string, rival: string) => movesBetween({ seats: ['a', 'b'], g: { firstPlayer: first, step: { kind: 'move' } } } as unknown as Parameters<typeof movesBetween>[0], me, rival)
    expect([duel('a', 'a', 'b'), duel('a', 'b', 'a')]).toEqual([2, 0])
  })
  it('leaves out this turn once its Manoeuvres are over', () => {
    const moves = at('p2', { kind: 'flip', action: 'civilise' })
    expect([moves('p2', 'p3'), moves('p3', 'p5'), moves('p5', 'p3'), moves('p3', 'p2')]).toEqual([1, 0, 1, 0])
  })
  it('changes the danger only with its weight on', () => {
    const ctx = readingContext(early)
    const [mine, theirs] = Object.values(early.game.empires).sort((a, b) => Number(b.owner === early.game.firstPlayer) - Number(a.owner === early.game.firstPlayer))
    const of = (order: number, me: string, rival: string) => tuned({ ...WEIGHTS, order }, () => urgency(ctx, me, rival))
    expect(of(0, mine.id, theirs.id)).toBe(1)
    expect(of(1, mine.id, theirs.id)).toBeGreaterThan(1)
    expect(of(1, theirs.id, mine.id)).toBeLessThan(1)
  })
})

describe('a rival with a Strategist', () => {
  it('is a danger to the capital behind the area next door', () => {
    const [mine, theirs] = Object.values(early.game.empires)
    const m = ix(readingContext(early))
    const land = (a: string) => m.area.get(a)!.kind === 'land'
    const round = (a: string) => (m.neighbours.get(a) ?? []).filter(land)
    // Three areas in a row, the first and the last without a border, and no other land in between them.
    const [far, over, home] = Object.keys(early.game.areas).filter(land).flatMap((a) => round(a).flatMap((b) => round(b).filter((c) => c !== a && !round(c).includes(a) && round(a).filter((x) => round(c).includes(x)).length === 1).map((c) => [a, b, c])))[0]
    const odds = (onward: number, types: string[]) => {
      const s = arrange(early, (g) => {
        g.units = {}
        for (const st of Object.values(g.areas)) Object.assign(st, { heldBy: null, city: 0, fort: false, capitalOf: null })
        const put = (id: string, empireId: string, area: string) => {
          g.units[id] = { id, empireId, type: 'spear', set: g.empires[empireId].counterSet, area, mp: 0 }
          g.areas[area].heldBy = empireId
        }
        for (let i = 0; i < 6; i++) put(`t${i}`, theirs.id, far)
        put('m0', mine.id, over)
        put('m1', mine.id, home)
        g.leaders = { l1: { id: 'l1', counter: 'l1', name: 'Tuthmosis III', types, named: true, empireId: theirs.id, area: far } } as unknown as typeof g.leaders
      })
      return tuned({ ...WEIGHTS, onward }, () => attackOn(readingContext(s), home, mine.id).odds)
    }
    expect(odds(0, ['strategist'])).toBe(0)
    expect(odds(1, ['tactician'])).toBe(0)
    expect(odds(1, ['strategist'])).toBeGreaterThan(0.5)
  })
})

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
