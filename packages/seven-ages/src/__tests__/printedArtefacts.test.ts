// Rules version 46 (GameData.printedArtefacts, RULES.md AMBIG-55): artefacts
// do what the 13 May 2026 living rules print. Positions are arranged on the CE
// map with three empires of three players, then played through the rules.

import { createRandom } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { CE_CARDS } from '../data/cards/ce/index.ts'
import { choiceOptions } from '../engine/artefactChoices.ts'
import { adopt, artefactProblem, playArtefact } from '../engine/civilise.ts'
import type { Ctx } from '../engine/context.ts'
import { gloryCategoriesOf, categoryValue } from '../engine/harvest.ts'
import { availablePreActions } from '../engine/powers.ts'
import { areaIncome } from '../engine/production.ts'
import { gameAge, hasEffect } from '../engine/query.ts'
import { riversOf } from '../engine/rivers.ts'
import { takeOnRules } from '../engine/rulesUpdates.ts'
import { contextFor, gameDefinition, type GameState } from '../rules.ts'
import { ARTEFACT_BY_ID } from '../data/artefacts.ts'
import { arrange, play, rejection, simplestMove } from '../testing.ts'
import type { GameAction, GameData } from '../types.ts'
import { game, type Raise } from './artefactWorld.ts'

const ctxOf = (s: GameState): Ctx => contextFor(s, createRandom('printed', 1))
const by = (playerId: string, a: object) => ({ playerId, ...a }) as GameAction
const answer = (s: GameState, pick: string) => play(s, by(s.pendingPlayerIds[0], { type: 'ANSWER_ARTEFACT', pick }))
const texts = (s: GameState) => s.game.chronicle.map((e) => e.text).join('\n')

/** e1 marches everything from its first area into `to` and wins the battle there. */
function conquer(s: GameState, to: string): GameState {
  const ids = Object.values(s.game.units).filter((u) => u.empireId === 'e1' && u.area === s.game.empires.e1.capital && !u.id.endsWith('-0')).map((u) => u.id)
  let out = play(s, by('p1', { type: 'MOVE', unitIds: ids, leaderIds: [], path: [to] }))
  out = play(out, by('p1', { type: 'END_MOVEMENT' }))
  for (let i = 0; i < 60 && !out.game.choices && out.game.step.kind === 'conflicts'; i++) out = play(out, simplestMove(out, i), i)
  return out
}

/** An artefact's card played from p1's hand in a Civilise. */
function arrive(s: GameState, artefact: string, area?: string): Ctx {
  const ctx = ctxOf(s)
  const cardId = CE_CARDS.find((c) => c.artefact === artefact)!.id
  ctx.g.players.p1.hand.push(cardId)
  playArtefact(ctx, 'p1', cardId, 'e1', area, undefined, undefined)
  return ctx
}
const disordered = (g: GameData) => Object.keys(g.areas).filter((a) => g.areas[a].disordered)

