// The computer player's goals (ai/goals): what each finds in a position, how
// the findings are ranked, and that they steer its moves.

import { beforeAll, describe, expect, it } from 'vitest'
import { GOALS, judge, livesOf, rankedGoals } from '../ai/goals/index.ts'
import type { Goal } from '../ai/goals/goal.ts'
import { chancesOf } from '../ai/goals/chances.ts'
import { lastGoodRank } from '../ai/goals/life.ts'
import { Evaluator, expectedPlaces, nearPlaces, winChance } from '../ai/evaluate.ts'
import { bestStrike, type Party } from '../ai/goals/strike.ts'
import { planBuilds } from '../ai/plans.ts'
import { tuned, WEIGHTS } from '../ai/weights.ts'
import { simplestMove } from '../bots.ts'
import { UNIT_TYPES } from '../data/units.ts'
import { ix, statsOf } from '../engine/query.ts'
import { contextFor, NEW_ROOM_OPTIONS, type GameState } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'
import type { GameData, Unit, UnitId } from '../types.ts'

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

  it('is no safer for a lone unit sent into the army that threatens', () => {
    const { s, me, empireId, beside } = border(6)
    const goal = GOALS.find((g) => g.id === 'security')!
    const ctx = contextFor(s, null)
    const assessed = goal.assess(ctx, me, new Evaluator(ctx, me))
    const sent = (units: number) =>
      assessed.worth(
        contextFor(arrange(s, (g) => {
          g.step = { kind: 'move', marker: 'm', player: me, empireId, pass: 1, strategistOnly: false, specialLeft: 0, invaded: [], crossed: [], censured: false, startControl: [] }
          for (let i = 0; i < units; i++) g.units[`x${i}` as UnitId] = { id: `x${i}` as UnitId, empireId, type: 'sword', set: g.empires[empireId].counterSet, area: beside, mp: 0 }
        }), null),
        new Map(),
      )
    expect(sent(0)).toBeLessThan(0)
    expect(sent(1)).toBeCloseTo(sent(0), 1)
    expect(sent(12)).toBeCloseTo(0, 1)
  })

  it('builds first where the threat is', () => {
    const { s, me, front } = border(5)
    const built = (goals: Goal[]) => planBuilds(s, me, judge(contextFor(s, null), me, goals)).parts
    const [first] = built(GOALS)
    expect(first).toMatchObject({ type: 'BUILD', area: front })
    // It is the goal that says so.
    expect(built([])[0]).not.toEqual(first)
  })
})

describe('the odds of a battle', () => {
  /** The chance of six units of a kind against four swords in a city, their way in as given. */
  const odds = (type: string, way: { invaded?: boolean; crossed?: boolean } = {}) => {
    const { s, me, empireId, rival, beside } = border(4)
    const fought = arrange(s, (g) => {
      g.areas[beside].city = 3
      g.step = { kind: 'move', marker: 'm', player: me, empireId, pass: 1, strategistOnly: false, specialLeft: 0, invaded: way.invaded ? [beside] : [], crossed: way.crossed ? [beside] : [], censured: false, startControl: [] }
      for (let i = 0; i < 6; i++) g.units[`x${i}` as UnitId] = { id: `x${i}` as UnitId, empireId, type: i ? 'sword' : type, set: g.empires[empireId].counterSet, area: beside, mp: 0 }
    })
    const ctx = contextFor(fought, null)
    return { chance: winChance(ctx, beside, empireId, rival.id, me), ctx, me, empireId, rival, beside }
  }

  it('are worse for a landing or over a river, and better with a siege unit against a city', () => {
    const plain = odds('sword').chance
    expect(odds('sword', { crossed: true }).chance).toBeLessThan(plain)
    expect(odds('sword', { invaded: true }).chance).toBeLessThan(odds('sword', { crossed: true }).chance)
    const { set } = Object.values(midGame.game.units)[0]
    const front = (type: string) => statsOf({ type, set } as Unit).front
    const siege = UNIT_TYPES.find((t) => t.siege && front(t.id) <= front('sword'))!
    expect(odds(siege.id).chance).toBeGreaterThan(plain)
  })
})

