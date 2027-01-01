// What the computer player does with event cards, leaders, forts and elites
// (ai/events.ts, ai/plans.ts), on positions of the play-test cases
// (ux/playtestCases.ts) and of a game under way. Whole games are in ai.test.ts.

import { beforeAll, describe, expect, it } from 'vitest'
import { buildCase, CASES } from '../../ux/playtestCases.ts'
import { Evaluator, winChance } from '../ai/evaluate.ts'
import { judge } from '../ai/goals/index.ts'
import { after, holds, planBuilds, planCivilise, planMoves, promising, startable, unwanted } from '../ai/plans.ts'
import { chooseMove, tuned } from '../ai/player.ts'
import { WEIGHTS } from '../ai/weights.ts'
import { simplestMove } from '../bots.ts'
import { CE_CARDS } from '../data/cards/ce/index.ts'
import { harvestScoring } from '../engine/harvest.ts'
import { ix, landAreasOf } from '../engine/query.ts'
import { contextFor, NEW_ROOM_OPTIONS, type GameState } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'
import type { GameAction, GameData, LeaderType } from '../types.ts'

const cardNamed = (name: string) => CE_CARDS.find((c) => c.event.name === name)!.id
const empireNamed = (s: GameState, name: string) => Object.values(s.game.empires).find((e) => e.name === name)!
const at = (id: string): GameState => buildCase(CASES.find((c) => c.id === id)!).genesis

/** The first empire of a game under way, producing or civilising, its player holding only these cards. */
let midGame: GameState
beforeAll(() => {
  let s = newGame({ players: 3, seed: 5, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, endAfterTurn: 14 } })
  for (let i = 0; !(s.game.turn >= 6 && s.game.step.kind === 'civilise' && s.game.step.empireId) && i < 4000; i++) s = play(s, simplestMove(s, 5), i)
  midGame = s
}, 60_000)

function civilising(hand: number[], edit: (g: GameData, me: string, empireId: string) => void = () => {}): { s: GameState; me: string; empireId: string } {
  const step = midGame.game.step
  if (step.kind !== 'civilise' || !step.empireId) throw new Error('no Civilise reached')
  const { player: me, empireId } = step
  const s = arrange(midGame, (g) => {
    for (const p of Object.values(g.players)) p.hand = p.id === me ? hand : []
    edit(g, me, empireId)
  })
  return { s, me, empireId }
}

describe('its own events', () => {
  it('plays a mine on one of its own empires', () => {
    const { s, me } = civilising([cardNamed('Gold Mine')])
    const move = chooseMove(s, me)
    expect(move).toMatchObject({ type: 'PLAY_EVENT', cardId: cardNamed('Gold Mine') })
    expect(s.game.empires[(move as { target: string }).target].owner).toBe(me)
  })

  it('strikes only other players with a disaster, or keeps the card', () => {
    let struck = 0
    for (const name of ['Plague', 'Fire', 'Urban Riots', 'Earthquake', 'Barracks Revolt']) {
      const { s, me } = civilising([cardNamed(name)])
      const move = chooseMove(s, me)
      if (move.type !== 'PLAY_EVENT') continue
      struck++
      const holder = s.game.areas[move.target!]?.heldBy ?? move.target!
      expect(s.game.empires[holder].owner, name).not.toBe(me)
    }
    expect(struck).toBeGreaterThan(0)
  })

  it('infiltrates a disaster to strike a rival’s land', () => {
    const { s, me } = civilising([cardNamed('Infiltration')], (g) => {
      for (const e of Object.values(g.empires)) e.cardId = cardNamed('Plague')
    })
    const move = chooseMove(s, me)
    expect(move).toMatchObject({ type: 'PLAY_EVENT', cardId: cardNamed('Infiltration') })
    const holder = s.game.areas[(move as { target: string }).target]?.heldBy
    expect(s.game.empires[holder!].owner).not.toBe(me)
  })

  it('doubles the glory of its own best empire at the Harvest, not a rival’s', () => {
    const { s, me } = civilising([cardNamed('La Gloire pour moi!')], (g, player) => {
      g.window = { moment: 'harvest', marker: null, empireId: null, asked: [player], played: [] }
      g.step = { kind: 'buyGlory', player }
    })
    const move = chooseMove(s, me)
    expect(move.type).toBe('PLAY_EVENT')
    expect(s.game.empires[(move as { target: string }).target].owner).toBe(me)
  })

  it('doubles everybody’s glory only when it gains more by it than the player in front', () => {
    const { s } = civilising([cardNamed('Glorious Glory!')], (g, player) => {
      g.window = { moment: 'harvest', marker: null, empireId: null, asked: [player], played: [] }
      g.step = { kind: 'buyGlory', player }
    })
    const then = contextFor(s, null)
    harvestScoring(then)
    const gains = Object.fromEntries(Object.keys(s.game.players).map((p) => [p, then.g.players[p].glory - s.game.players[p].glory]))
    const order = Object.keys(gains).sort((a, b) => gains[b] - gains[a])
    /** Whether a player holding the card plays it while another one leads by far. */
    const plays = (player: string, leader: string) => {
      const x = arrange(s, (g) => {
        for (const p of Object.values(g.players)) p.hand = p.id === player ? [cardNamed('Glorious Glory!')] : []
        g.players[leader].glory += 40
        g.window = { moment: 'harvest', marker: null, empireId: null, asked: [player], played: [] }
        g.step = { kind: 'buyGlory', player }
      })
      return tuned({ ...WEIGHTS, sense: 1, whole: 1 }, () => chooseMove(x, player)).type === 'PLAY_EVENT'
    }
    expect(gains[order[0]]).toBeGreaterThan(gains[order[1]])
    expect(plays(order[1], order[0])).toBe(false)
    expect(plays(order[0], order[2])).toBe(true)
  })
})