describe('what an artefact does as it arrives', () => {
  it('Just rule ends the empire’s disorder', () => {
    const ctx = arrive(game('civilise', { areas: ['egypt', 'cyrenaica'] }, { areas: ['greece'] }, undefined, (g) => {
      g.areas.cyrenaica.disordered = true
      g.areas.greece.disordered = true
      g.leaders.l1 = { id: 'l1', counter: 'x', name: 'Ann', types: ['administrator'], named: false, empireId: 'e1', area: 'egypt' }
    }), 'justRule')
    expect(disordered(ctx.g)).toEqual(['greece'])
  })

  it('Islam gives an elite marker, at most 3', () => {
    const at = (elites: number) => arrive(game('civilise', { areas: ['arabia'] }, { areas: ['greece'] }, undefined, (g) => void (g.empires.e1.elites = elites)), 'islam').g.empires.e1
    expect(at(0).elites).toBe(1)
    expect(at(3).elites).toBe(3)
  })

  it('Revolution costs 3 levels and every religion, and disorders the capital', () => {
    const s = game('civilise', { areas: ['egypt', 'cyrenaica'], artefacts: ['pantheism', 'judaism'], age: 4 }, { areas: ['greece'] }, undefined, (g) => {
      g.areas.cyrenaica.disordered = true
      g.empires.e1.level += 5
    })
    const { g } = arrive(s, 'revolution')
    expect(g.empires.e1.level).toBe(s.game.empires.e1.level - 3)
    expect(g.empires.e1.cardArtefacts).toEqual(['revolution'])
    expect(disordered(g)).toContain('egypt')
  })

  it('Socialism disorders its cities without a leader', () => {
    const { g } = arrive(game('civilise', { areas: ['egypt', 'cyrenaica', 'nubia'], artefacts: ['industrialRevolution'], age: 6 }, { areas: ['greece'] }, undefined, (x) => {
      x.areas.egypt.city = 5
      x.areas.cyrenaica.city = 3
      x.areas.nubia.city = 0
      x.leaders.l1 = { id: 'l1', counter: 'x', name: 'Ann', types: ['administrator'], named: false, empireId: 'e1', area: 'egypt' }
    }), 'socialism')
    expect(disordered(g)).toEqual(['cyrenaica'])
  })

  it('Mars landing pays 7 glory, the United Nations end the World war', () => {
    const mars = game('civilise', { areas: ['egypt'], artefacts: ['moonLanding'], age: 7 }, { areas: ['greece'] })
    expect(arrive(mars, 'marsLanding').g.players.p1.glory).toBeGreaterThanOrEqual(20 + 7)
    const war = game('civilise', { areas: ['egypt'], age: 7 }, { areas: ['greece'], artefacts: ['worldWar'], age: 7 }, undefined, (g) => void (g.worldWar = 40))
    const { g } = arrive(war, 'unitedNations')
    expect(g.worldWar).toBeNull()
    expect(g.empires.e2.cardArtefacts).toEqual([])
    expect(g.unitedNations).toBe('e1')
  })

  it('does none of it in a game on older rules', () => {
    const s = game('civilise', { areas: ['arabia'] }, { areas: ['greece'] }, undefined, (g) => void delete g.printedArtefacts)
    expect(arrive(s, 'islam').g.empires.e1.elites).toBe(0)
  })
})

