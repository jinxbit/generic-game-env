// The computer player (ai/player.ts): it plays whole games by the rules, for
// glory, and fairly. How well it plays is only pinned loosely, against the
// plain test bot, so that it can be tuned or replaced freely.

import { replayActions } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { Evaluator, expectedPlaces } from '../ai/evaluate.ts'
import { chooseMove } from '../ai/player.ts'
import { gloryIncomePlaces } from '../engine/harvest.ts'
import { contextFor, NEW_ROOM_OPTIONS, pendingOf, type GameState } from '../rules.ts'
import { arrange, newGame, play, simplestMove, testRandom, withoutTimestamps } from '../testing.ts'
import type { GameOptions } from '../types.ts'

/** Plays on with the computer player in `seats` and the test bot in the others, until the end or `until`. */
function playOn(start: GameState, seats: string[], seed: number, until: (s: GameState) => boolean = () => false): GameState {
  const random = testRandom(seed)
  let s = start
  for (let i = 0; i < 6000 && s.status === 'active' && !until(s); i++) {
    const player = pendingOf(s.game)[0]
    s = play(s, seats.includes(player) ? chooseMove(s, player) : simplestMove(s, seed), random)
  }
  return s
}

const room = (players: number, seed: number, options: Partial<GameOptions>) => newGame({ players, seed, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, ...options } })

describe('the computer player', () => {
  it('plays a whole game against itself with the options of a new room, and the game replays', { timeout: 180_000 }, () => {
    const start = room(3, 2, { endAfterTurn: 6 })
    const end = playOn(start, start.turnOrder, 2)
    expect(end.status).toBe('completed')
    expect(withoutTimestamps(replayActions(start, end.actionHistory))).toEqual(withoutTimestamps(end))
  })

  it('finds a move at every step the optional rules add', { timeout: 180_000 }, () => {
    const every: Partial<GameOptions> = { endAfterTurn: 4, totalHistory: true, redemption: true, enhancedStart: true, enhancedPlay: true, takeThat: 'on', cadencedProgress: true, hocking: true }
    const start = room(2, 3, every)
    expect(playOn(start, start.turnOrder, 3).status).toBe('completed')
  })

  // Over three games together: the cards and the dice can lose it any one of them (seed 4 does).
  it('earns more glory than the test bot', { timeout: 180_000 }, () => {
    const ends = [3, 4, 5].map((seed) => playOn(room(3, seed, { endAfterTurn: 9 }), ['p2'], seed))
    const glory = (p: string) => ends.reduce((n, end) => n + end.game.players[p].glory, 0)
    expect(ends.filter((end) => end.winnerPlayerIds?.includes('p2')).length).toBeGreaterThanOrEqual(2)
    expect(glory('p2')).toBeGreaterThan(1.5 * glory('p1'))
    expect(glory('p2')).toBeGreaterThan(1.5 * glory('p3'))
  })

  it('makes the same move in the same position, whatever others hold in hand or have placed face-down', { timeout: 180_000 }, () => {
    const start = room(3, 5, { endAfterTurn: 6 })
    const seen = new Set<string>()
    const random = testRandom(5)
    let s = start
    for (let i = 0; i < 250 && s.status === 'active'; i++) {
      const player = pendingOf(s.game)[0]
      const move = chooseMove(s, player)
      const kind = s.game.reaction ? 'reaction' : s.game.window ? 'window' : s.game.step.kind
      if (player === 'p1' && !seen.has(`${kind}`) && ['markers', 'move', 'build', 'civilise', 'startEmpire', 'trade', 'tradePartner', 'window', 'reaction'].includes(kind)) {
        seen.add(kind)
        const other = arrange(s, (g) => {
          // Other cards, as many as before: how many somebody holds is for all to see.
          const [a, b] = [g.players.p2.hand, g.players.p3.hand]
          const cards = [...b, ...a]
          g.players.p2.hand = cards.slice(0, a.length)
          g.players.p3.hand = cards.slice(a.length)
          for (const m of g.markers) if (m.owner !== 'p1' && !m.flipped && m.face !== 'wild') m.face = 'trade'
        })
        expect(chooseMove(other, player)).toEqual(move)
      }
      s = play(s, move, random)
    }
    expect(seen.size).toBeGreaterThan(4)
  })
})

