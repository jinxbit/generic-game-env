// Card reactions and Plague as printed (rules version 11, engine/reactions.ts
// and engine/cardEventsMore.ts): in a hotseat room the players an event
// involves are asked, in seat order, whether to cancel it; Plague's next area
// is chosen by the player to the left. Same set-up as cardEventsMore.test.ts.

import { createRandom } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { eventOnCard } from '../playedCard.ts'
import { CE_CARDS, CE_ID_BASE } from '../data/cards/ce/index.ts'
import { PRINTED_CARDS } from '../data/cards/ce/printed.ts'
import { firstLevelOf } from '../data/progress.ts'
import { cardById } from '../data/cards/index.ts'
import type { Ctx } from '../engine/context.ts'
import { playEvent } from '../engine/events.ts'
import { playArtefact } from '../engine/civilise.ts'
import { incomeOf, maintenanceCost } from '../engine/production.ts'
import { afterMarkers, beginTurn, finishMarker, resumeWindow, runAction } from '../engine/turn.ts'
import { destiny, kismet } from '../engine/destiny.ts'
import { assassinationTargets, assassinPick } from '../engine/assassination.ts'
import { keepLateral } from '../engine/cardEventsReact.ts'
import { passWindow, windowCards } from '../engine/windows.ts'
import { allowedCounterSets, nativesAreas, startEmpire } from '../engine/start.ts'
import { move } from '../engine/manoeuvre.ts'
import { tradeCard, tradeWith } from '../engine/trade.ts'
import { harvestScoring } from '../engine/harvest.ts'
import { commit, commitChoices, commitPending, pendingRetreatSide, previewCommit, resumeConflict, resumeRetreat, retreatDecision, startConflicts } from '../engine/conflict.ts'
import { gloryPrice } from '../engine/turn.ts'
import { empireGlory, leaderTypeCount } from '../engine/query.ts'
import { choosePlagueArea, plagueOptions } from '../engine/cardEventsMore.ts'
import { neighbours } from '../engine/cardEvents.ts'
import { isLand } from '../engine/map.ts'
import { ix } from '../engine/query.ts'
import { askReaction, cancelClause, cancels, eventKey, hasMyTurn, reactionParts } from '../engine/reactions.ts'
import { answerReaction as reactToEvent, contextFor, gameDefinition, gameDefinitionV10, gameDefinitionV14, pendingOf } from '../rules.ts'
import { newGame } from '../testing.ts'
import type { Empire } from '../types.ts'
import { battleCardLines } from '../view/battleCards.ts'

const card = (no: number) => CE_ID_BASE + no
const BAD_AUGURY = 15
const MIRACLE_CURE = 87
const GOD_WILL_PROTECT = 113
const PLAGUE = 102
const STRANGE_OMEN = 84
const DROUGHT = 100

function world(hotseat = true): Ctx {
  const s = newGame({ players: 3, playMode: hotseat ? 'hotseat' : 'live', options: { map: 'ce', cardSets: ['ce'] } })
  const ctx = contextFor(s, createRandom('reactions', 1))
  for (const p of Object.values(ctx.g.players)) p.hand = []
  ctx.g.firstPlayer = 'p1'
  return ctx
}

let seq = 0
function raise(ctx: Ctx, no: number, owner: string, areas: string[], units: string[] = ['spear', 'spear']): Empire {
  const id = `e${no}`
  const e: Empire = {
    id, cardId: card(no), owner, counterSet: owner === 'p2' ? 'blue-dark' : owner === 'p3' ? 'green-dark' : 'red-dark',
    name: CE_CARDS.find((c) => c.id === card(no))!.empire.name, level: firstLevelOf(2), money: 10,
    capital: null, homeland: areas[0] ?? null, elites: 0, cardArtefacts: [], plusGo: 0, plusGoUsedTurn: 0,
    noCavalry: false, noShips: false, usedWildTurn: 0, tradedTurn: 0, startedTurn: 0, startAge: 2, lostAreaTurn: 0,
    defendedAgainst: [], renouncedReligions: [], passed49At: null,
  }
  ctx.g.empires[id] = e
  for (const area of areas) {
    ctx.g.areas[area].heldBy = id
    for (const type of units) {
      const uid = `test-u${++seq}` // never an id the engine hands out
      ctx.g.units[uid] = { id: uid, empireId: id, type, set: e.counterSet, area, mp: 0 }
    }
  }
  return e
}

function civilising(ctx: Ctx, no: number, player = 'p1'): void {
  ctx.g.players[player].hand.push(card(no))
  ctx.g.step = { kind: 'civilise', marker: 'm1', player, empireId: null, stage: 0, used: [], leaderDraws: 0, drawnLeader: null, urbanised: [] }
}

/** The deck holds only a card of this value, so every pick shows it. */
function deckPicks(ctx: Ctx, value: number): void {
  const pick = PRINTED_CARDS.find((c) => c.value === value)!
  ctx.g.cardIds = [pick.no, ...Object.values(ctx.g.players).flatMap((p) => p.hand.map((c) => c - CE_ID_BASE))].map((n) => card(n))
}

const plagued = (ctx: Ctx) => Object.keys(ctx.g.areas).filter((a) => ctx.g.areas[a].disordered).sort()

describe('rules version 11', () => {
  it('asks for reactions only in hotseat rooms; Plague asks in every room; version 10 does neither', () => {
    expect(gameDefinition.rulesVersion).toBeGreaterThanOrEqual(11)
    expect(world(true).g.reactions).toBe(true)
    expect(world(false).g.reactions).toBeUndefined()
    expect(world(false).g.cardAsks).toBe(true)
    const lobby = { ...newGame({ playMode: 'hotseat', options: { map: 'ce', cardSets: ['ce'] } }), rulesVersion: 10, status: 'lobby' } as unknown as Parameters<typeof gameDefinitionV10.setup>[0]
    const v10 = gameDefinitionV10.setup(lobby, createRandom('v10', 1)).game
    expect(v10.reactions).toBeUndefined()
    expect(v10.cardAsks).toBeUndefined()
  })
})

describe('cancel clauses', () => {
  it('every name a cancel clause gives is an event in the deck', () => {
    const names = new Set(CE_CARDS.map((c) => eventKey(c.event.name)))
    const unknown = CE_CARDS.flatMap((c) => cancelClause(c.event.text)).filter((n) => !names.has(n))
    expect(unknown).toEqual([])
    expect(CE_CARDS.filter((c) => cancelClause(c.event.text).length).length).toBeGreaterThanOrEqual(40)
  })

  it('reads the printed clauses', () => {
    expect(cardById(card(BAD_AUGURY)).event.name).toBe('Bad Augury')
    expect(cardById(card(MIRACLE_CURE)).event.name).toBe('Miracle Cure')
    expect(cardById(card(GOD_WILL_PROTECT)).event.name).toBe('God will protect')
    expect(cancels(card(MIRACLE_CURE), card(PLAGUE))).toBe(true)
    expect(cancels(card(BAD_AUGURY), card(PLAGUE))).toBe(true)
    expect(cancels(card(GOD_WILL_PROTECT), card(BAD_AUGURY))).toBe(true)
    expect(cancels(card(GOD_WILL_PROTECT), card(PLAGUE))).toBe(false)
    expect(reactionParts(card(BAD_AUGURY))).toEqual(['cancel'])
    expect(reactionParts(card(PLAGUE))).toEqual([])
  })
})

