// CE card events added in rules version 9 (engine/cardEventsMore.ts): the
// own-moment events that needed more engine work, citing the cards by printed
// number. Same set-up as cardEvents.test.ts: positions arranged by hand on the
// engine's working copy, the step set to the moment under test, and the deck
// narrowed to one card wherever a "pick a card" check (08.004) decides.

import { createRandom } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { CE_CARDS, CE_ID_BASE } from '../data/cards/ce/index.ts'
import { PRINTED_CARDS } from '../data/cards/ce/printed.ts'
import { firstLevelOf } from '../data/progress.ts'
import { sweepTributes } from '../engine/cardEventsMore.ts'
import { endCivilise, keepLeader, playArtefact, promotionsAllowed, reform, removeLeader } from '../engine/civilise.ts'
import type { Ctx } from '../engine/context.ts'
import { ceEventEffect, eventChoices, playEvent } from '../engine/events.ts'
import { incomeOf } from '../engine/production.ts'
import { controller, leaderNumber } from '../engine/query.ts'
import { contextFor, gameDefinitionV7, type GameState } from '../rules.ts'
import { newGame } from '../testing.ts'
import type { Empire, Step } from '../types.ts'
import { vizierTakes } from '../view/eventTargets.ts'

const card = (no: number) => CE_ID_BASE + no

function world(options: Record<string, unknown> = {}): Ctx {
  const s = newGame({ players: 3, options: { map: 'ce', cardSets: ['ce'], ...options } })
  const ctx = contextFor(s, createRandom('card-events-v9', 1))
  for (const p of Object.values(ctx.g.players)) p.hand = []
  return ctx
}

let seq = 0
function raise(ctx: Ctx, no: number, opts: { owner?: string; areas: string[]; units?: Record<string, string[]>; capital?: string; money?: number }): Empire {
  const id = `e${no}`
  const e: Empire = {
    id, cardId: card(no), owner: opts.owner ?? 'p1', counterSet: opts.owner === 'p2' ? 'blue-dark' : opts.owner === 'p3' ? 'green-dark' : 'red-dark',
    name: CE_CARDS.find((c) => c.id === card(no))!.empire.name, level: firstLevelOf(2), money: opts.money ?? 10,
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

function civilising(ctx: Ctx, no: number, player = 'p1', empireId: string | null = null, step?: Step): void {
  ctx.g.players[player].hand.push(card(no))
  ctx.g.step = step ?? { kind: 'civilise', marker: 'm1', player, empireId, stage: 0, used: [], leaderDraws: 0, drawnLeader: null, urbanised: [] }
}

/** The deck holds only a card of this value, so every pick shows it. */
function deckPicks(ctx: Ctx, value: number): void {
  const pick = PRINTED_CARDS.find((c) => c.value === value)!
  ctx.g.cardIds = [pick.no, ...Object.values(ctx.g.players).flatMap((p) => p.hand.map((c) => c - CE_ID_BASE))].map((n) => card(n))
}

const playEv = (ctx: Ctx, no: number, target?: string, choice?: string, player = 'p1') => playEvent(ctx, player, card(no), target, choice)
const kingdom = (ctx: Ctx, area: string, type = 'spear') => {
  const id = `k${++seq}`
  ctx.g.units[id] = { id, empireId: 'kingdom', type, set: 'kingdom', area, mp: 0 }
  ctx.g.areas[area].heldBy = 'kingdom'
}

describe('rules version 9', () => {
  it('the new events are text only in a version 7 game', () => {
    const lobby = { ...newGame({ options: { map: 'ce', cardSets: ['ce'] } }), rulesVersion: 7, status: 'lobby' } as unknown as Parameters<typeof gameDefinitionV7.setup>[0]
    const v7 = contextFor(gameDefinitionV7.setup(lobby, createRandom('v7', 1)), createRandom('v7', 2))
    expect(v7.g.cardEvents).toBe(true)
    expect(v7.g.moreCardEvents).toBeUndefined()
    expect(ceEventEffect(v7.g, card(74))).toBeNull()
    expect(ceEventEffect(world().g, card(74))).not.toBeNull()
  })
})

describe('Vizier (c92, c143)', () => {
  it('takes the top card of the discard pile; a Vizier picked up waits for a later action', () => {
    const ctx = world()
    ctx.g.discard.push(card(10), card(143))
    civilising(ctx, 92)
    // The Orders panel names the card it will take before it is played.
    const view = { game: ctx.g } as GameState
    expect(vizierTakes(view, card(92))).toBe(card(143))
    expect(vizierTakes(view, card(74))).toBeUndefined()
    playEv(ctx, 92)
    expect(ctx.g.players.p1.hand).toEqual([card(143)])
    expect(ctx.g.discard.slice(-2)).toEqual([card(10), card(92)])
    expect(() => playEv(ctx, 143)).toThrow(/picked up in this action/)
    // In a later action it may be played: it takes the Vizier beneath it.
    ctx.g.step = { kind: 'destiny', marker: 'm2', player: 'p1', limit: 6, extra: 0 }
    playEv(ctx, 143)
    expect(ctx.g.players.p1.hand).toEqual([card(92)])
  })
})

describe('Currency Crisis (c74)', () => {
  it('the empire takes up to half; the loser keeps what was taken', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['greece'], money: 5 })
    const x = raise(ctx, 1, { owner: 'p2', areas: ['egypt'], money: 21 })
    civilising(ctx, 74)
    expect(eventChoices(ctx, 'p1', card(74), e.id).map((c) => c.id)).toEqual([`${x.id}:11`])
    playEv(ctx, 74, e.id, `${x.id}:11`)
    expect([e.money, x.money]).toEqual([16, 11])
    civilising(ctx, 74)
    playEv(ctx, 74, e.id, `${x.id}:0`)
    expect([e.money, x.money]).toEqual([16, 0])
    // Any sum in between, and no more than half.
    x.money = 21
    civilising(ctx, 74)
    playEv(ctx, 74, e.id, `${x.id}:4`)
    expect([e.money, x.money]).toEqual([20, 4])
    x.money = 21
    civilising(ctx, 74)
    for (const bad of ['12', '-1', '1.5', '04', '']) expect(() => playEv(ctx, 74, e.id, `${x.id}:${bad}`)).toThrow(/choose/)
    expect(() => playEv(ctx, 74, x.id, `${e.id}:8`)).toThrow()
  })
})

