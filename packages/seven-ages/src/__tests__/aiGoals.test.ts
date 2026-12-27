// The computer player's goals (ai/goals): what each finds in a position, how
// the findings are ranked, and that they steer its moves.

import { beforeAll, describe, expect, it } from 'vitest'
import { judge, rankedGoals } from '../ai/goals/index.ts'
import type { Goal } from '../ai/goals/goal.ts'
import { bestStrike, type Party } from '../ai/goals/strike.ts'
import { planBuilds } from '../ai/plans.ts'
import { simplestMove } from '../bots.ts'
import { ix } from '../engine/query.ts'
import { contextFor, NEW_ROOM_OPTIONS, type GameState } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'
import type { GameData, UnitId } from '../types.ts'

let midGame: GameState
beforeAll(() => {
  let s = newGame({ players: 3, seed: 5, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, endAfterTurn: 14 } })
  for (let i = 0; !(s.game.turn >= 6 && s.game.step.kind === 'build') && i < 4000; i++) s = play(s, simplestMove(s, 5), i)
  midGame = s
}, 60_000)

/** The producing empire alone on two areas next to each other, two spears in each, and a rival's stack of `rivals` swords beside the first (`beside`) only. */
function border(rivals: number, edit: (g: GameData) => void = () => {}) {
  const step = midGame.game.step
  if (step.kind !== 'build') throw new Error('no Production reached')
  const { player: me, empireId } = step
  const m = ix(contextFor(midGame, null))
  const land = (a: string) => m.area.get(a)!.kind === 'land'
  const round = (a: string) => (m.neighbours.get(a) ?? []).filter(land)
  const areas = Object.keys(midGame.game.areas).filter(land)
  const [front, back, beside] = areas.flatMap((a) => round(a).flatMap((b) => round(b).filter((c) => c !== a && !round(a).includes(c)).map((c) => [b, a, c])))[0]
  const rival = Object.values(midGame.game.empires).find((e) => e.owner !== me)!
  const s = arrange(midGame, (g) => {
    g.units = {}
    g.leaders = {}
    for (const st of Object.values(g.areas)) Object.assign(st, { heldBy: null, city: 0, fort: false, disordered: false, temple: null, capitalOf: null, artefacts: [] })
    const put = (n: number, e: string, type: string, area: string) => {
      for (let i = 0; i < n; i++) {
        const id = `${e}-${area}-${i}` as UnitId
        g.units[id] = { id, empireId: e, type, set: g.empires[e].counterSet, area, mp: 0 }
      }
      if (n) g.areas[area].heldBy = e
    }
    put(2, empireId, 'spear', front)
    put(2, empireId, 'spear', back)
    // Its homeland and capital, so that it matters.
    Object.assign(g.empires[empireId], { homeland: front, capital: front })
    g.areas[front].capitalOf = empireId
    put(rivals, rival.id, 'sword', beside)
    g.empires[empireId].money = 20
    edit(g)
  })
  return { s, me, empireId, rival, front, back, beside }
}

const securityOf = (s: GameState, me: string, empireId: string) => rankedGoals(s, me).find((f) => f.goal.id === 'security' && f.empireId === empireId)!

describe('security', () => {
  it('is no threat with nobody near', () => {
    const { s, me, empireId } = border(0)
    expect(securityOf(s, me, empireId)).toMatchObject({ verdict: 'none', stake: 0, reasons: [] })
  })

  it('is a threat with a strong stack next door, saying who, where and how likely', () => {
    const { s, me, empireId, rival, front, beside } = border(6)
    const found = securityOf(s, me, empireId)
    expect(found.verdict).toBe('threat')
    expect(found.answer.label).toBe('Threat')
    expect(found.stake).toBeGreaterThan(0)
    expect(found.reasons[0]).toMatchObject({ rival: rival.id, areas: [front, beside] })
    expect(found.reasons[0].text).toContain('with 5 units')
    expect(found.reasons[0].parts.map((p) => p.label)).toEqual(['Capacity', 'Desire'])
  })

  it('is no threat from a lone unit, which has to stay, nor from an empire under a peace treaty', () => {
    const one = border(1)
    expect(securityOf(one.s, one.me, one.empireId).verdict).toBe('none')
    const { s, me, empireId } = border(6, (g) => {
      const step = g.step as { empireId: string; player: string }
      const other = Object.values(g.empires).find((e) => e.owner !== step.player)!
      g.peaceTreaties = [{ a: step.empireId, b: other.id, areaA: 'x', areaB: 'y' }]
    })
    expect(securityOf(s, me, empireId).verdict).toBe('none')
  })

  it('sees another player’s stack only by its top counter and height', () => {
    const { s, me, empireId, beside } = border(6)
    const top = securityOf(s, me, empireId)
    const hidden = arrange(s, (g) => {
      const under = Object.values(g.units).filter((u) => u.area === beside).slice(1)
      for (const u of under) u.type = 'spear'
    })
    expect(securityOf(hidden, me, empireId)).toEqual(top)
  })

  it('builds where the threat is, not where it isn’t', () => {
    const { s, me, front, back } = border(5)
    const { parts } = planBuilds(s, me, judge(contextFor(s, null), me))
    const at = (area: string) => parts.filter((p) => (p.type === 'BUILD' || p.type === 'BUILD_FORT') && p.area === area).length
    expect(at(front)).toBeGreaterThan(at(back))
  })
})

