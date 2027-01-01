// Playing the turn out before placing markers (ai/rehearse.ts): it keeps to
// what a player may know, comes out the same each time, and tells why.

import { describe, expect, it } from 'vitest'
import { chooseMove, chooseWithCare, explain, markerPlans, thinking, thinkPiece, tuned } from '../ai/player.ts'
import { armyInWait, alsoPlacing, contenders, guess, imagined, rehearsals, rehearse, type Rehearsal } from '../ai/rehearse.ts'
import { NEW_ROOM_OPTIONS, pendingOf, type GameState } from '../rules.ts'
import { arrange, newGame, play, testRandom } from '../testing.ts'

/** A game of computer players at the markers of a turn, `me` still to choose. */
function atMarkers(turn: number, me: string, placed: number): GameState {
  const random = testRandom(5)
  let s = newGame({ players: 3, seed: 5, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, totalHistory: true, maxEmpires: 3 } })
  for (let i = 0; i < 3000; i++) {
    const others = pendingOf(s.game).filter((p) => p !== me)
    const choosing = s.game.turn === turn && s.game.step.kind === 'markers'
    if (choosing && others.length <= 2 - placed) return s
    const who = choosing ? others[0] : pendingOf(s.game)[0]
    s = play(s, chooseMove(s, who), random)
  }
  throw new Error('never came there')
}