describe('Anschluss! (c112)', () => {
  it('converts an adjacent leaderless disordered non-capital area', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['egypt'] })
    const x = raise(ctx, 1, { owner: 'p2', areas: ['nubia', 'sudan'], units: { nubia: ['spear', 'spear'] } })
    expect(eventChoices(ctx, 'p1', card(112), e.id)).toEqual([])
    ctx.g.areas.nubia.disordered = true
    civilising(ctx, 112)
    expect(eventChoices(ctx, 'p1', card(112), e.id).map((c) => c.id)).toEqual(['nubia'])
    playEv(ctx, 112, e.id, 'nubia')
    expect(controller(ctx, 'nubia')).toBe(e.id)
    expect(Object.values(ctx.g.units).filter((u) => u.area === 'nubia').every((u) => u.empireId === e.id && u.set === e.counterSet)).toBe(true)
    expect(controller(ctx, 'sudan')).toBe(x.id)
  })
})

describe('Union (c154)', () => {
  it('a unit in each adjacent vacant land area; with Option 10 it may convert an adjacent kingdom instead', () => {
    const ctx = world({ neutralKingdoms: true })
    const e = raise(ctx, 40, { areas: ['egypt'] })
    raise(ctx, 1, { owner: 'p2', areas: ['palestine'] })
    kingdom(ctx, 'nubia')
    civilising(ctx, 154)
    const choices = eventChoices(ctx, 'p1', card(154), 'egypt').map((c) => c.id)
    expect(choices).toContain('unit:spear')
    expect(choices).toContain('convert:nubia')
    playEv(ctx, 154, 'egypt', 'unit:spear')
    expect(['cyrenaica', 'sudan'].map((a) => controller(ctx, a))).toEqual([e.id, e.id])
    expect(controller(ctx, 'nubia')).toBe('kingdom')
    expect(controller(ctx, 'palestine')).toBe('e1')
    civilising(ctx, 154)
    playEv(ctx, 154, 'egypt', 'convert:nubia')
    expect(controller(ctx, 'nubia')).toBe(e.id)
  })
})

describe('New World (c16)', () => {
  it('up to 4 adjacent neutral land areas, each with a land unit moved in, never leaving an area empty', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['mesopotamia', 'egypt'], capital: 'mesopotamia', units: { egypt: ['spear', 'spear', 'spear'] } })
    e.capital = 'mesopotamia'
    civilising(ctx, 16)
    expect(eventChoices(ctx, 'p1', card(16), 'mesopotamia')).toEqual([])
    const ids = eventChoices(ctx, 'p1', card(16), 'egypt').map((c) => c.id)
    expect(ids).toEqual(expect.arrayContaining(['cyrenaica', 'nubia', 'sudan', 'palestine']))
    expect(() => playEv(ctx, 16, 'egypt', 'cyrenaica|nubia|sudan')).toThrow(/only 2 land units/)
    civilising(ctx, 16)
    playEv(ctx, 16, 'egypt', 'cyrenaica|nubia')
    expect(['cyrenaica', 'nubia', 'egypt'].map((a) => controller(ctx, a))).toEqual([e.id, e.id, e.id])
    expect(Object.values(ctx.g.units).filter((u) => u.area === 'egypt')).toHaveLength(1)
  })
})

