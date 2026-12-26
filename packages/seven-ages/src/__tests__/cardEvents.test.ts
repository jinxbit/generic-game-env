// CE card events (rules version 7): each family played at its own moment,
// citing the cards by printed number (data/cards/ce/events.ts). Positions are
// arranged by hand on the engine's working copy (`contextFor`) with the step
// set to the moment under test, and the deck narrowed to one card wherever a
// "pick a card" check (08.004) decides the outcome.

import { createRandom } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { CE_CARDS, CE_ID_BASE } from '../data/cards/ce/index.ts'
import { CE_EVENT_FAMILY, CE_EVENT_FAMILY_V9, DEFERRED_EVENTS } from '../data/cards/ce/events.ts'
import { PRINTED_CARDS } from '../data/cards/ce/printed.ts'
import { firstLevelOf } from '../data/progress.ts'
import { CE_EVENT_EFFECTS } from '../engine/cardEvents.ts'
import { CE_EVENT_EFFECTS_V9 } from '../engine/cardEventsMore.ts'
import type { Ctx } from '../engine/context.ts'
import { eventChoices, eventIsRandom, playEvent } from '../engine/events.ts'
import { scoreEmpire } from '../engine/harvest.ts'
import { costHalvings, placementLimit } from '../engine/production.ts'
import { buildLevel, ix, UNIT_TYPE } from '../engine/query.ts'
import { startAge } from '../engine/start.ts'
import { contextFor, gameDefinition, gameDefinitionV6 } from '../rules.ts'
import { newGame } from '../testing.ts'
import { playableEventCards } from '../view/eventTargets.ts'
import type { Empire, Step } from '../types.ts'

const card = (no: number) => CE_ID_BASE + no

function world(): Ctx {
  const s = newGame({ players: 3, options: { map: 'ce', cardSets: ['ce'] } })
  const ctx = contextFor(s, createRandom('card-events', 1))
  for (const p of Object.values(ctx.g.players)) p.hand = []
  return ctx
}

let seq = 0
function raise(ctx: Ctx, no: number, opts: { owner?: string; areas: string[]; units?: Record<string, string[]>; level?: number; capital?: string; money?: number }): Empire {
  const id = `e${no}`
  const e: Empire = {
    id, cardId: card(no), owner: opts.owner ?? 'p1', counterSet: opts.owner === 'p2' ? 'blue-dark' : 'red-dark',
    name: CE_CARDS.find((c) => c.id === card(no))!.empire.name, level: opts.level ?? firstLevelOf(2), money: opts.money ?? 10,
    capital: opts.capital ?? null, homeland: opts.areas[0] ?? null, elites: 0, cardArtefacts: [], plusGo: 0, plusGoUsedTurn: 0,
    noCavalry: false, noShips: false, usedWildTurn: 0, tradedTurn: 0, startedTurn: 0, startAge: 2, lostAreaTurn: 0,
    defendedAgainst: [], renouncedReligions: [], passed49At: null,
  }
  ctx.g.empires[id] = e
  for (const area of opts.areas) {
    ctx.g.areas[area].heldBy = id
    for (const type of opts.units?.[area] ?? ['spear']) {
      const uid = `test-u${++seq}` // never an id the engine hands out
      ctx.g.units[uid] = { id: uid, empireId: id, type, set: e.counterSet, area, mp: 0 }
    }
  }
  if (opts.capital) ctx.g.areas[opts.capital].capitalOf = id
  return e
}

/** Gives `player` the event card and puts them in their own Civilise (or `step`). */
function holding(ctx: Ctx, no: number, player = 'p1', step?: Step): void {
  ctx.g.players[player].hand.push(card(no))
  ctx.g.step = step ?? { kind: 'civilise', marker: 'm1', player, empireId: null, stage: 0, used: [], leaderDraws: 0, drawnLeader: null, urbanised: [] }
}

