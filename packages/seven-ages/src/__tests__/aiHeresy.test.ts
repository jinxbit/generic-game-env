// A Heresy turns the action of the first of its faithful into a vote. The computer
// player stopped looking ahead at that vote, so every action of every empire of
// that faith seemed worth nothing for a whole turn, and it took all the lost
// levels on itself (ai/player.ts, `outlook` and `atonement`).

import { beforeAll, describe, expect, it } from 'vitest'
import { chooseMove, explain } from '../ai/player.ts'
import { simplestMove } from '../bots.ts'
import { NEW_ROOM_OPTIONS, type GameState } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'

let placing: GameState
beforeAll(() => {
  let s = newGame({ players: 3, seed: 5, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, endAfterTurn: 14 } })
  for (let i = 0; !(s.game.turn >= 6 && s.game.step.kind === 'markers') && i < 4000; i++) s = play(s, simplestMove(s, 5), i)
  placing = arrange(s, (g) => {
    for (const e of Object.values(g.empires)) Object.assign(e, { cardArtefacts: ['islam'], heresy: false, level: 9 })
    Object.assign(Object.values(g.empires)[0], { heresy: true, cardArtefacts: ['islam', 'heresy'] })
  })
}, 60_000)

describe('the computer player and a Heresy', () => {
  it('still tells the actions of its empires apart in the turn of the vote', () => {
    const me = placing.pendingPlayerIds[0]
    const actions = explain(placing, me, chooseMove(placing, me)).choices.filter((c) => c.empireId && c.about === 'Its action this turn')
    expect(actions.length).toBeGreaterThan(0)
    for (const c of actions) expect(c.options.some((o) => !o.text.startsWith('Discard') && Math.abs(o.worth) > 0.01)).toBe(true)
  }, 30_000)

  it('proposes just over half of the levels for its own empire and the rest for a rival', () => {
    const empires = Object.values(placing.game.empires)
    const mine = empires[0]
    const voting = arrange(placing, (g) => {
      g.markers = [
        { id: 'vote', owner: mine.owner, face: 'civilise', empireId: mine.id, flipped: true, usedAs: 'vote' },
        { id: 'later', owner: mine.owner, face: 'destiny', empireId: null, flipped: false, usedAs: null },
      ]
      g.openPrompts.push(999)
      g.step = { kind: 'heresyVote', marker: 'vote', player: mine.owner, prompt: 999, pick: 5, proposal: null, votes: {}, waiting: [mine.owner] }
    })
    const move = chooseMove({ ...voting, pendingPlayerIds: [mine.owner] }, mine.owner)
    if (move.type !== 'HERESY_PROPOSE') throw new Error(move.type)
    const by = (own: boolean) => Object.entries(move.proposal ?? {}).filter(([id]) => (voting.game.empires[id].owner === mine.owner) === own).map(([, n]) => n)
    expect([by(true), by(false)]).toEqual([[3], [2]])
  }, 30_000)
})