describe('land taken from the faithful', () => {
  const army: Raise = { areas: ['egypt'], type: 'rifle', units: 7, age: 5 }

  it('asks the conqueror of Confucian land to adopt it or have it disordered', () => {
    const s = conquer(game('manoeuvre', army, { areas: ['palestine', 'honshu'], artefacts: ['confucianism'] }, { areas: ['greece'] }), 'palestine')
    expect(s.game.choices?.[0]).toMatchObject({ kind: 'confucianism', player: 'p1', area: 'palestine' })
    expect(s.pendingPlayerIds).toEqual(['p1'])
    expect(rejection(s, by('p1', { type: 'END_ACTION' }))).toMatch(/answer what an artefact asks/)
    const yes = answer(s, 'adopt')
    expect(yes.game.empires.e1.cardArtefacts).toEqual(['confucianism'])
    expect(yes.game.areas.palestine.disordered).toBe(false)
    expect(yes.game.choices).toBeUndefined()
    expect(yes.game.step.kind).not.toBe('move')
    const no = answer(s, 'no')
    expect(no.game.empires.e1.cardArtefacts).toEqual([])
    expect(no.game.areas.palestine.disordered).toBe(true)
  })

  it('has the conqueror that swaps a religion for Confucianism suffer the unrest of giving it up, unless it plays that religion’s card (version 48)', () => {
    const islam = CE_CARDS.find((c) => c.artefact === 'islam')!.id
    const other = CE_CARDS.find((c) => c.artefact === 'judaism')!.id
    const taken = (edit: (g: GameData) => void = () => {}) =>
      conquer(game('manoeuvre', { ...army, areas: ['egypt', 'cyrenaica'], artefacts: ['islam'] }, { areas: ['palestine', 'honshu'], artefacts: ['confucianism'] }, { areas: ['greece'] }, (g) => {
        g.areas.cyrenaica.city = 3
        g.players.p1.hand = [other, islam]
        edit(g)
      }), 'palestine')
    const s = taken()
    expect(choiceOptions(ctxOf(s), s.game.choices![0]).map((o) => o.id)).toEqual(['islam', `islam:${islam}`, 'no'])
    expect(choiceOptions(ctxOf(s), s.game.choices![0])[0].label).toBe('Adopt it instead of Islam: unrest in Cyrenaica')
    const unrest = answer(s, 'islam')
    expect(unrest.game.empires.e1.cardArtefacts).toEqual(['confucianism'])
    expect(disordered(unrest.game)).toEqual(['cyrenaica'])
    expect(unrest.game.players.p1.hand).toEqual([other, islam])
    const calm = answer(s, `islam:${islam}`)
    expect(calm.game.empires.e1.cardArtefacts).toEqual(['confucianism'])
    expect(disordered(calm.game)).toEqual([])
    expect(calm.game.players.p1.hand).toEqual([other])
    expect(calm.game.discard).toContain(islam)
    expect(rejection(s, by('p1', { type: 'ANSWER_ARTEFACT', pick: `islam:${other}` }))).toMatch(/not one of the answers/)
    // Before version 48 the swap was free.
    const before = taken((g) => void delete g.swapUnrest)
    expect(choiceOptions(ctxOf(before), before.game.choices![0]).map((o) => o.id)).toEqual(['islam', 'no'])
    expect(disordered(answer(before, 'islam').game)).toEqual([])
  })

  it('lets Buddhists choose whom to disorder, or nobody, at the end of the Manoeuvre', () => {
    const s = conquer(game('manoeuvre', { ...army, areas: ['egypt', 'cyrenaica'] }, { areas: ['palestine', 'mesopotamia'], artefacts: ['buddhism'] }), 'palestine')
    expect(s.game.choices?.[0]).toMatchObject({ kind: 'buddhism', player: 'p2', against: 'e1' })
    expect(s.pendingPlayerIds).toEqual(['p2'])
    expect(answer(s, 'egypt').game.areas.egypt.disordered).toBe(true)
    const none = answer(s, 'none')
    expect(disordered(none.game)).toEqual([])
    expect(none.game.step.kind).toBe('flip')
  })

  it('lets a Christian choose the city that does penance when its capital can’t', () => {
    const s = conquer(game('manoeuvre', { ...army, areas: ['arabia'] }, { areas: ['persia', 'mesopotamia', 'greece', 'sicily'], artefacts: ['christianity'] }, undefined, (g) => {
      g.areas.persia.disordered = true
      g.areas.greece.city = 3
      g.areas.sicily.city = 3
    }), 'mesopotamia')
    expect(s.game.choices?.[0]).toMatchObject({ kind: 'penance', player: 'p2' })
    expect(rejection(s, by('p2', { type: 'ANSWER_ARTEFACT', pick: 'persia' }))).toMatch(/not one of the answers/)
    expect(answer(s, 'greece').game.areas.greece.disordered).toBe(true)
  })
})

describe('the climate clock', () => {
  const s = game('production', { areas: ['egypt', 'cyrenaica'], age: 7 }, { areas: ['greece'], age: 7 }, undefined, (g) => void (g.climateClock = 4))
  const begin = () => play(s, by('p1', { type: 'FLIP', markerId: 'm1' }))

  it('asks every empire that produces, and halves only if it wants', () => {
    const asked = begin()
    expect(asked.game.choices?.[0]).toMatchObject({ kind: 'climate', player: 'p1', empireId: 'e1' })
    const full = answer(asked, 'full')
    const half = answer(asked, 'halve')
    expect(full.game.empires.e1.money).toBeGreaterThan(half.game.empires.e1.money)
    expect(half.game.empires.e1.money).toBeGreaterThan(20)
    expect(half.game.climateStreak).toBe(1)
    expect(full.game.climateStreak).toBe(0)
  })

  it('doesn’t ask without a clock', () => {
    const quiet = arrange(s, (g) => void (g.climateClock = null))
    expect(play(quiet, by('p1', { type: 'FLIP', markerId: 'm1' })).game.choices).toBeUndefined()
  })
})

