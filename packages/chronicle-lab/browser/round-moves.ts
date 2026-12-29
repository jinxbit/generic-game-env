// Stands between `playGame` and the computer player in a round's web worker (see `tree` in build-round.mjs): it tells
// the page every move as it is chosen, and gives back the moves a broken-off game had already chosen. Applying those
// takes seconds where thinking of them took many minutes, and the game goes on exactly as it would have.
import { chooseWithCare as choose } from '@game-platform/seven-ages/training'

export * from '@game-platform/seven-ages/training'

type Move = ReturnType<typeof choose>

/** Left out: a round is played for its result, and working out the reasons for the lab's Watch page about doubles the
 * time. The lab can still ask for them afterwards. */
export const explain = () => null

export const moves: { known: Move[]; count: number; tell: (move: Move, count: number, turn: number) => void } = { known: [], count: 0, tell: () => {} }

export const chooseWithCare: typeof choose = (state, ...rest) => {
  const known = moves.known[moves.count]
  const move = known ?? choose(state, ...rest)
  moves.count++
  if (!known) moves.tell(move, moves.count, state.game.turn)
  return move
}
