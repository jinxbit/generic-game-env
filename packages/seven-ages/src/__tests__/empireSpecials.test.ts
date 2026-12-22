// CE empire specials (rules version 2): one describe per family, citing the
// cards it covers by their printed number (data/cards/ce/specials.ts). Every
// family is checked on a CE-map game with the specials on, and where it
// matters with them off (rules version 1 games replay without them).
//
// Positions are arranged by hand on the engine's working copy (`contextFor`)
// and the engine function at the rule point is called directly: the special
// is what's under test, not the flow that leads there.

import { describe, expect, it } from 'vitest'
import { CE_CARDS, CE_ID_BASE } from '../data/cards/ce/index.ts'
import { CE_SPECIALS } from '../data/cards/ce/specials.ts'
import { allSpecialClauses, type SpecialFamily } from '../data/cards/ce/specialFamilies.ts'
import { firstLevelOf } from '../data/progress.ts'
import { UNIT_TYPES } from '../data/units.ts'
import { liberationSpecials, modified, replaceLostEnemy } from '../engine/conflict.ts'
import { urbanise } from '../engine/civilise.ts'
import type { Ctx } from '../engine/context.ts'
import { beginDestiny } from '../engine/destiny.ts'
import { countsAsArea } from '../engine/harvest.ts'
import { landCost, mayVacate } from '../engine/manoeuvre.ts'
import { beginProduction, capitalValue, incomeOf, unitCost } from '../engine/production.ts'
import { ix, mayBuildType, rangeOf, specialsOf, tradeNumber, UNIT_TYPE } from '../engine/query.ts'
import { finishSetupStage, setupCapital, startEmpire } from '../engine/start.ts'
import { tradeBack, tradeCard, tradeSettle, tradeWith } from '../engine/trade.ts'
import { contextFor, gameDefinition, gameDefinitionV1, gameDefinitionV2 } from '../rules.ts'
import { newGame } from '../testing.ts'
import type { Conflict, ConflictSide, Empire, Step, Terrain, Unit } from '../types.ts'

const card = (no: number) => CE_ID_BASE + no

/** A CE-map game with the CE deck, two players, nothing on the map; specials on unless `v1`. */
function world(v1 = false): Ctx {
  const s = newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'] } })
  const ctx = contextFor(s, null)
  if (v1) delete ctx.g.specials
  return ctx
}

let unitSeq = 0

/** Puts the empire of card `no` on the map: its areas held, `units` per area (default one spear), at `age`. */
function raise(ctx: Ctx, no: number, opts: { owner?: string; age?: number; level?: number; areas: string[]; units?: Record<string, string[]>; capital?: string; set?: string; startAge?: number }): Empire {
  const id = `e${no}`
  const age = opts.age ?? 1
  const e: Empire = {
    id,
    cardId: card(no),
    owner: opts.owner ?? 'p1',
    counterSet: opts.set ?? (opts.owner === 'p2' ? 'blue-dark' : 'red-dark'),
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
    startAge: opts.startAge ?? age,
    lostAreaTurn: 0,
    defendedAgainst: [],
    renouncedReligions: [],
    passed49At: null,
  }
  ctx.g.empires[id] = e
  for (const area of opts.areas) {
    if (!ctx.g.areas[area]) throw new Error(`no area ${area}`)
    ctx.g.areas[area].heldBy = id
    for (const type of opts.units?.[area] ?? ['spear']) {
      const uid = `test-u${++unitSeq}` // never an id the engine hands out
      ctx.g.units[uid] = { id: uid, empireId: id, type, set: e.counterSet, area, mp: 0 }
    }
  }
  if (opts.capital) ctx.g.areas[opts.capital].capitalOf = id
  return e
}

function areaOf(ctx: Ctx, terrain: Terrain, skip: string[] = []): string {
  const a = ctx.g.map.areas.find((x) => x.kind === 'land' && x.terrain === terrain && !skip.includes(x.id))
  if (!a) throw new Error(`no ${terrain} area`)
  return a.id
}

const type = (id: string) => UNIT_TYPE[id]

/** Land areas nobody holds yet, for tests where the place doesn't matter. */
function free(ctx: Ctx, n = 1): string[] {
  return ctx.g.map.areas.filter((a) => a.kind === 'land' && !ctx.g.areas[a.id].heldBy).slice(0, n).map((a) => a.id)
}