describe('starting an empire', () => {
  /** A player may start the Phoenicians, whose only start area, Syria, a rival holds with a fort, a city and `garrison` (Lior's game against the computer, 27 Dec 2026). */
  const syria = (garrison: string[]) => {
    const random = testRandom(4)
    let s = room(2, 4, { endAfterTurn: 12 })
    const ready = () => s.game.step.kind === 'startEmpire' && Object.values(s.game.empires).some((e) => e.owner !== pendingOf(s.game)[0])
    for (let i = 0; i < 400 && !ready(); i++) s = play(s, chooseMove(s, pendingOf(s.game)[0]), random)
    const me = pendingOf(s.game)[0]
    const rival = Object.values(s.game.empires).find((e) => e.owner !== me)!
    const area = Object.values(s.game.map.areas).find((a) => a.name === 'Syria')!.id
    const position = arrange(s, (g) => {
      g.players[me].hand = [1009]
      for (const e of Object.values(g.empires)) e.level = 8
      for (const u of Object.values(g.units)) if (u.area === area) delete g.units[u.id]
      garrison.forEach((type, i) => (g.units[`s${i}`] = { id: `s${i}`, empireId: rival.id, type, set: rival.counterSet, area, mp: 0 }))
      Object.assign(g.areas[area], { heldBy: rival.id, city: 1, fort: true })
    })
    return { me, area, s: position }
  }

  it('lands with an army where it has to fight for its land', () => {
    const { s, me, area } = syria(['spear', 'galley', 'galley'])
    const start = chooseMove(s, me)
    expect(start).toMatchObject({ type: 'START_EMPIRE', cardId: 1009 })
    const begun = play(s, start, testRandom(1))
    const id = Object.keys(begun.game.empires).find((e) => !s.game.empires[e])!
    const built = play(begun, chooseMove(begun, me), testRandom(1))
    expect(built.game.empires[id]).toBeDefined()
    expect(Object.values(built.game.units).filter((u) => u.empireId === id && u.area === area).length).toBeGreaterThan(3)
  })

  it('doesn’t start one that would be wiped out', () => {
    const { s, me } = syria(Array.from({ length: 14 }, () => 'spear'))
    expect(chooseMove(s, me)).not.toMatchObject({ type: 'START_EMPIRE' })
  })
})

describe('what a position is worth', () => {
  const midGame = playOn(room(3, 6, { endAfterTurn: 12 }), [], 6, (s) => s.game.turn === 8)

  it('judges each empire close to what a Harvest now would pay it', () => {
    const ctx = contextFor(midGame, null)
    const exact = gloryIncomePlaces(ctx)
    const judged = new Evaluator(ctx, 'p1').harvest(ctx)
    expect(judged.size).toBeGreaterThan(5)
    // The places are blurred, so only near: half a place in each of a card's few categories.
    for (const [id, n] of judged) expect(Math.abs(n - exact.get(id)!.income), `${midGame.game.empires[id].name}: ${n} for ${exact.get(id)!.income}`).toBeLessThan(2.5)
  })

  it('counts glory in hand one for one, and an empire only by what it brings', () => {
    const ctx = contextFor(midGame, null)
    const ev = new Evaluator(ctx, 'p1')
    const now = ev.value(ctx)
    ctx.g.players.p1.glory += 1
    expect(ev.value(ctx) - now).toBeCloseTo(1)
  })

  it('pays places as a Harvest does, a narrow lead a little less than a safe one', () => {
    expect(expectedPlaces(0, [], 3)).toBe(0)
    expect(expectedPlaces(20, [2, 1], 3)).toBeCloseTo(3, 1)
    expect(expectedPlaces(2, [20, 1], 3)).toBeCloseTo(2, 0)
    expect(expectedPlaces(5, [4], 2)).toBeLessThan(expectedPlaces(5, [1], 2))
    expect(expectedPlaces(4, [5], 1)).toBeGreaterThan(expectedPlaces(1, [5], 1))
  })
})
