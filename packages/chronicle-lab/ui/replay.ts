// Playing a kept training game back in the page: the game it began from and
// each move on it. Shared by the board (./watch.tsx) and the page of what each
// action did to the glory (./GloryScreen.tsx).
import { applyLoggedAction, findGameDefinition, registerGame, type LoggedAction } from '@game-platform/sdk'
import * as rules from '@game-platform/seven-ages/rules'
import { NEW_ROOM_OPTIONS, type GameState } from '@game-platform/seven-ages/rules'
import { newGame } from '@game-platform/seven-ages/testing'
import type { WatchData } from '../src/training/view.ts'

// A game kept from before a change of the rules is played back by the rules it was played with.
for (const [name, d] of Object.entries(rules)) if (/^gameDefinition(V\d+)?$/.test(name)) {
  const known = d as typeof rules.gameDefinition
  if (!findGameDefinition(known.id, known.rulesVersion)) registerGame(known)
}

export async function ungzip(b64: string): Promise<LoggedAction[]> {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
  return JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text()) as LoggedAction[]
}

export const genesisOf = (d: WatchData): GameState => {
  const state = newGame({ players: d.players, seed: d.seed, rulesVersion: d.rulesVersion, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, ...d.options, endAfterTurn: d.turns } })
  return d.names ? { ...state, players: state.players.map((p, i) => ({ ...p, displayName: d.names![i] ?? p.displayName })) } : state
}

/** The game after each of its moves, from before the first; `stopped` is the move these rules refuse, if any. `rest` gives the page a breath. */
export async function replay(d: WatchData, rest: (done: number) => Promise<void>): Promise<{ states: GameState[]; stopped: number | null }> {
  const log = await ungzip(d.log)
  const states = [genesisOf(d)]
  for (const [i, entry] of log.entries()) {
    const result = applyLoggedAction(states[i], entry)
    if (!result.ok) return { states, stopped: i }
    states.push(result.state as GameState)
    if (i % 10 === 9) await rest(i / log.length)
  }
  return { states, stopped: null }
}