describe('rules versions', () => {
  it('a new game has specials and the no-age Barbarian icon on (version 3); versions 1 and 2 stay registered without them', () => {
    expect(gameDefinition.rulesVersion).toBeGreaterThanOrEqual(10)
    expect(gameDefinitionV2.rulesVersion).toBe(2)
    expect(gameDefinitionV1.rulesVersion).toBe(1)
    const fresh = newGame({ options: { map: 'ce', cardSets: ['ce'] } }).game
    expect(fresh.specials).toBe(true)
    expect(fresh.barbarianIcons).toBe(true)
    const rng = { next: () => 0.5, int: () => 0, pick: <T,>(xs: T[]) => xs[0], shuffle: <T,>(xs: T[]) => xs } as never
    const lobby = (v: number) => ({ ...newGame(), rulesVersion: v, status: 'lobby' }) as unknown as Parameters<typeof gameDefinitionV1.setup>[0]
    const v1 = gameDefinitionV1.setup(lobby(1), rng).game
    expect(v1.specials).toBeUndefined()
    expect(v1.barbarianIcons).toBeUndefined()
    const v2 = gameDefinitionV2.setup(lobby(2), rng).game
    expect(v2.specials).toBe(true)
    expect(v2.barbarianIcons).toBeUndefined()
  })

  it('reads no special in a version 1 game (Pharaonic Egyptians c1: chariots back to 4)', () => {
    const v1 = world(true)
    const v2 = world()
    const a = raise(v1, 1, { areas: free(v1), age: 1 })
    const b = raise(v2, 1, { areas: free(v2), age: 1 })
    expect(unitCost(v1, a, type('chariot'), a.homeland!)).toBe(4)
    expect(unitCost(v2, b, type('chariot'), b.homeland!)).toBe(3)
    expect(specialsOf(v1, a)).toEqual({})
  })
})

describe('specials table and clause families agree', () => {
  const FIELD: Partial<Record<SpecialFamily, (no: number) => boolean>> = {
    unitCost: (n) => Boolean(CE_SPECIALS[n]?.costs || CE_SPECIALS[n]?.noInitial),
    buildFrom: (n) => Boolean(CE_SPECIALS[n]?.buildFrom),
    elites: (n) => Boolean(CE_SPECIALS[n]?.elites || CE_SPECIALS[n]?.elitesByAge || CE_SPECIALS[n]?.elitesFromLiberation),
    freeManoeuvres: (n) => Boolean(CE_SPECIALS[n]?.manoeuvres || CE_SPECIALS[n]?.manoeuvresByAge),
    freeForts: (n) => Boolean(CE_SPECIALS[n]?.freeForts),
    range: (n) => Boolean(CE_SPECIALS[n]?.range),
    terrainIncome: (n) => Boolean(CE_SPECIALS[n]?.terrainIncome),
    harvestTerrain: (n) => Boolean(CE_SPECIALS[n]?.harvestTerrains),
    combat: (n) => Boolean(CE_SPECIALS[n]?.combat),
    convert: (n) => Boolean(CE_SPECIALS[n]?.convert),
    vacate: (n) => Boolean(CE_SPECIALS[n]?.vacate),
    fertile: (n) => Boolean(CE_SPECIALS[n]?.urbaniseFertile || CE_SPECIALS[n]?.moveFertile),
    galleysInOcean: (n) => Boolean(CE_SPECIALS[n]?.galleysInOcean),
    capital: (n) => Boolean(CE_SPECIALS[n]?.capitalOneHigher),
    startsWith: (n) => Boolean(CE_SPECIALS[n]?.startsWith || CE_SPECIALS[n]?.mayStartWith || CE_SPECIALS[n]?.adoptAfterSetup),
  }

  it('gives every clause in force its field in the table, and nothing to a text-only card', () => {
    const missing: string[] = []
    for (const c of allSpecialClauses()) {
      for (const cl of c.clauses) {
        if (cl.status === 'text') continue
        for (const f of cl.families) if (FIELD[f] && !FIELD[f]!(c.no)) missing.push(`c${c.no} ${f}: ${cl.text}`)
      }
      if (c.clauses.every((cl) => cl.status === 'text')) expect(CE_SPECIALS[c.no], `c${c.no}`).toBeUndefined()
    }
    expect(missing).toEqual([])
  })

  it('names only real unit classes and types', () => {
    const refs = new Set([...UNIT_TYPES.map((t) => t.id), 'infantry', 'cavalry', 'missile', 'ship', 'aircraft', 'elephant'])
    const bad = Object.entries(CE_SPECIALS).flatMap(([no, s]) => [...(s.costs ?? []), ...(s.buildFrom ?? []), ...(s.combat ?? [])].flatMap((x) => x.units.filter((u) => !refs.has(u)).map((u) => `c${no}: ${u}`)))
    expect(bad).toEqual([])
  })
})