describe('playing the turn out before placing markers', () => {
  it('sees no other hand, deck order or marker put down: other ones make no difference', { timeout: 180_000 }, () => {
    const s = atMarkers(3, 'p1', 1)
    const other = arrange(s, (g) => {
      const [a, b] = ['p2', 'p3'].map((p) => g.players[p].hand)
      const n = Math.min(a.length, b.length)
      ;[g.players.p2.hand, g.players.p3.hand] = [[...b.slice(0, n), ...a.slice(n)], [...a.slice(0, n), ...b.slice(n)]]
      for (const m of g.markers) if (m.owner !== 'p1' && !m.flipped) m.face = m.face === 'destiny' ? 'trade' : 'destiny'
    })
    expect(other.game.players.p2.hand).not.toEqual(s.game.players.p2.hand)
    expect(other.game.markers).not.toEqual(s.game.markers)
    expect(seenBy(imagined(other, 'p1', 9))).toEqual(seenBy(imagined(s, 'p1', 9)))
    const seen = imagined(s, 'p1', 9)
    expect(seen.game.players.p1.hand).toEqual(s.game.players.p1.hand)
    expect(seen.game.players.p2.hand).toHaveLength(s.game.players.p2.hand.length)
    expect(seen.game.markers.filter((m) => m.owner !== 'p1' && !m.flipped)).toEqual([])
    expect(pendingOf(seen.game).sort()).toEqual(['p1', 'p2', 'p3'])
  })

  it('takes one of its own best plans, the same each time, and leaves the position alone', { timeout: 180_000 }, () => {
    const s = atMarkers(3, 'p1', 0)
    const before = structuredClone(s)
    const plans = markerPlans(s, 'p1')
    expect(plans.length).toBeGreaterThan(1)
    expect(plans[0].action).toEqual(chooseMove(s, 'p1'))
    const quick = tuned({ rehearse: 1 }, () => chooseWithCare(s, 'p1'))
    expect(plans.map((x) => x.action)).toContainEqual(quick)
    expect(tuned({ rehearse: 1 }, () => chooseWithCare(s, 'p1'))).toEqual(quick)
    expect(s).toEqual(before)
    expect(tuned({ rehearse: 0 }, () => chooseWithCare(s, 'p1'))).toEqual(plans[0].action)
  })

  it('tells of a plan it took over its first judgement', { timeout: 180_000 }, () => {
    // The first turn with two plans close enough to be played out.
    const found = [2, 3, 4, 5, 6].map((turn) => atMarkers(turn, 'p1', 0)).find((x) => contenders(markerPlans(x, 'p1')).length > 1)
    expect(found).toBeDefined()
    const s = found!
    const [first, second] = markerPlans(s, 'p1')
    const why = explain(s, 'p1', second.action)
    expect(why.same).toBe(true)
    expect(why.said.join(' ')).toContain('played the turn out')
    expect(explain(s, 'p1', first.action).said.join(' ')).not.toContain('played the turn out')
  })

  it('goes on without a plan that can’t be carried out', { timeout: 180_000 }, () => {
    const s = atMarkers(2, 'p1', 0)
    const [first] = markerPlans(s, 'p1')
    const broken = { total: first.total + 1, action: { ...first.action, placements: [] } as never }
    tuned({ rehearse: 1 }, () => {
      const plays = rehearsals([broken, first])
      const asked = plays.next().value as Parameters<typeof rehearse>[2][]
      expect(asked).toHaveLength(2)
      expect(plays.next(asked.map((x) => rehearse(s, 'p1', x, chooseMove)))).toEqual({ done: true, value: first.action })
    })
  })

  it('thinks what is the same for two plans only once, and as it would for one alone', { timeout: 180_000 }, () => {
    const s = atMarkers(4, 'p1', 0)
    const others = alsoPlacing(s, 'p1')
    expect(others.length).toBeGreaterThan(0)
    tuned({ rehearse: 1 }, () => {
      let asked = 0
      const choose: typeof chooseMove = (...at) => (asked++, chooseMove(...at))
      const plays = markerPlans(s, 'p1').slice(0, 2).map(({ action }): Rehearsal => ({ kind: 'rehearsal', action, deal: 0 }))
      const play = (at: GameState, x: Rehearsal) => {
        asked = 0
        return { worth: rehearse(at, 'p1', x, choose), asked }
      }
      // Each in a position of its own, as in a worker that has played nothing else.
      const alone = plays.map((x) => play(structuredClone(s), x))
      const together = plays.map((x) => play(s, x))
      expect(together.map((x) => x.worth)).toEqual(alone.map((x) => x.worth))
      expect(together[1].asked).toBeLessThan(alone[1].asked)
      const placed = Object.fromEntries(others.map((who) => [who, guess(structuredClone(s), 'p1', { kind: 'guess', who, deal: 0 }, chooseMove)]))
      expect(play(structuredClone(s), { ...plays[1], others: placed }).worth).toBe(alone[1].worth)
    })
  })

  it('places its markers alike when each action is tried by another worker', { timeout: 180_000 }, () => {
    const s = atMarkers(4, 'p1', 0)
    // Without the turn played out afterwards, which has a test of its own below.
    tuned({ rehearse: 0 }, () => {
      const thoughts = thinking(s, 'p1')
      const asked = thoughts.next([])
      if (asked.done) throw new Error('It asked for nothing.')
      expect(asked.value.length).toBeGreaterThan(3)
      expect(asked.value.every((x) => x.kind === 'look')).toBe(true)
      // Each in a copy of its own; one that couldn't be thought about is tried again where the markers are shared out.
      const results = asked.value.map((piece, i) => (i === 1 ? null : structuredClone(thinkPiece(structuredClone(s), 'p1', structuredClone(piece)))))
      expect(thoughts.next(results)).toEqual({ done: true, value: chooseMove(s, 'p1') })
    })
  })

  it('comes to the same move when its thinking is spread out, in whatever order', { timeout: 180_000 }, () => {
    const s = atMarkers(4, 'p1', 0)
    tuned({ rehearse: 2, plans: 1 }, () => {
      const thoughts = thinking(s, 'p1')
      let x = thoughts.next([])
      const rounds: number[] = []
      while (!x.done) {
        const pieces = x.value
        rounds.push(pieces.length)
        // As another worker would get them: copies, the last first.
        const results = pieces.map(() => null as unknown)
        for (let i = pieces.length - 1; i >= 0; i--) results[i] = structuredClone(thinkPiece(structuredClone(s), 'p1', structuredClone(pieces[i])))
        x = thoughts.next(results)
      }
      expect(rounds.length).toBeGreaterThan(0)
      expect(x.value).toEqual(chooseWithCare(s, 'p1'))
    })
  })

  it('plays the turn out before a march as well, knowing no marker and no hand of the others', { timeout: 180_000 }, () => {
    /** The first march with an army of somebody else's near that may still march in the same turn: only then is it played out. The seed is one where that march has two plans close enough to compare. */
    const random = testRandom(5)
    let s = newGame({ players: 3, seed: 7, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, totalHistory: true, maxEmpires: 3 } })
    for (let i = 0; i < 3000 && !(s.game.turn >= 2 && s.game.step.kind === 'move' && armyInWait(s, s.game.step.player)); i++) {
      const who = pendingOf(s.game)[0]
      s = play(s, chooseMove(s, who), random)
    }
    const { step } = s.game
    if (step.kind !== 'move') throw new Error('no march')
    const me = step.player
    const other = arrange(s, (g) => {
      for (const m of g.markers) if (m.owner !== me && !m.flipped) m.face = m.face === 'destiny' ? 'civilise' : 'destiny'
      const [a, b] = Object.keys(g.players).filter((p) => p !== me)
      const n = Math.min(g.players[a].hand.length, g.players[b].hand.length)
      const [x, y] = [g.players[a].hand, g.players[b].hand]
      ;[g.players[a].hand, g.players[b].hand] = [[...y.slice(0, n), ...x.slice(n)], [...x.slice(0, n), ...y.slice(n)]]
    })
    tuned({ marches: 1 }, () => {
      const asked = [s, other].map((x) => thinking(x, me).next([]).value as Rehearsal[])
      expect(asked[0].length).toBeGreaterThan(1)
      expect(asked[1]).toEqual(asked[0])
      const worth = [s, other].map((x) => asked[0].slice(0, 2).map((piece) => thinkPiece(x, me, piece)))
      expect(worth[0].every((x) => Number.isFinite(x))).toBe(true)
      expect(worth[1]).toEqual(worth[0])
      expect(asked[0].map((x) => x.action)).toContainEqual(chooseWithCare(s, me))
    })
  })
})

/** The hands and markers, which are all that was changed. */
const seenBy = (s: GameState) => ({ hands: Object.fromEntries(Object.entries(s.game.players).map(([p, x]) => [p, x.hand])), markers: s.game.markers })
