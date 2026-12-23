import { gameDefinition as uniquePick } from '@game-platform/unique-pick/rules'
import { beforeAll, describe, expect, it } from 'vitest'
import { applyAction } from '../applyAction'
import { availableRules, startingRulesVersion } from '../changeRules'
import { createNewGame } from '../createGame'
import { buildGameLog } from '../gameLog'
import type { AnyGameDefinition } from '../gameDefinition'
import { registerGame } from '../registry'
import { replayActions } from '../replay'
import { checkpointFits, replayCheckpointHere } from '../replayCheckpoints'
import { resolveHistory } from '../historyFold'
import { seatPlayers } from '../testing'
import type { GameState } from '../types'
import { applyRedoAction, applyUndoAction } from '../undoRedo'
import { pickAction, withoutTimestamps } from './helpers'

// Unique Pick with rules that show in the state which version played each move:
// every pick is noted with the version it was made under. Version 4 has no way over from older games.
const seen = (s: GameState) => (s.game as { seen?: number[]; adopted?: string[] }).seen ?? []
const version = (rulesVersion: number, extra: object = {}): AnyGameDefinition => ({
  ...(uniquePick as unknown as AnyGameDefinition),
  id: 'test-changing-rules',
  rulesVersion,
  applyAction(state, action, random) {
    const r = uniquePick.applyAction(state as never, action as never, random)
    return r.ok ? { ok: true, state: { ...r.state, game: { ...(r.state.game as object), seen: [...seen(state), rulesVersion] } } as never } : r
  },
  ...extra,
})
const rulesUpdates = {
  from: 1,
  notes: { 2: 'Two.', 3: 'Three.' },
  takesHold: 'at once',
  adopt: (s: GameState, from: number) => ({ ...s, game: { ...(s.game as object), adopted: [...((s.game as { adopted?: string[] }).adopted ?? []), `${from}-${s.rulesVersion}`] } }),
}

beforeAll(() => {
  registerGame(version(1))
  registerGame(version(2, { rulesUpdates }))
  registerGame(version(3, { rulesUpdates }))
  registerGame(version(4))
})

const start = () => createNewGame({ gameId: 'g', gameType: 'test-changing-rules', rulesVersion: 1, playMode: 'live', players: seatPlayers(3) })
const does = (s: GameState, action: Parameters<typeof applyAction>[1]) => {
  const r = applyAction(s, action)
  if (!r.ok) throw new Error(r.error)
  return r.state
}
const change = (rulesVersion: number) => ({ type: 'CHANGE_RULES' as const, playerId: 'p1', rulesVersion })

describe('CHANGE_RULES', () => {
  const genesis = () => start()
  const played = () => {
    let s = does(genesis(), pickAction('p1', 1))
    s = does(s, change(3))
    return does(s, pickAction('p2', 2))
  }

  it('plays, and replays, each move under the rules of its time', () => {
    const s = played()
    expect(s).toMatchObject({ rulesVersion: 3, startRulesVersion: 1, game: { seen: [1, 3], adopted: ['1-3'] } })
    expect(s.actionHistory).toHaveLength(3)
    expect(startingRulesVersion(s)).toBe(1)
    expect(withoutTimestamps(replayActions(genesis(), s.actionHistory) as never)).toEqual(withoutTimestamps(s as never))
  })

  it('is a step of undo and redo: past it, the old rules are back', () => {
    const undo = (s: GameState) => {
      const r = applyUndoAction(genesis(), s, null)
      if (!r.ok) throw new Error(r.error)
      return r.state
    }
    const s = played()
    const before = undo(undo(s))
    expect(before.rulesVersion).toBe(1)
    expect(before.startRulesVersion).toBeUndefined()
    expect(seen(does(before, pickAction('p2', 2)))).toEqual([1, 1])
    const redone = applyRedoAction(genesis(), before, null)
    expect(redone.ok && redone.state.rulesVersion).toBe(3)
  })

  it('goes on from a checkpoint on either side of it', () => {
    const s = played()
    const { effective } = resolveHistory(s.actionHistory)
    for (const n of [1, 2]) {
      const checkpoint = replayCheckpointHere(replayActions(genesis(), effective.slice(0, n)))!
      expect(checkpointFits(checkpoint, effective)).toBe(true)
      expect(replayActions(genesis(), s.actionHistory, { from: checkpoint }).game).toEqual(s.game)
    }
  })

  it('goes only to newer rules the game can take on, while it is being played', () => {
    const s = genesis()
    expect(availableRules(s)).toEqual([{ version: 2, note: 'Two.' }, { version: 3, note: 'Three.' }])
    for (const v of [1, 0, 1.5, 4, 9]) expect(applyAction(s, change(v)).ok).toBe(false)
    expect(applyAction(does(s, change(3)), change(2)).ok).toBe(false)
    const over = { ...s, status: 'completed' as const }
    expect(availableRules(over)).toEqual([])
    expect(applyAction(over, change(2)).ok).toBe(false)
  })

  it('is told in the log, with what each version brought', () => {
    const log = buildGameLog(genesis(), played().actionHistory)
    expect(log.filter((e) => e.entryIndex === 1).map((e) => e.message)).toEqual(['{player} moved the game to rules version 3 (was 1). The new rules count at once.', 'Rules version 2: Two.', 'Rules version 3: Three.'])
  })
})