/** The deck holds only a card of this value, so every pick shows it. */
function deckPicks(ctx: Ctx, value: number): void {
  const pick = PRINTED_CARDS.find((c) => c.value === value)!
  ctx.g.cardIds = [pick.no, ...Object.values(ctx.g.players).flatMap((p) => p.hand.map((c) => c - CE_ID_BASE))].map((n) => card(n))
}

const adjacent = (ctx: Ctx, a: string, b: string) => (ix(ctx).neighbours.get(a) ?? []).includes(b)
const playEv = (ctx: Ctx, no: number, target?: string, choice?: string, player = 'p1') => playEvent(ctx, player, card(no), target, choice)

describe('the card table', () => {
  it('names every CE card exactly once: an effect, or a reason it waits', () => {
    const seen = new Map<number, string>()
    for (const [no, family] of Object.entries(CE_EVENT_FAMILY)) {
      expect(CE_EVENT_EFFECTS[family], `c${no} ${family}`).toBeDefined()
      seen.set(Number(no), family)
    }
    for (const [no, family] of Object.entries(CE_EVENT_FAMILY_V9)) {
      expect(CE_EVENT_EFFECTS_V9[family], `c${no} ${family}`).toBeDefined()
      expect(seen.has(Number(no)), `c${no} listed twice`).toBe(false)
      seen.set(Number(no), family)
    }
    for (const [why, nos] of Object.entries(DEFERRED_EVENTS)) for (const no of nos) {
      expect(seen.has(no), `c${no} listed twice`).toBe(false)
      seen.set(no, why)
    }
    expect([...seen.keys()].sort((a, b) => a - b)).toEqual(PRINTED_CARDS.map((c) => c.no))
  })

  it('every effect may be played at a moment its card’s letters allow', () => {
    const letter = { civilise: 'C', destiny: 'D', production: 'P', setup: 'S', startEmpire: 'S', productionStart: 'P', manoeuvreStart: 'M', tradeStart: 'T', freeProgress: 'F', harvest: 'H', conflict: 'M', turnStart: 'B', markersPlaced: 'B', destinyStart: 'D', startStart: 'S', startPicked: 'S', startChosen: 'S', actionEnd: '∞', discard: 'E', retreat: 'M', tradeBegun: 'T', lastStand: 'M' } as const
    for (const [no, family] of [...Object.entries(CE_EVENT_FAMILY), ...Object.entries(CE_EVENT_FAMILY_V9)]) {
      const when = PRINTED_CARDS.find((c) => c.no === Number(no))!.event.when
      for (const m of (CE_EVENT_EFFECTS[family] ?? CE_EVENT_EFFECTS_V9[family]).at) expect(when.includes(letter[m]) || when.includes('∞'), `c${no} at ${m}`).toBe(true)
    }
  })
})

describe('rules versions', () => {
  it('version 7 turns card events on; version 6 games keep them as text', () => {
    expect(gameDefinition.rulesVersion).toBeGreaterThanOrEqual(9)
    expect(newGame({ options: { map: 'ce', cardSets: ['ce'] } }).game.cardEvents).toBe(true)
    const rng = createRandom('v6', 1)
    const lobby = { ...newGame({ options: { map: 'ce', cardSets: ['ce'] } }), rulesVersion: 6, status: 'lobby' } as unknown as Parameters<typeof gameDefinitionV6.setup>[0]
    const ctx = contextFor(gameDefinitionV6.setup(lobby, rng), createRandom('v6', 2))
    expect(ctx.g.cardEvents).toBeUndefined()
    const e = raise(ctx, 40, { areas: ['greece'], money: 10 })
    holding(ctx, 144)
    playEv(ctx, 144, e.id)
    expect(e.money).toBe(10)
  })
})

