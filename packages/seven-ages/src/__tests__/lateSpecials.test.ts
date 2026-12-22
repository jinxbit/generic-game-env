// Rules version 10 (`GameData.lateSpecials`): the age 2-3 CE empire specials
// that versions 2-9 left as text — Saxon ships (c23), the Numidian cavalry
// swap (c114), repeat promotions of the Dalai Lama and Il Papa (c148, c89),
// the Vietnamese evading before conflict (c84) and Alaric joining the
// Visigoths (c125). Each test checks a game without the flag too.

import { createRandom } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { CE_CARDS, CE_ID_BASE } from '../data/cards/ce/index.ts'
import { firstLevelOf } from '../data/progress.ts'
import { promoteNamed } from '../engine/civilise.ts'
import { retreatDecision, startConflicts } from '../engine/conflict.ts'
import type { Ctx } from '../engine/context.ts'
import { move, shipCapacity } from '../engine/manoeuvre.ts'
import { ix, specialsOf } from '../engine/query.ts'
import { assassinate, assassinationTargets, assassinPick } from '../engine/assassination.ts'
import { incomeOf, waterIncome } from '../engine/production.ts'
import { inRegion } from '../engine/map.ts'
import { marriageActionEnds, marry } from '../engine/marriage.ts'
import { finishSetupStage, setupSpecial, setupSpecialChoices, startAge, startEmpire, startOptions } from '../engine/start.ts'
import { tradeSettle } from '../engine/trade.ts'
import { contextFor, pendingOf } from '../rules.ts'
import { newGame } from '../testing.ts'
import type { Empire, TradeState } from '../types.ts'

const card = (no: number) => CE_ID_BASE + no

function world(on = true): Ctx {
  const s = newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'] } })
  const ctx = contextFor(s, createRandom('late-specials', 1))
  ctx.g.lateSpecials = on || undefined
  if (!on) delete ctx.g.lateSpecials
  return ctx
}

let unitSeq = 0

function raise(ctx: Ctx, no: number, opts: { owner?: string; age?: number; areas: string[]; units?: Record<string, string[]>; capital?: string }): Empire {
  const id = `e${no}`
  const age = opts.age ?? 2
  const e: Empire = {
    id,
    cardId: card(no),
    owner: opts.owner ?? 'p1',
    counterSet: opts.owner === 'p2' ? 'blue-dark' : 'red-dark',
    name: CE_CARDS.find((c) => c.id === card(no))!.empire.name,
    level: firstLevelOf(age),
    money: 10,
    capital: opts.capital ?? null,
    homeland: opts.capital ?? opts.areas[0] ?? null,
    elites: 0,
    cardArtefacts: [],
    plusGo: 0,
    plusGoUsedTurn: 0,
    noCavalry: false,
    noShips: false,
    usedWildTurn: 0,
    tradedTurn: 0,
    startedTurn: 0,
    startAge: age,
    lostAreaTurn: 0,
    defendedAgainst: [],
    renouncedReligions: [],
    passed49At: null,
  }
  ctx.g.empires[id] = e
  for (const area of opts.areas) {
    ctx.g.areas[area].heldBy = id
    for (const type of opts.units?.[area] ?? ['spear']) {
      const uid = `test-u${++unitSeq}` // never an id the engine hands out
      ctx.g.units[uid] = { id: uid, empireId: id, type, set: e.counterSet, area, mp: 0 }
    }
  }
  if (opts.capital) ctx.g.areas[opts.capital].capitalOf = id
  return e
}

function free(ctx: Ctx, n = 1): string[] {
  return ctx.g.map.areas.filter((a) => a.kind === 'land' && !ctx.g.areas[a.id].heldBy).slice(0, n).map((a) => a.id)
}