describe('other players’ events', () => {
  it('cancels a Plague on its own land, and lets one on a rival’s stand', () => {
    let s = at('R1')
    const step = s.game.step
    if (step.kind !== 'flip') throw new Error('R1 stops at a flip')
    const marker = s.game.markers.find((m) => m.owner === step.player && !m.flipped)!
    s = play(s, { type: 'FLIP', playerId: step.player, markerId: marker.id } as GameAction)
    s = play(s, { type: 'PLAY_EVENT', playerId: step.player, cardId: cardNamed('Plague'), target: 'mesopotamia' } as GameAction)
    const sumer = empireNamed(s, 'Sumerians').owner
    expect(s.pendingPlayerIds).toEqual([sumer])
    expect(chooseMove(s, sumer)).toMatchObject({ type: 'REACT', cardId: cardNamed('Miracle Cure') })
    // The same card, asked about what happens to somebody else.
    const other = arrange(s, (g) => {
      const e = Object.values(g.empires).find((x) => x.name === 'Sumerians')!
      e.owner = s.turnOrder.find((p) => p !== sumer && p !== step.player)!
    })
    expect(chooseMove(other, sumer)).toEqual({ type: 'REACT', playerId: sumer })
  })
})

describe('a battle card', () => {
  /** The Celts attacked in the Alps, holding only this card: at the window before a round, or as their last units have just fallen. */
  const alps = (() => {
    let s = at('R5')
    for (let i = 0; i < 20 && s.game.window?.moment !== 'conflict'; i++) s = play(s, simplestMove(s, i))
    return s
  })()
  const celts = empireNamed(alps, 'Celts, Gauls')
  const attacked = (card: string, attackers: string[], defenders: string[], how: { round?: number; fallen?: boolean } = {}) =>
    arrange(alps, (g) => {
      const c = g.step.kind === 'conflicts' ? g.step.conflict! : null!
      for (const p of Object.values(g.players)) p.hand = p.id === celts.owner ? [cardNamed(card)] : []
      for (const u of Object.values(g.units)) if (u.area === 'alps') delete g.units[u.id]
      for (const [id, l] of Object.entries(g.leaders)) if (l.area === 'alps') delete g.leaders[id]
      const put = (empireId: string, types: string[]) => types.map((type, i) => {
        const id = `${empireId}-${i}`
        g.units[id] = { id, empireId, type, set: g.empires[empireId].counterSet, area: 'alps', mp: 0 }
        return id
      })
      const sent = put(c.active.empireId, attackers)
      if (!how.fallen) put(celts.id, defenders)
      g.window!.asked = [celts.owner]
      if (how.round) c.round = how.round
      // The attacker sent in everybody in round 1, and may be left.
      if (how.round === 2) c.active.conflictDisorder = 1
      if (how.fallen) {
        g.window!.moment = 'lastStand'
        c.active.setAside = sent
        c.lastLost = { active: [], defender: defenders }
        c.defender.lost = defenders.length
      }
    })
  const persians = ['ltHorse', 'ltHorse', 'ltHorse', 'spear', 'archer']
  /** Without keeping its only card for the empire on it (the weight `sense`): what the battle makes of it is asked. */
  const move = (s: GameState) => tuned({ sense: 0 }, () => chooseMove(s, celts.owner))
  const pass = { type: 'PASS_WINDOW', playerId: celts.owner }

  it('is played on its own side of an even battle, and kept in one already won', () => {
    expect(tuned({ card: 0.12 }, () => move(attacked('Backbone', ['sword', 'archer', 'ltHorse'], ['sword', 'sword', 'archer'])))).toMatchObject({ type: 'PLAY_EVENT', target: celts.id })
    expect(move(attacked('Backbone', ['archer'], ['sword', 'sword', 'archer', 'chariot']))).toEqual(pass)
  })

  // Lior, 30 Dec 2026: Reserves Forward! and Trained Bands for a lone Spear against five units, which then left and was caught.
  it('is kept in a battle that is lost, before a round and as the last unit has fallen', () => {
    expect(move(attacked('Trained Bands', persians, ['spear'], { round: 2 }))).toEqual(pass)
    expect(move(attacked('Reserves Forward!', persians, ['spear'], { fallen: true }))).toEqual(pass)
  })

  it('brings the fallen back where they can still win', () => {
    expect(move(attacked('Reserves Forward!', ['archer'], ['sword', 'sword', 'spear'], { fallen: true }))).toMatchObject({ type: 'PLAY_EVENT', target: celts.id })
  })
})