describe('own moments only', () => {
  it('no event outside the player’s own step; Production and Start empire events only there', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['greece'] })
    holding(ctx, 93)
    ctx.g.players.p2.hand.push(card(93))
    expect(() => playEv(ctx, 93, e.id, undefined, 'p2')).toThrow(/own moment/)
    holding(ctx, 107)
    expect(() => playEv(ctx, 107, e.id)).toThrow(/can’t be played in Civilise/)
  })
})

describe('money', () => {
  it('mines pay their sum, doubled in Civilise (c57 c93 c94 c117 c123 c156); Merchant Fleet 5 per ship at sea in Civilise (c14)', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['greece', 'easternMediterranean'], units: { greece: ['spear'], easternMediterranean: ['galley', 'galley'] }, money: 0 })
    holding(ctx, 93)
    playEv(ctx, 93, e.id)
    expect(e.money).toBe(30)
    holding(ctx, 14)
    playEv(ctx, 14, e.id)
    expect(e.money).toBe(40)
    ctx.g.step = { kind: 'destiny', marker: null, player: 'p1', limit: 6, extra: 0 }
    ctx.g.players.p1.hand.push(card(94))
    playEv(ctx, 94, e.id)
    expect(e.money).toBe(45)
  })

  it('Inflation halves everyone (c21), Top Stocks! doubles one (c144), Rubes Ahoy! 5 per calm green/blue artefact (c89)', () => {
    const ctx = world()
    const a = raise(ctx, 40, { areas: ['greece'], money: 9 })
    const b = raise(ctx, 1, { owner: 'p2', areas: ['egypt'], money: 20 })
    holding(ctx, 21)
    playEv(ctx, 21)
    expect([a.money, b.money]).toEqual([5, 10])
    holding(ctx, 144)
    playEv(ctx, 144, b.id)
    expect(b.money).toBe(20)
    ctx.g.areas.greece.artefacts.push({ id: 'oracle', empireId: a.id })
    holding(ctx, 89)
    playEv(ctx, 89, a.id)
    expect(a.money).toBe(10)
  })
})

describe('glory', () => {
  it('Glorious Pity: half the gap to the next player up, 1 for the leader (c34)', () => {
    const ctx = world()
    ctx.g.players.p1.glory = 4
    ctx.g.players.p2.glory = 9
    ctx.g.players.p3.glory = 20
    holding(ctx, 34)
    playEv(ctx, 34, 'p1')
    expect(ctx.g.players.p1.glory).toBe(7)
    holding(ctx, 34)
    playEv(ctx, 34, 'p3')
    expect(ctx.g.players.p3.glory).toBe(21)
  })

  it('The sun never sets: 1 per region with a land area (c96)', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['greece', 'egypt', 'armenia'] })
    holding(ctx, 96)
    playEv(ctx, 96, e.id)
    // Greece (Europe), Egypt (Africa), Armenia (Asia).
    expect(ctx.g.players.p1.glory).toBe(3)
  })

  it('Alms for the Poor: each gives 2 (fewer than 6 players) to everyone with less (c151)', () => {
    const ctx = world()
    ctx.g.players.p1.glory = 10
    ctx.g.players.p2.glory = 5
    ctx.g.players.p3.glory = 1
    holding(ctx, 151)
    playEv(ctx, 151)
    expect([ctx.g.players.p1.glory, ctx.g.players.p2.glory, ctx.g.players.p3.glory]).toEqual([6, 5, 5])
  })
})