describe('Saxons (c23): two land units per ship in age 2', () => {
  function crossing(on: boolean) {
    const ctx = world(on)
    const m = ix(ctx)
    // A coastal land area, a sea next to it, and another coastal land area on that sea.
    for (const from of m.map.areas.filter((a) => a.kind === 'land' && m.coastal.has(a.id))) {
      for (const sea of (m.neighbours.get(from.id) ?? []).filter((x) => m.area.get(x)!.kind === 'sea')) {
        const to = (m.neighbours.get(sea) ?? []).find((x) => x !== from.id && m.area.get(x)!.kind === 'land' && m.coastal.has(x))
        if (!to) continue
        const saxons = raise(ctx, 23, { areas: [from.id], units: { [from.id]: ['galley', 'spear', 'spear', 'spear'] } })
        ctx.g.step = { kind: 'move', marker: 'mk', player: 'p1', empireId: saxons.id, pass: 1, strategistOnly: false, specialLeft: 0, startControl: [from.id], invaded: [], crossed: [], censured: false }
        const [galley, s1, s2] = Object.values(ctx.g.units).filter((u) => u.empireId === saxons.id)
        return { ctx, saxons, go: () => move(ctx, 'p1', [galley.id, s1.id, s2.id], [], [sea, to]) }
      }
    }
    throw new Error('no crossing')
  }

  it('carries two land units on one ship', () => {
    const { ctx, saxons, go } = crossing(true)
    expect(shipCapacity(ctx, saxons)).toBe(2)
    go()
  })

  it('carries one before rules version 10, and in other ages', () => {
    expect(() => crossing(false).go()).toThrow(/one land unit/)
    const { ctx, saxons } = crossing(true)
    saxons.level = firstLevelOf(3)
    expect(shipCapacity(ctx, saxons)).toBe(1)
  })
})

describe('Numidians (c114): send 2 cavalry to a trade partner’s capital for 1 glory', () => {
  function settle(on: boolean) {
    const ctx = world(on)
    const [a, b, cap] = free(ctx, 3)
    const numidians = raise(ctx, 114, { areas: [a, b], units: { [a]: ['ltHorse', 'ltHorse'], [b]: ['spear'] } })
    const partner = raise(ctx, 63, { areas: [cap], owner: 'p2', capital: cap })
    const trade = { empireId: numidians.id, partner: partner.id, result: { winner: null, values: {}, advanced: {}, income: {} }, settling: ['p1', 'p2'], waiting: [], cards: {}, round: 1, prompt: 1, scientistDraw: null } as unknown as TradeState
    ctx.g.step = { kind: 'trade', marker: 'mk', player: 'p1', empireId: numidians.id, trade } as never
    const horses = Object.values(ctx.g.units).filter((u) => u.empireId === numidians.id && u.type === 'ltHorse').map((u) => u.id)
    return { ctx, cap, partner, go: () => tradeSettle(ctx, 'p1', 0, undefined, undefined, horses) }
  }

  it('moves them to the partner’s capital as its own units, for 1 glory', () => {
    const { ctx, cap, partner, go } = settle(true)
    go()
    expect(Object.values(ctx.g.units).filter((u) => u.area === cap && u.empireId === partner.id && u.type === 'ltHorse')).toHaveLength(2)
    expect(ctx.g.players.p1.glory).toBe(1)
  })

  it('is refused before rules version 10', () => {
    expect(() => settle(false).go()).toThrow(/no cavalry swap/)
  })
})

describe('Tibet, Papal States (c148, c89): the named leader may be promoted once per age', () => {
  function tibet(on: boolean) {
    const ctx = world(on)
    const [home] = free(ctx)
    const e = raise(ctx, 148, { areas: [home], age: 3 })
    ctx.g.namedUsed.push('Dalai Lama')
    ctx.g.step = { kind: 'civilise', marker: 'mk', player: 'p1', empireId: e.id, used: [], leaderDraws: 0, drawnLeader: null } as never
    return { ctx, e, home }
  }

  it('brings the Dalai Lama back once this age', () => {
    const { ctx, e, home } = tibet(true)
    const civ = (s: Ctx['g']['step']) => s as { used: string[] }
    promoteNamed(ctx, 'p1', 'Dalai Lama', home)
    expect(Object.values(ctx.g.leaders).some((l) => l.name === 'Dalai Lama' && l.empireId === e.id)).toBe(true)
    // Gone again, still not twice in one age.
    for (const l of Object.values(ctx.g.leaders)) delete ctx.g.leaders[l.id]
    civ(ctx.g.step).used = []
    expect(() => promoteNamed(ctx, 'p1', 'Dalai Lama', home)).toThrow(/once per age/)
  })

  it('appears once a game before rules version 10', () => {
    const { ctx, home } = tibet(false)
    expect(specialsOf(ctx, ctx.g.empires.e148).repromote).toBeUndefined()
    expect(() => promoteNamed(ctx, 'p1', 'Dalai Lama', home)).toThrow(/already appeared/)
  })
})

