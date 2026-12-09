// The recorded Ancient Citadel game (fixtures/annals-game.json) with its
// complete annals, turns 1 to 5 in the round 5 voice (fixtures/annals-full:
// the entries and the ledger the annals passes wrote, turn by turn, on
// 9 Dec 2026). Shared by the tests that work on annals already written.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { decodeGameStateExport } from '../../../../src/lib/gameStateExport.ts'
import type { GameState } from '../rules.ts'

const FIX = resolve(process.cwd(), 'packages/seven-ages/src/__tests__/fixtures')
export const FULL_ANNALS_GAME = `${FIX}/annals-game.json`

/** The recorded game with its complete annals (turns 1-5). */
export async function fullAnnalsState(): Promise<GameState> {
  const { gameState } = await decodeGameStateExport(readFileSync(FULL_ANNALS_GAME, 'utf8'))
  const s = gameState as unknown as GameState
  const annals = JSON.parse(readFileSync(`${FIX}/annals-full/annals.json`, 'utf8'))
  return { ...s, game: { ...s.game, annals, annalsLedger: readFileSync(`${FIX}/annals-full/ledger.md`, 'utf8'), annalsThroughEvent: s.game.chronicle.filter((e) => e.turn <= Math.max(...annals.map((a: { turn: number }) => a.turn))).at(-1)!.seq } }
}