describe('disasters: pick a card less the leaders', () => {
  it('Volcano removes that many units, costliest first, min 1 (c80); Tsunami at sea (c101)', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['greece', 'easternMediterranean'], units: { greece: ['spear', 'spear', 'chariot'], easternMediterranean: ['galley', 'galley'] } })
    holding(ctx, 80)
    deckPicks(ctx, 2)
    playEv(ctx, 80, 'greece')
    expect(Object.values(ctx.g.units).filter((u) => u.area === 'greece').map((u) => u.type)).toEqual(['spear'])
    holding(ctx, 101)
    deckPicks(ctx, 0)
    playEv(ctx, 101, 'easternMediterranean')
    expect(Object.values(ctx.g.units).filter((u) => u.area === 'easternMediterranean')).toHaveLength(1)
    void e
  })

  it('Earthquake reduces the city, disorders the mountain chain and costs each empire hit 1 level (c8)', () => {
    const ctx = world()
    expect(adjacent(ctx, 'georgia', 'armenia')).toBe(true)
    const e = raise(ctx, 40, { areas: ['georgia', 'armenia'], level: 20 })
    ctx.g.areas.georgia.city = 3
    holding(ctx, 8)
    deckPicks(ctx, 5)
    playEv(ctx, 8, 'georgia')
    expect(ctx.g.areas.georgia.city).toBe(1)
    expect(ctx.g.areas.georgia.disordered && ctx.g.areas.armenia.disordered).toBe(true)
    expect(e.level).toBe(19)
    const did = ctx.g.playedEvents!.at(-1)!.did!
    expect(did).toContain('The city in Georgia is reduced from level 3 to 1.')
    expect(did).toContain(`${e.name} fall back 1 level to 19 (Earthquake).`)
  })

  it('Earthquake says when a city is destroyed or missing, and when no progress is lost', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['georgia'], level: 20 })
    ctx.g.areas.georgia.city = 1
    ctx.g.areas.georgia.disordered = true
    holding(ctx, 8)
    deckPicks(ctx, 5)
    playEv(ctx, 8, 'georgia')
    expect(ctx.g.areas.georgia.city).toBe(0)
    expect(e.level).toBe(20)
    const did = () => ctx.g.playedEvents!.at(-1)!.did!
    expect(did()).toContain('The city in Georgia (level 1) is destroyed.')
    expect(did()).toContain('Georgia was already in disorder.')
    expect(did()).toContain(`${e.name} lose no progress: the earthquake put none of their areas into disorder.`)
    holding(ctx, 8)
    playEv(ctx, 8, 'georgia')
    expect(did()).toContain('Georgia has no city to reduce.')
  })

  it('Equine Fever takes cavalry only (c26); Urban Riots reduces and disorders the biggest cities (c59)', () => {
    const ctx = world()
    raise(ctx, 40, { areas: ['greece'], units: { greece: ['spear', 'chariot', 'chariot'] } })
    holding(ctx, 26)
    deckPicks(ctx, 1)
    playEv(ctx, 26, 'greece')
    expect(Object.values(ctx.g.units).filter((u) => u.area === 'greece').map((u) => u.type).sort()).toEqual(['chariot', 'spear'])
    const b = raise(ctx, 1, { owner: 'p2', areas: ['egypt'] })
    ctx.g.areas.egypt.city = 5
    holding(ctx, 59)
    deckPicks(ctx, 3)
    playEv(ctx, 59, b.id)
    expect(ctx.g.areas.egypt.city).toBe(3)
    expect(ctx.g.areas.egypt.disordered).toBe(true)
    expect(ctx.g.playedEvents!.at(-1)!.did).toContain('The city in Egypt is reduced from level 5 to 3.')
  })

  it('Barracks Revolt disorders the area with most leaderless units, then any with more than the pick (c11)', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['greece', 'georgia', 'armenia'], units: { greece: ['spear', 'spear', 'spear'], georgia: ['spear', 'spear'], armenia: ['spear'] } })
    holding(ctx, 11)
    deckPicks(ctx, 1)
    playEv(ctx, 11, e.id)
    expect([ctx.g.areas.greece.disordered, ctx.g.areas.georgia.disordered, ctx.g.areas.armenia.disordered]).toEqual([true, true, false])
  })

  it('Barracks Revolt tells where it starts and why, which areas it spreads to and which it could have (Lior, 23 Dec 2026)', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['greece', 'georgia', 'armenia'], units: { greece: ['spear', 'spear', 'spear'], georgia: ['spear', 'spear'], armenia: ['spear'] } })
    holding(ctx, 11)
    deckPicks(ctx, 1)
    playEv(ctx, 11, e.id)
    const did = ctx.g.playedEvents!.at(-1)!.did!
    const at = (id: string) => ctx.g.map.areas.find((a) => a.id === id)!.name
    expect(did[0]).toBe(`Barracks Revolt starts in ${at('greece')}, with the most units without a leader there (3).`)
    expect(did).toContain(`Barracks Revolt: picked 1, plus 0 leaders = 1. It spreads to every other area with more than 1 unit without a leader: ${at('georgia')} (2).`)
    expect(did).toContain(`Too few units without a leader to join the revolt: ${at('armenia')} (1).`)
  })

  it('a chain event names what it struck and what a higher total would have reached', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['greece', 'georgia'] })
    ctx.g.areas.greece.city = 5
    ctx.g.areas.georgia.city = 3
    const riots = Number(Object.entries(CE_EVENT_FAMILY).find(([, f]) => f === 'urbanRiots')![0])
    holding(ctx, riots)
    deckPicks(ctx, 1)
    playEv(ctx, riots, e.id)
    const at = (id: string) => ctx.g.map.areas.find((a) => a.id === id)!.name
    expect(ctx.g.playedEvents!.at(-1)!.did).toContain(`Struck by Urban Riots: ${at('greece')}. A higher total could also have reached ${at('georgia')}.`)
  })

  it('a religion’s or artefact’s check against disorder tells the card it needed', () => {
    for (const [faith, pick, spared, line] of [
      ['confucianism', 7, true, /picked 7, needed 2 or more/],
      ['confucianism', 1, false, /doesn’t spare .*: picked 1, needed 2 or more/],
      ['justRule', 1, false, /doesn’t spare .*: picked 1, needed 0 or less/],
    ] as const) {
      const ctx = world()
      const e = raise(ctx, 40, { areas: ['greece'], units: { greece: ['spear'] } })
      ctx.opts.artefactEffects = true
      e.cardArtefacts.push(faith)
      holding(ctx, 11)
      deckPicks(ctx, pick)
      playEv(ctx, 11, e.id)
      expect(ctx.g.areas.greece.disordered).toBe(!spared)
      expect(ctx.g.playedEvents!.at(-1)!.did!.join('\n')).toMatch(line)
    }
  })
})