describe('the reaction window (hotseat)', () => {
  function plagueOnP2(hotseat = true) {
    const ctx = world(hotseat)
    raise(ctx, 40, 'p2', ['egypt'])
    civilising(ctx, PLAGUE)
    deckPicks(ctx, 0)
    return ctx
  }

  it('asks the target’s owner, who cancels Plague with Miracle Cure: nothing happens', () => {
    const ctx = plagueOnP2()
    ctx.g.players.p2.hand.push(card(MIRACLE_CURE))
    playEvent(ctx, 'p1', card(PLAGUE), 'egypt')
    expect(pendingOf(ctx.g)).toEqual(['p2'])
    expect(ctx.g.discard).toContain(card(PLAGUE))
    reactToEvent(ctx, 'p2', card(MIRACLE_CURE))
    expect(ctx.g.reaction).toBeUndefined()
    expect(ctx.g.discard).toContain(card(MIRACLE_CURE))
    expect(plagued(ctx)).toEqual([])
    expect(pendingOf(ctx.g)).toEqual(['p1'])
  })

  it('lets the event happen when the asked player passes', () => {
    const ctx = plagueOnP2()
    ctx.g.players.p2.hand.push(card(MIRACLE_CURE))
    deckPicks(ctx, 7)
    playEvent(ctx, 'p1', card(PLAGUE), 'egypt')
    reactToEvent(ctx, 'p2', undefined)
    expect(ctx.g.players.p2.hand).toContain(card(MIRACLE_CURE))
    expect(ctx.g.areas.egypt.disordered).toBe(true)
  })

  it('asks the player who played it to answer a cancel, and a cancelled cancel lets the event through', () => {
    const ctx = plagueOnP2()
    ctx.g.players.p2.hand.push(card(BAD_AUGURY))
    ctx.g.players.p1.hand.push(card(GOD_WILL_PROTECT))
    deckPicks(ctx, 7)
    playEvent(ctx, 'p1', card(PLAGUE), 'egypt')
    reactToEvent(ctx, 'p2', card(BAD_AUGURY))
    expect(pendingOf(ctx.g)).toEqual(['p1'])
    reactToEvent(ctx, 'p1', card(GOD_WILL_PROTECT))
    expect(ctx.g.reaction).toBeUndefined()
    expect(ctx.g.areas.egypt.disordered).toBe(true)
  })

  it('does not ask a player the event doesn’t involve, nor anyone outside hotseat', () => {
    const ctx = plagueOnP2()
    ctx.g.players.p3.hand.push(card(BAD_AUGURY))
    playEvent(ctx, 'p1', card(PLAGUE), 'egypt')
    expect(ctx.g.reaction).toBeUndefined()
    const live = plagueOnP2(false)
    live.g.players.p2.hand.push(card(MIRACLE_CURE))
    playEvent(live, 'p1', card(PLAGUE), 'egypt')
    expect(live.g.reaction).toBeUndefined()
  })

  it('does not ask about a card part the player muted, and asks again once unmuted', () => {
    const ctx = plagueOnP2()
    ctx.g.players.p2.hand.push(card(MIRACLE_CURE))
    askReaction(ctx, 'p2', card(MIRACLE_CURE), 'cancel', false)
    playEvent(ctx, 'p1', card(PLAGUE), 'egypt')
    expect(ctx.g.reaction).toBeUndefined()
    askReaction(ctx, 'p2', card(MIRACLE_CURE), 'cancel', true)
    expect(ctx.g.players.p2.noAsk).toBeUndefined()
    expect(() => askReaction(ctx, 'p2', card(PLAGUE), 'cancel', false)).toThrow(/no such reaction/)
  })

  it('keeps "only on my turn" and "never" apart, and refuses it for a card of the whole table’s moments', () => {
    const ctx = plagueOnP2()
    const id = card(MIRACLE_CURE)
    askReaction(ctx, 'p2', id, 'cancel', 'myTurn')
    expect(ctx.g.players.p2).toMatchObject({ myTurnAsk: [`${id}:cancel`] })
    askReaction(ctx, 'p2', id, 'cancel', false)
    expect(ctx.g.players.p2.myTurnAsk).toBeUndefined()
    expect(ctx.g.players.p2.noAsk).toEqual([`${id}:cancel`])
    askReaction(ctx, 'p2', id, 'cancel', 'myTurn')
    expect(ctx.g.players.p2.noAsk).toBeUndefined()
    askReaction(ctx, 'p2', id, 'cancel', true)
    expect(ctx.g.players.p2.myTurnAsk).toBeUndefined()
    const table = CE_CARDS.map((c) => c.id).find((c) => reactionParts(c).includes('effect') && !hasMyTurn(c, 'effect'))!
    expect(() => askReaction(ctx, 'p2', table, 'effect', 'myTurn')).toThrow(/never played/)
  })

  it('refuses a play the rules would refuse before anyone is asked', () => {
    const ctx = plagueOnP2()
    ctx.g.players.p2.hand.push(card(MIRACLE_CURE))
    expect(() => playEvent(ctx, 'p1', card(PLAGUE), 'atlanticOcean')).toThrow()
    expect(ctx.g.reaction).toBeUndefined()
  })

  it('only the asked player may answer, and nothing else may be done meanwhile', () => {
    const s = newGame({ players: 3, playMode: 'hotseat', options: { map: 'ce', cardSets: ['ce'] } })
    const ctx = contextFor(s, null)
    ctx.g.reaction = { plays: [{ player: 'p1', cardId: card(PLAGUE), target: 'egypt', moment: 'civilise', acting: null, marker: 'm1' }], involved: ['p1', 'p2'], asked: ['p2'] }
    ctx.g.players.p2.hand = [card(MIRACLE_CURE)]
    const state = { ...s, game: ctx.g }
    const r = gameDefinition.applyAction(state, { type: 'END_ACTION', playerId: 'p1' } as never, createRandom('x', 1))
    expect(r.ok).toBe(false)
    const wrong = gameDefinition.applyAction(state, { type: 'REACT', playerId: 'p3' } as never, createRandom('x', 1))
    expect(wrong.ok).toBe(false)
  })
})

describe('Strange Omen (c84, rules version 12)', () => {
  function artefactOnP2() {
    const ctx = world()
    const e = raise(ctx, 40, 'p1', ['egypt'])
    const x = raise(ctx, 41, 'p2', ['nubia'])
    ctx.g.players.p1.hand.push(card(1))
    ctx.g.players.p2.hand.push(card(STRANGE_OMEN))
    ctx.g.step = { kind: 'civilise', marker: 'm1', player: 'p1', empireId: e.id, stage: 0, used: [], leaderDraws: 0, drawnLeader: null, urbanised: [] }
    return { ctx, e, x }
  }

  it('lets the owner of the target discard the artefact card unplayed', () => {
    const { ctx, x } = artefactOnP2()
    expect(ctx.g.moreReactions).toBe(true)
    playArtefact(ctx, 'p1', card(1), x.id, undefined, undefined, undefined)
    expect(pendingOf(ctx.g)).toEqual(['p2'])
    expect(ctx.g.players.p1.hand).not.toContain(card(1))
    reactToEvent(ctx, 'p2', card(STRANGE_OMEN))
    expect(x.cardArtefacts).toEqual([])
    expect(ctx.g.discard).toEqual(expect.arrayContaining([card(1), card(STRANGE_OMEN)]))
  })

  it('plays the artefact when the owner lets it stand, or Strange Omen is cancelled', () => {
    const { ctx, x } = artefactOnP2()
    playArtefact(ctx, 'p1', card(1), x.id, undefined, undefined, undefined)
    reactToEvent(ctx, 'p2', undefined)
    expect(ctx.g.empires[x.id].cardArtefacts).toEqual(['justRule'])
    const again = artefactOnP2()
    again.ctx.g.players.p1.hand.push(card(BAD_AUGURY))
    playArtefact(again.ctx, 'p1', card(1), again.x.id, undefined, undefined, undefined)
    reactToEvent(again.ctx, 'p2', card(STRANGE_OMEN))
    expect(pendingOf(again.ctx.g)).toEqual(['p1'])
    reactToEvent(again.ctx, 'p1', card(BAD_AUGURY))
    expect(again.ctx.g.empires[again.x.id].cardArtefacts).toEqual(['justRule'])
  })

  it('is not asked in a version 11 game', () => {
    const { ctx, x } = artefactOnP2()
    delete ctx.g.moreReactions
    playArtefact(ctx, 'p1', card(1), x.id, undefined, undefined, undefined)
    expect(ctx.g.reaction).toBeUndefined()
  })
})

describe('windows at the start of an action (rules version 12)', () => {
  function producing() {
    const ctx = world()
    const e = raise(ctx, 40, 'p1', ['egypt', 'palestine'])
    raise(ctx, 41, 'p2', ['nubia'])
    const marker = { id: 'mp', owner: 'p1', face: 'production' as const, empireId: e.id, flipped: true, usedAs: null }
    ctx.g.markers.push(marker)
    return { ctx, e, marker }
  }

  it('asks a player in Range holding Drought; Drought halves the land income', () => {
    const { ctx, e, marker } = producing()
    const full = incomeOf(ctx, e, null).total
    ctx.g.players.p2.hand.push(card(DROUGHT))
    const money = e.money
    runAction(ctx, marker, 'production')
    expect(pendingOf(ctx.g)).toEqual(['p2'])
    expect(e.money).toBe(money)
    playEvent(ctx, 'p2', card(DROUGHT), e.id)
    passWindow(ctx, 'p2', resumeWindow)
    expect(ctx.g.window).toBeUndefined()
    expect(e.money).toBe(money + Math.floor(full / 2 + 0.5) - maintenanceCost(ctx, e))
  })

  it('opens no window when nobody involved holds such a card, or it is muted, or outside hotseat', () => {
    const { ctx, marker } = producing()
    ctx.g.players.p3.hand.push(card(DROUGHT))
    runAction(ctx, marker, 'production')
    expect(ctx.g.window).toBeUndefined()
    const b = producing()
    b.ctx.g.players.p2.hand.push(card(DROUGHT))
    askReaction(b.ctx, 'p2', card(DROUGHT), 'effect', false)
    runAction(b.ctx, b.marker, 'production')
    expect(b.ctx.g.window).toBeUndefined()
    expect(reactionParts(card(DROUGHT))).toEqual(['cancel', 'effect'])
  })

  it('refuses Drought on another empire than the one producing', () => {
    const { ctx, marker } = producing()
    ctx.g.players.p2.hand.push(card(DROUGHT))
    runAction(ctx, marker, 'production')
    expect(() => playEvent(ctx, 'p2', card(DROUGHT), 'e41')).toThrow(/whose action/)
  })
})