describe('goals', () => {
  it('ranks what calls for something first, then by what is at stake', () => {
    const say = (id: string, alarm: boolean, stake: number): Goal => ({
      id,
      name: id,
      question: '?',
      verdicts: [{ id: 'v', label: 'V', tone: alarm ? 'alarm' : 'calm', means: '' }],
      assess: () => ({ findings: [{ empireId: 'e', verdict: 'v', stake, reasons: [] }], worth: () => 0 }),
    })
    const { s, me } = border(0)
    expect(rankedGoals(s, me, [say('calm', false, 9), say('small', true, 1), say('big', true, 2)]).map((f) => f.goal.id)).toEqual(['big', 'small', 'calm'])
  })

  it('counts a goal in what a position is worth', () => {
    const { s, me } = border(0)
    const ctx = contextFor(s, null)
    const goal: Goal = { id: 'x', name: 'x', question: '?', verdicts: [], assess: () => ({ findings: [], worth: () => 5 }) }
    expect(judge(ctx, me, [goal]).value(ctx)).toBeCloseTo(judge(ctx, me, []).value(ctx) + 5)
  })
})

describe('capacity and desire', () => {
  const parts = ({ s, me, empireId }: { s: GameState; me: string; empireId: string }) => Object.fromEntries(securityOf(s, me, empireId).reasons[0].parts.map((p) => [p.label, p.value]))
  /** The front area farmland, with grain or without: the same to defend. */
  const farmland = (resources: 'grain'[]) => (g: GameData) => {
    const front = Object.keys(g.areas).find((a) => g.areas[a].capitalOf)!
    g.map = { ...g.map, areas: g.map.areas.map((a) => (a.id === front ? { ...a, terrain: 'fertile' as const, resources } : a)) }
  }

  it('a rich area is desired more, with the same capacity', () => {
    const [poor, rich] = [parts(border(5, farmland([]))), parts(border(5, farmland(['grain'])))]
    expect(rich.Capacity).toBeCloseTo(poor.Capacity)
    expect(rich.Desire).toBeGreaterThan(poor.Desire)
  })

  it('takes both for a threat', () => {
    const { reasons, verdict } = securityOf(border(5).s, border(5).me, border(5).empireId)
    expect(verdict === 'threat').toBe(reasons[0].parts[0].value > 0 && reasons[0].parts[1].value >= 0.25)
  })

  /** Open land, one spear of the player's own in front, a stack of spears beside it: `attackers` of them can go. */
  const spears = (attackers: number, defenders: number, edit: (g: GameData) => void = () => {}) =>
    border(attackers + 1, (g) => {
      const front = Object.keys(g.areas).find((a) => g.areas[a].capitalOf)!
      const own = g.areas[front].heldBy!
      g.map = { ...g.map, areas: g.map.areas.map((a) => (a.id === front ? { ...a, terrain: 'fertile' as const } : a)), borders: g.map.borders.map(({ river: _river, arrow: _arrow, ...b }) => b) }
      for (const e of Object.values(g.empires)) Object.assign(e, { elites: 0, level: g.empires[own].level })
      for (const p of Object.values(g.players)) p.hand = p.hand.slice(0, 2)
      for (const u of Object.values(g.units)) Object.assign(u, { type: 'spear', set: g.empires[own].counterSet })
      Object.values(g.units).filter((u) => u.area === front).slice(defenders).forEach((u) => delete g.units[u.id])
      edit(g)
    })

  it('a force no stronger than the defence has no capacity: the defender wins ties', () => {
    const equal = spears(1, 1)
    const found = securityOf(equal.s, equal.me, equal.empireId)
    expect(found).toMatchObject({ verdict: 'none', stake: 0 })
    expect(found.reasons[0].parts[0]).toMatchObject({ label: 'Capacity', value: 0 })
    expect(found.reasons[0].parts[0].sum).toContain('the defender wins a tie')
    expect(parts(spears(2, 1)).Capacity).toBeGreaterThan(0.5)
  })

  it('a rival with a full hand counts as a little stronger, whatever the cards are', () => {
    const cards = (n: number, from: number) => spears(1, 1, (g) => {
      const other = Object.values(g.empires).find((e) => Object.values(g.units).some((u) => u.empireId === e.id && u.id.endsWith('-0')) && e.owner !== (g.step as { player: string }).player)!
      g.players[other.owner].hand = Array.from({ length: n }, (_, i) => from + i)
    })
    expect(parts(cards(4, 1001)).Capacity).toBe(0)
    expect(parts(cards(5, 1001)).Capacity).toBeGreaterThan(0)
    expect(parts(cards(5, 1050))).toEqual(parts(cards(5, 1001)))
  })

  it('sends somebody, and leaves out those whose landing helps the defence more than they add', () => {
    const { s, rival, empireId } = border(2)
    const party = (over: Party['over'], strength: number): Party => ({ from: over, units: 1, strength, over, siege: false })
    const best = (...parties: Party[]) => bestStrike(contextFor(s, null), parties, rival, s.game.empires[empireId])
    expect(best(party('sea', 1))).toMatchObject({ parties: [{ from: 'sea' }], attack: 1, entry: 2 })
    expect(best(party('land', 4), party('sea', 1))).toMatchObject({ parties: [{ from: 'land' }], attack: 4, entry: 0 })
    expect(best(party('land', 4), party('sea', 5))).toMatchObject({ attack: 9, entry: 2 })
  })

  it('never fears the player’s own other empires', () => {
    const { s, me, empireId, rival } = border(6, (g) => {
      const step = g.step as { player: string }
      for (const e of Object.values(g.empires)) e.owner = step.player
    })
    expect(s.game.empires[rival.id].owner).toBe(me)
    expect(securityOf(s, me, empireId)).toMatchObject({ verdict: 'none', stake: 0, reasons: [] })
  })
})