describe('artefacts and cities', () => {
  it('Chaos removes an on-map artefact and costs its empire a level; with two there, the player chooses (c68 c73 c126)', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['greece'], level: 20 })
    ctx.g.areas.greece.artefacts.push({ id: 'oracle', empireId: e.id }, { id: 'library', empireId: e.id })
    holding(ctx, 68)
    expect(eventChoices(ctx, 'p1', card(68), 'greece').map((c) => c.id)).toEqual(['oracle', 'library'])
    expect(() => playEv(ctx, 68, 'greece')).toThrow(/choose/)
    playEv(ctx, 68, 'greece', 'library')
    expect(ctx.g.areas.greece.artefacts.map((m) => m.id)).toEqual(['oracle'])
    expect(e.level).toBe(19)
  })

  it('Land Reforms discards Revolution or calms all disorder (c91)', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['greece', 'georgia'] })
    e.cardArtefacts.push('revolution')
    ctx.g.areas.georgia.disordered = true
    holding(ctx, 91)
    expect(eventChoices(ctx, 'p1', card(91), e.id).map((c) => c.id)).toEqual(['revolution', 'disorder'])
    playEv(ctx, 91, e.id, 'disorder')
    expect(ctx.g.areas.georgia.disordered).toBe(false)
    expect(e.cardArtefacts).toEqual(['revolution'])
  })

  it('Vital Heir grows every city one level, up to one level past the age (c2)', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['greece', 'georgia'] })
    ctx.g.areas.greece.city = 3
    ctx.g.areas.georgia.city = 5
    holding(ctx, 2)
    playEv(ctx, 2, e.id)
    expect([ctx.g.areas.greece.city, ctx.g.areas.georgia.city]).toEqual([5, 5])
  })
})