describe('leaders on the march', () => {
  /** The empire about to move, with four swords and this leader in its first area and nobody else on the map. */
  const marching = (type: LeaderType, strategistOnly: boolean, guard = 0) =>
    civilising([], (g, player, empireId) => {
      const ctx = contextFor({ ...midGame, game: g } as GameState, null)
      const [from] = landAreasOf(ctx, empireId)
      const [to] = ix(ctx).neighbours.get(from)!.filter((a) => g.map.areas.find((x) => x.id === a)!.kind === 'land')
      const rival = Object.values(g.empires).find((e) => e.owner !== player)!
      g.units = {}
      g.leaders = { l1: { id: 'l1', counter: 'l1', name: 'The Leader', types: [type], named: false, empireId, area: from } }
      for (const st of Object.values(g.areas)) if (st.heldBy) st.heldBy = null
      const put = (id: string, e: string, area: string) => (g.units[id] = { id, empireId: e, type: 'sword', set: g.empires[e].counterSet, area, mp: 0 })
      for (let i = 0; i < 4; i++) put(`m${i}`, empireId, from)
      g.areas[from].heldBy = empireId
      for (let i = 0; i < guard; i++) put(`r${i}`, rival.id, to)
      if (guard) g.areas[to].heldBy = rival.id
      g.step = { kind: 'move', marker: (g.step as { marker: string }).marker, player, empireId, pass: strategistOnly ? 2 : 1, strategistOnly, specialLeft: 0, invaded: [], crossed: [], censured: false, startControl: [from] }
    })

  it('moves again with a Strategist, who goes with the units', () => {
    const { s, me } = marching('strategist', true)
    const { moves } = planMoves(s, me, new Evaluator(contextFor(s, null), me))
    expect(moves.length).toBeGreaterThan(0)
    for (const m of moves) expect(m.leaderIds).toEqual(['l1'])
    expect(planMoves(marching('artist', true).s, me, new Evaluator(contextFor(s, null), me)).moves).toEqual([])
  })

  it('counts a Tactician in the battle he goes to', () => {
    const { s, me, empireId } = marching('tactician', false, 2)
    const ctx = contextFor(s, null)
    const to = ctx.g.units.r0.area
    for (const u of ['m0', 'm1', 'm2']) ctx.g.units[u].area = to
    const alone = winChance(ctx, to, empireId, ctx.g.units.r0.empireId, me)
    ctx.g.leaders.l1.area = to
    expect(winChance(ctx, to, empireId, ctx.g.units.r0.empireId, me)).toBeGreaterThan(alone)
  })
})