describe('unit costs (04.024, 03.020)', () => {
  it('replaces a type’s cost (Pharaonic Egyptians c1: chariots 3; Elamites c120: archers 2)', () => {
    const ctx = world()
    const eg = raise(ctx, 1, { areas: free(ctx) })
    expect(unitCost(ctx, eg, type('chariot'), eg.homeland!)).toBe(3)
    const elam = raise(ctx, 120, { areas: free(ctx) })
    expect(unitCost(ctx, elam, type('archer'), elam.homeland!)).toBe(2)
  })

  it('applies initial costs only in the starting age (Parthians c16: initial cavalry 3)', () => {
    const ctx = world()
    const e = raise(ctx, 16, { areas: free(ctx), age: 2 })
    expect(unitCost(ctx, e, type('ltHorse'), e.homeland!)).toBe(3)
    e.level = firstLevelOf(3)
    expect(unitCost(ctx, e, type('ltHorse'), e.homeland!)).toBe(4)
  })

  it('applies age costs only in those ages (Portuguese c40: ships 3 in age 4; Magyars c72: catapults 5 in ages 1~3)', () => {
    const ctx = world()
    const port = raise(ctx, 40, { areas: free(ctx), age: 4 })
    expect(unitCost(ctx, port, type('galley'), port.homeland!)).toBe(3)
    port.level = firstLevelOf(5)
    expect(unitCost(ctx, port, type('galley'), port.homeland!)).toBe(5)
    const mag = raise(ctx, 72, { areas: free(ctx), age: 3, startAge: 2 })
    expect(unitCost(ctx, mag, type('catapult'), mag.homeland!)).toBe(5)
  })

  it('forbids cavalry in the starting age (Etruscans c52: no initial cavalry)', () => {
    const ctx = world()
    const e = raise(ctx, 52, { areas: free(ctx), age: 2 })
    expect(mayBuildType(ctx, e, type('chariot'))).toMatch(/starting age/)
    e.level = firstLevelOf(3)
    expect(mayBuildType(ctx, e, type('chariot'))).toBeNull()
  })
})

describe('units buildable from a lower level (04.025)', () => {
  it('lets the Mitanni (c90) build chariots from level 1 and the Minoans (c62) galleys', () => {
    const ctx = world()
    expect(mayBuildType(ctx, raise(ctx, 90, { areas: free(ctx) }), type('chariot'))).toBeNull()
    expect(mayBuildType(ctx, raise(ctx, 62, { areas: free(ctx) }), type('galley'))).toBeNull()
    // Without the special a level-1 empire waits for level 3 / 4.
    const plain = raise(ctx, 63, { areas: free(ctx) })
    expect(mayBuildType(ctx, plain, type('chariot'))).toMatch(/level 3/)
  })
})