describe('the empire’s own lands', () => {
  it('Heimat moves the homeland, which then scores even without the category (c157)', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['greece', 'georgia'] })
    holding(ctx, 157)
    playEv(ctx, 157, 'georgia')
    expect(e.homeland).toBe('georgia')
    expect(scoreEmpire(ctx, e).some((l) => l.what === 'homeland' && l.glory === 1)).toBe(true)
    const theirs = raise(ctx, 1, { owner: 'p2', areas: ['egypt'] })
    holding(ctx, 157)
    expect(() => playEv(ctx, 157, 'egypt')).toThrow(/your own empires/)
    void theirs
  })

  it('Freikorps: one free unit of the chosen type in each calm city, and an elite marker (c155)', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['greece', 'georgia', 'armenia'] })
    ctx.g.areas.greece.city = 3
    ctx.g.areas.georgia.city = 1
    ctx.g.areas.georgia.disordered = true
    holding(ctx, 155)
    const choices = eventChoices(ctx, 'p1', card(155), e.id).map((c) => c.id)
    expect(choices).toContain('spear')
    playEv(ctx, 155, e.id, 'spear')
    expect(Object.values(ctx.g.units).filter((u) => u.area === 'greece')).toHaveLength(2)
    expect(Object.values(ctx.g.units).filter((u) => u.area === 'georgia')).toHaveLength(1)
    expect(e.elites).toBe(1)
  })
})

describe('Destiny, Production and Start empire', () => {
  it('New Administrator: 3 more cards this Destiny (c86)', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['greece'] })
    ctx.g.markers.push({ id: 'm1', owner: 'p1', face: 'destiny', empireId: e.id, flipped: true, usedAs: 'destiny' })
    holding(ctx, 86, 'p1', { kind: 'destiny', marker: 'm1', player: 'p1', limit: 6, extra: 0 })
    playEv(ctx, 86, e.id)
    expect(ctx.g.step.kind === 'destiny' && ctx.g.step.limit).toBe(9)
  })

  it('Brilliant Financier doubles the income, only before building (c107); Patrie en Danger and Mass Mobilisation last the action (c145 c97)', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['egypt', 'greece'], capital: 'egypt', money: 0 })
    const build: Step = { kind: 'build', marker: 'm2', player: 'p1', empireId: e.id, eliteBuilt: false, commonBuilt: 0, placed: {} }
    holding(ctx, 107, 'p1', build)
    playEv(ctx, 107, e.id)
    expect(e.money).toBeGreaterThan(0)
    expect(costHalvings(ctx, e)).toBe(0)
    holding(ctx, 145, 'p1', build)
    playEv(ctx, 145, e.id)
    expect(costHalvings(ctx, e)).toBe(1)
    holding(ctx, 97, 'p1', build)
    playEv(ctx, 97, e.id)
    expect(placementLimit(ctx, e, 'greece', UNIT_TYPE.spear)).toBe(Infinity)
    // Next action: gone.
    ctx.g.step = { ...build, marker: 'm3' }
    expect(costHalvings(ctx, e)).toBe(0)
    holding(ctx, 107, 'p1', { ...build, placed: { greece: 1 } })
    expect(() => playEv(ctx, 107, e.id)).toThrow(/before building/)
  })

  it('Mechanica Miraculum builds as 4 levels higher this action (c61)', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['greece'] })
    const before = buildLevel(ctx, e)
    holding(ctx, 61, 'p1', { kind: 'build', marker: 'm2', player: 'p1', empireId: e.id, eliteBuilt: false, commonBuilt: 0, placed: {} })
    playEv(ctx, 61, e.id)
    expect(buildLevel(ctx, e)).toBe(before + 4)
  })

  it('Brilliant Birth +2 levels and Prodigy to the most advanced, in the empire’s own set-up (c95 c153)', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['greece'], level: 10 })
    raise(ctx, 1, { owner: 'p2', areas: ['egypt'], level: 18 })
    const setup: Step = { kind: 'setup', marker: 'm4', player: 'p1', empireId: e.id, stage: 'build' }
    holding(ctx, 95, 'p1', setup)
    playEv(ctx, 95, e.id)
    expect(e.level).toBe(12)
    holding(ctx, 153, 'p1', setup)
    playEv(ctx, 153, e.id)
    expect(e.level).toBe(18)
  })

  it('Time Ripple lets a card start one age outside its range (c24)', () => {
    const ctx = world()
    raise(ctx, 1, { owner: 'p2', areas: ['egypt'], level: firstLevelOf(3) })
    const sumerians = CE_CARDS.find((c) => c.id === card(2))!
    expect('problem' in startAge(ctx, sumerians)).toBe(true)
    holding(ctx, 24, 'p1', { kind: 'startEmpire', marker: 'm5', player: 'p1' })
    expect('problem' in startAge(ctx, sumerians)).toBe(true)
    playEv(ctx, 24, 'p1')
    // Sumerians are age 1 only; the game is in age 3 — still two ages away.
    expect('problem' in startAge(ctx, sumerians)).toBe(true)
    const hellenes = CE_CARDS.find((c) => c.id === card(5))!
    expect('age' in startAge(ctx, hellenes)).toBe(true)
  })
})