describe('the Great Canal', () => {
  const s = game('manoeuvre', { areas: ['cyrenaica'], age: 6 }, { areas: ['egypt'], age: 6 }, undefined, (g) => {
    g.areas.egypt.artefacts.push({ id: 'greatCanal', empireId: 'e2' })
    g.canals.push({ canal: 'suez', area: 'egypt', empireId: 'e2' })
    g.units.ship = { id: 'ship', empireId: 'e1', type: 'shipOfTheLine', set: 'red-dark', area: 'easternMediterranean', mp: 0 }
  })
  const sail = by('p1', { type: 'MOVE', unitIds: ['ship'], leaderIds: [], path: ['redSea'] })
  const ask = (price: number | null) => play(s, by('p2', { type: 'SET_CANAL', canal: 'suez', price }))

  it('is free until its owner asks a price, who may change it on another’s turn', () => {
    expect(play(s, sail).game.empires.e1.money).toBe(20)
    const paid = play(ask(3), sail)
    expect(paid.game.empires.e1.money).toBe(17)
    expect(paid.game.empires.e2.money).toBe(23)
    expect(texts(paid)).toContain('Suez canal')
  })

  it('is closed to who can’t pay, to all when closed, and never to its owner', () => {
    expect(rejection(ask(21), sail)).toMatch(/Suez canal is closed.*asks 21 money/)
    expect(rejection(ask(null), sail)).toMatch(/Suez canal is closed/)
    expect(rejection(s, by('p1', { type: 'SET_CANAL', canal: 'suez', price: 1 }))).toMatch(/not yours/)
    const own = arrange(ask(null), (g) => void (g.areas.egypt.artefacts[0].empireId = 'e1'))
    expect(play(own, sail).game.units.ship.area).toBe('redSea')
  })

  it('charges once an action', () => {
    const there = arrange(play(ask(3), sail), (g) => void (g.units.ship.mp = 0))
    expect(play(there, by('p1', { type: 'MOVE', unitIds: ['ship'], leaderIds: [], path: ['easternMediterranean'] })).game.empires.e1.money).toBe(17)
  })

  it('is asked about when its land is taken, and goes when destroyed', () => {
    const taken = conquer(game('manoeuvre', { areas: ['cyrenaica'], type: 'rifle', units: 7, age: 6 }, { areas: ['egypt', 'palestine'] }, undefined, (g) => {
      g.areas.egypt.artefacts.push({ id: 'greatCanal', empireId: 'e2' })
      g.canals.push({ canal: 'suez', area: 'egypt', empireId: 'e2' })
    }), 'egypt')
    expect(taken.game.choices?.[0]).toMatchObject({ kind: 'monument', player: 'p1', artefact: 'greatCanal' })
    expect(answer(taken, 'keep').game.areas.egypt.artefacts).toEqual([expect.objectContaining({ id: 'greatCanal', empireId: 'e1' })])
    expect(answer(taken, 'destroy').game.areas.egypt.artefacts).toEqual([])
  })
})