describe('Tribute (c27)', () => {
  it('the holder earns the neutral area’s income; a liberator ends it and loses 1 glory', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['egypt'], capital: 'egypt' })
    civilising(ctx, 27)
    const before = incomeOf(ctx, e).areas.length
    playEv(ctx, 27, 'egypt', 'cyrenaica')
    expect(ctx.g.tributes).toHaveLength(1)
    expect(incomeOf(ctx, e).areas.map((a) => a.area)).toContain('cyrenaica')
    expect(incomeOf(ctx, e).areas.length).toBe(before + 1)
    const x = raise(ctx, 1, { owner: 'p2', areas: ['cyrenaica'] })
    ctx.g.players.p2.glory = 5
    sweepTributes(ctx)
    expect(ctx.g.tributes).toEqual([])
    expect(ctx.g.players.p2.glory).toBe(4)
    void x
  })
})

describe('Flood (c63)', () => {
  it('disorders the area and a chain of held areas along the river towards the sea', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['sudan', 'nubia', 'egypt', 'cyrenaica'] })
    civilising(ctx, 63)
    deckPicks(ctx, 3)
    // Sudan lies on two rivers: the Nile is the one by Egypt.
    playEv(ctx, 63, 'sudan', '1')
    // Three areas: Sudan, then towards the sea.
    const hit = ['sudan', 'nubia', 'egypt', 'cyrenaica'].filter((a) => ctx.g.areas[a].disordered)
    expect(hit).toHaveLength(3)
    expect(hit[0]).toBe('sudan')
    void e
  })
})

describe('Plague (c102)', () => {
  it('spreads while the card beats the leaders, each next player choosing an area not their own', () => {
    const ctx = world()
    ctx.g.cardAsks = false // version 9-10: the engine picks the next area (version 11 asks: reactions.test.ts)
    const a = raise(ctx, 40, { owner: 'p2', areas: ['egypt'], units: { egypt: ['spear', 'chariot'] } })
    const b = raise(ctx, 1, { owner: 'p3', areas: ['nubia'], units: { nubia: ['spear', 'spear'] } })
    raise(ctx, 2, { owner: 'p2', areas: ['palestine'], units: { palestine: ['spear', 'spear'] } })
    civilising(ctx, 102)
    deckPicks(ctx, 5)
    playEv(ctx, 102, 'egypt')
    // Egypt loses its cheapest unit; p2 then carries it to Nubia (not their own Palestine), p3 on to Palestine.
    expect(Object.values(ctx.g.units).filter((u) => u.area === 'egypt').map((u) => u.type)).toEqual(['chariot'])
    expect(ctx.g.areas.egypt.disordered).toBe(true)
    expect(ctx.g.areas.nubia.disordered).toBe(true)
    expect(ctx.g.areas.palestine.disordered).toBe(true)
    void a
    void b
  })
})

describe('Defector! (c103)', () => {
  it('another empire’s unnamed leader in Range joins the acting empire when the card beats its abilities', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['egypt'] })
    const x = raise(ctx, 1, { owner: 'p2', areas: ['nubia'] })
    ctx.g.leaders.l1 = { id: 'l1', counter: 'St', name: 'Strategist', types: ['strategist'], named: false, empireId: x.id, area: 'nubia' }
    civilising(ctx, 103, 'p1', e.id)
    deckPicks(ctx, 3)
    playEv(ctx, 103, 'nubia')
    expect(ctx.g.leaders.l1).toMatchObject({ empireId: e.id, area: 'egypt' })
  })
})