describe('goals', () => {
  it('ranks what calls for something first, then by what is at stake', () => {
    const say = (id: string, alarm: boolean, stake: number): Goal => ({
      id,
      name: id,
      question: '?',
      stake: '',
      verdicts: [{ id: 'v', label: 'V', tone: alarm ? 'alarm' : 'calm', means: '' }],
      assess: () => ({ findings: [{ empireId: 'e', verdict: 'v', stake, reasons: [] }], worth: () => 0 }),
    })
    const { s, me } = border(0)
    expect(rankedGoals(s, me, [say('calm', false, 9), say('small', true, 1), say('big', true, 2)]).map((f) => f.goal.id)).toEqual(['big', 'small', 'calm'])
  })

  it('counts a goal in what a position is worth', () => {
    const { s, me } = border(0)
    const ctx = contextFor(s, null)
    const goal: Goal = { id: 'x', name: 'x', question: '?', stake: '', verdicts: [], assess: () => ({ findings: [], worth: () => 5 }) }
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
    const party = (over: Party['over'], strength: number): Party => ({ from: over, via: over, units: 1, strength, over, siege: false })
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

describe('opportunities', () => {
  const foundIn = (s: GameState, me: string, empireId: string) => rankedGoals(s, me).find((f) => f.goal.id === 'opportunities' && f.empireId === empireId)!
  const chancesIn = (s: GameState, me: string) => {
    const ctx = contextFor(s, null)
    const ev = new Evaluator(ctx, me)
    return chancesOf(ctx, me, ev, ev.harvest(ctx))
  }

  it('sees open land beside its units, and none it already holds', () => {
    const { s, me, empireId, back, front } = border(0)
    const land = chancesIn(s, me).filter((c) => c.how === 'take')
    expect(land.length).toBeGreaterThan(0)
    for (const c of land) {
      expect(c).toMatchObject({ empireId, chance: 1, sum: 'nobody to fight' })
      expect([front, back]).not.toContain(c.areas[0])
    }
  })

  it('takes an enemy’s land for an opportunity only with the stronger force', () => {
    const attack = (n: number) => {
      const { s, me, rival, front, beside, empireId } = border(2, (g) => {
        const from = Object.keys(g.areas).find((a) => g.areas[a].capitalOf)!
        for (let i = 2; i < n; i++) g.units[`x${i}`] = { ...Object.values(g.units).find((u) => u.area === from)!, id: `x${i}` }
      })
      expect(s.game.areas[front].heldBy).toBe(empireId)
      return chancesIn(s, me).find((c) => c.rival === rival.id && c.how === 'take' && c.areas[0] === beside)
    }
    expect(attack(2)).toBeUndefined()
    expect(attack(12)!.chance).toBeGreaterThan(0.5)
  })

  it('never offers the land of the player’s own other empires', () => {
    const { s, me } = border(1, (g) => {
      const step = g.step as { player: string }
      for (const e of Object.values(g.empires)) e.owner = step.player
      for (let i = 0; i < 9; i++) {
        const from = Object.keys(g.areas).find((a) => g.areas[a].capitalOf)!
        g.units[`x${i}`] = { ...Object.values(g.units).find((u) => u.area === from)!, id: `x${i}` }
      }
    })
    expect(chancesIn(s, me).filter((c) => c.how === 'take' && s.game.areas[c.areas[0]].heldBy)).toEqual([])
  })

  it('offers to restore order only where it can be paid for', () => {
    const disordered = (money: number) => {
      const { s, me, empireId } = border(0, (g) => {
        const front = Object.keys(g.areas).find((a) => g.areas[a].capitalOf)!
        g.areas[front].disordered = true
        g.empires[g.areas[front].heldBy!].money = money
      })
      return chancesIn(s, me).filter((c) => c.how === 'order' && c.empireId === empireId)
    }
    expect(disordered(30)).toHaveLength(1)
    expect(disordered(30)[0].change.money).toBeLessThan(0)
    expect(disordered(0)).toEqual([])
  })

  it('names the best chance of each kind, with what it brings', () => {
    const { s, me, empireId } = border(0)
    const found = foundIn(s, me, empireId)
    expect(found.reasons.length).toBeLessThanOrEqual(4)
    const labels = found.reasons.flatMap((r) => r.parts.map((p) => p.label))
    expect(labels).toContain('Chance')
    expect(labels).toContain('Worth')
    expect(found.reasons.some((r) => r.parts.some((p) => p.label === 'Income' || p.label === 'Glory' || p.label === 'Progress'))).toBe(true)
  })

  it('leaves the position as it was, and takes nothing from the player’s hand into what it says', () => {
    const { s, me } = border(4)
    const before = JSON.stringify(s.game)
    const shown = rankedGoals(s, me)
    expect(JSON.stringify(s.game)).toBe(before)
    const other = arrange(s, (g) => (g.players[me].hand = g.players[me].hand.map(() => 0)))
    expect(rankedGoals(other, me)).toEqual(shown)
  })

  it('neither does so with the glory ahead judged, for the player or for its rivals', () => {
    const { s, me } = border(4)
    const greedy = (state: GameState) => tuned({ greedy: 1, relay: 1, won: 1, settle: 1, fed: 1 }, () => JSON.stringify([rankedGoals(state, me), livesOf(state, me)]))
    // As a player online sees it: nobody's cards known.
    const hidden = arrange(s, (g) => {
      for (const p of Object.values(g.players)) p.hand = p.hand.map(() => 0)
    })
    expect(greedy(hidden)).toBe(greedy(s))
  })
})

describe('an empire’s life', () => {
  /** The producing empire's life with its rivals strong or gone, late in the game or not. */
  const life = (edit: (g: GameData, mine: string) => void, turnsLeft: number) => {
    const { s, me, empireId } = border(0, (g) => edit(g, (g.step as { empireId: string }).empireId))
    const late: GameState = { ...s, game: { ...s.game, turn: 15 - turnsLeft } }
    return Object.fromEntries(livesOf(late, me))[empireId]
  }

  it('counts the lowest third as low, with three empires or more', () => {
    expect([1, 2, 3, 6, 13].map(lastGoodRank)).toEqual([1, 2, 2, 4, 9])
  })

  it('goes on while it ranks well, till the game ends', () => {
    const first = life(() => {}, 5)
    expect(['holding', 'rising']).toContain(first.course)
    expect(first.harvests).toBe(5)
  })

  it('is over when it ranks low and can’t come back: fewer turns left, less chance to', () => {
    // Nothing of its own but one unit far behind, the others with plenty.
    const outranked = (g: GameData, mine: string) => {
      for (const u of Object.values(g.units)) delete g.units[u.id]
      const areas = Object.keys(g.areas)
      Object.values(g.empires).filter((e) => e.id !== mine).forEach((e, n) => {
        for (let i = 0; i < 12; i++) {
          const area = i || !e.homeland ? areas[(n * 12 + i) * 3 % areas.length] : e.homeland
          const id = `${e.id}-${i}`
          g.units[id] = { id, empireId: e.id, type: 'spear', set: e.counterSet, area, mp: 0 }
          Object.assign(g.areas[area], { heldBy: e.id, city: 2 })
        }
        e.level = 30
        e.money = 60
      })
    }
    const [early, late] = [life(outranked, 9), life(outranked, 1)]
    expect(late.rank).toBeGreaterThan(lastGoodRank(late.empires))
    expect(late.course).toBe('finished')
    expect(late.harvests).toBe(1)
    expect(['behind', 'finished']).toContain(early.course)
  })

  it('makes the same gain worth more with a long life ahead', () => {
    const [long, short] = [life(() => {}, 9), life(() => {}, 2)]
    for (const change of [{ glory: 1 }, { income: 5 }, { levels: 2 }]) expect(long.worth(change)).toBeGreaterThan(short.worth(change))
  })
})

describe('the glory sources on the cards', () => {
  it('draw an empire on while a place is still far off, more the nearer it comes', () => {
    // A place it already has is left out of the way still to go (WEIGHTS.won), so the two are looked at together.
    const both: typeof nearPlaces = (v, rivals, places) => nearPlaces(v, rivals, places) + WEIGHTS.won * expectedPlaces(v, rivals, places)
    const step = (of: typeof nearPlaces, v: number) => of(v + 1, [9], 1) - of(v, [9], 1)
    // Out of reach, it scores nothing whatever it adds; from afar every step counts.
    expect(step(expectedPlaces, 3)).toBeLessThan(0.01)
    expect(step(nearPlaces, 3)).toBeGreaterThan(0.02)
    expect(step(both, 6)).toBeGreaterThan(step(both, 3))
    expect(nearPlaces(0, [9], 1)).toBe(0)
  })

  it('count rivals’ glory for more when well ahead, and for less when behind', () => {
    const rivalry = (mine: number, theirs: number) => {
      const { s, me } = border(0, (g) => {
        const own = (g.step as { player: string }).player
        for (const [id, p] of Object.entries(g.players)) p.glory = id === own ? mine : theirs
      })
      return new Evaluator(contextFor(s, null), me).rivalry
    }
    expect(rivalry(40, 40)).toBeCloseTo(WEIGHTS.rivals / 2)
    expect(rivalry(60, 30)).toBeGreaterThan(rivalry(40, 40))
    expect(rivalry(30, 60)).toBeLessThan(rivalry(40, 40))
    expect(tuned({ leading: 0 }, () => rivalry(60, 30))).toBeCloseTo(WEIGHTS.rivals / 2)
  })

  it('make keeping a rival from scoring an opportunity, also where the empire scores nothing itself', () => {
    // The rival's homeland is beside a strong stack of the player's, whose own card has nothing to do with it.
    const { s, me, rival } = border(2, (g) => {
      const own = (g.step as { empireId: string }).empireId
      const from = Object.keys(g.areas).find((a) => g.areas[a].capitalOf)!
      for (let i = 0; i < 12; i++) g.units[`x${i}`] = { ...Object.values(g.units).find((u) => u.area === from && u.empireId === own)!, id: `x${i}` }
      for (const e of Object.values(g.empires)) if (e.id !== own) e.homeland = Object.keys(g.areas).find((a) => g.areas[a].heldBy === e.id) ?? e.homeland
    })
    const ctx = contextFor(s, null)
    const ev = new Evaluator(ctx, me)
    const rates = ev.harvest(ctx)
    const taken = chancesOf(ctx, me, ev, rates).find((c) => c.how === 'take' && c.rival === rival.id)!
    expect(taken.change.block).toBeGreaterThan(0)
    expect(taken.change.blocked).toBe(rival.id)
  })
})