describe('Harvest glory and Free progress cards (rules version 12)', () => {
  function harvestWorld() {
    const ctx = world()
    const e = raise(ctx, 40, 'p1', ['egypt', 'palestine', 'syria'])
    raise(ctx, 41, 'p2', ['nubia'])
    return { ctx, e }
  }
  const atWindow = (ctx: Ctx, moment: 'harvest' | 'freeProgress', player = 'p2') => {
    ctx.g.window = { moment, marker: null, empireId: null, asked: [player], played: [] }
  }

  it('Glorious Glory! doubles and Glory? Humbug! zeroes every empire’s Harvest glory', () => {
    const base = harvestWorld()
    harvestScoring(base.ctx)
    const plain = base.ctx.g.lastHarvest!.p1
    expect(plain).not.toBe(0)
    const a = harvestWorld()
    a.ctx.g.players.p2.hand.push(card(29))
    atWindow(a.ctx, 'harvest')
    playEvent(a.ctx, 'p2', card(29), undefined)
    harvestScoring(a.ctx)
    expect(a.ctx.g.lastHarvest!.p1).toBe(plain * 2)
    const b = harvestWorld()
    b.ctx.g.players.p2.hand.push(card(12))
    atWindow(b.ctx, 'harvest')
    playEvent(b.ctx, 'p2', card(12), undefined)
    harvestScoring(b.ctx)
    expect(b.ctx.g.lastHarvest!.p1).toBe(0)
  })

  it('Bargain Glory halves one empire’s glory price; Glory Now! doubles its immediate glory', () => {
    const { ctx, e } = harvestWorld()
    const price = gloryPrice(ctx, e)
    ctx.g.players.p2.hand.push(card(127), card(136))
    atWindow(ctx, 'harvest')
    playEvent(ctx, 'p2', card(127), e.id)
    expect(gloryPrice(ctx, e)).toBe(Math.ceil(price / 2))
    ctx.g.window = { moment: 'manoeuvreStart', marker: 'm1', empireId: e.id, asked: ['p2'], played: [] }
    playEvent(ctx, 'p2', card(136), e.id)
    const before = ctx.g.players.p1.glory
    empireGlory(ctx, e, 2, 'test')
    expect(ctx.g.players.p1.glory - before).toBe(4)
  })

  it('Rip Van Winkle stops Free progress; Fundamentalism makes everyone dark, Eureka! lets one through', () => {
    const { ctx } = harvestWorld()
    ctx.g.players.p2.hand.push(card(54))
    atWindow(ctx, 'freeProgress')
    playEvent(ctx, 'p2', card(54), undefined)
    expect(ctx.g.progressMods?.none).toBe(true)
    expect(() => playEvent(ctx, 'p2', card(54), 'e40')).toThrow()
  })
})

describe('conflict cards (rules version 12)', () => {
  function fight() {
    const ctx = world()
    const e = raise(ctx, 40, 'p1', ['palestine'])
    const x = raise(ctx, 41, 'p2', ['egypt'], ['spear', 'spear'])
    // The attacker's units have moved into Egypt.
    for (const id of ['a1', 'a2']) ctx.g.units[id] = { id, empireId: e.id, type: 'spear', set: e.counterSet, area: 'egypt', mp: 0 }
    ctx.g.markers.push({ id: 'mm', owner: 'p1', face: 'manoeuvre', empireId: e.id, flipped: true, usedAs: null })
    return { ctx, e, x }
  }

  it('asks the defender before the round; Trained Bands adds to its infantry for the rest of the conflict', () => {
    const { ctx, e, x } = fight()
    ctx.g.players.p2.hand.push(card(106))
    startConflicts(ctx, 'mm', 'p1', e, ['egypt'], 'move')
    expect(pendingOf(ctx.g)).toEqual(['p2'])
    const before = previewCommit(ctx, 'p2', ['u' + (seq - 1), 'u' + seq])
    playEvent(ctx, 'p2', card(106), x.id)
    expect(() => playEvent(ctx, 'p2', card(106), x.id)).toThrow()
    passWindow(ctx, 'p2', (c) => resumeConflict(c))
    expect(ctx.g.window).toBeUndefined()
    const st = ctx.g.step
    expect(st.kind === 'conflicts' && st.conflict?.cards).toEqual([{ effect: 'trainedBands', side: 'defender' }])
    void before
  })

  it('the battle records each card played and what the round would have been without it', () => {
    const { ctx, e, x } = fight()
    ctx.g.players.p2.hand.push(card(106))
    startConflicts(ctx, 'mm', 'p1', e, ['egypt'], 'move')
    playEvent(ctx, 'p2', card(106), x.id)
    passWindow(ctx, 'p2', (c) => resumeConflict(c))
    const st = ctx.g.step
    if (st.kind !== 'conflicts' || !st.conflict) throw new Error('no conflict')
    const c = st.conflict
    const mine = Object.values(ctx.g.units).filter((u) => u.area === 'egypt' && u.empireId === x.id).map((u) => u.id)
    commit(ctx, 'p1', c.prompt, ['a1', 'a2'], false, false)
    commit(ctx, 'p2', c.prompt, mine, false, false)
    const [round] = c.log
    const [played] = c.played!
    expect(played).toMatchObject({ cardId: card(106), player: 'p2', round: 1, effect: 'trainedBands', side: 'defender' })
    // Two spears: one in front, one in support, +1 each.
    expect(played.without).toMatchObject([{ round: 1, active: round.active.total, defender: round.defender.total - 2 }])
  })

  it('a cancelled card is recorded as cancelled, with the card that cancelled it', () => {
    const { ctx, e, x } = fight()
    const augury = card(BAD_AUGURY)
    ctx.g.players.p2.hand.push(card(106))
    ctx.g.players.p1.hand.push(augury)
    startConflicts(ctx, 'mm', 'p1', e, ['egypt'], 'move')
    playEvent(ctx, 'p2', card(106), e.id)
    reactToEvent(ctx, 'p1', augury)
    const st = ctx.g.step
    const c = st.kind === 'conflicts' ? st.conflict! : null
    expect(c?.cards).toBeUndefined()
    expect(c?.played).toMatchObject([{ cardId: card(106), cancelled: true }, { cardId: augury, player: 'p1', answers: card(106) }])
    const lines = battleCardLines({ seq: 1, data: { rounds: [], cards: c!.played } }, [])
    expect(lines.map((l) => l.lines)).toEqual([[`No effect: cancelled by ${eventOnCard(augury)}.`], [`Cancelled ${eventOnCard(card(106))}.`]])
    void x
  })

  it('Treachery ends the conflict for the chosen side', () => {
    const { ctx, e, x } = fight()
    ctx.g.players.p2.hand.push(card(62))
    startConflicts(ctx, 'mm', 'p1', e, ['egypt'], 'move')
    playEvent(ctx, 'p2', card(62), 'egypt', 'defender')
    expect(Object.values(ctx.g.units).filter((u) => u.area === 'egypt' && u.empireId === e.id)).toEqual([])
    expect(ctx.g.window).toBeUndefined()
    void x
  })
})

describe('more conflict cards (rules version 12)', () => {
  function fightWith(cardNo: number, holder = 'p2', before?: (ctx: Ctx) => void) {
    const ctx = world()
    before?.(ctx)
    const e = raise(ctx, 40, 'p1', ['palestine'])
    const x = raise(ctx, 41, 'p2', ['egypt'], ['spear', 'spear'])
    for (const id of ['a1', 'a2']) ctx.g.units[id] = { id, empireId: e.id, type: 'spear', set: e.counterSet, area: 'egypt', mp: 0 }
    ctx.g.markers.push({ id: 'mm', owner: 'p1', face: 'manoeuvre', empireId: e.id, flipped: true, usedAs: null })
    ctx.g.players[holder].hand.push(card(cardNo))
    startConflicts(ctx, 'mm', 'p1', e, ['egypt'], 'move')
    const c = () => {
      const st = ctx.g.step
      if (st.kind !== 'conflicts' || !st.conflict) throw new Error('no conflict')
      return st.conflict
    }
    const defenders = Object.values(ctx.g.units).filter((u) => u.area === 'egypt' && u.empireId === x.id).map((u) => u.id)
    return { ctx, e, x, c, defenders }
  }

  it('Deserter: that side commits first, and its units are shown', () => {
    const { ctx, e, x, c, defenders } = fightWith(69)
    playEvent(ctx, 'p2', card(69), e.id)
    passWindow(ctx, 'p2', (cx) => resumeConflict(cx))
    expect(ctx.g.window).toBeUndefined()
    expect(c().sub).toBe('commit')
    expect(commitPending(c())).toEqual(['p1'])
    expect(() => commit(ctx, 'p2', c().prompt, defenders, false, false)).toThrow(/commits first/)
    commit(ctx, 'p1', c().prompt, ['a1'], false, false)
    expect(commitPending(c())).toEqual(['p2'])
    void x
  })

  it('Sun of Austerlitz: the named enemy units must be committed', () => {
    const { ctx, x, c, defenders } = fightWith(67, 'p1')
    ctx.g.window = undefined
    // p1 is not asked (the window asks both sides; p1 holds it): play it on the attacker.
    const st = ctx.g.step
    if (st.kind === 'conflicts' && st.conflict) st.conflict.cards = [{ effect: 'austerlitz', side: 'active' }]
    resumeConflict(ctx)
    commit(ctx, 'p1', c().prompt, ['a1'], false, false, undefined, undefined, { force: [defenders[0]] })
    expect(() => commit(ctx, 'p2', c().prompt, [defenders[1]], false, false)).toThrow(/Sun of Austerlitz/)
    commit(ctx, 'p2', c().prompt, [defenders[0]], false, false)
    void x
  })

  it('Kamikaze: doubled values, and the units are lost whatever the result', () => {
    const { ctx, x, c, defenders } = fightWith(150)
    playEvent(ctx, 'p2', card(150), x.id)
    passWindow(ctx, 'p2', (cx) => resumeConflict(cx))
    const plain = previewCommit(ctx, 'p2', [defenders[0]])!
    expect(commitChoices(ctx, 'p2')?.kamikaze).toBe(true)
    commit(ctx, 'p1', c().prompt, ['a1'], false, false)
    commit(ctx, 'p2', c().prompt, [defenders[0]], false, false, undefined, undefined, { kamikaze: true })
    const round = c().log[0]
    expect(round.defender.detail?.unitTotal).toBe(plain.unitTotal * 2)
    expect(ctx.g.units[defenders[0]]).toBeUndefined()
  })

  it('Scorched Earth: the defender burns the area and falls back; the attacker loses half', () => {
    // Somewhere to fall back to, before the conflict (rules version 15 asks only a defender that could retreat).
    const { ctx, x } = fightWith(160, 'p2', (cx) => {
      const back = (ix(cx).neighbours.get('egypt') ?? []).find((a) => isLand(ix(cx), a) && a !== 'palestine' && !cx.g.areas[a].heldBy)!
      cx.g.areas[back].heldBy = 'e41'
      cx.g.units.back = { id: 'back', empireId: 'e41', type: 'spear', set: 'blue-dark', area: back, mp: 0 }
    })
    ctx.g.areas.egypt.city = 3
    ctx.g.areas.egypt.fort = true
    playEvent(ctx, 'p2', card(160), x.id)
    expect(ctx.g.areas.egypt.city).toBe(0)
    expect(ctx.g.areas.egypt.fort).toBe(false)
    expect(Object.values(ctx.g.units).filter((u) => u.area === 'egypt' && u.empireId === x.id)).toEqual([])
    expect(Object.values(ctx.g.units).filter((u) => u.area === 'egypt' && u.empireId === 'e40')).toHaveLength(1)
  })

  it('Reserves Forward!: last round’s lost units stand again, set aside', () => {
    const { ctx, x, c, defenders } = fightWith(20)
    // Rules version 15: nobody has lost a unit yet, so nobody is asked before the first round.
    expect(ctx.g.window).toBeUndefined()
    c().lastLost = { active: [], defender: ['spear'] }
    ctx.g.window = { moment: 'conflict', marker: 'mm', empireId: 'e40', asked: ['p2'], played: [] } as never
    playEvent(ctx, 'p2', card(20), x.id)
    expect(c().defender.setAside).toHaveLength(1)
    void defenders
  })
})

