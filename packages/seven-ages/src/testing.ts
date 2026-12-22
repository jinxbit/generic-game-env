// Test helpers for 7 Ages — this package's `testing` entry point. Used by the
// rules tests (src/__tests__) and handy in a REPL: build a game, arrange a
// position, play actions, or let `simplestMove` play a whole game.

import { createNewGame, registerGame, type PlayMode, type Uint32Source } from '@game-platform/sdk'
import { act, seatPlayers } from '@game-platform/sdk/testing'
import { gameDefinition, withEnvelope, type GameState } from './rules.ts'
import type { GameAction, GameData, GameOptions } from './types.ts'

export { act, withoutTimestamps } from '@game-platform/sdk/testing'

/** A deterministic stream for tests (an LCG) — never used by the rules themselves. */
export function testRandom(seed = 1): Uint32Source {
  let x = seed >>> 0 || 1
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0
    return x
  }
}

/** A fresh genesis with players p1..pN (default 4), default options plus `options`. */
export function newGame(params: { players?: number; rulesVersion?: number; playMode?: PlayMode; options?: Partial<GameOptions>; hiddenInformationEnabled?: boolean; seed?: number; assets?: Record<string, unknown> } = {}): GameState {
  registerGame(gameDefinition)
  return createNewGame({
    gameId: 'game_1',
    gameType: gameDefinition.id,
    rulesVersion: params.rulesVersion,
    playMode: params.playMode ?? 'live',
    hiddenInformationEnabled: params.hiddenInformationEnabled,
    options: params.options,
    assets: params.assets,
    players: seatPlayers(params.players ?? 4),
    setupRandom: testRandom(params.seed ?? 1),
  }) as GameState
}

/** A game started from a focus-group scenario (scenarios.ts). */
export function scenarioGame(scenario: string, params: { players?: number; options?: Partial<GameOptions>; seed?: number } = {}): GameState {
  return newGame({ ...params, options: { ...params.options, scenario } })
}

/** applyAction, throwing on rejection; `random` is a seed or a source. */
export function play(state: GameState, action: GameAction, random: number | Uint32Source = 7): GameState {
  return act(state, action, { random: typeof random === 'number' ? testRandom(random) : random })
}

/** Like `play`, but returns the rejection message (or null if it was accepted). */
export function rejection(state: GameState, action: GameAction): string | null {
  try {
    play(state, action)
    return null
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

/** Arranges a position without logging an action: edits a copy of the game, then recomputes the envelope. */
export function arrange(state: GameState, edit: (game: GameData) => void): GameState {
  const game = JSON.parse(JSON.stringify(state.game)) as GameData
  edit(game)
  return withEnvelope(state, game)
}

/** Empire id by name (tests read better with names). */
export function empireNamed(state: GameState, name: string): string {
  const e = Object.values(state.game.empires).find((x) => x.name === name)
  if (!e) throw new Error(`No empire called ${name}.`)
  return e.id
}

/**
 * A simple, always-legal action for someone who may act: passes where it
 * can, places markers in a fixed pattern, and ends every open-ended step.
 * Used by the fuzz test to play whole games.
 */
export { simplestMove } from './bots.ts'
