// Which empire the computer player starts: by what its first action would
// bring too, where that is what the empire is good for (ai/plans.ts rankStarts).

import { expect, it } from 'vitest'
import { chooseMove, tuned } from '../ai/player.ts'
import { ALL_CARDS } from '../data/cards/index.ts'
import { NEW_ROOM_OPTIONS, pendingOf } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'

const cardOf = (name: RegExp) => ALL_CARDS.find((c) => name.test(c.empire.name))!.id

it('starts Israel & Judah rather than the Assyrians once it looks one action ahead', () => {
  let s = newGame({ players: 5, seed: 32, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, totalHistory: true, maxEmpires: 3, endAfterTurn: 12 } })
  for (let i = 0; s.game.step.kind !== 'startEmpire' && i < 50; i++) s = play(s, chooseMove(s, pendingOf(s.game)[0]), i)
  const [me] = pendingOf(s.game)
  const [assyrians, israel] = [cardOf(/^Assyrians/), cardOf(/Israel/)]
  s = arrange(s, (g) => {
    g.players[me].hand = [assyrians, israel]
  })
  expect(tuned({ firstAction: 0 }, () => chooseMove(s, me))).toMatchObject({ type: 'START_EMPIRE', cardId: assyrians })
  expect(tuned({ firstAction: 1 }, () => chooseMove(s, me))).toMatchObject({ type: 'START_EMPIRE', cardId: israel })
})
