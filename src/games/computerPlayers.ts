// The computer players of this deployment's games, keyed by game id: a game
// listed here offers "Add computer player" in the lobby of a hotseat room
// (LobbyPage.tsx). Browser-only, like ./ui.ts, and downloaded only by a room
// that seats one.
//
// To give a game a computer player, or to replace one, export such a function
// from its package and point the loader at it. It must be deterministic for
// the same state and seed, and always return an action the rules accept.
// Nothing else knows how it thinks.

import type { Action, GameState } from '@game-platform/sdk'

export type ChooseMove = (state: GameState, playerId: string, seed: number) => Action

const LOADERS: Record<string, () => Promise<ChooseMove>> = {
  'seven-ages': async () => (await import('@game-platform/seven-ages/ai')).chooseWithCare as ChooseMove,
}

export function hasComputerPlayer(gameType: string): boolean {
  return Object.hasOwn(LOADERS, gameType)
}

export async function loadComputerPlayer(gameType: string): Promise<ChooseMove> {
  if (!hasComputerPlayer(gameType)) throw new Error(`${gameType} has no computer player on this site.`)
  return LOADERS[gameType]()
}