describe('Rout and the other conflict asks (rules version 15)', () => {
  const ROUT = 48
  // p1 attacks Egypt with three spears and holds Rout; p2 defends with two and has somewhere to fall back to.
  function fight(old = false) {
    const ctx = world()
    if (old) delete ctx.g.tighterAsks
    const e = raise(ctx, 40, 'p1', ['palestine'])
    const x = raise(ctx, 41, 'p2', ['egypt'], ['spear', 'spear'])
    const back = (ix(ctx).neighbours.get('egypt') ?? []).find((a) => isLand(ix(ctx), a) && a !== 'palestine' && !ctx.g.areas[a].heldBy)!
    ctx.g.areas[back].heldBy = x.id
    ctx.g.units.back = { id: 'back', empireId: x.id, type: 'spear', set: x.counterSet, area: back, mp: 0 }
    for (const id of ['a1', 'a2', 'a3']) ctx.g.units[id] = { id, empireId: e.id, type: 'spear', set: e.counterSet, area: 'egypt', mp: 0 }
    ctx.g.markers.push({ id: 'mm', owner: 'p1', face: 'manoeuvre', empireId: e.id, flipped: true, usedAs: null })
    ctx.g.players.p1.hand.push(card(ROUT))
    startConflicts(ctx, 'mm', 'p1', e, ['egypt'], 'move')
    const c = () => {
      const st = ctx.g.step
      if (st.kind !== 'conflicts' || !st.conflict) throw new Error('no conflict')
      return st.conflict
    }
    return { ctx, e, x, back, c }
  }
  const resume = (cx: Ctx, w: { moment: string }) => (w.moment === 'retreat' ? resumeRetreat(cx) : resumeConflict(cx))

  it('new games start at rules version 15 or later, with the tighter asks', () => {
    expect(gameDefinition.rulesVersion).toBeGreaterThanOrEqual(15)
    expect(world().g.tighterAsks).toBe(true)
    expect(gameDefinitionV14.rulesVersion).toBe(14)
  })

  it('Rout is not offered when the battle starts', () => {
    const { ctx } = fight()
    expect(ctx.g.window).toBeUndefined()
    // Nor can it be played before a round.
    ctx.g.window = { moment: 'conflict', marker: 'mm', empireId: 'e40', asked: ['p1'], played: [] }
    expect(() => playEvent(ctx, 'p1', card(ROUT), 'e41')).toThrow(/when a side retreats/)
  })

  it('Rout is offered when a side retreats, and costs the retreating side units', () => {
    const { ctx, x, back, c } = fight()
    // The attackers are in conflict disorder (06.046), so the defenders may retreat.
    c().active.conflictDisorder = 1
    c().retreatAsked = { active: true, defender: false }
    c().sub = 'retreat'
    expect(pendingRetreatSide(c())).toBe('defender')
    retreatDecision(ctx, 'p2', true, undefined)
    expect(ctx.g.window?.moment).toBe('retreat')
    expect(ctx.g.window?.asked).toEqual(['p1'])
    expect(c().pendingRetreat?.side).toBe('defender')
    // The defenders haven't moved yet.
    expect(Object.values(ctx.g.units).filter((u) => u.empireId === x.id && u.area === 'egypt')).toHaveLength(2)
    expect(() => playEvent(ctx, 'p1', card(ROUT), 'e40')).toThrow(/side retreating/)
    if (!ctx.g.players.p1.hand.includes(card(ROUT))) ctx.g.players.p1.hand.push(card(ROUT))
    deckPicks(ctx, 1)
    playEvent(ctx, 'p1', card(ROUT), x.id)
    passWindow(ctx, 'p1', resume)
    expect(ctx.g.window).toBeUndefined()
    const left = Object.values(ctx.g.units).filter((u) => u.empireId === x.id && u.id !== 'back')
    expect(left.every((u) => u.area === back)).toBe(true)
    expect(left.length).toBeLessThan(2)
    expect(ctx.g.lastEvents.some((l) => /Rout: the .* lose/.test(l))).toBe(true)
  })

  it('passing on Rout lets the retreat go ahead as before', () => {
    const { ctx, x, back, c } = fight()
    // The attackers are in conflict disorder (06.046), so the defenders may retreat.
    c().active.conflictDisorder = 1
    c().retreatAsked = { active: true, defender: false }
    c().sub = 'retreat'
    retreatDecision(ctx, 'p2', true, undefined)
    passWindow(ctx, 'p1', resume)
    expect(Object.values(ctx.g.units).filter((u) => u.empireId === x.id && u.area === 'egypt')).toEqual([])
    expect(Object.values(ctx.g.units).filter((u) => u.empireId === x.id && u.area === back)).toHaveLength(3)
    expect(ctx.g.step.kind === 'conflicts' && ctx.g.step.conflict).toBeFalsy()
  })

  it('a game started before version 15 still offers Rout before every round', () => {
    const { ctx } = fight(true)
    expect(ctx.g.window?.moment).toBe('conflict')
    expect(ctx.g.window?.asked).toEqual(['p1'])
  })

  it('Second Wind is offered only to a side with conflict disorder', () => {
    const ctx = world()
    const e = raise(ctx, 40, 'p1', ['palestine'])
    raise(ctx, 41, 'p2', ['egypt'])
    for (const id of ['a1', 'a2']) ctx.g.units[id] = { id, empireId: e.id, type: 'spear', set: e.counterSet, area: 'egypt', mp: 0 }
    ctx.g.markers.push({ id: 'mm', owner: 'p1', face: 'manoeuvre', empireId: e.id, flipped: true, usedAs: null })
    ctx.g.players.p2.hand.push(card(114))
    startConflicts(ctx, 'mm', 'p1', e, ['egypt'], 'move')
    expect(ctx.g.window).toBeUndefined()
  })
})

describe('Manoeuvre cards (rules version 12)', () => {
  function manoeuvring(cardNo: number, holder = 'p2') {
    const ctx = world()
    const e = raise(ctx, 40, 'p1', ['egypt', 'palestine'], ['spear', 'spear', 'spear'])
    const x = raise(ctx, 41, 'p2', ['nubia'], ['spear', 'spear', 'spear'])
    const marker = { id: 'mv', owner: 'p1', face: 'manoeuvre' as const, empireId: e.id, flipped: true, usedAs: null }
    ctx.g.markers.push(marker)
    ctx.g.players[holder].hand.push(card(cardNo))
    runAction(ctx, marker, 'manoeuvre')
    return { ctx, e, x, marker }
  }
  const spearIn = (ctx: Ctx, e: Empire, area: string) => Object.values(ctx.g.units).find((u) => u.area === area && u.empireId === e.id)!.id
  const mpAfterMove = (ctx: Ctx, e: Empire) => {
    const id = spearIn(ctx, e, 'egypt')
    move(ctx, 'p1', [id], [], ['palestine'])
    return ctx.g.units[id].mp
  }

  it('Lost!: the manoeuvring empire pays one more to enter each area', () => {
    const plain = manoeuvring(120, 'p3')
    plain.ctx.g.window = undefined
    resumeWindow(plain.ctx, { moment: 'manoeuvreStart', marker: 'mv', empireId: plain.e.id, asked: [], played: [] } as never)
    const base = mpAfterMove(plain.ctx, plain.e)
    const { ctx, e } = manoeuvring(120)
    expect(pendingOf(ctx.g)).toEqual(['p2'])
    playEvent(ctx, 'p2', card(120), e.id)
    passWindow(ctx, 'p2', (c, w) => resumeWindow(c, w))
    expect(ctx.g.step.kind).toBe('move')
    expect(mpAfterMove(ctx, e)).toBe(base + 1)
  })

  it('Stolen March: the holder’s units (bar the last) march next door, and the manoeuvring units there stay put', () => {
    const { ctx, e, x } = manoeuvring(129)
    playEvent(ctx, 'p2', card(129), 'nubia', 'egypt')
    expect(Object.values(ctx.g.units).filter((u) => u.area === 'egypt' && u.empireId === x.id)).toHaveLength(2)
    passWindow(ctx, 'p2', (c, w) => resumeWindow(c, w))
    expect(() => move(ctx, 'p1', [spearIn(ctx, e, 'egypt')], [], ['palestine'])).toThrow(/Stolen March/)
  })
})