describe('Vietnamese (c84): defenders may slip away before the conflict', () => {
  function attack(on: boolean) {
    const ctx = world(on)
    const m = ix(ctx)
    const area = m.map.areas.find((a) => a.kind === 'land' && (m.neighbours.get(a.id) ?? []).filter((n) => m.area.get(n)!.kind === 'land').length >= 2)!.id
    const [back, other] = (m.neighbours.get(area) ?? []).filter((n) => m.area.get(n)!.kind === 'land')
    const viet = raise(ctx, 84, { areas: [area, back], owner: 'p2', age: 3, units: { [area]: ['spear', 'archer'], [back]: ['spear'] } })
    const attacker = raise(ctx, 63, { areas: [other], age: 3 })
    for (let i = 0; i < 3; i++) ctx.g.units[`a${i}`] = { id: `a${i}`, empireId: attacker.id, type: 'spear', set: attacker.counterSet, area, mp: 1 }
    ctx.g.markers = [{ id: 'mk', owner: 'p1', face: 'manoeuvre', empireId: attacker.id, flipped: true, usedAs: 'manoeuvre' }]
    startConflicts(ctx, 'mk', 'p1', attacker, [area], 'move')
    return { ctx, area, back, viet }
  }

  it('retreats every unit to one adjacent area it controls, without a battle', () => {
    const { ctx, area, back, viet } = attack(true)
    const step = ctx.g.step
    expect(step.kind === 'conflicts' && step.conflict?.evade).toBe(true)
    retreatDecision(ctx, 'p2', true, {})
    expect(Object.values(ctx.g.units).filter((u) => u.empireId === viet.id && u.area === back)).toHaveLength(3)
    expect(Object.values(ctx.g.units).filter((u) => u.empireId === viet.id && u.area === area)).toHaveLength(0)
  })

  it('isn’t offered before rules version 10', () => {
    const { ctx } = attack(false)
    const step = ctx.g.step
    expect(step.kind === 'conflicts' && step.conflict?.evade).toBeFalsy()
  })
})

describe('Visigoths (c125): Alaric’s area is a start area; at sea he lands in Dacia', () => {
  it('brings Alaric and his men ashore in Dacia, and takes them over', () => {
    const ctx = world(true)
    const m = ix(ctx)
    const sea = (m.neighbours.get('dacia') ?? []).find((n) => m.area.get(n)!.kind === 'sea')!
    const goths = raise(ctx, 20, { areas: free(ctx), age: 3 })
    ctx.g.units.g1 = { id: 'g1', empireId: goths.id, type: 'spear', set: goths.counterSet, area: sea, mp: 0 }
    ctx.g.leaders.l1 = { id: 'l1', counter: 'Alaric', name: 'Alaric', types: [], named: true, empireId: goths.id, area: sea }
    ctx.g.players.p2.hand = [card(125)]
    ctx.g.markers = [{ id: 'mk', owner: 'p2', face: 'start', empireId: null, flipped: true, usedAs: 'start' }]
    ctx.g.step = { kind: 'startEmpire', marker: 'mk', player: 'p2' }
    startEmpire(ctx, 'p2', card(125), 'blue-dark')
    const vis = Object.values(ctx.g.empires).find((e) => e.cardId === card(125))!
    expect(ctx.g.leaders.l1.area).toBe('dacia')
    expect(ctx.g.units.g1.area).toBe('dacia')
    expect(ctx.g.units.g1.empireId).toBe(vis.id)
    expect(ctx.g.leaders.l1.empireId).toBe(vis.id)
  })
})

