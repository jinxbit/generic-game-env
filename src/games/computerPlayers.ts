// The computer players of this deployment's games, keyed by game id: a game
// listed here offers "Add computer player" in the lobby of a hotseat room
// (LobbyPage.tsx). Browser-only, like ./ui.ts, and downloaded only by a room
// that seats one.
//
// To give a game a computer player, or to replace one, export such a function
// from its package and point the loader at it. It must be deterministic for
// the same state and seed, and always return an action the rules accept.
// Nothing else knows how it thinks. One that thinks for seconds can also say
// how to split that up (`thinking`): the site then spreads the pieces over the
// device's cores (src/lib/computerPlayers.ts).

import type { Action, GameState } from '@game-platform/sdk'

export type ChooseMove = (state: GameState, playerId: string, seed: number) => Action

export interface ComputerPlayer {
  choose: ChooseMove
  /** The same choice in rounds of pieces, plain data that don't need each other: each is worked out with `piece`, anywhere and in any order, and the results given back in the order asked. */
  thinking?: (state: GameState, playerId: string, seed: number) => Generator<unknown[], Action, unknown[]>
  piece?: (state: GameState, playerId: string, piece: unknown, seed: number) => unknown
  /** How much it has thought since it was loaded, by what it counts, such as positions weighed. Only ever goes up. */
  tally?: Record<string, number>
}

const LOADERS: Record<string, () => Promise<ComputerPlayer>> = {
  'seven-ages': async () => {
    const { chooseWithCare, tally, thinking, thinkPiece } = await import('@game-platform/seven-ages/ai')
    return { choose: chooseWithCare, thinking, piece: thinkPiece, tally } as ComputerPlayer
  },
}

export function hasComputerPlayer(gameType: string): boolean {
  return Object.hasOwn(LOADERS, gameType)
}

export async function loadComputerPlayer(gameType: string): Promise<ComputerPlayer> {
  if (!hasComputerPlayer(gameType)) throw new Error(`${gameType} has no computer player on this site.`)
  return LOADERS[gameType]()
}