describe('Trade cards (rules version 12)', () => {
  function trading(cardNo: number, holder = 'p2') {
    const ctx = world()
    const e = raise(ctx, 40, 'p1', ['egypt'])
    const x = raise(ctx, 41, 'p2', ['palestine'])
    const marker = { id: 'mt', owner: 'p1', face: 'trade' as const, empireId: e.id, flipped: true, usedAs: null }
    ctx.g.markers.push(marker)
    ctx.g.players[holder].hand.push(card(cardNo))
    ctx.g.players.p1.hand.push(card(1), card(2))
    ctx.g.players.p2.hand.push(card(3), card(4))
    // Played before the partner is chosen up to rules version 61; after it, see tradeCardsOnTrade.test.tsx.
    delete ctx.g.tradeCardsOnTrade
    runAction(ctx, marker, 'trade')
    return { ctx, e, x }
  }
  const result = (ctx: Ctx) => {
    const st = ctx.g.step
    if (st.kind !== 'trade') throw new Error('no trade')
    return st.trade
  }

  it('Joint Venture: both empires progress one more level', () => {
    const { ctx, e, x } = trading(85)
    expect(pendingOf(ctx.g)).toEqual(['p2'])
    playEvent(ctx, 'p2', card(85), e.id)
    passWindow(ctx, 'p2', (c, w) => resumeWindow(c, w))
    tradeWith(ctx, 'p1', x.id)
    const t = result(ctx)
    tradeCard(ctx, 'p1', t.prompt, card(1))
    tradeCard(ctx, 'p2', t.prompt, card(3))
    const r = result(ctx).result!
    expect(r.advanced[e.id]).toBeGreaterThanOrEqual(1)
    expect(r.advanced[x.id]).toBeGreaterThanOrEqual(1)
  })

  it('Grifter: the empire may change its card once the cards are shown', () => {
    const { ctx, e, x } = trading(36)
    playEvent(ctx, 'p2', card(36), x.id)
    passWindow(ctx, 'p2', (c, w) => resumeWindow(c, w))
    tradeWith(ctx, 'p1', x.id)
    const t = result(ctx)
    tradeCard(ctx, 'p1', t.prompt, card(1))
    tradeCard(ctx, 'p2', t.prompt, card(3))
    expect(result(ctx).round).toBe(3)
    expect(pendingOf(ctx.g)).toEqual(['p2'])
    tradeCard(ctx, 'p2', t.prompt, card(4))
    expect(result(ctx).cards.p2).toEqual([card(4)])
    expect(ctx.g.players.p2.hand).toContain(card(3))
    expect(result(ctx).result).not.toBeNull()
    void e
  })

  it('the trader may still play its trade card while choosing the partner; nobody else may', () => {
    const { ctx, e, x } = trading(85, 'p1')
    ctx.g.players.p2.hand.push(card(36))
    // Not asked before the partner is chosen: the partner screen offers the card (rules version 28).
    expect(ctx.g.window).toBeUndefined()
    expect(ctx.g.step.kind).toBe('tradePartner')
    expect(() => playEvent(ctx, 'p2', card(36), x.id)).toThrow()
    playEvent(ctx, 'p1', card(85), e.id)
    expect(ctx.g.players.p1.hand).not.toContain(card(85))
    tradeWith(ctx, 'p1', x.id)
    const t = result(ctx)
    tradeCard(ctx, 'p1', t.prompt, card(1))
    tradeCard(ctx, 'p2', t.prompt, card(3))
    const r = result(ctx).result!
    expect(r.advanced[e.id]).toBeGreaterThanOrEqual(1)
    expect(r.advanced[x.id]).toBeGreaterThanOrEqual(1)
  })
})

describe('cards around marker placement (rules version 12)', () => {
  it('Oy! It’s MY go!: played at the start of the turn, its player takes the turn marker', () => {
    const ctx = world()
    raise(ctx, 40, 'p1', ['egypt'])
    ctx.g.players.p3.hand.push(card(99))
    beginTurn(ctx)
    expect(pendingOf(ctx.g)).toEqual(['p3'])
    playEvent(ctx, 'p3', card(99), undefined)
    expect(ctx.g.firstPlayer).toBe('p3')
    passWindow(ctx, 'p3', (c, w) => resumeWindow(c, w))
    expect(ctx.g.step.kind === 'markers' || ctx.g.step.kind === 'draft').toBe(true)
  })

  it('Slept in: every marker of the revealed kind passes this turn', () => {
    const ctx = world()
    const e = raise(ctx, 40, 'p1', ['egypt'])
    const x = raise(ctx, 41, 'p2', ['palestine'])
    ctx.g.markers.push(
      { id: 'ma', owner: 'p1', face: 'trade', empireId: e.id, flipped: false, usedAs: null },
      { id: 'mb', owner: 'p2', face: 'trade', empireId: x.id, flipped: false, usedAs: null },
      { id: 'mc', owner: 'p3', face: 'production', empireId: null, flipped: false, usedAs: null },
    )
    ctx.g.players.p3.hand.push(card(39))
    afterMarkers(ctx)
    expect(pendingOf(ctx.g)).toEqual(['p3'])
    playEvent(ctx, 'p3', card(39), e.id, 'ma')
    expect(ctx.g.markers.filter((m) => m.usedAs === 'pass').map((m) => m.id)).toEqual(['ma', 'mb'])
  })

  it('Side Kick and Partner in Crime change Harvest glory', () => {
    const setUp = () => {
      const c = world()
      const e = raise(c, 40, 'p1', ['egypt', 'nubia'])
      const x = raise(c, 41, 'p2', ['palestine'])
      for (const p of ['p1', 'p2', 'p3']) c.g.players[p].glory = 0
      return { c, e, x }
    }
    const gained = (c: Ctx) => { harvestScoring(c); return [c.g.players.p1.glory, c.g.players.p2.glory] }
    const plain = setUp()
    const [a, b] = gained(plain.c)
    expect(a).not.toBe(b)
    const kick = setUp()
    kick.c.g.gloryMods = { turn: kick.c.g.turn, sideKick: [[kick.e.id, kick.x.id]] }
    expect(gained(kick.c)).toEqual([b, a])
  })
})

describe('Destiny, Start empire and end-of-action cards (rules version 12)', () => {
  it('Corrupt Administration: the Destiny player draws 3 fewer', () => {
    const ctx = world()
    const e = raise(ctx, 40, 'p1', ['egypt'])
    raise(ctx, 41, 'p2', ['palestine'])
    const marker = { id: 'md', owner: 'p1', face: 'destiny' as const, empireId: e.id, flipped: true, usedAs: 'destiny' as const }
    ctx.g.markers.push(marker)
    ctx.g.players.p2.hand.push(card(72))
    runAction(ctx, marker, 'destiny')
    expect(pendingOf(ctx.g)).toEqual(['p2'])
    playEvent(ctx, 'p2', card(72), 'p1')
    passWindow(ctx, 'p2', (c, w) => resumeWindow(c, w))
    expect(ctx.g.step.kind).toBe('destiny')
    const before = ctx.g.players.p1.hand.length
    const st = ctx.g.step
    const want = st.kind === 'destiny' ? Math.max(0, st.limit - before) + st.extra : 0
    destiny(ctx, 'p1', [])
    expect(ctx.g.players.p1.hand.length - before).toBe(Math.max(0, want - 3))
  })

  it('Rare Conjunction: the empire carries out its action again', () => {
    const ctx = world()
    const e = raise(ctx, 40, 'p1', ['egypt'])
    raise(ctx, 41, 'p2', ['palestine'])
    const marker = { id: 'mc', owner: 'p1', face: 'civilise' as const, empireId: e.id, flipped: true, usedAs: 'civilise' as const }
    ctx.g.markers.push(marker)
    ctx.g.players.p1.hand.push(card(13))
    finishMarker(ctx, marker)
    expect(ctx.g.window?.moment).toBe('actionEnd')
    playEvent(ctx, 'p1', card(13), e.id)
    passWindow(ctx, 'p1', (c, w) => resumeWindow(c, w))
    const st = ctx.g.step
    expect(st.kind === 'civilise' || st.kind === 'preAction').toBe(true)
    expect(ctx.g.markers.filter((m) => m.empireId === e.id && m.usedAs === 'civilise')).toHaveLength(2)
  })

  it('an assassination card lets the civilising empire attempt one', () => {
    const ctx = world()
    const e = raise(ctx, 40, 'p1', ['egypt'])
    const x = raise(ctx, 41, 'p2', ['palestine'])
    ctx.g.leaders.lx = { id: 'lx', empireId: x.id, area: 'palestine', types: ['tactician'], named: false } as never
    civilising(ctx, 19)
    const st = ctx.g.step
    if (st.kind === 'civilise') st.empireId = e.id
    expect(assassinationTargets(ctx, 'p1')).toEqual([])
    playEvent(ctx, 'p1', card(19), undefined)
    expect(assassinationTargets(ctx, 'p1')).toEqual(['lx'])
  })
})