describe('Hapsburgs (c46): the marriage marker costs 3 glory to an empire moving into Hapsburg lands', () => {
  function wed(on: boolean) {
    const ctx = world(on)
    const m = ix(ctx)
    const area = m.map.areas.find((a) => a.kind === 'land' && !ctx.g.areas[a.id].heldBy && (m.neighbours.get(a.id) ?? []).some((n) => m.area.get(n)!.kind === 'land' && !ctx.g.areas[n].heldBy))!.id
    const next = (m.neighbours.get(area) ?? []).find((n) => m.area.get(n)!.kind === 'land' && !ctx.g.areas[n].heldBy)!
    const habs = raise(ctx, 46, { areas: [next], age: 4 })
    const other = raise(ctx, 63, { areas: [area], owner: 'p2', age: 4, units: { [area]: ['spear', 'spear'] } })
    ctx.g.step = { kind: 'move', marker: 'mh', player: 'p1', empireId: habs.id, pass: 1, strategistOnly: false, specialLeft: 0, startControl: [next], invaded: [], crossed: [], censured: false }
    return { ctx, habs, other, area, next }
  }

  it('places the marker once per Hapsburg action, and the next move into their lands costs 3 glory', () => {
    const { ctx, habs, other, next } = wed(true)
    marry(ctx, 'p1', other.id)
    expect(habs.marriage).toEqual({ target: other.id, placedIn: 'mh' })
    expect(() => marry(ctx, 'p1', other.id)).toThrow(/once each Hapsburg action/)
    ctx.g.step = { kind: 'move', marker: 'mo', player: 'p2', empireId: other.id, pass: 1, strategistOnly: false, specialLeft: 0, startControl: [], invaded: [], crossed: [], censured: false }
    ctx.g.players.p2.glory = 10
    const before = 10
    const [u] = Object.values(ctx.g.units).filter((x) => x.empireId === other.id)
    move(ctx, 'p2', [u.id], [], [next])
    expect(ctx.g.players.p2.glory).toBe(before - 3)
    expect(habs.marriage).toBeUndefined()
  })

  it('comes off after the target’s next action', () => {
    const { ctx, habs, other } = wed(true)
    marry(ctx, 'p1', other.id)
    marriageActionEnds(ctx, other.id, 'mh')
    expect(habs.marriage).toBeDefined()
    marriageActionEnds(ctx, other.id, 'mo')
    expect(habs.marriage).toBeUndefined()
  })

  it('doesn’t exist before rules version 10', () => {
    const { ctx, other } = wed(false)
    expect(() => marry(ctx, 'p1', other.id)).toThrow(/Only the Hapsburgs/)
  })
})

describe('India, Pakistan, Iran (c151, c152, c154): a set-up choice', () => {
  function setUp(no: number, on: boolean) {
    const ctx = world(on)
    const m = ix(ctx)
    const home = m.map.areas.find((a) => a.kind === 'land' && !ctx.g.areas[a.id].heldBy && (m.neighbours.get(a.id) ?? []).some((n) => m.area.get(n)!.kind === 'land' && !ctx.g.areas[n].heldBy))!.id
    const next = (m.neighbours.get(home) ?? []).find((n) => m.area.get(n)!.kind === 'land' && !ctx.g.areas[n].heldBy)!
    const e = raise(ctx, no, { areas: [home], age: 6, capital: home })
    e.starts = [home]
    const other = raise(ctx, 63, { areas: [next], owner: 'p2', age: 6, capital: next })
    ctx.g.markers = [{ id: 'mk', owner: 'p1', face: 'start', empireId: e.id, flipped: true, usedAs: 'start' }]
    ctx.g.step = { kind: 'setup', marker: 'mk', player: 'p1', empireId: e.id, stage: 'special' }
    return { ctx, e, other, next }
  }

  it('India must disorder a non-neutral area next to a start area', () => {
    const { ctx, e, next } = setUp(151, true)
    expect(setupSpecialChoices(ctx, e).disorder).toEqual([next])
    expect(() => finishSetupStage(ctx, 'p1')).toThrow(/Disorder one/)
    setupSpecial(ctx, 'p1', next, undefined, undefined)
    expect(ctx.g.areas[next].disordered).toBe(true)
    expect(ctx.g.step.kind).not.toBe('setup')
  })

  it('Iran may adopt a religion an empire in Range has', () => {
    const { ctx, e, other } = setUp(154, true)
    other.cardArtefacts.push('pantheism')
    expect(setupSpecialChoices(ctx, e).adopt).toEqual([{ artefact: 'pantheism', from: other.id }])
    setupSpecial(ctx, 'p1', undefined, 'pantheism', other.id)
    expect(e.cardArtefacts).toContain('pantheism')
  })

  it('offers nothing before rules version 10', () => {
    const { ctx, e } = setUp(152, false)
    expect(setupSpecialChoices(ctx, e)).toEqual({ disorder: [], adopt: [] })
  })
})