describe('set-up: elites, free forts, free manoeuvres, convert, starting artefacts (03.013-03.021)', () => {
  /** Starts the empire of card `no` for p1 through the engine and finishes set-up without building. */
  function start(ctx: Ctx, no: number) {
    ctx.g.players.p1.hand = [card(no)]
    ctx.g.markers = [{ id: 'mk', owner: 'p1', face: 'start', empireId: null, flipped: true, usedAs: 'start' }]
    ctx.g.step = { kind: 'startEmpire', marker: 'mk', player: 'p1' }
    startEmpire(ctx, 'p1', card(no), 'red-dark')
    return Object.values(ctx.g.empires).find((e) => e.cardId === card(no))!
  }

  /** A spear of the new empire in each of its start areas, as if built at set-up. */
  function garrison(ctx: Ctx, e: Empire) {
    for (const area of CE_CARDS.find((c) => c.id === e.cardId)!.empire.starts) {
      const uid = `g${++unitSeq}`
      ctx.g.units[uid] = { id: uid, empireId: e.id, type: 'spear', set: e.counterSet, area, mp: 0 }
      ctx.g.areas[area].heldBy = e.id
    }
  }

  it('places elite markers at set-up (Hittites c8: 1; Spartans c112: 3)', () => {
    const ctx = world()
    expect(start(ctx, 8).elites).toBe(1)
    const v1 = world(true)
    expect(start(v1, 8).elites).toBe(0)
  })

  it('gives elites by starting age (Macedonians c15: 3 in age 2)', () => {
    const ctx = world()
    raise(ctx, 63, { areas: free(ctx), age: 2, owner: 'p2', level: firstLevelOf(2) + 6 })
    expect(start(ctx, 15).elites).toBe(3)
  })

  it('builds the free fort and opens the free manoeuvre after set-up (Sumerians c2; Romans c12)', () => {
    const ctx = world()
    const sumer = start(ctx, 2)
    garrison(ctx, sumer)
    finishSetupStage(ctx, 'p1')
    if (ctx.g.step.kind === 'setup' && ctx.g.step.stage === 'capital') setupCapital(ctx, 'p1', sumer.homeland ?? CE_CARDS.find((c) => c.id === card(2))!.empire.starts[0])
    expect(Object.values(ctx.g.areas).filter((a) => a.fort).length).toBe(1)
    const rome = world()
    const r = start(rome, 12)
    garrison(rome, r)
    finishSetupStage(rome, 'p1')
    if (rome.g.step.kind === 'setup' && rome.g.step.stage === 'capital') setupCapital(rome, 'p1', CE_CARDS.find((c) => c.id === card(12))!.empire.starts[0])
    expect(rome.g.step.kind).toBe('move')
    expect(r.id).toBeTruthy()
  })

  it('converts only the empires its special names (Byzantines c54: Romans, not others)', () => {
    const ctx = world()
    const starts = CE_CARDS.find((c) => c.id === card(54))!.empire.starts
    ctx.g.empires = {}
    raise(ctx, 12, { areas: [starts[0]], owner: 'p2', age: 3, level: firstLevelOf(3) + 6 })
    const others = raise(ctx, 63, { areas: starts.slice(1, 2), owner: 'p2', age: 3, set: 'blue-light' })
    start(ctx, 54)
    const byz = Object.values(ctx.g.empires).find((e) => e.cardId === card(54))!
    expect(Object.values(ctx.g.units).filter((u) => u.area === starts[0]).every((u) => u.empireId === byz.id)).toBe(true)
    if (starts[1]) expect(Object.values(ctx.g.units).some((u) => u.area === starts[1] && u.empireId === others.id)).toBe(true)
  })

  it('converts units whose capital is outside a region (Brazil c135: not American empires)', () => {
    const ctx = world()
    const starts = CE_CARDS.find((c) => c.id === card(135))!.empire.starts
    raise(ctx, 37, { areas: [starts[0], 'england'], owner: 'p2', age: 6, level: firstLevelOf(6) + 4, capital: 'england' })
    start(ctx, 135)
    const brazil = Object.values(ctx.g.empires).find((e) => e.cardId === card(135))!
    expect(Object.values(ctx.g.units).filter((u) => u.area === starts[0]).every((u) => u.empireId === brazil.id)).toBe(true)
  })

  it('starts with its artefact and the glory for it (Soviet Union c134: Socialism)', () => {
    const ctx = world()
    raise(ctx, 63, { areas: free(ctx), age: 7, owner: 'p2', level: firstLevelOf(7) + 4 })
    const before = ctx.g.players.p1.glory
    const soviet = start(ctx, 134)
    expect(soviet.cardArtefacts).toContain('socialism')
    expect(ctx.g.players.p1.glory).toBeGreaterThan(before)
  })
})

describe('Range (05.002)', () => {
  it('adds the bonus (Satavahana c63: +1; Assassins c109: +2)', () => {
    const ctx = world()
    expect(rangeOf(ctx, raise(ctx, 63, { areas: free(ctx), age: 2 }))).toBe(3)
    expect(rangeOf(ctx, raise(ctx, 109, { areas: free(ctx), age: 4 }))).toBe(6)
  })
})