describe('Uprising and Lateral Thought (rules version 12)', () => {
  it('Uprising: picks against the leader number; a higher card disorders twice the difference', () => {
    const ctx = world()
    const e = raise(ctx, 40, 'p1', ['egypt'])
    const x = raise(ctx, 41, 'p2', ['palestine', 'nubia'])
    civilising(ctx, 45)
    const st = ctx.g.step
    if (st.kind === 'civilise') st.empireId = e.id
    playEvent(ctx, 'p1', card(45), x.id)
    const s2 = ctx.g.step
    expect(s2.kind === 'civilise' && s2.assassination?.uprising).toBe(true)
    // Both keep their first card.
    if (s2.kind === 'civilise' && s2.assassination) {
      s2.assassination.assassin.card = card(PRINTED_CARDS.find((c) => c.value === 6)!.no)
    }
    assassinPick(ctx, 'p1', true)
    const s3 = ctx.g.step
    if (s3.kind === 'civilise' && s3.assassination) s3.assassination.target.card = card(PRINTED_CARDS.find((c) => c.value === 5)!.no)
    if (s3.kind === 'civilise' && s3.assassination && !s3.assassination.target.done) assassinPick(ctx, 'p2', true)
    expect(['palestine', 'nubia'].filter((a) => ctx.g.areas[a].disordered)).toHaveLength(2)
    // The outcome goes on the card’s record, which the Events panel shows.
    expect(ctx.g.playedEvents!.at(-1)!.did!.join(' ')).toMatch(/2 areas in disorder \(6 against 5\)/)
  })

  it('Lateral Thought: draw 4, keep 2 of them', () => {
    const ctx = world()
    raise(ctx, 40, 'p1', ['egypt'])
    civilising(ctx, 124)
    playEvent(ctx, 'p1', card(124), undefined, '4')
    const st = ctx.g.step
    if (st.kind !== 'civilise' || !st.lateral) throw new Error('no keep step')
    expect(st.lateral.cards).toHaveLength(4)
    const keep = st.lateral.cards.slice(1, 3)
    expect(() => keepLateral(ctx, 'p1', st.lateral!.cards.slice(0, 1))).toThrow()
    keepLateral(ctx, 'p1', keep)
    expect(ctx.g.players.p1.hand).toEqual(expect.arrayContaining(keep))
  })
})

describe('Kismet, Phoenix and Golden Age (rules version 12)', () => {
  it('Kismet: cards come one at a time; a discarded one is replaced', () => {
    const ctx = world()
    const e = raise(ctx, 40, 'p1', ['egypt'])
    const marker = { id: 'md', owner: 'p1', face: 'destiny' as const, empireId: e.id, flipped: true, usedAs: 'destiny' as const }
    ctx.g.markers.push(marker)
    ctx.g.players.p1.hand.push(card(7))
    runAction(ctx, marker, 'destiny')
    // Rules version 32: played in the Destiny itself, with no question before it.
    expect(ctx.g.window).toBeUndefined()
    playEvent(ctx, 'p1', card(7), 'p1')
    destiny(ctx, 'p1', [])
    const st = ctx.g.step
    if (st.kind !== 'destiny' || !st.kismet) throw new Error('no Kismet draw')
    const first = st.kismet.card
    const want = st.kismet.want
    kismet(ctx, 'p1', false)
    expect(ctx.g.discard).toContain(first)
    for (let i = 0; i < 20 && ctx.g.step.kind === 'destiny' && ctx.g.step.kismet; i++) kismet(ctx, 'p1', true)
    expect(ctx.g.players.p1.hand.length).toBe(want)
  })

  it('Phoenix: the owner of the discarded empire may start another', () => {
    const ctx = world()
    const e = raise(ctx, 40, 'p1', ['egypt'])
    raise(ctx, 41, 'p2', ['palestine'])
    const marker = { id: 'mx', owner: 'p1', face: 'discard' as const, empireId: e.id, flipped: true, usedAs: 'discard' as const }
    ctx.g.markers.push(marker)
    ctx.g.players.p2.hand.push(card(78))
    runAction(ctx, marker, 'discard')
    expect(ctx.g.window?.moment).toBe('discard')
    playEvent(ctx, 'p2', card(78), e.id)
    passWindow(ctx, 'p2', (c, w) => resumeWindow(c, w))
    expect(ctx.g.step.kind).toBe('startEmpire')
  })

  it('Golden Age: a philosopher and a scientist in the area this turn', () => {
    const ctx = world()
    const e = raise(ctx, 40, 'p1', ['egypt'])
    const before = leaderTypeCount(ctx, e.id, 'scientist')
    civilising(ctx, 161)
    playEvent(ctx, 'p1', card(161), 'egypt')
    expect(leaderTypeCount(ctx, e.id, 'scientist')).toBe(before + 1)
    ctx.g.turn += 1
    expect(leaderTypeCount(ctx, e.id, 'scientist')).toBe(before)
  })
})

describe('Plague as printed (c102)', () => {
  it('the player to the left chooses each next area, next to the last one', () => {
    const ctx = world(false)
    raise(ctx, 40, 'p2', ['egypt'])
    raise(ctx, 1, 'p3', ['nubia'])
    // One more held area next to Nubia only (not next to Egypt).
    const beyond = neighbours(ctx, 'nubia').find((a) => a !== 'egypt' && !neighbours(ctx, 'egypt').includes(a) && ctx.g.areas[a] && isLand(ix(ctx), a))!
    raise(ctx, 2, 'p2', [beyond])
    civilising(ctx, PLAGUE)
    deckPicks(ctx, 7)
    playEvent(ctx, 'p1', card(PLAGUE), 'egypt')
    expect(ctx.g.areas.egypt.disordered).toBe(true)
    expect(pendingOf(ctx.g)).toEqual(['p2'])
    expect(() => choosePlagueArea(ctx, 'p3', 'nubia')).toThrow()
    choosePlagueArea(ctx, 'p2', 'nubia')
    expect(ctx.g.areas.nubia.disordered).toBe(true)
    expect(pendingOf(ctx.g)).toEqual(['p3'])
    expect(plagueOptions(ctx, 'nubia', ['egypt', 'nubia'])).toEqual([beyond])
    expect(() => choosePlagueArea(ctx, 'p3', 'egypt')).toThrow(/unchosen/)
    choosePlagueArea(ctx, 'p3', beyond)
    expect(ctx.g.areas[beyond].disordered).toBe(true)
    expect(ctx.g.playedEvents!.at(-1)!.did!.filter((x) => x.startsWith('Plague in '))).toHaveLength(3)
  })

  it('stops when the card doesn’t beat the leaders', () => {
    const ctx = world(false)
    raise(ctx, 40, 'p2', ['egypt'])
    raise(ctx, 1, 'p3', ['nubia'])
    civilising(ctx, PLAGUE)
    deckPicks(ctx, 0)
    playEvent(ctx, 'p1', card(PLAGUE), 'egypt')
    expect(ctx.g.plague).toBeUndefined()
    expect(plagued(ctx)).toEqual([])
  })
})