describe('New Dynasty (c1)', () => {
  it('takes an empire whose disordered areas outnumber the card plus its leaders, and disorders its capital', () => {
    const ctx = world()
    const x = raise(ctx, 40, { owner: 'p2', areas: ['egypt', 'nubia', 'sudan', 'cyrenaica'], capital: 'egypt' })
    x.capital = 'egypt'
    for (const a of ['nubia', 'sudan', 'cyrenaica']) ctx.g.areas[a].disordered = true
    ctx.g.markers.push({ id: 'mk1', owner: 'p2', face: 'production', empireId: x.id, flipped: false, usedAs: null })
    civilising(ctx, 1)
    deckPicks(ctx, 1)
    playEv(ctx, 1, x.id)
    expect(x.owner).toBe('p1')
    expect(ctx.g.markers.find((m) => m.id === 'mk1')!.owner).toBe('p1')
    expect(ctx.g.areas.egypt.disordered).toBe(true)
    expect(Object.values(ctx.g.units).filter((u) => u.empireId === x.id).every((u) => u.set === x.counterSet)).toBe(true)
  })

  it('fails when the card plus leaders is not less', () => {
    const ctx = world()
    const x = raise(ctx, 40, { owner: 'p2', areas: ['egypt', 'nubia'] })
    ctx.g.areas.nubia.disordered = true
    civilising(ctx, 1)
    deckPicks(ctx, 1)
    playEv(ctx, 1, x.id)
    expect(x.owner).toBe('p2')
  })
})

// ---------------------------------------------------------------- Civilise, Destiny and Start empire

const civ = (ctx: Ctx) => ctx.g.step as Extract<Step, { kind: 'civilise' }>
const leader = (ctx: Ctx, id: string, empireId: string, area: string) => {
  ctx.g.leaders[id] = { id, counter: 'St', name: 'Strategist', types: ['strategist'], named: false, empireId, area }
}

describe('Cabinet Reshuffle (c148)', () => {
  it('removes any number of leaders, Leader number +1, and promotes up to it', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['greece', 'egypt'] })
    leader(ctx, 'l1', e.id, 'greece')
    leader(ctx, 'l2', e.id, 'egypt')
    civilising(ctx, 148, 'p1', e.id)
    const base = leaderNumber(ctx, e)
    playEv(ctx, 148, e.id)
    expect(leaderNumber(ctx, e)).toBe(base + 1)
    removeLeader(ctx, 'p1', 'l1')
    removeLeader(ctx, 'p1', 'l2')
    expect(promotionsAllowed(ctx, civ(ctx), e)).toBe(base + 1)
  })
})

describe('Official Enquiry (c4)', () => {
  it('on an own empire with a government: a leader goes, and one more promotion this Civilise', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['greece'] })
    leader(ctx, 'l1', e.id, 'greece')
    civilising(ctx, 4, 'p1', e.id)
    expect(eventChoices(ctx, 'p1', card(4), e.id)).toEqual([])
    e.cardArtefacts.push('autocracy')
    expect(eventChoices(ctx, 'p1', card(4), e.id).map((c) => c.id)).toEqual(['l1'])
    playEv(ctx, 4, e.id, 'l1')
    expect(ctx.g.leaders.l1).toBeUndefined()
    expect(promotionsAllowed(ctx, civ(ctx), e)).toBe(2)
  })
})

describe('Maestro (c53)', () => {
  it('a named leader of the age before or after, placed as a kept leader', () => {
    const ctx = world()
    const e = raise(ctx, 23, { areas: ['germany'] })
    civilising(ctx, 53, 'p1', e.id)
    const ids = eventChoices(ctx, 'p1', card(53), e.id).map((c) => c.id)
    expect(ids).toContain('named:Alfred')
    expect(ids.some((id) => id.startsWith('cup:'))).toBe(true)
    playEv(ctx, 53, e.id, 'named:Alfred')
    expect(civ(ctx).drawnLeader).toBe('named:Alfred')
    keepLeader(ctx, 'p1', true, 'germany')
    expect(Object.values(ctx.g.leaders).find((l) => l.name === 'Alfred')).toMatchObject({ empireId: e.id, named: true, area: 'germany' })
    expect(ctx.g.namedUsed).toContain('Alfred')
  })
})

describe('The king is dead… (c159)', () => {
  it('discards a government and a religion with no disorder', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['greece', 'egypt'], units: { greece: ['spear'], egypt: ['spear'] } })
    e.cardArtefacts.push('autocracy', 'christianity')
    ctx.g.areas.greece.city = 3
    civilising(ctx, 159, 'p1', e.id)
    playEv(ctx, 159, e.id, 'autocracy|christianity')
    expect(e.cardArtefacts).toEqual([])
    expect(ctx.g.areas.greece.disordered).toBe(false)
  })
})

