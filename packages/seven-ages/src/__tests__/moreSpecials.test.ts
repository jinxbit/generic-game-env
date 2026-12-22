// Rules version 8 (`GameData.moreSpecials`): the CE empire specials that
// versions 2-7 left as text (any-age and age-1 cards first), and the
// immediate-glory boxes beyond "N per trade won". Each test cites the cards
// it covers by printed number, and where it matters checks that a version-7
// game replays without the new rule.
//
// As in empireSpecials.test.ts, positions are arranged by hand on the
// engine's working copy and the engine function at the rule point is called.

import { createRandom } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { CE_CARDS, CE_ID_BASE } from '../data/cards/ce/index.ts'
import { cardSpecialClauses } from '../data/cards/ce/specialFamilies.ts'
import { firstLevelOf } from '../data/progress.ts'
import { bribeDecision, conflictWon, liberationGlory, pendingBribe, startConflicts } from '../engine/conflict.ts'
import type { Ctx } from '../engine/context.ts'
import { move } from '../engine/manoeuvre.ts'
import { gloryCategoriesOf } from '../engine/harvest.ts'
import { areasOf, immediateGlory, isBarbarian, ix, specialsOf, tradeNumber } from '../engine/query.ts'
import { finishSetupStage, startEmpire } from '../engine/start.ts'
import { adjacentDiscardGlory, discardEmpire } from '../engine/upkeep.ts'
import { contextFor, gameDefinition, gameDefinitionV7 } from '../rules.ts'
import { newGame } from '../testing.ts'
import type { Conflict, ConflictSide, Empire } from '../types.ts'

const card = (no: number) => CE_ID_BASE + no

/** A CE-map game with the CE deck, two players, nothing on the map; rules version 8 unless `v7`. */
function world(v7 = false): Ctx {
  const s = newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'] } })
  const ctx = contextFor(s, createRandom('more-specials', 1))
  if (v7) {
    delete ctx.g.moreSpecials
    delete ctx.g.lateSpecials
  }
  return ctx
}

let unitSeq = 0

