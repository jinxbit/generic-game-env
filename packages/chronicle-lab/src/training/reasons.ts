// The reasons of games that were played before a game noted them itself, worked
// out ahead of anybody looking: `npm run train -- reasons <round>`. The page
// would do the same a move at a time (../../ui/thoughts.ts), with a wait at each.
import { gunzipSync } from 'node:zlib'
import { applyLoggedAction, type LoggedAction } from '@game-platform/sdk'
import { explainAgain } from '@game-platform/seven-ages/training'
import type { GameAction, PlayerId } from '@game-platform/seven-ages/why'
import { settled } from './begin.ts'
import { genesisOf } from '../../ui/replay.ts'
import { ROUTINE } from './routine.ts'
import { trainingDir } from './store.ts'
import { keepThoughts, readThoughts, type KeptThought } from './thoughts.ts'
import { trainingGame } from './view.ts'

/** Of one game; how many were worked out, and how many of those by another version of the AI than played. */
export function reasonsOf(round: string, n: number, dir = trainingDir()): { asked: number; other: number } {
  const data = trainingGame(round, n, dir)
  const have = readThoughts(round, n, data.at, dir)
  const found: Record<number, KeptThought> = {}
  const log = JSON.parse(gunzipSync(Buffer.from(data.log, 'base64')).toString()) as LoggedAction[]
  let state = genesisOf(data)
  for (const [i, entry] of log.entries()) {
    const made = entry.action as unknown as GameAction
    const seat = Number(String(made.playerId ?? '').slice(1)) - 1
    if (seat >= 0 && !have[i] && !ROUTINE.has(made.type) && !data.outside?.includes(seat)) {
      const { action: _, ...thought } = explainAgain(state, made.playerId as PlayerId, made, data.numbers[seat] ?? {})
      found[i] = thought
    }
    const next = applyLoggedAction(state, entry)
    // Played by other rules than these: what came before still holds.
    if (!next.ok) break
    state = settled(next.state as typeof state, data.options)
  }
  keepThoughts(round, n, data.at, found, dir)
  return { asked: Object.keys(found).length, other: Object.values(found).filter((x) => !x.same).length }
}