describe('Reform the Army (c146)', () => {
  it('replaces up to 5 units free with types it may build where they stand', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['greece', 'easternMediterranean'], units: { greece: ['spear', 'spear', 'spear', 'spear', 'spear', 'spear'], easternMediterranean: ['galley'] } })
    civilising(ctx, 146, 'p1', e.id)
    const spears = Object.values(ctx.g.units).filter((u) => u.area === 'greece').map((u) => u.id)
    const galley = Object.values(ctx.g.units).find((u) => u.area === 'easternMediterranean')!.id
    expect(() => reform(ctx, 'p1', [spears[0]], 'archer')).toThrow(/isn’t in play/)
    playEv(ctx, 146, e.id)
    expect(() => reform(ctx, 'p1', [galley], 'archer')).toThrow(/Only ships may be built at sea/)
    const money = e.money
    reform(ctx, 'p1', spears.slice(0, 2), 'archer')
    reform(ctx, 'p1', spears.slice(2, 4), 'chariot')
    expect(() => reform(ctx, 'p1', spears.slice(4, 6), 'archer')).toThrow(/at most 5/)
    expect(spears.map((id) => ctx.g.units[id].type)).toEqual(['archer', 'archer', 'chariot', 'chariot', 'spear', 'spear'])
    expect(e.money).toBe(money)
  })
})

describe('Hidden Treasure (c133)', () => {
  it('plays another empire’s card artefact as if from the hand; that card stays', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['greece'] })
    const x = raise(ctx, 1, { owner: 'p2', areas: ['egypt'] })
    leader(ctx, 'l1', e.id, 'greece')
    civilising(ctx, 133, 'p1', e.id)
    expect(() => playArtefact(ctx, 'p1', x.cardId, e.id, undefined, undefined, undefined)).toThrow(/not in your hand/)
    playEv(ctx, 133, x.id)
    playArtefact(ctx, 'p1', x.cardId, e.id, undefined, undefined, undefined)
    expect(e.cardArtefacts).toContain('justRule')
    expect(ctx.g.discard).not.toContain(x.cardId)
    expect(ctx.g.empires[x.id].cardId).toBe(x.cardId)
  })
})

describe('Exotic Artefact (c6)', () => {
  it('lets a green artefact come one age early, once', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['greece'] })
    civilising(ctx, 6, 'p1', e.id)
    expect(() => playEv(ctx, 6)).toThrow(/no green artefact/)
    civilising(ctx, 6, 'p1', e.id)
    const city = CE_CARDS.find((c) => c.artefact === 'forbiddenCity')!.id
    ctx.g.players.p1.hand.push(city)
    expect(() => playArtefact(ctx, 'p1', city, e.id, 'greece', undefined, undefined)).toThrow(/age/)
    playEv(ctx, 6)
    playArtefact(ctx, 'p1', city, e.id, 'greece', undefined, undefined)
    expect(ctx.g.areas.greece.artefacts.map((m) => m.id)).toEqual(['forbiddenCity'])
    expect(civ(ctx).used).not.toContain('exotic')
  })
})

describe('Gods’ Favourite (c108)', () => {
  it('turns the start of Destiny into a cards-only Civilise, then back to the Destiny', () => {
    const ctx = world()
    const e = raise(ctx, 40, { areas: ['greece'] })
    ctx.g.markers.push({ id: 'md', owner: 'p1', face: 'destiny', empireId: e.id, flipped: true, usedAs: null })
    ctx.g.players.p1.hand.push(card(108), card(93))
    ctx.g.step = { kind: 'destiny', marker: 'md', player: 'p1', limit: 6, extra: 1 }
    playEv(ctx, 108, e.id)
    expect(ctx.g.step).toMatchObject({ kind: 'civilise', empireId: e.id, favour: { marker: 'md', limit: 6, extra: 1 } })
    // As if Civilising: a mine pays double.
    const money = e.money
    playEv(ctx, 93, e.id)
    expect(e.money).toBe(money + 30)
    expect(() => removeLeader(ctx, 'p1', 'none')).toThrow(/events and artefacts only/)
    endCivilise(ctx, 'p1')
    expect(ctx.g.step).toEqual({ kind: 'destiny', marker: 'md', player: 'p1', limit: 6, extra: 1 })
  })
})

describe('Near Enough (c23)', () => {
  it('sets up in a land area next to a start area instead', () => {
    const ctx = world()
    const e = raise(ctx, 23, { areas: [] })
    ctx.g.players.p1.hand.push(card(23))
    ctx.g.step = { kind: 'setup', marker: 'ms', player: 'p1', empireId: e.id, stage: 'build' }
    const ids = eventChoices(ctx, 'p1', card(23), e.id).map((c) => c.id)
    expect(ids.length).toBeGreaterThan(0)
    expect(ids.every((id) => id.startsWith('germany>'))).toBe(true)
    playEv(ctx, 23, e.id, ids[0])
    expect(e.starts).toEqual([ids[0].split('>')[1]])
  })
})
