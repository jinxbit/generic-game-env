// cloneGame (engine/context.ts) copies the chronicle's logs (APPEND_ONLY) as new arrays
// holding the same entries, so an action that changed an entry in place would
// change the state before it too: the previous move, and the view log's
// "before" view. These games freeze every entry of those logs before each
// action, so any handler that writes into one fails here, with a TypeError.

import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { APPEND_ONLY } from '../engine/context.ts'
import type { GameState } from '../rules.ts'
import { newGame, play } from '../testing.ts'
import type { GameOptions } from '../types.ts'

function deepFreeze(value: unknown): void {
  if (value === null || typeof value !== 'object' || Object.isFrozen(value)) return
  Object.freeze(value)
  for (const item of Object.values(value)) deepFreeze(item)
}

function freezeLogs(state: GameState): void {
  for (const k of APPEND_ONLY) for (const entry of (state.game[k] as unknown[] | undefined) ?? []) deepFreeze(entry)
}

const CONFIGS: [string, Partial<GameOptions>][] = [
  ['CE map, every option', { map: 'ce', cardSets: ['ce'], endAfterTurn: 4, pursuit: true, technology: true, neutralKingdoms: true, deusVult: true, marines: true, artefactEffects: true }],
  ['core rules', { endAfterTurn: 3 }],
]

describe('the chronicle logs are append-only', () => {
  for (const [label, options] of CONFIGS) {
    it(`no action changes a logged entry (${label})`, () => {
      let s = newGame({ players: 4, options, hiddenInformationEnabled: true, seed: 5 })
      for (let i = 0; i < 3000 && s.status === 'active'; i++) {
        freezeLogs(s)
        s = play(s, simplestMove(s, 5), 5000 + i)
      }
      expect(s.status).toBe('completed')
      expect(s.game.chronicle.length).toBeGreaterThan(3)
    })
  }

  it('an action never shares the previous state’s log arrays', () => {
    const s = newGame({ players: 3, options: { endAfterTurn: 2 }, seed: 2 })
    const next = play(s, simplestMove(s, 2), 9)
    for (const k of APPEND_ONLY) if (Array.isArray(s.game[k])) expect(next.game[k]).not.toBe(s.game[k])
  })
})