describe('the United Nations', () => {
  const s = game('manoeuvre', { areas: ['cyrenaica'], type: 'rifle', units: 4, age: 7 }, { areas: ['egypt'], artefacts: ['unitedNations'], age: 7 }, { areas: ['honshu'], age: 7 }, (g) => void (g.unitedNations = 'e2'))
  const ids = Object.values(s.game.units).filter((u) => u.empireId === 'e1').map((u) => u.id).slice(1)
  const invaded = () => play(play(s, by('p1', { type: 'MOVE', unitIds: ids, leaderIds: [], path: ['egypt'] })), by('p1', { type: 'END_MOVEMENT' }))

  it('ask their owner, then every other player but the mover', () => {
    const called = answer(invaded(), 'call')
    expect(called.pendingPlayerIds).toEqual(['p3'])
    const voted = answer(called, 'yes')
    expect(voted.pendingPlayerIds).toEqual(['p1'])
    const back = answer(voted, 'accept')
    expect(ids.every((id) => back.game.units[id].area === 'cyrenaica')).toBe(true)
    expect(back.game.step.kind).toBe('flip')
    // Two voted, with fewer than 4 players: 2 glory each.
    const refused = answer(voted, 'refuse')
    expect(refused.game.players.p1.glory).toBe(16)
    expect(refused.game.step.kind).toBe('conflicts')
  })

  it('cost their owner 1 glory when a vote fails, and nothing when they let it be', () => {
    const failed = answer(answer(invaded(), 'call'), 'no')
    expect(failed.game.players.p2.glory).toBe(19)
    expect(failed.game.step.kind).toBe('conflicts')
    const let_ = answer(invaded(), 'let')
    expect(let_.game.players.p2.glory).toBe(20)
    expect(let_.game.step.kind).toBe('conflicts')
  })

  it('don’t ask when no unit ends in another empire’s area', () => {
    expect(play(s, by('p1', { type: 'END_MOVEMENT' })).game.choices).toBeUndefined()
  })

  it('stop a censured card that its player gives up', () => {
    const uprising = CE_CARDS.find((c) => c.event.name === 'Uprising')!.id
    const c = game('civilise', { areas: ['cyrenaica'], age: 7 }, { areas: ['egypt'], artefacts: ['unitedNations'], age: 7 }, { areas: ['sudan'], age: 7 }, (g) => {
      g.unitedNations = 'e2'
      g.players.p1.hand = [uprising, uprising]
    }, 'hotseat')
    const playIt = by('p1', { type: 'PLAY_EVENT', cardId: uprising, target: 'e3' })
    const asked = play(c, playIt)
    expect(asked.pendingPlayerIds).toEqual(['p2'])
    const voted = answer(answer(asked, 'call'), 'yes')
    const stopped = answer(voted, 'accept')
    expect(stopped.game.step).toMatchObject({ kind: 'civilise' })
    expect(stopped.game.step).not.toHaveProperty('assassination')
    expect(rejection(stopped, playIt)).toMatch(/accepted the United Nations/)
    expect(answer(voted, 'refuse').game.step).toHaveProperty('assassination')
  })

  it('log every answer as an entry of its own', () => {
    const done = answer(answer(answer(invaded(), 'call'), 'yes'), 'accept')
    expect(done.actionHistory.slice(-3).map((a) => (a as { type?: string; action?: { type: string } }).action?.type ?? (a as { type?: string }).type)).toEqual(['ANSWER_ARTEFACT', 'ANSWER_ARTEFACT', 'ANSWER_ARTEFACT'])
  })
})