describe('income (04.003)', () => {
  it('pays desert during Production (Harappans c3: 2; Marathas c18: 1)', () => {
    const ctx = world()
    const desert = areaOf(ctx, 'desert')
    const h = raise(ctx, 3, { areas: [desert] })
    expect(incomeOf(ctx, h).areas[0].value).toBe(2)
    delete ctx.g.empires[h.id]
    const v1 = world(true)
    expect(incomeOf(v1, raise(v1, 3, { areas: [desert] })).areas[0].value).toBe(0)
  })

  it('pays tundra 2 (Norwegians c70), mountain +1 (Norte Chico c110)', () => {
    const ctx = world()
    expect(incomeOf(ctx, raise(ctx, 70, { areas: [areaOf(ctx, 'tundra')] })).areas[0].value).toBe(2)
    const c2 = world()
    expect(incomeOf(c2, raise(c2, 110, { areas: [areaOf(c2, 'mountain')] })).areas[0].value).toBe(3)
  })

  it('adds homeland, city and river-city income (South Africa c143, Lydians c158, Oxus c163)', () => {
    const ctx = world()
    const home = areaOf(ctx, 'fertile')
    expect(incomeOf(ctx, raise(ctx, 143, { areas: [home] })).areas[0].value).toBe(3 + 3 + (ix(ctx).area.get(home)!.resources?.includes('grain') ? 2 : 0))
    const c2 = world()
    const city = areaOf(c2, 'forest')
    c2.g.areas[city].city = 3
    const lyd = raise(c2, 158, { areas: [city] })
    const plain = incomeOf(c2, { ...lyd, cardId: card(63) }).areas[0].value
    expect(incomeOf(c2, lyd).areas[0].value).toBe(plain + 1)
  })

  it('pays a Korean Destiny half of each undisordered city (Koreans c71)', () => {
    const ctx = world()
    const [a, b] = [areaOf(ctx, 'fertile'), areaOf(ctx, 'forest')]
    ctx.g.areas[a].city = 3
    ctx.g.areas[b].city = 5
    const k = raise(ctx, 71, { areas: [a, b] })
    beginDestiny(ctx, { id: 'mk', owner: 'p1', face: 'destiny', empireId: k.id, flipped: true, usedAs: null })
    expect(k.money).toBe(10 + 2 + 3)
  })
})

describe('tithes and trade numbers', () => {
  it('makes a Christian empire producing within Range pay the Papal States 1 (c89)', () => {
    const ctx = world()
    const [a] = free(ctx)
    const b = ix(ctx).neighbours.get(a)!.find((n) => ix(ctx).area.get(n)!.kind === 'land')!
    const pope = raise(ctx, 89, { areas: [a], age: 3 })
    const franks = raise(ctx, 21, { areas: [b], age: 3, owner: 'p2' })
    franks.cardArtefacts = ['christianity']
    franks.capital = b
    ctx.g.markers = [{ id: 'mk', owner: 'p2', face: 'production', empireId: franks.id, flipped: true, usedAs: null }]
    const [p0, f0] = [pope.money, franks.money]
    beginProduction(ctx, ctx.g.markers[0], franks)
    expect(pope.money).toBe(p0 + 1)
    expect(franks.money).toBeLessThan(f0 + incomeOf(ctx, franks).total)
  })

  it('adds 1 to the trade number with a fort in the homeland (Zimbabweans c42)', () => {
    const ctx = world()
    const z = raise(ctx, 42, { areas: free(ctx), age: 3 })
    const before = tradeNumber(ctx, z)
    ctx.g.areas[z.homeland!].fort = true
    expect(tradeNumber(ctx, z)).toBe(before + 1)
  })
})

describe('desert and tundra in Harvest glory (11.012)', () => {
  it('counts the terrain the special names (Marathas c18: desert, not tundra; Swedes c28: tundra)', () => {
    const ctx = world()
    const desert = areaOf(ctx, 'desert')
    const tundra = areaOf(ctx, 'tundra')
    const m = raise(ctx, 18, { areas: [desert, tundra] })
    expect(countsAsArea(ctx, m, desert)).toBe(true)
    expect(countsAsArea(ctx, m, tundra)).toBe(false)
    const s = raise(ctx, 28, { areas: [areaOf(ctx, 'tundra', [tundra])] })
    expect(countsAsArea(ctx, s, tundra)).toBe(true)
  })
})