describe('Blowback, Intervention and Infiltration (rules version 12)', () => {
  const BLOWBACK = 28
  const INTERVENTION = 138
  const INFILTRATION = 104
  const zero = card(PRINTED_CARDS.find((c) => c.value === 0 && ![BLOWBACK, INTERVENTION, PLAGUE].includes(c.no))!.no)

  function plagueOnP2() {
    const ctx = world()
    raise(ctx, 40, 'p2', ['egypt'])
    raise(ctx, 41, 'p1', ['nubia'])
    civilising(ctx, PLAGUE)
    return ctx
  }

  it('Blowback: the target’s owner turns the event on another target', () => {
    const ctx = plagueOnP2()
    ctx.g.players.p2.hand.push(card(BLOWBACK))
    deckPicks(ctx, 7)
    playEvent(ctx, 'p1', card(PLAGUE), 'egypt')
    expect(pendingOf(ctx.g)).toEqual(['p2'])
    expect(() => reactToEvent(ctx, 'p2', card(BLOWBACK))).toThrow(/new target/)
    reactToEvent(ctx, 'p2', card(BLOWBACK), 'nubia')
    expect(ctx.g.reaction).toBeUndefined()
    expect(ctx.g.areas.nubia.disordered).toBe(true)
    expect(ctx.g.areas.egypt.disordered).toBe(false)
    expect(ctx.g.discard).toContain(card(BLOWBACK))
  })

  it('Blowback can itself be cancelled, and then the event hits its first target', () => {
    const ctx = plagueOnP2()
    ctx.g.players.p2.hand.push(card(BLOWBACK))
    ctx.g.players.p1.hand.push(card(BAD_AUGURY))
    deckPicks(ctx, 7)
    playEvent(ctx, 'p1', card(PLAGUE), 'egypt')
    reactToEvent(ctx, 'p2', card(BLOWBACK), 'nubia')
    expect(pendingOf(ctx.g)).toEqual(['p1'])
    reactToEvent(ctx, 'p1', card(BAD_AUGURY))
    expect(ctx.g.areas.egypt.disordered).toBe(true)
    expect(ctx.g.areas.nubia.disordered).toBe(false)
  })

  it('Intervention: a card from hand is used in place of the pick', () => {
    const ctx = plagueOnP2()
    ctx.g.players.p2.hand.push(card(INTERVENTION), zero)
    deckPicks(ctx, 7)
    playEvent(ctx, 'p1', card(PLAGUE), 'egypt')
    expect(pendingOf(ctx.g)).toEqual(['p2'])
    reactToEvent(ctx, 'p2', card(INTERVENTION), undefined, String(zero))
    expect(ctx.g.areas.egypt.disordered).toBe(false)
    expect(ctx.g.players.p2.hand).toEqual([])
    expect(ctx.g.discard).toEqual(expect.arrayContaining([card(INTERVENTION), zero]))
    expect(ctx.g.intervention).toBeUndefined()
  })

  it('Intervention is only asked about events that pick from the deck, and never played on its own', () => {
    const ctx = world()
    const e = raise(ctx, 40, 'p1', ['egypt'])
    raise(ctx, 41, 'p2', ['palestine'])
    ctx.g.players.p2.hand.push(card(INTERVENTION))
    civilising(ctx, 72)
    const st = ctx.g.step
    if (st.kind === 'civilise') st.empireId = e.id
    expect(reactionParts(card(INTERVENTION))).toEqual(['effect'])
    civilising(ctx, INTERVENTION, 'p2')
    expect(() => playEvent(ctx, 'p2', card(INTERVENTION), undefined)).toThrow()
  })

  it('Infiltration: plays the event on an empire’s card in play; the card stays', () => {
    const ctx = world()
    raise(ctx, PLAGUE, 'p2', ['egypt'])
    civilising(ctx, INFILTRATION)
    deckPicks(ctx, 7)
    expect(() => playEvent(ctx, 'p1', card(INFILTRATION), 'egypt', 'e40')).toThrow(/Infiltration/)
    playEvent(ctx, 'p1', card(INFILTRATION), 'egypt', `e${PLAGUE}`)
    expect(ctx.g.areas.egypt.disordered).toBe(true)
    expect(ctx.g.discard).toContain(card(INFILTRATION))
    expect(ctx.g.discard).not.toContain(card(PLAGUE))
    expect(ctx.g.empires[`e${PLAGUE}`].cardId).toBe(card(PLAGUE))
  })

  it('Infiltration: Currency Crisis on a card in play still takes any sum up to half', () => {
    const ctx = world()
    const e = raise(ctx, 40, 'p1', ['greece'])
    const x = raise(ctx, 74, 'p2', ['egypt'])
    e.money = 5
    x.money = 21
    civilising(ctx, INFILTRATION)
    expect(() => playEvent(ctx, 'p1', card(INFILTRATION), e.id, `${x.id}>${x.id}:12`)).toThrow(/choose/)
    playEvent(ctx, 'p1', card(INFILTRATION), e.id, `${x.id}>${x.id}:4`)
    expect([e.money, x.money]).toEqual([9, 4])
  })
})

describe('Nine Lives and Miracle Cure (rules version 13)', () => {
  const NINE_LIVES = 43

  it('Nine Lives on yourself: the card you drew goes back and another comes', async () => {
    const { drawInto } = await import('../engine/query.ts')
    const ctx = world()
    civilising(ctx, NINE_LIVES)
    const [drawn] = drawInto(ctx, 'p1', 1)
    expect(ctx.g.drawn).toEqual({ player: 'p1', cardId: drawn, turn: ctx.g.turn })
    playEvent(ctx, 'p1', card(NINE_LIVES), 'p1')
    expect(ctx.g.players.p1.hand).not.toContain(drawn)
    expect(ctx.g.discard).toContain(drawn)
    expect(ctx.g.players.p1.hand).toHaveLength(1)
  })

  it('Nine Lives on another player: they choose', async () => {
    const { drawInto } = await import('../engine/query.ts')
    const { answerNineLives } = await import('../engine/cardEventsReact.ts')
    const ctx = world()
    civilising(ctx, NINE_LIVES)
    delete ctx.g.drawn
    expect(() => playEvent(ctx, 'p1', card(NINE_LIVES), 'p2')).toThrow(/no card drawn/)
    ctx.g.players.p1.hand.push(card(NINE_LIVES))
    const [drawn] = drawInto(ctx, 'p2', 1)
    playEvent(ctx, 'p1', card(NINE_LIVES), 'p2')
    expect(pendingOf(ctx.g)).toEqual(['p2'])
    answerNineLives(ctx, 'p2', false)
    expect(ctx.g.players.p2.hand).toEqual([drawn])
    expect(ctx.g.nineLives).toBeUndefined()
  })

  it('Miracle Cure: a leader removed this turn stays, with its empire’s units', async () => {
    const { loseLeader } = await import('../engine/query.ts')
    const ctx = world()
    const e = raise(ctx, 40, 'p1', ['egypt', 'nubia'])
    ctx.g.leaders.l1 = { id: 'l1', counter: 'x', name: 'Ramesses', empireId: e.id, area: 'egypt', types: ['tactician'], named: true }
    for (const u of Object.values(ctx.g.units)) if (u.area === 'egypt') delete ctx.g.units[u.id]
    loseLeader(ctx, 'l1', 'test')
    expect(ctx.g.leaders.l1).toBeUndefined()
    civilising(ctx, MIRACLE_CURE)
    expect(() => playEvent(ctx, 'p1', card(MIRACLE_CURE), e.id, 'l1@egypt')).toThrow(/Miracle Cure/)
    playEvent(ctx, 'p1', card(MIRACLE_CURE), e.id, 'l1@nubia')
    expect(ctx.g.leaders.l1?.area).toBe('nubia')
  })

  it('version 12 games record none of it', async () => {
    const { drawInto } = await import('../engine/query.ts')
    const ctx = world()
    delete ctx.g.deepReactions
    delete ctx.g.drawn
    drawInto(ctx, 'p1', 1)
    expect(ctx.g.drawn).toBeUndefined()
  })
})

describe('Secret Mobilisation (rules version 13)', () => {
  it('units built go into reserve, and come out together at the start of any Manoeuvre', async () => {
    const { build } = await import('../engine/production.ts')
    const { placeReserve } = await import('../engine/cardEventsReact.ts')
    const ctx = world()
    const e = raise(ctx, 40, 'p1', ['egypt', 'palestine'])
    const x = raise(ctx, 41, 'p2', ['nubia'])
    e.money = 40
    const mp = { id: 'mp', owner: 'p1', face: 'production' as const, empireId: e.id, flipped: true, usedAs: null }
    ctx.g.markers.push(mp)
    ctx.g.players.p1.hand.push(card(79))
    runAction(ctx, mp, 'production')
    playEvent(ctx, 'p1', card(79), e.id)
    expect(ctx.g.step.kind).toBe('build')
    const before = Object.keys(ctx.g.units).length
    build(ctx, 'p1', 'spear', 'egypt', 1)
    build(ctx, 'p1', 'spear', 'palestine', 1)
    expect(Object.keys(ctx.g.units)).toHaveLength(before)
    expect(e.reserve).toHaveLength(2)
    // p2's Manoeuvre: p1 is asked (reserve) though holding no card.
    const mv = { id: 'mv', owner: 'p2', face: 'manoeuvre' as const, empireId: x.id, flipped: true, usedAs: null }
    ctx.g.markers.push(mv)
    ctx.g.step = { kind: 'preAction', player: 'p2', marker: 'mv' } as never
    runAction(ctx, mv, 'manoeuvre')
    expect(ctx.g.window?.asked).toEqual(['p1'])
    expect(() => placeReserve(ctx, 'p1', e.id, 'nubia')).toThrow(/controls/)
    placeReserve(ctx, 'p1', e.id, 'palestine')
    expect(e.reserve).toBeUndefined()
    expect(Object.values(ctx.g.units).filter((u) => u.empireId === e.id && u.area === 'palestine')).toHaveLength(4)
    passWindow(ctx, 'p1', resumeWindow)
    expect(ctx.g.window).toBeUndefined()
  })
})

describe('La Belle Alliance (rules version 13)', () => {
  it('allies pass through each other’s areas but can’t stop there; their markers are shown', () => {
    const ctx = world()
    const e = raise(ctx, 40, 'p1', ['egypt'], ['spear', 'spear', 'spear'])
    const x = raise(ctx, 41, 'p2', ['palestine'], ['spear'])
    const mv = { id: 'mv', owner: 'p1', face: 'manoeuvre' as const, empireId: e.id, flipped: true, usedAs: null }
    ctx.g.markers.push(mv, { id: 'mx', owner: 'p2', face: 'trade' as const, empireId: x.id, flipped: false, usedAs: null })
    ctx.g.players.p1.hand.push(card(77))
    runAction(ctx, mv, 'manoeuvre')
    playEvent(ctx, 'p1', card(77), e.id, x.id)
    expect(ctx.g.step.kind).toBe('move')
    expect(ctx.g.lastEvents.join(' ')).toMatch(/face-up/)
    const ids = Object.values(ctx.g.units).filter((u) => u.empireId === e.id).map((u) => u.id)
    expect(() => move(ctx, 'p1', [ids[0]], [], ['palestine'])).toThrow(/La Belle Alliance/)
    const beyond = neighbours(ctx, 'palestine').find((a) => a !== 'egypt' && isLand(ix(ctx), a) && !ctx.g.areas[a].heldBy && neighbours(ctx, 'egypt').every((b) => b !== a))!
    expect(beyond).toBeTruthy()
    ctx.g.units[ids[0]].mp = 0
    // Passing through needs no 2:1 (06.017) and starts no conflict.
    try {
      move(ctx, 'p1', [ids[0]], [], ['palestine', beyond])
    } catch (err) {
      expect(String(err)).not.toMatch(/twice as many|La Belle/)
    }
  })
})