describe('forts and elites', () => {
  it('sees what a fort saves only where a rival could strike', () => {
    const { s, me, empireId } = civilising([])
    const ctx = contextFor(s, null)
    const g = ctx.g
    const [area] = Object.keys(g.areas).filter((a) => g.areas[a].heldBy === empireId && g.map.areas.find((x) => x.id === a)?.kind === 'land')
    const rival = Object.values(g.empires).find((e) => e.owner !== me)!
    // Nobody but its own units near.
    for (const u of Object.values(g.units)) if (u.empireId !== empireId) delete g.units[u.id]
    const saved = () => {
      const ev = judge(ctx, me)
      const now = ev.value(ctx)
      g.areas[area].fort = true
      const gain = ev.value(ctx) - now
      g.areas[area].fort = false
      return gain
    }
    g.areas[area].fort = false
    expect(saved()).toBe(0)
    const from = ix(ctx).neighbours.get(area)!.find((a) => ix(ctx).area.get(a)!.kind === 'land')!
    for (const u of Object.values(g.units)) if (u.area === from) delete g.units[u.id]
    for (let i = 0; i < 8; i++) g.units[`r${i}`] = { id: `r${i}`, empireId: rival.id, type: 'spear', set: rival.counterSet, area: from, mp: 0 }
    expect(saved()).toBeGreaterThan(0)
  })

  it('trains an elite with money to spare', () => {
    const { s, me } = civilising([], (g, player, empireId) => {
      g.empires[empireId].money = 60
      g.step = { kind: 'build', marker: (g.step as { marker: string }).marker, player, empireId, placed: {} } as GameData['step']
    })
    const ctx = contextFor(s, null)
    // Where units count for much more than an elite, the money goes into units first.
    expect(tuned({ unit: 0.18, elite: 0.3 }, () => planBuilds(s, me, new Evaluator(ctx, me)).parts.map((p) => p.type))).toContain('BUILD_ELITE')
  })
})

describe('a Civilise that is partly up to chance', () => {
  it('ends its plan where a draw decides what comes next, and goes on from there', () => {
    // Christianity throws the capital into disorder, unless Just Rule spares it by a draw: what follows can't be planned before.
    const { s, me, empireId } = civilising([], (g, player, id) => {
      const e = g.empires[id]
      const rival = Object.values(g.empires).find((x) => x.owner !== player)!
      const capital = Object.keys(g.areas).find((a) => g.areas[a].heldBy === id && g.map.areas.find((x) => x.id === a)?.kind === 'land')!
      Object.assign(e, { capital, money: 60, level: 20, cardArtefacts: ['justRule'] })
      for (const a of Object.values(g.areas)) if (a.heldBy === id) a.disordered = false
      g.areas[capital].capitalOf = id
      rival.cardArtefacts = ['christianity']
      rival.level = 30
      g.christianityUnrest = true
      // The rival beside it, the leaders done with.
      const beside = ix(contextFor(midGame, null)).neighbours.get(capital)!.find((a) => g.areas[a] && g.map.areas.find((x) => x.id === a)?.kind === 'land')!
      for (const u of Object.values(g.units)) if (u.area === beside) delete g.units[u.id]
      g.units.r = { id: 'r', empireId: rival.id, type: 'spear', set: rival.counterSet, area: beside, mp: 0 }
      g.areas[beside].heldBy = rival.id
      Object.assign(g.step, { stage: 2 })
      const [leader] = Object.values(g.leaders)
      g.leaders = { l1: { ...leader, id: 'l1', name: 'A leader', types: ['tactician'] as LeaderType[], empireId: id, area: capital } }
    })
    const ctx = contextFor(s, null)
    // The disorder is of no account to it, so that it goes for the glory.
    const { parts, draw } = tuned({ horizon: 0, disorder: 0, income: 0, land: 0 }, () => planCivilise(s, me, judge(ctx, me)))
    const adopting = parts.findIndex((p) => p.type === 'ADOPT')
    expect(adopting).toBeGreaterThanOrEqual(0)
    expect(parts).toHaveLength(adopting + 1)
    expect(draw).toBe(true)
    const paid: GameAction = { type: 'CIVILISE', playerId: me, parts: [...parts, { type: 'PAY_DISORDER', areas: [s.game.empires[empireId].capital!] }] }
    // Some draws would accept paying for the disorder in the same plan, others not: that one isn't sent.
    expect(new Set([1, 2, 3, 4, 5, 6, 7].map((seed) => after(s, paid, seed) !== null)).size).toBe(2)
    expect(holds(s, paid)).toBe(false)
    expect(holds(s, chooseMove(s, me))).toBe(true)
  })
})