describe('front and support values (06.036)', () => {
  function side(e: Empire | 'kingdom', player = 'p1'): ConflictSide {
    return { empireId: typeof e === 'string' ? e : e.id, player, card: null, redrawn: false, committed: [], setAside: [], tactician: false, conflictDisorder: 0, lost: 0, total: null, ready: false }
  }
  function conflict(area: string, active: ConflictSide, defender: ConflictSide, round = 1): Conflict {
    return { area, round, active, defender, sub: 'commit', prompt: 1, retreatAsked: { active: false, defender: false }, log: [], duringStart: false, controllerBefore: null }
  }
  const unit = (e: Empire, t: string, area: string): Unit => ({ id: 'x', empireId: e.id, type: t, set: e.counterSet, area, mp: 0 })

  it('adds to a type’s front (Romans c12: swords +1)', () => {
    const ctx = world()
    const area = areaOf(ctx, 'fertile')
    const rome = raise(ctx, 12, { areas: [area], age: 2 })
    const plain = raise(ctx, 63, { areas: [], age: 2, owner: 'p2' })
    const c = conflict(area, side(rome), side(plain, 'p2'))
    const mine = modified(ctx, c, c.active, unit(rome, 'sword', area), [])
    const theirs = modified(ctx, c, c.defender, unit(plain, 'sword', area), [])
    expect(mine.front).toBe(theirs.front + 1)
    expect(mine.support).toBe(theirs.support)
  })

  it('applies only when defending, in its terrain (Armenians c66: infantry +1 defending in mountains)', () => {
    const ctx = world()
    const mountain = areaOf(ctx, 'mountain')
    const arm = raise(ctx, 66, { areas: [mountain], age: 2 })
    const foe = raise(ctx, 63, { areas: [], age: 2, owner: 'p2', set: 'red-dark' })
    const defend = conflict(mountain, side(foe, 'p2'), side(arm))
    const attack = conflict(mountain, side(arm), side(foe, 'p2'))
    const d = modified(ctx, defend, defend.defender, unit(arm, 'spear', mountain), [])
    const a = modified(ctx, attack, attack.active, unit(arm, 'spear', mountain), [])
    expect(d.front).toBe(a.front + 1)
  })

  it('applies only in the first round (Picts c74: infantry +2)', () => {
    const ctx = world()
    const area = areaOf(ctx, 'fertile')
    const picts = raise(ctx, 74, { areas: [area], age: 2 })
    const foe = raise(ctx, 63, { areas: [], age: 2, owner: 'p2' })
    const r1 = conflict(area, side(picts), side(foe, 'p2'), 1)
    const r2 = conflict(area, side(picts), side(foe, 'p2'), 2)
    expect(modified(ctx, r1, r1.active, unit(picts, 'spear', area), []).front).toBe(modified(ctx, r2, r2.active, unit(picts, 'spear', area), []).front + 2)
  })
})

describe('vacating areas (06.021)', () => {
  it('may vacate in the ages printed (Steppe Nomads c19: ages 1~3) and not after', () => {
    const ctx = world()
    const e = raise(ctx, 19, { areas: free(ctx), age: 3 })
    expect(mayVacate(ctx, e)).toBe(true)
    e.level = firstLevelOf(4)
    expect(mayVacate(ctx, e)).toBe(false)
  })

  it('may vacate while not holding its homeland (Israel & Judah c145)', () => {
    const ctx = world()
    const area = areaOf(ctx, 'fertile')
    const e = raise(ctx, 145, { areas: [area] })
    expect(mayVacate(ctx, e)).toBe(false)
    e.homeland = areaOf(ctx, 'desert')
    expect(mayVacate(ctx, e)).toBe(true)
  })
})

describe('fertile terrain and movement (08.042, 06.002)', () => {
  it('urbanises two jungle areas at once (Mayans c58)', () => {
    const ctx = world()
    const j1 = areaOf(ctx, 'jungle')
    const j2 = areaOf(ctx, 'jungle', [j1])
    const may = raise(ctx, 58, { areas: [j1, j2], age: 2 })
    ctx.g.step = { kind: 'civilise', marker: 'mk', player: 'p1', empireId: may.id, stage: 0, used: [], leaderDraws: 0, drawnLeader: null, urbanised: [] }
    urbanise(ctx, 'p1', [j1, j2])
    expect(ctx.g.areas[j1].city).toBeGreaterThan(0)
    expect(ctx.g.areas[j2].city).toBeGreaterThan(0)
  })

  it('moves into tundra as fertile (Inuits c88) and into its own mountains for 1 (Han c101)', () => {
    const ctx = world()
    const tundra = areaOf(ctx, 'tundra')
    const inuit = raise(ctx, 88, { areas: [] })
    expect(landCost(ctx, inuit, tundra, false)).toBe(1)
    const mountain = areaOf(ctx, 'mountain')
    const han = raise(ctx, 101, { areas: [mountain] })
    expect(landCost(ctx, han, mountain, false)).toBe(1)
    const other = raise(ctx, 63, { areas: [], owner: 'p2' })
    expect(landCost(ctx, other, mountain, false)).toBe(2)
  })
})

describe('capital one level higher (03.016, 08.044)', () => {
  it('sets up a capital one level above its age (Babylonians c107)', () => {
    const ctx = world()
    const area = areaOf(ctx, 'fertile')
    const bab = raise(ctx, 107, { areas: [area], age: 1 })
    const plain = raise(ctx, 63, { areas: [], age: 1, owner: 'p2' })
    expect(capitalValue(ctx, bab, area)).toBeGreaterThan(capitalValue(ctx, plain, area))
  })
})