function raise(ctx: Ctx, no: number, opts: { owner?: string; age?: number; level?: number; areas: string[]; units?: Record<string, string[]>; capital?: string }): Empire {
  const id = `e${no}`
  const age = opts.age ?? 1
  const e: Empire = {
    id,
    cardId: card(no),
    owner: opts.owner ?? 'p1',
    counterSet: opts.owner === 'p2' ? 'blue-dark' : 'red-dark',
    name: CE_CARDS.find((c) => c.id === card(no))!.empire.name,
    level: opts.level ?? firstLevelOf(age),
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

function free(ctx: Ctx, n = 1, kind: 'land' | 'sea' = 'land'): string[] {
  return ctx.g.map.areas.filter((a) => a.kind === kind && !ctx.g.areas[a.id].heldBy).slice(0, n).map((a) => a.id)
}

function side(e: Empire | 'kingdom', player = 'p1'): ConflictSide {
  return { empireId: typeof e === 'string' ? e : e.id, player, card: null, redrawn: false, committed: [], setAside: [], tactician: false, conflictDisorder: 0, lost: 0, total: null, ready: false }
}

function conflict(area: string, active: ConflictSide, defender: ConflictSide): Conflict {
  return { area, round: 1, active, defender, sub: 'commit', prompt: 1, retreatAsked: { active: false, defender: false }, log: [], duringStart: false, controllerBefore: null }
}

const glory = (ctx: Ctx, p: string) => ctx.g.players[p].glory

describe('rules version 8', () => {
  it('a new game plays the rest of the specials; version 7 stays registered without them', () => {
    expect(gameDefinition.rulesVersion).toBeGreaterThanOrEqual(10)
    expect(gameDefinitionV7.rulesVersion).toBe(7)
    expect(newGame({ options: { map: 'ce', cardSets: ['ce'] } }).game.moreSpecials).toBe(true)
    const v7 = world(true)
    const pirate = raise(v7, 98, { areas: free(v7) })
    expect(specialsOf(v7, pirate).prize).toBeUndefined()
    expect(specialsOf(v7, pirate).moneyFromOthersTrades).toBe(1)
  })

  it('marks the new clauses in force only from version 8', () => {
    const status = (rules: number) => cardSpecialClauses(card(98), rules)!.clauses.map((c) => c.status)
    expect(status(8)).toEqual(['active', 'active'])
    expect(status(7)).toEqual(['active', 'text'])
  })

  it('scores the new immediate-glory boxes only from version 8', () => {
    const v7 = world(true)
    const celts = raise(v7, 14, { areas: free(v7) })
    immediateGlory(v7, celts, 'liberateLandAdvanced')
    expect(glory(v7, 'p1')).toBe(0)
    const ctx = world()
    const c2 = raise(ctx, 14, { areas: free(ctx) })
    immediateGlory(ctx, c2, 'liberateLandAdvanced')
    expect(glory(ctx, 'p1')).toBe(1)
  })
})

describe('Pirate State (c98): prize ships and glory for each conflict won at sea', () => {
  function seaWin(ctx: Ctx, prize?: 'ship' | 'money') {
    const [sea] = free(ctx, 1, 'sea')
    const pirate = raise(ctx, 98, { areas: [sea], units: { [sea]: ['galley'] }, age: 3 })
    const victim = raise(ctx, 63, { areas: free(ctx), owner: 'p2', age: 3 })
    const c = conflict(sea, side(pirate), side(victim, 'p2'))
    c.defender.lostTypes = ['galley']
    if (prize) c.prize = prize
    const before = pirate.money
    conflictWon(ctx, c, c.active)
    return { pirate, sea, gained: pirate.money - before }
  }

  it('takes one of the loser’s lost ships by default, and 1 glory', () => {
    const ctx = world()
    const { sea } = seaWin(ctx)
    expect(Object.values(ctx.g.units).filter((u) => u.area === sea && u.type === 'galley')).toHaveLength(2)
    expect(glory(ctx, 'p1')).toBe(1)
  })

  it('takes 3 money instead when it chose money', () => {
    const ctx = world()
    const { gained, sea } = seaWin(ctx, 'money')
    expect(gained).toBe(3)
    expect(Object.values(ctx.g.units).filter((u) => u.area === sea)).toHaveLength(1)
  })

  it('does nothing on land', () => {
    const ctx = world()
    const [land] = free(ctx)
    const pirate = raise(ctx, 98, { areas: [land] })
    const victim = raise(ctx, 63, { areas: free(ctx), owner: 'p2' })
    const c = conflict(land, side(pirate), side(victim, 'p2'))
    conflictWon(ctx, c, c.active)
    // A land conflict against another player scores only for cards with that box; the prize is for the sea.
    expect(pirate.money).toBe(10)
  })
})

describe('Free State and Successor State (c99, c162): the special of the empire they started from', () => {
  /** Hittites (c8: chariots cost 3, 1 elite) hold a leaderless disordered area; p2 starts card `no` there. */
  function inheritor(ctx: Ctx, no: number) {
    const ce = ix(ctx)
    const home = ce.map.areas.find((a) => a.kind === 'land' && a.terrain === 'fertile')!.id
    const far = ce.map.areas.find((a) => a.kind === 'land' && ![...(ce.regionsOf.get(a.id) ?? [])].some((r) => (ce.regionsOf.get(home) ?? new Set()).has(r)) && !ctx.g.areas[a.id].heldBy)!.id
    const hittites = raise(ctx, 8, { areas: [home, far], capital: home, age: 2 })
    ctx.g.areas[far].disordered = true
    ctx.g.players.p2.hand = [card(no)]
    ctx.g.markers = [{ id: 'mk', owner: 'p2', face: 'start', empireId: null, flipped: true, usedAs: 'start' }]
    ctx.g.step = { kind: 'startEmpire', marker: 'mk', player: 'p2' }
    startEmpire(ctx, 'p2', card(no), 'blue-dark', [far])
    const e = Object.values(ctx.g.empires).find((x) => x.cardId === card(no))!
    return { hittites, e, far }
  }

  it('inherits the special but not its initial benefits, and the trade number', () => {
    const ctx = world()
    const { hittites, e } = inheritor(ctx, 99)
    expect(e.inherits).toBe(hittites.cardId)
    const sp = specialsOf(ctx, e)
    expect(sp.costs).toEqual([{ units: ['chariot'], cost: 3 }])
    expect(sp.elites).toBeUndefined()
    expect(e.elites).toBe(0)
    expect(tradeNumber(ctx, e)).toBe(tradeNumber(ctx, hittites))
  })

  it('Free State gets an initial leader promotion after set-up', () => {
    const ctx = world()
    const { e, far } = inheritor(ctx, 99)
    finishSetupStage(ctx, 'p2')
    const leaders = Object.values(ctx.g.leaders).filter((l) => l.empireId === e.id)
    // A "no leader" draw is returned; anything else stands in the start area.
    expect(leaders.every((l) => l.area === far)).toBe(true)
    expect(leaders.length).toBeLessThanOrEqual(1)
  })

  it('Successor State scores the glory of the empire it started from, and takes its card when that empire is discarded', () => {
    const ctx = world()
    const { hittites, e } = inheritor(ctx, 162)
    expect(gloryCategoriesOf(ctx, e).map((c) => c.kind)).toEqual(gloryCategoriesOf(ctx, hittites).map((c) => c.kind))
    discardEmpire(ctx, ctx.g.empires[hittites.id], 'test')
    expect(e.cardId).toBe(card(8))
    expect(e.name).toBe(hittites.name)
    expect(e.inherits).toBeUndefined()
    expect(ctx.g.discard).toContain(card(162))
  })

  it('has the city restrictions of the empire it started from', () => {
    const ctx = world()
    const aryans = raise(ctx, 7, { areas: free(ctx) })
    const fs = raise(ctx, 99, { areas: free(ctx), owner: 'p2' })
    expect(isBarbarian(ctx, fs)).toBe(false)
    fs.inherits = aryans.cardId
    expect(isBarbarian(ctx, fs)).toBe(true)
  })
})

describe('Hellenes, Novgorod (c5, c159): may start with democracy', () => {
  function startIn(ctx: Ctx, no: number, age: number, startsWith?: string) {
    // Another empire sets the game's age.
    raise(ctx, 63, { areas: free(ctx), owner: 'p2', age, level: firstLevelOf(age) + 3 })
    ctx.g.players.p1.hand = [card(no)]
    ctx.g.markers = [{ id: 'mk', owner: 'p1', face: 'start', empireId: null, flipped: true, usedAs: 'start' }]
    ctx.g.step = { kind: 'startEmpire', marker: 'mk', player: 'p1' }
    startEmpire(ctx, 'p1', card(no), 'red-dark', undefined, startsWith)
    return Object.values(ctx.g.empires).find((e) => e.cardId === card(no))!
  }

  it('starts with democracy and its glory in age 2', () => {
    const ctx = world()
    const e = startIn(ctx, 5, 2, 'democracy')
    expect(e.cardArtefacts).toContain('democracy')
    expect(glory(ctx, 'p1')).toBeGreaterThan(0)
  })

  it('Novgorod may start with democracy in any age it starts', () => {
    const ctx = world()
    expect(startIn(ctx, 159, 3, 'democracy').cardArtefacts).toContain('democracy')
  })

  it('refuses democracy in another age, and in a version 7 game', () => {
    expect(() => startIn(world(), 5, 1, 'democracy')).toThrow(/age 2/)
    expect(() => startIn(world(true), 5, 2, 'democracy')).toThrow()
  })
})

describe('Phoenicians (c9): bribe an empire out of an area they control', () => {
  it('pays 1 money per unit and the other side retreats before the conflict', () => {
    const ctx = world()
    const ce = ix(ctx)
    const area = ce.map.areas.find((a) => a.kind === 'land' && (ce.neighbours.get(a.id) ?? []).filter((n) => ce.area.get(n)!.kind === 'land').length >= 2)!.id
    const back = (ce.neighbours.get(area) ?? []).find((n) => ce.area.get(n)!.kind === 'land')!
    const phoenicians = raise(ctx, 9, { areas: [area], owner: 'p2' })
    const attacker = raise(ctx, 63, { areas: [back], units: { [back]: ['spear'] } })
    for (let i = 0; i < 2; i++) ctx.g.units[`a${i}`] = { id: `a${i}`, empireId: attacker.id, type: 'spear', set: attacker.counterSet, area, mp: 1 }
    ctx.g.markers = [{ id: 'mk', owner: 'p1', face: 'manoeuvre', empireId: attacker.id, flipped: true, usedAs: 'manoeuvre' }]
    startConflicts(ctx, 'mk', 'p1', attacker, [area], 'move')
    const step = ctx.g.step
    const c = step.kind === 'conflicts' ? step.conflict! : null
    expect(c && pendingBribe(ctx, c)).toEqual({ side: 'defender', price: 2 })
    bribeDecision(ctx, 'p2', true)
    expect(phoenicians.money).toBe(8)
    expect(attacker.money).toBe(12)
    expect(Object.values(ctx.g.units).filter((u) => u.area === area && u.empireId === attacker.id)).toHaveLength(0)
    expect(ctx.g.areas[area].heldBy).toBe(phoenicians.id)
  })

  it('is not offered in a version 7 game', () => {
    const ctx = world(true)
    const ce = ix(ctx)
    const area = ce.map.areas.find((a) => a.kind === 'land')!.id
    raise(ctx, 9, { areas: [area], owner: 'p2' })
    const attacker = raise(ctx, 63, { areas: free(ctx) })
    ctx.g.units.a0 = { id: 'a0', empireId: attacker.id, type: 'spear', set: attacker.counterSet, area, mp: 1 }
    ctx.g.markers = [{ id: 'mk', owner: 'p1', face: 'manoeuvre', empireId: attacker.id, flipped: true, usedAs: 'manoeuvre' }]
    startConflicts(ctx, 'mk', 'p1', attacker, [area], 'move')
    const step = ctx.g.step
    expect(step.kind === 'conflicts' && step.conflict?.bribe).toBeFalsy()
  })
})

describe('Celts (c14): a spear or archer rides with a chariot', () => {
  /** A land path of `n` fertile-or-any steps from a land area, through areas nobody holds. */
  function landPath(ctx: Ctx, n: number): string[] {
    const ce = ix(ctx)
    for (const start of ce.map.areas.filter((a) => a.kind === 'land')) {
      const path = [start.id]
      while (path.length <= n) {
        const next = (ce.neighbours.get(path[path.length - 1]) ?? []).find((x) => ce.area.get(x)!.kind === 'land' && ce.area.get(x)!.terrain === 'fertile' && !path.includes(x))
        if (!next) break
        path.push(next)
      }
      if (path.length > n) return path
    }
    throw new Error('no path')
  }

  function setUp(v7 = false) {
    const ctx = world(v7)
    const path = landPath(ctx, 4)
    // The Celts hold the areas passed through, so the move leaves no land area empty (06.021).
    const celts = raise(ctx, 14, { areas: [path[0], path[1], path[2]], units: { [path[0]]: ['chariot', 'spear', 'spear'] } })
    ctx.g.step = { kind: 'move', marker: 'mk', player: 'p1', empireId: celts.id, pass: 1, strategistOnly: false, specialLeft: 0, startControl: path.slice(0, 3), invaded: [], crossed: [], censured: false }
    const [chariot, spear] = Object.values(ctx.g.units).filter((u) => u.empireId === celts.id)
    return { ctx, path, chariot, spear }
  }

  it('carries one spear the chariot’s whole move, which ends both their moves', () => {
    const { ctx, path, chariot, spear } = setUp()
    // Three fertile areas cost a spear (move 2) more than it has; a chariot makes it.
    move(ctx, 'p1', [chariot.id, spear.id], [], path.slice(1, 4))
    expect(spear.area).toBe(path[3])
    expect(() => move(ctx, 'p1', [chariot.id], [], [path[4]])).toThrow(/movement points/)
  })

  it('isn’t available in a version 7 game', () => {
    const { ctx, path, chariot, spear } = setUp(true)
    expect(() => move(ctx, 'p1', [chariot.id, spear.id], [], path.slice(1, 4))).toThrow(/movement points/)
  })
})

describe('immediate glory boxes (13.001)', () => {
  function liberation(ctx: Ctx, winner: Empire, loser: Empire, opts: { city?: number; land?: boolean; ageBefore?: number } = {}) {
    liberationGlory(ctx, { winner, loser, land: opts.land ?? true, city: opts.city ?? 0, levelBefore: loser.level, ageBefore: opts.ageBefore ?? 9, winnerLevel: winner.level })
  }

  it('1 per land liberated from a more advanced empire (Sea People c144, Celts c14)', () => {
    const ctx = world()
    const sea = raise(ctx, 144, { areas: free(ctx), age: 1 })
    const rich = raise(ctx, 63, { areas: free(ctx), owner: 'p2', age: 2 })
    liberation(ctx, sea, rich)
    expect(glory(ctx, 'p1')).toBe(1)
    const poor = raise(ctx, 2, { areas: free(ctx), owner: 'p2', age: 1, level: 1 })
    liberation(ctx, sea, poor)
    expect(glory(ctx, 'p1')).toBe(1)
  })

  it('3 for liberating the last area of another player’s empire (Aryans c7)', () => {
    const ctx = world()
    const aryans = raise(ctx, 7, { areas: free(ctx) })
    const gone = raise(ctx, 63, { areas: [], owner: 'p2' })
    expect(areasOf(ctx, gone.id)).toEqual([])
    liberation(ctx, aryans, gone)
    expect(glory(ctx, 'p1')).toBe(3)
  })

  it('a city’s value, doubled when it drops the loser an age (Huns c68)', () => {
    const ctx = world()
    const huns = raise(ctx, 68, { areas: free(ctx), age: 2 })
    const loser = raise(ctx, 63, { areas: free(ctx), owner: 'p2', age: 2 })
    liberation(ctx, huns, loser, { city: 2, ageBefore: 2 })
    expect(glory(ctx, 'p1')).toBe(2)
    liberation(ctx, huns, loser, { city: 2, ageBefore: 3 })
    expect(glory(ctx, 'p1')).toBe(6)
  })

  it('1 per land conflict won against another player (Spartans c112)', () => {
    const ctx = world()
    const [land] = free(ctx)
    const sparta = raise(ctx, 112, { areas: [land], age: 2 })
    const other = raise(ctx, 63, { areas: free(ctx), owner: 'p2', age: 2 })
    const c = conflict(land, side(sparta), side(other, 'p2'))
    conflictWon(ctx, c, c.active)
    expect(glory(ctx, 'p1')).toBe(1)
  })

  it('2 per empire adjacent to the Mongols that another player discards (Mongols c41)', () => {
    const ctx = world()
    const ce = ix(ctx)
    const a = ce.map.areas.find((x) => x.kind === 'land')!.id
    const b = (ce.neighbours.get(a) ?? []).find((n) => ce.area.get(n)!.kind === 'land')!
    const mongols = raise(ctx, 41, { areas: [a], age: 3 })
    const gone = raise(ctx, 63, { areas: [b], owner: 'p2', age: 3 })
    adjacentDiscardGlory(ctx, gone)
    expect(glory(ctx, mongols.owner)).toBe(2)
  })
})