describe('choosing a Civilise', () => {
  it('counts the temple it could build, which only the quick plan is asked about', () => {
    const { s, me } = civilising([], (g, _player, id) => {
      const area = Object.keys(g.areas).find((a) => g.areas[a].heldBy === id && g.map.areas.find((x) => x.id === a)?.kind === 'land')!
      for (const a of Object.values(g.areas)) if (a.heldBy === id) Object.assign(a, { disordered: false, temple: null })
      Object.assign(g.empires[id], { cardArtefacts: ['pantheism'], money: 60 })
      Object.assign(g.areas[area], { city: 2 })
      Object.assign(g.step, { stage: 6 })
    })
    const ctx = contextFor(s, null)
    const types = (quick: boolean) => planCivilise(s, me, judge(ctx, me), quick).parts.map((p) => p.type)
    expect(types(false)).toContain('BUILD_TEMPLE')
    expect(types(true)).toContain('BUILD_TEMPLE')
  })
})

describe('looking for an empire', () => {
  const card = (test: (ctx: ReturnType<typeof contextFor>, id: number) => boolean, s: GameState) =>
    CE_CARDS.map((c) => c.id).filter((id) => test(contextFor(s, null), id))

  it('keeps every card but the useless while one of them is worth starting', () => {
    const { s, me } = civilising([])
    const starts = card(startable, s)
    const good = starts.find((id) => {
      const held = arrange(s, (g) => (g.players[me].hand = [id]))
      return promising(held, me, new Evaluator(contextFor(held, null), me)).size > 0
    })!
    const late = card((ctx, id) => !startable(ctx, id), s).slice(-5)
    const discards = (hand: number[]) => {
      const held = arrange(s, (g) => (g.players[me].hand = hand))
      return unwanted(held, me, new Evaluator(contextFor(held, null), me))
    }
    const searching = discards(late)
    expect(searching.length).toBeGreaterThan(0)
    const settled = discards([good, ...late])
    expect(settled).not.toContain(good)
    expect(settled.length).toBeLessThanOrEqual(searching.length)
  })

  it('puts its loose marker on Destiny, not on a Start empire no card can make', () => {
    const { s, me } = civilising([])
    const late = card((ctx, id) => !startable(ctx, id), s).slice(-3)
    const choosing = arrange(s, (g) => {
      g.players[me].hand = late
      g.markers = g.markers.filter((m) => m.owner !== me)
      g.step = { kind: 'markers', prompt: 1, waiting: [me] }
    })
    const move = chooseMove({ ...choosing, pendingPlayerIds: [me] }, me)
    if (move.type !== 'PLACE_MARKERS') throw new Error(`chose ${move.type}`)
    expect(move.placements.map((p) => p.face)).not.toContain('start')
  })
})

describe('the test bot', () => {
  it('says where a Plague goes next, when it is asked', () => {
    let s = at('R1')
    const step = s.game.step
    if (step.kind !== 'flip') throw new Error('R1 stops at a flip')
    const marker = s.game.markers.find((m) => m.owner === step.player && !m.flipped)!
    s = play(s, { type: 'FLIP', playerId: step.player, markerId: marker.id } as GameAction)
    s = play(s, { type: 'PLAY_EVENT', playerId: step.player, cardId: cardNamed('Plague'), target: 'mesopotamia' } as GameAction)
    for (let i = 0; s.game.reaction && i < 5; i++) s = play(s, { type: 'REACT', playerId: s.pendingPlayerIds[0] } as GameAction)
    expect(s.game.plague).toBeTruthy()
    const chooser = s.pendingPlayerIds[0]
    expect(simplestMove(s, 1)).toMatchObject({ type: 'PLAGUE_AREA' })
    expect(chooseMove(s, chooser)).toMatchObject({ type: 'PLAGUE_AREA' })
  })
})
