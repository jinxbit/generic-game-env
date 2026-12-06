// Is this action legal right now? The rules answer, not the view: the action
// is dry-run through the game's own applyAction on the current state (with a
// throwaway random source), and the answer is cached per state object, so the
// Orders panel can offer only buttons that would be accepted — a level the
// trade can't reach, a glory purchase the treasury can't pay — and fade or
// hide the rest.

import { createRandom } from '@game-platform/sdk'
import { gameDefinition, type GameState } from '../rules.ts'
import type { GameAction } from '../types.ts'

const cache = new WeakMap<GameState, Map<string, string | null>>()

/** Null when the rules accept the action; otherwise why not. */
export function problem(state: GameState, action: GameAction): string | null {
  let seen = cache.get(state)
  if (!seen) cache.set(state, (seen = new Map()))
  const key = JSON.stringify(action)
  const hit = seen.get(key)
  if (hit !== undefined) return hit
  let why: string | null
  try {
    const r = gameDefinition.applyAction(state, action, createRandom('ui-probe', state.actionHistory.length))
    why = r.ok ? null : (r.error ?? 'not allowed')
  } catch (e) {
    why = (e as Error).message || 'not allowed'
  }
  seen.set(key, why)
  return why
}

export function legal(state: GameState, action: GameAction): boolean {
  return problem(state, action) === null
}