describe('events in a plan', () => {
  /** The world as a game state p1 may act in. */
  function stateOf(ctx: Ctx) {
    const s = newGame({ players: 3, options: { map: 'ce', cardSets: ['ce'] } })
    return { ...s, game: ctx.g, activePlayerId: 'p1', pendingPlayerIds: ['p1'] }
  }
  const send = (state: ReturnType<typeof stateOf>, action: Record<string, unknown>) =>
    gameDefinition.applyAction(state, { playerId: 'p1', ...action } as never, createRandom('plan', 1))

  it('a Civilise plan carries a deterministic event (Gold Mine, c93) as one action', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['greece'], money: 0 })
    holding(ctx, 93)
    const r = send(stateOf(ctx), { type: 'CIVILISE', parts: [{ type: 'PLAY_EVENT', cardId: card(93), target: e.id }] })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.state.game.empires[e.id].money).toBe(30)
    expect(r.state.game.players.p1.hand).not.toContain(card(93))
  })

  it('a build plan plays Brilliant Financier before its builds (c107)', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['egypt', 'greece'], capital: 'egypt', money: 0 })
    holding(ctx, 107, 'p1', { kind: 'build', marker: 'm2', player: 'p1', empireId: e.id, eliteBuilt: false, commonBuilt: 0, placed: {} })
    const r = send(stateOf(ctx), { type: 'BUILD_PLAN', parts: [{ type: 'PLAY_EVENT', cardId: card(107), target: e.id }] })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.state.game.empires[e.id].money).toBeGreaterThan(0)
  })

  it('only events with something to aim at are offered (Merchant Fleet needs ships at sea, c14)', () => {
    const ctx = world()
    raise(ctx, 40, { areas: ['greece'] })
    holding(ctx, 93)
    ctx.g.players.p1.hand.push(card(14))
    expect(playableEventCards(stateOf(ctx), 'p1', 'civilise')).toEqual([card(93)])
  })

  it('only card-drawing events are sent at once rather than planned', () => {
    const ctx = world()
    expect(eventIsRandom(ctx.g, card(93))).toBe(false)
    expect(eventIsRandom(ctx.g, card(107))).toBe(false)
    const random = Object.entries(CE_EVENT_FAMILY).filter(([no]) => eventIsRandom(ctx.g, card(Number(no))))
    expect(random.length).toBeGreaterThan(0)
  })
})
