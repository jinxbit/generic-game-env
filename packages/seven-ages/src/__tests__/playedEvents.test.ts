// The record of event cards played (GameData.playedEvents, engine/events.ts)
// and the Events panel that shows it (view/table/EventsPanel.tsx): what each
// card did, whether it waited for answers or was cancelled, and whether its
// effect still holds. Same set-up as reactions.test.ts.

import { createRandom } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { CE_CARDS, CE_ID_BASE } from '../data/cards/ce/index.ts'
import { PRINTED_CARDS } from '../data/cards/ce/printed.ts'
import { firstLevelOf } from '../data/progress.ts'
import type { Ctx } from '../engine/context.ts'
import { playEvent } from '../engine/events.ts'
import { answerReaction, contextFor } from '../rules.ts'
import { newGame } from '../testing.ts'
import type { Empire } from '../types.ts'
import { eventPlays, playsThisTurn, stillInEffect } from '../view/table/EventsPanel.tsx'

const card = (no: number) => CE_ID_BASE + no
const PLAGUE = 102
const MIRACLE_CURE = 87
const GLORIOUS_GLORY = 29

function world(): Ctx {
  const s = newGame({ players: 3, playMode: 'hotseat', options: { map: 'ce', cardSets: ['ce'] } })
  const ctx = contextFor(s, createRandom('played-events', 1))
  for (const p of Object.values(ctx.g.players)) p.hand = []
  ctx.g.firstPlayer = 'p1'
  return ctx
}

let seq = 0
function raise(ctx: Ctx, no: number, owner: string, areas: string[]): Empire {
  const id = `e${no}`
  const e: Empire = {
    id, cardId: card(no), owner, counterSet: owner === 'p2' ? 'blue-dark' : 'red-dark',
    name: CE_CARDS.find((c) => c.id === card(no))!.empire.name, level: firstLevelOf(2), money: 10,
    capital: null, homeland: areas[0] ?? null, elites: 0, cardArtefacts: [], plusGo: 0, plusGoUsedTurn: 0,
    noCavalry: false, noShips: false, usedWildTurn: 0, tradedTurn: 0, startedTurn: 0, startAge: 2, lostAreaTurn: 0,
    defendedAgainst: [], renouncedReligions: [], passed49At: null,
  }
  ctx.g.empires[id] = e
  for (const area of areas) {
    ctx.g.areas[area].heldBy = id
    for (const type of ['spear', 'spear']) {
      const uid = `test-u${++seq}` // never an id the engine hands out
      ctx.g.units[uid] = { id: uid, empireId: id, type, set: e.counterSet, area, mp: 0 }
    }
  }
  return e
}

function plagueOnP2(): Ctx {
  const ctx = world()
  raise(ctx, 40, 'p2', ['egypt'])
  ctx.g.players.p1.hand.push(card(PLAGUE))
  ctx.g.step = { kind: 'civilise', marker: 'm1', player: 'p1', empireId: null, stage: 0, used: [], leaderDraws: 0, drawnLeader: null, urbanised: [] }
  // Every pick shows a 7, so Plague spreads no further than its first area.
  const seven = PRINTED_CARDS.find((c) => c.value === 7)!
  ctx.g.cardIds = [card(seven.no)]
  return ctx
}

describe('the played events record', () => {
  it('keeps what an event did, tied to its chronicle line', () => {
    const ctx = plagueOnP2()
    playEvent(ctx, 'p1', card(PLAGUE), 'egypt')
    const [rec] = ctx.g.playedEvents!
    const play = eventPlays(ctx.g).at(-1)!
    expect(rec.seq).toBe(play.seq)
    expect(rec).toMatchObject({ player: 'p1', cardId: card(PLAGUE), target: 'egypt', marker: 'm1', turn: ctx.g.turn })
    expect(rec.did!.length).toBeGreaterThan(0)
    expect(rec.did!.join(' ')).not.toContain('play Plague')
    expect(rec.lasts).toBeUndefined()
    expect(playsThisTurn(ctx.g)).toBe(1)
  })

  it('waits for the answers, then records the effect, or that it was cancelled', () => {
    const let_ = plagueOnP2()
    let_.g.players.p2.hand.push(card(MIRACLE_CURE))
    playEvent(let_, 'p1', card(PLAGUE), 'egypt')
    expect(let_.g.playedEvents!.at(-1)).toMatchObject({ waiting: true })
    expect(let_.g.playedEvents!.at(-1)!.did).toBeUndefined()
    answerReaction(let_, 'p2', undefined)
    const ran = let_.g.playedEvents!.at(-1)!
    expect(ran.waiting).toBeUndefined()
    expect(ran.did!.length).toBeGreaterThan(0)

    const stop = plagueOnP2()
    stop.g.players.p2.hand.push(card(MIRACLE_CURE))
    playEvent(stop, 'p1', card(PLAGUE), 'egypt')
    answerReaction(stop, 'p2', card(MIRACLE_CURE))
    expect(stop.g.playedEvents!.at(-1)).toMatchObject({ cancelled: true })
    // The answer is a play of its own in the chronicle, which the panel lists too.
    expect(eventPlays(stop.g).map((e) => e.data!.cardId)).toEqual([card(PLAGUE), card(MIRACLE_CURE)])
  })

  it('marks an effect that lasts the turn, and keeps only this turn’s and last turn’s', () => {
    const ctx = world()
    raise(ctx, 40, 'p1', ['egypt'])
    ctx.g.players.p2.hand.push(card(GLORIOUS_GLORY))
    ctx.g.window = { moment: 'harvest', marker: null, empireId: null, asked: ['p2'], played: [] }
    playEvent(ctx, 'p2', card(GLORIOUS_GLORY), undefined)
    const rec = ctx.g.playedEvents!.at(-1)!
    expect(rec.lasts).toBe('turn')
    expect(stillInEffect(ctx.g, rec)).toBe('until the end of the turn')
    ctx.g.turn += 1
    expect(stillInEffect(ctx.g, rec)).toBeNull()
    ctx.g.turn += 1
    delete ctx.g.window
    ctx.g.players.p1.hand.push(card(PLAGUE))
    raise(ctx, 41, 'p2', ['nubia'])
    ctx.g.step = { kind: 'civilise', marker: 'm2', player: 'p1', empireId: null, stage: 0, used: [], leaderDraws: 0, drawnLeader: null, urbanised: [] }
    playEvent(ctx, 'p1', card(PLAGUE), 'nubia')
    expect(ctx.g.playedEvents!.map((r) => r.cardId)).toEqual([card(PLAGUE)])
  })
})