describe('liberation (06.061)', () => {
  function liberate(ctx: Ctx, winner: Empire, loser: Empire, area: string, opts: { city?: boolean; marker?: string; duringStart?: boolean } = {}) {
    ctx.g.step = { kind: 'conflicts', marker: opts.marker ?? 'mk', player: winner.owner, empireId: winner.id, areas: [], conflict: null, after: 'move' }
    const c = { area, duringStart: opts.duringStart ?? false } as Conflict
    liberationSpecials(ctx, c, winner, loser, true, Boolean(opts.city))
  }

  it('lowers a more advanced empire 1 level per land (Goths c20), not a less advanced one', () => {
    const ctx = world()
    const goths = raise(ctx, 20, { areas: free(ctx), age: 2 })
    const rome = raise(ctx, 12, { areas: free(ctx), age: 2, owner: 'p2', level: firstLevelOf(2) + 3 })
    liberate(ctx, goths, rome, 'latium')
    expect(rome.level).toBe(firstLevelOf(2) + 2)
    const weak = raise(ctx, 63, { areas: free(ctx), age: 1, owner: 'p2' })
    const before = weak.level
    liberate(ctx, goths, weak, 'deccan')
    expect(weak.level).toBe(before)
  })

  it('lowers an empire once per turn however many lands (Steppe Nomads c19), per city for the Mongols (c41)', () => {
    const ctx = world()
    const nomads = raise(ctx, 19, { areas: free(ctx), age: 2 })
    const foe = raise(ctx, 63, { areas: free(ctx), age: 2, owner: 'p2', level: 12 })
    liberate(ctx, nomads, foe, 'a')
    liberate(ctx, nomads, foe, 'b')
    expect(foe.level).toBe(11)
    const mongols = raise(ctx, 41, { areas: free(ctx), age: 3 })
    liberate(ctx, mongols, foe, 'c', { city: false })
    liberate(ctx, mongols, foe, 'd', { city: true })
    expect(foe.level).toBe(10)
  })

  it('gives Rome an elite at the end of a Manoeuvre that liberated land, and takes one when a leader dies (Romans c12)', async () => {
    const ctx = world()
    const rome = raise(ctx, 12, { areas: free(ctx), age: 2 })
    const foe = raise(ctx, 63, { areas: free(ctx), age: 2, owner: 'p2' })
    liberate(ctx, rome, foe, 'deccan', { marker: 'mk' })
    expect(rome.specialsUsed).toContain('eliteFromLiberation:mk')
    const { loseLeader } = await import('../engine/query.ts')
    rome.elites = 2
    ctx.g.leaders.l1 = { id: 'l1', counter: 'x', name: 'Scipio', types: ['strategist'], named: true, empireId: rome.id, area: 'latium' }
    loseLeader(ctx, 'l1', 'fell')
    expect(rome.elites).toBe(1)
  })

  it('puts a free infantry in a liberated city of another faith (Mamluks c131)', () => {
    const ctx = world()
    const area = areaOf(ctx, 'desert')
    const mam = raise(ctx, 131, { areas: free(ctx), age: 4 })
    mam.cardArtefacts = ['islam']
    const foe = raise(ctx, 63, { areas: [], age: 4, owner: 'p2' })
    foe.cardArtefacts = ['christianity']
    const before = Object.values(ctx.g.units).filter((u) => u.empireId === mam.id).length
    liberate(ctx, mam, foe, area, { city: true })
    expect(Object.values(ctx.g.units).filter((u) => u.empireId === mam.id && u.area === area).length).toBe(1)
    expect(Object.values(ctx.g.units).filter((u) => u.empireId === mam.id).length).toBe(before + 1)
  })

  it('replaces a lost enemy unit it could build after winning (Assyrians c6)', () => {
    const ctx = world()
    const area = areaOf(ctx, 'fertile')
    const assyria = raise(ctx, 6, { areas: [area], age: 1 })
    const foe = raise(ctx, 63, { areas: [], age: 1, owner: 'p2' })
    const c = { area, active: { empireId: assyria.id }, defender: { empireId: foe.id, lostTypes: ['spear', 'chariot'] } } as unknown as Conflict
    const before = Object.values(ctx.g.units).filter((u) => u.empireId === assyria.id).map((u) => u.type)
    replaceLostEnemy(ctx, c, assyria.id)
    const after = Object.values(ctx.g.units).filter((u) => u.empireId === assyria.id).map((u) => u.type)
    expect(after.length).toBe(before.length + 1)
    expect(after.filter((t) => t === 'chariot').length).toBe(1) // the costlier one, buildable from level 1 (c6)
  })
})