const problem = (r: ReturnType<typeof startAge>) => ('problem' in r ? r.problem : undefined)

describe('United States, India… (c50, c151): an early start where the start areas qualify', () => {
  function early(on: boolean, capital: 'outside' | 'inside') {
    const ctx = world(on)
    const us = CE_CARDS.find((c) => c.id === card(50))!
    const m = ix(ctx)
    // The US picks one North American area (its start rule); hold them all from a capital in or out of it.
    const america = m.map.areas.filter((a) => a.kind === 'land' && inRegion(m, a.id, 'northAmerica')).map((a) => a.id)
    const away = m.map.areas.find((a) => a.kind === 'land' && !inRegion(m, a.id, 'northAmerica'))!.id
    const cap = capital === 'outside' ? away : america[0]
    raise(ctx, 63, { areas: [...new Set([...america, cap])], age: 5, capital: cap })
    ctx.g.players.p2.hand = [us.id]
    return { ctx, us }
  }

  it('lets the United States start in age 5 while an empire ruled from outside North America holds its start areas', () => {
    const { ctx, us } = early(true, 'outside')
    expect(startOptions(ctx, us).length).toBeGreaterThan(0)
    expect(problem(startAge(ctx, us))).toBeUndefined()
    expect(problem(startAge(early(true, 'inside').ctx, us))).toBeTruthy()
  })

  it('isn’t possible before rules version 10', () => {
    const { ctx, us } = early(false, 'outside')
    expect(problem(startAge(ctx, us))).toMatch(/can't start in age 5/)
  })
})

describe('"& N if <empire> in play" start ages (rules version 10)', () => {
  function inAge(on: boolean, age: number, present: number[]) {
    const ctx = world(on)
    for (const no of present) raise(ctx, no, { areas: free(ctx), age, owner: 'p2' })
    return ctx
  }
  const c = (no: number) => CE_CARDS.find((x) => x.id === card(no))!

  it('Spartans start in age 1 while the Hellenes are on the map', () => {
    expect(problem(startAge(inAge(true, 1, [5]), c(112)))).toBeUndefined()
    expect(problem(startAge(inAge(true, 1, [9]), c(112)))).toMatch(/can't start in age 1/)
    expect(problem(startAge(inAge(false, 1, [5]), c(112)))).toMatch(/can't start in age 1/)
  })

  it('Minoans start in age 2 only while the Hellenes are not on the map', () => {
    expect(problem(startAge(inAge(true, 2, [9]), c(62)))).toBeUndefined()
    expect(problem(startAge(inAge(true, 2, [5]), c(62)))).toMatch(/can't start in age 2/)
  })

  it('Venetians can’t start while the Italians are on the map', () => {
    expect(problem(startAge(inAge(true, 3, [44]), c(43)))).toMatch(/while Italians/)
    expect(problem(startAge(inAge(false, 3, [44]), c(43)))).toBeUndefined()
  })

  it('Etruscans start in age 1 while Cis-Alpine is vacant', () => {
    const ctx = inAge(true, 1, [9])
    expect(problem(startAge(ctx, c(52)))).toBeUndefined()
    raise(ctx, 63, { areas: ['cisalpine'], age: 1 })
    expect(problem(startAge(ctx, c(52)))).toMatch(/can't start in age 1/)
  })
})

describe('Assassins (c109): an assassination during Civilise', () => {
  function attempt(on: boolean, deck: number[]) {
    const ctx = world(on)
    ctx.g.moreSpecials = true
    const m = ix(ctx)
    const a = m.map.areas.find((x) => x.kind === 'land' && !ctx.g.areas[x.id].heldBy && (m.neighbours.get(x.id) ?? []).some((n) => m.area.get(n)!.kind === 'land' && !ctx.g.areas[n].heldBy))!.id
    const b = (m.neighbours.get(a) ?? []).find((n) => m.area.get(n)!.kind === 'land' && !ctx.g.areas[n].heldBy)!
    const assassins = raise(ctx, 109, { areas: [a], age: 3 })
    const victim = raise(ctx, 63, { areas: [b], owner: 'p2', age: 3 })
    ctx.g.leaders.l1 = { id: 'l1', counter: 'x', name: 'Saladin', types: ['general'], named: true, empireId: victim.id, area: b } as never
    ctx.g.step = { kind: 'civilise', marker: 'mk', player: 'p1', empireId: assassins.id, stage: 0, used: [], leaderDraws: 0, drawnLeader: null, urbanised: [] }
    // A known deck: the first cards drawn are these, in order.
    for (const p of Object.values(ctx.g.players)) p.hand = []
    let i = 0
    const rng = ctx.rng
    ctx.rng = { ...rng, pick: <T,>(xs: readonly T[]): T => {
      const want = card(deck[i++]) as unknown as T
      return xs.includes(want) ? want : xs[0]
    } } as Ctx['rng']
    return { ctx, assassins, victim }
  }
  const cardValue = (no: number) => CE_CARDS.find((x) => x.id === card(no))!.value

  it('kills the leader when the assassin’s card is higher, for 2 glory', () => {
    // Pick a high card and a low card for the two sides.
    const nos = CE_CARDS.map((x) => x.id - CE_ID_BASE).filter((n) => n > 0 && n !== 109 && n !== 63)
    const high = nos.find((n) => cardValue(n) >= 5)!
    const low = nos.find((n) => cardValue(n) <= 1)!
    const { ctx, assassins } = attempt(true, [high, low])
    expect(assassinationTargets(ctx, 'p1')).toEqual(['l1'])
    assassinate(ctx, 'p1', 'l1')
    expect(pendingOf(ctx.g)).toEqual(['p1'])
    assassinPick(ctx, 'p1', true)
    // The target's Leader number decides how many it may pick; keep the first.
    const s = ctx.g.step
    if (s.kind === 'civilise' && s.assassination) assassinPick(ctx, 'p2', true)
    expect(ctx.g.leaders.l1).toBeUndefined()
    expect(ctx.g.players.p1.glory).toBe(2)
    expect(ctx.g.step.kind === 'civilise' && ctx.g.step.assassination).toBeFalsy()
    expect(assassins.id).toBe('e109')
  })

  it('fails on a tie or a lower card', () => {
    const nos = CE_CARDS.map((x) => x.id - CE_ID_BASE).filter((n) => n > 0 && n !== 109 && n !== 63)
    const low = nos.find((n) => cardValue(n) <= 1)!
    const high = nos.find((n) => cardValue(n) >= 5)!
    const { ctx } = attempt(true, [low, high])
    assassinate(ctx, 'p1', 'l1')
    assassinPick(ctx, 'p1', true)
    const s = ctx.g.step
    if (s.kind === 'civilise' && s.assassination) assassinPick(ctx, 'p2', true)
    expect(ctx.g.leaders.l1).toBeDefined()
    expect(ctx.g.players.p1.glory).toBe(0)
  })

  it('isn’t offered before rules version 10', () => {
    const { ctx } = attempt(false, [])
    expect(assassinationTargets(ctx, 'p1')).toEqual([])
  })
})

describe('Sea and ocean income (rules version 10)', () => {
  it('pays 3 per sea and 2 per ocean area held, 3 per ocean for New Zealand', () => {
    const ctx = world(true)
    const m = ix(ctx)
    const sea = m.map.areas.find((a) => a.kind === 'sea' && !a.resources?.length)!.id
    const ocean = m.map.areas.find((a) => a.kind === 'ocean' && !a.resources?.length)!.id
    const e = raise(ctx, 63, { areas: [sea, ocean], age: 6, units: { [sea]: ['galley'], [ocean]: ['galley'] } })
    expect(waterIncome(ctx, e, sea)).toBe(3)
    expect(waterIncome(ctx, e, ocean)).toBe(2)
    expect(incomeOf(ctx, e).areas.map((x) => x.value).sort()).toEqual([2, 3])
    const nz = raise(ctx, 140, { areas: [], age: 6 })
    expect(waterIncome(ctx, nz, ocean)).toBe(3)
    delete ctx.g.lateSpecials
    expect(incomeOf(ctx, e).areas).toEqual([])
  })
})