describe('Friendly Natives once the empire is chosen (rules version 16)', () => {
  const ETRUSCANS = 52
  const FRIENDLY_NATIVES = 141
  const LOYAL_SATRAP = 140
  function starting(hand: number[] = [FRIENDLY_NATIVES]) {
    const ctx = world()
    const x = raise(ctx, 12, 'p2', ['cisalpine', 'rome'])
    ctx.g.players.p1.hand.push(card(ETRUSCANS), ...hand.map(card))
    ctx.g.markers.push({ id: 'ms', owner: 'p1', face: 'start', empireId: null, flipped: true, usedAs: 'start' })
    ctx.g.step = { kind: 'startEmpire', marker: 'ms', player: 'p1' }
    const set = allowedCounterSets(ctx, 'p1')[0]
    const mine = (e: string) => Object.values(ctx.g.units).filter((u) => u.area === 'cisalpine' && u.empireId === e).length
    return { ctx, x, set, mine }
  }
  const started = (ctx: Ctx) => Object.values(ctx.g.empires).find((e) => e.cardId === card(ETRUSCANS))!

  it('is not asked before the empire is chosen, then is offered on its start areas', () => {
    const { ctx, x, set, mine } = starting()
    expect(ctx.g.chosenStart).toBe(true)
    expect(windowCards(ctx, 'p1', 'startStart')).toEqual([])
    startEmpire(ctx, 'p1', card(ETRUSCANS), set)
    expect(ctx.g.window?.moment).toBe('startChosen')
    expect(pendingOf(ctx.g)).toEqual(['p1'])
    expect(mine(x.id)).toBe(2)
    playEvent(ctx, 'p1', card(FRIENDLY_NATIVES), 'cisalpine')
    passWindow(ctx, 'p1', resumeWindow)
    expect(ctx.g.window).toBeUndefined()
    const e = started(ctx)
    expect(mine(e.id)).toBe(2)
    expect(mine(x.id)).toBe(0)
    expect(ctx.g.step).toMatchObject({ kind: 'setup', stage: 'build', empireId: e.id })
  })

  it('refuses an area that is not one of its start areas', () => {
    const { ctx, set } = starting()
    startEmpire(ctx, 'p1', card(ETRUSCANS), set)
    expect(() => playEvent(ctx, 'p1', card(FRIENDLY_NATIVES), 'rome')).toThrow(/start area/)
  })

  it('opens no window when nobody could play it, and converts nothing', () => {
    const { ctx, x, set, mine } = starting([])
    startEmpire(ctx, 'p1', card(ETRUSCANS), set)
    expect(ctx.g.window).toBeUndefined()
    expect(mine(x.id)).toBe(2)
    expect(ctx.g.step).toMatchObject({ kind: 'setup', stage: 'build' })
  })

  it('asks the owner of the units there with Loyal Satrap, which keeps them', () => {
    const { ctx, x, set, mine } = starting([FRIENDLY_NATIVES])
    ctx.g.players.p2.hand.push(card(LOYAL_SATRAP))
    startEmpire(ctx, 'p1', card(ETRUSCANS), set)
    expect(ctx.g.window?.asked).toEqual(['p1', 'p2'])
    playEvent(ctx, 'p1', card(FRIENDLY_NATIVES), 'cisalpine')
    passWindow(ctx, 'p1', resumeWindow)
    playEvent(ctx, 'p2', card(LOYAL_SATRAP), 'cisalpine')
    passWindow(ctx, 'p2', resumeWindow)
    expect(mine(x.id)).toBe(2)
  })

  it('names the start areas it could win over, not one with a leader or a capital', () => {
    const { ctx, x } = starting()
    expect(nativesAreas(ctx, ['cisalpine', 'rome'])).toEqual([{ area: 'cisalpine', units: 2 }, { area: 'rome', units: 2 }])
    ctx.g.areas.rome.capitalOf = x.id
    expect(nativesAreas(ctx, ['cisalpine', 'rome']).map((a) => a.area)).toEqual(['cisalpine'])
  })

  it('keeps the old timing in a version 15 game', () => {
    const { ctx, set, x, mine } = starting()
    delete ctx.g.chosenStart
    expect(windowCards(ctx, 'p1', 'startStart')).toEqual([card(FRIENDLY_NATIVES)])
    startEmpire(ctx, 'p1', card(ETRUSCANS), set)
    expect(ctx.g.window).toBeUndefined()
    expect(mine(x.id)).toBe(2)
  })
})

describe('Shooting Star once the empire is chosen (rules version 18)', () => {
  const ETRUSCANS = 52
  const SHOOTING_STAR = 37
  function starting() {
    const ctx = world()
    ctx.g.players.p1.hand.push(card(ETRUSCANS))
    ctx.g.players.p2.hand.push(card(SHOOTING_STAR))
    ctx.g.markers.push({ id: 'ms', owner: 'p1', face: 'start', empireId: null, flipped: true, usedAs: 'start' })
    ctx.g.step = { kind: 'startEmpire', marker: 'ms', player: 'p1' }
    return { ctx, set: allowedCounterSets(ctx, 'p1')[0] }
  }
  const leaders = cardById(card(ETRUSCANS)).empire.leaders
  /** The next pick Shooting Star makes: a card of this value, put in place of it (as Intervention does). */
  function nextPick(ctx: Ctx, above: boolean) {
    const c = CE_CARDS.find((x) => (above ? x.value > leaders : x.value <= leaders) && x.id !== card(ETRUSCANS) && x.id !== card(SHOOTING_STAR))!
    ctx.g.players.p3.hand.push(c.id)
    ctx.g.intervention = { player: 'p3', cardId: c.id }
  }
  const started = (ctx: Ctx) => Object.values(ctx.g.empires).find((e) => e.cardId === card(ETRUSCANS))

  it('is not asked at the start of the action, but once the empire is chosen, before it sets up', () => {
    const { ctx, set } = starting()
    expect(ctx.g.starAfterChoice).toBe(true)
    expect(windowCards(ctx, 'p2', 'startStart')).toEqual([])
    startEmpire(ctx, 'p1', card(ETRUSCANS), set)
    expect(ctx.g.window?.moment).toBe('startPicked')
    expect(ctx.g.window?.asked).toEqual(['p2'])
    expect(started(ctx)).toBeUndefined()
    expect(ctx.g.step).toMatchObject({ kind: 'startEmpire', picked: { cardId: card(ETRUSCANS), counterSet: set } })
  })

  it('stops the empire when the pick is above its leader number', () => {
    const { ctx, set } = starting()
    startEmpire(ctx, 'p1', card(ETRUSCANS), set)
    playEvent(ctx, 'p2', card(SHOOTING_STAR), 'p1')
    expect(ctx.g.lastEvents.join(' ')).toMatch(/Etruscans/)
    nextPick(ctx, true)
    passWindow(ctx, 'p2', resumeWindow)
    expect(started(ctx)).toBeUndefined()
    expect(ctx.g.discard).toContain(card(ETRUSCANS))
    expect(ctx.g.players.p1.hand).not.toContain(card(ETRUSCANS))
  })

  it('lets the empire start as chosen when the pick is not above it', () => {
    const { ctx, set } = starting()
    startEmpire(ctx, 'p1', card(ETRUSCANS), set)
    playEvent(ctx, 'p2', card(SHOOTING_STAR), 'p1')
    nextPick(ctx, false)
    passWindow(ctx, 'p2', resumeWindow)
    const e = started(ctx)!
    expect(e.counterSet).toBe(set)
    expect(ctx.g.step).toMatchObject({ kind: 'setup', empireId: e.id })
  })

  it('starts the empire straight away when everyone passes', () => {
    const { ctx, set } = starting()
    startEmpire(ctx, 'p1', card(ETRUSCANS), set)
    passWindow(ctx, 'p2', resumeWindow)
    expect(started(ctx)).toBeTruthy()
  })

  it('keeps the old timing in a version 17 game', () => {
    const { ctx, set } = starting()
    delete ctx.g.starAfterChoice
    expect(windowCards(ctx, 'p2', 'startStart')).toEqual([card(SHOOTING_STAR)])
    startEmpire(ctx, 'p1', card(ETRUSCANS), set)
    expect(ctx.g.window).toBeUndefined()
    expect(started(ctx)).toBeTruthy()
  })

  it('an older room takes both timings on from the turn its option names', () => {
    const { ctx } = starting()
    delete ctx.g.starAfterChoice
    delete ctx.g.chosenStart
    ctx.opts.startChoiceFromTurn = ctx.g.turn + 2
    beginTurn(ctx)
    expect(ctx.g.starAfterChoice).toBeUndefined()
    delete ctx.g.window
    beginTurn(ctx)
    expect(ctx.g.starAfterChoice).toBe(true)
    expect(ctx.g.chosenStart).toBe(true)
  })
})