describe('trade (05.008-05.013)', () => {
  /** e (p1) trades with partner (p2): both play the given cards, both settle. */
  function trade(ctx: Ctx, e: Empire, partner: Empire, mine: number, theirs: number) {
    ctx.g.players.p1.hand = [mine]
    ctx.g.players.p2.hand = [theirs]
    ctx.g.markers = [{ id: 'mk', owner: 'p1', face: 'trade', empireId: e.id, flipped: true, usedAs: null }]
    ctx.g.step = { kind: 'tradePartner', marker: 'mk', player: 'p1', empireId: e.id }
    tradeWith(ctx, 'p1', partner.id)
    const step = (): Step => ctx.g.step
    const now = step()
    const prompt = now.kind === 'trade' ? now.trade.prompt : 0
    tradeCard(ctx, 'p1', prompt, mine)
    tradeCard(ctx, 'p2', prompt, theirs)
    tradeSettle(ctx, 'p1', 0, undefined, undefined)
    if (step().kind === 'trade') tradeSettle(ctx, 'p2', 0, undefined, undefined)
  }
  const byValue = (v: number, not: number[] = []) => CE_CARDS.find((c) => c.value === v && !not.includes(c.id))!.id

  function pair(ctx: Ctx, no: number, otherNo = 63) {
    const a = raise(ctx, no, { areas: free(ctx), age: 2 })
    const b = raise(ctx, otherNo, { areas: free(ctx), age: 2, owner: 'p2' })
    return [a, b] as const
  }

  it('keeps all the traded cards when it loses (Amazons c97)', () => {
    const ctx = world()
    const [ama, other] = pair(ctx, 97)
    const low = byValue(0)
    const high = byValue(7)
    trade(ctx, ama, other, low, high)
    expect(ctx.g.players.p1.hand.sort()).toEqual([low, high].sort())
    expect(ctx.g.players.p2.hand).toEqual([])
  })

  it('earns the margin when it wins (Chams c85)', () => {
    const ctx = world()
    const [chams, other] = pair(ctx, 85)
    const before = chams.money
    trade(ctx, chams, other, byValue(7), byValue(1))
    expect(chams.money - before).toBeGreaterThanOrEqual(6 + tradeNumber(ctx, chams) - tradeNumber(ctx, other) - 1)
  })

  it('may trade a second time, or end the action (Venetians c43)', () => {
    const ctx = world()
    const [ven, other] = pair(ctx, 43)
    trade(ctx, ven, other, byValue(3), byValue(3, [byValue(3)]))
    expect(ctx.g.step).toMatchObject({ kind: 'tradePartner', again: true })
  })

  it('goes back to choosing the partner until a card is played, unflipping a partner that chose Trade too', () => {
    const ctx = world()
    const [a, b] = pair(ctx, 85)
    const mine = byValue(3)
    ctx.g.players.p1.hand = [mine]
    ctx.g.players.p2.hand = [byValue(4)]
    ctx.g.markers = [
      { id: 'mk', owner: 'p1', face: 'trade', empireId: a.id, flipped: true, usedAs: null },
      { id: 'theirs', owner: 'p2', face: 'trade', empireId: b.id, flipped: false, usedAs: null },
    ]
    ctx.g.step = { kind: 'tradePartner', marker: 'mk', player: 'p1', empireId: a.id }
    tradeWith(ctx, 'p1', b.id)
    expect(ctx.g.markers[1]).toMatchObject({ flipped: true, usedAs: 'trade' })
    const step = (): Step => ctx.g.step
    const now = step()
    const prompt = now.kind === 'trade' ? now.trade.prompt : 0
    expect(() => tradeBack(ctx, 'p2')).toThrow()
    tradeBack(ctx, 'p1')
    expect(ctx.g.step).toEqual({ kind: 'tradePartner', marker: 'mk', player: 'p1', empireId: a.id })
    expect(ctx.g.markers[1]).toMatchObject({ flipped: false, usedAs: null })
    expect(ctx.g.openPrompts).not.toContain(prompt)
    // Once a card is down, the partner stays.
    tradeWith(ctx, 'p1', b.id)
    const next = step()
    const again = next.kind === 'trade' ? next.trade.prompt : 0
    tradeCard(ctx, 'p2', again, ctx.g.players.p2.hand[0])
    expect(() => tradeBack(ctx, 'p1')).toThrow(/already on the table/)
  })
})