describe('lasting effects', () => {
  it('Irrigation waters the whole river, once', () => {
    const s = game('civilise', { areas: ['nubia'] }, { areas: ['egypt', 'greece'] })
    const nile = riversOf(s.game.map).find((r) => r.includes('egypt'))!
    expect(nile).toContain('nubia')
    const income = (g: GameData, id: string, area: string) => areaIncome({ ...ctxOf(s), g }, g.empires[id], area)
    const wet = arrange(s, (g) => void g.areas.nubia.artefacts.push({ id: 'irrigation', empireId: 'e1' }, { id: 'irrigation', empireId: 'e1' })).game
    expect(income(wet, 'e2', 'egypt')).toBe(income(s.game, 'e2', 'egypt') + 1)
    expect(income(wet, 'e2', 'greece')).toBe(income(s.game, 'e2', 'greece'))
  })

  it('a wonder raises a category of 3 to 4', () => {
    const { g } = ctxOf(game('civilise', { areas: ['egypt'], age: 2 }, { areas: ['greece'], age: 2 }))
    const three = CE_CARDS.find((c) => c.empire.glory.some((x) => x.kind === 'cities' && x.n === 3))!
    g.empires.e1.cardId = three.id
    g.areas.egypt.artefacts.push({ id: 'forbiddenCity', empireId: 'e1' })
    const n = () => gloryCategoriesOf({ ...ctxOf(game('civilise', { areas: ['egypt'] }, { areas: ['greece'] })), g }, g.empires.e1).find((c) => c.kind === 'cities')!.n
    expect(n()).toBe(4)
    delete g.printedArtefacts
    expect(n()).toBe(3)
  })

  it('Universal suffrage works only with Renaissance and one of its governments', () => {
    const ctx = ctxOf(game('civilise', { areas: ['egypt'], artefacts: ['democracy'], age: 5 }, { areas: ['greece'] }))
    ctx.g.areas.egypt.artefacts.push({ id: 'universalSuffrage', empireId: 'e1' })
    expect(hasEffect(ctx, 'e1', 'universalSuffrage')).toBe(false)
    ctx.g.areas.egypt.artefacts.push({ id: 'renaissance', empireId: 'e1' })
    expect(hasEffect(ctx, 'e1', 'universalSuffrage')).toBe(true)
    ctx.g.empires.e1.cardArtefacts = ['autocracy']
    expect(hasEffect(ctx, 'e1', 'universalSuffrage')).toBe(false)
  })

  it('a holy war adds to the artefacts of whoever holds the area', () => {
    const ctx = ctxOf(game('civilise', { areas: ['egypt'] }, { areas: ['greece'] }))
    const n = () => categoryValue(ctx, ctx.g.empires.e1, { kind: 'artefacts' })
    expect(n()).toBe(0)
    ctx.g.holyWars.push({ religion: 'islam', area: 'egypt' })
    expect(n()).toBe(1)
  })

  it('saved +1 goes are lost with the Forum', () => {
    const s = game('manoeuvre', { areas: ['egypt', 'cyrenaica'] }, { areas: ['greece'] }, undefined, (g) => void (g.empires.e1.plusGo = 2))
    const kept = arrange(s, (g) => void g.areas.egypt.artefacts.push({ id: 'forum', empireId: 'e1' }))
    const end = by('p1', { type: 'END_MOVEMENT' })
    expect(play(s, end).game.empires.e1.plusGo).toBe(0)
    expect(play(kept, end).game.empires.e1.plusGo).toBe(2)
  })

  it('a Defender’s faith can’t be put behind another', () => {
    const s = game('civilise', { areas: ['egypt'], artefacts: ['pantheism', 'defenderOfFaith'] }, { areas: ['palestine'], artefacts: ['judaism'] }, undefined, (g) => void (g.empires.e1.defenderOfFaith = 'pantheism'))
    const ctx = ctxOf(s)
    ctx.opts = { ...ctx.opts, deusVult: true }
    expect(artefactProblem(ctx, ARTEFACT_BY_ID.judaism, ctx.g.empires.e1, { adopting: true })).toBeNull()
    expect(() => adopt(ctx, 'p1', 'judaism', 'e2', ['judaism', 'pantheism'])).toThrow(/can’t change the order/)
  })

  it('Satellites look at stacks of units too, seen by their player only', () => {
    const s = game('manoeuvre', { areas: ['egypt'], age: 7 }, { areas: ['greece'], units: 3, age: 7 }, undefined, (g) => {
      g.areas.egypt.artefacts.push({ id: 'satellites', empireId: 'e1' })
      g.step = { kind: 'preAction', marker: 'm1', player: 'p1', action: 'manoeuvre', used: [] }
    })
    expect(availablePreActions(ctxOf(s), s.game.empires.e1, [])).toContain('satellites')
    const spy = (stacks: object[], cards = 0) => by('p1', { type: 'PRE_ACTION', power: 'satellites', target: 'p2', cards, stacks })
    const seen = play(s, spy([{ area: 'greece', empireId: 'e2' }]))
    expect(seen.game.empires.e1.money).toBe(19)
    expect(seen.game.peeks[0].stacks).toEqual([{ area: 'greece', empireId: 'e2', types: ['spear', 'spear', 'spear'] }])
    expect(gameDefinition.redactGame!(seen, 'p2').peeks).toEqual([])
    expect(rejection(s, spy([{ area: 'egypt', empireId: 'e1' }]))).toMatch(/Choose stacks/)
    expect(rejection(s, spy([]))).toMatch(/Choose a card or a stack/)
  })
})

describe('a running game that takes on the rules', () => {
  it('forgets canals and rivers without a marker, and a World war the United Nations end', () => {
    const ctx = ctxOf(game('civilise', { areas: ['egypt'], artefacts: ['unitedNations'], age: 7 }, { areas: ['greece'], artefacts: ['worldWar'], age: 7 }))
    const { g } = ctx
    delete g.printedArtefacts
    Object.assign(g, { unitedNations: 'e1', worldWar: 40, irrigatedRivers: [{ a: 'egypt', b: 'nubia' }], canals: [{ canal: 'suez', area: 'egypt', empireId: 'e1' }] })
    takeOnRules(ctx, 45, 46)
    expect(g).toMatchObject({ printedArtefacts: true, canals: [], irrigatedRivers: [], worldWar: null })
    expect(gameAge(ctx)).toBeGreaterThan(0)
  })
})
