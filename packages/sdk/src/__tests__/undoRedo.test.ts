import { describe, expect, it } from 'vitest'
import { buildGameLog, buildGameLogFrom } from '../gameLog'
import { resolveHistory, undoStepsTo } from '../historyFold'
import { applyRedoAction, applyUndoAction } from '../undoRedo'
import { act, asGame, newGame, pick, type GameState } from './helpers'

function undo(genesis: GameState, state: GameState, playerId: string | null = 'p1'): GameState {
  const result = applyUndoAction(genesis, state, playerId)
  if (!result.ok) throw new Error(result.error)
  return asGame(result.state)
}

function redo(genesis: GameState, state: GameState, playerId: string | null = 'p1'): GameState {
  const result = applyRedoAction(genesis, state, playerId)
  if (!result.ok) throw new Error(result.error)
  return asGame(result.state)
}

/** Everything but the log, which undo/redo only ever append to. */
function gameplay(state: GameState): Omit<GameState, 'actionHistory'> {
  const { actionHistory, ...rest } = state
  void actionHistory
  return rest
}

describe('applyUndoAction', () => {
  it('refuses when there is nothing to undo', () => {
    const genesis = newGame()
    expect(applyUndoAction(genesis, genesis, 'p1')).toEqual({ ok: false, error: 'Nothing left to undo.' })
  })

  it('reverts the last entry, appending an UNDO_ACTION rather than removing anything', () => {
    const genesis = newGame({ players: 3 })
    const picked = pick(genesis, 'p1', 3)

    const undone = undo(genesis, picked)

    expect(gameplay(undone)).toEqual(gameplay(genesis))
    expect(undone.actionHistory).toHaveLength(2)
    expect(undone.actionHistory[0]).toBe(picked.actionHistory[0])
    expect(undone.actionHistory[1]).toMatchObject({ action: { type: 'UNDO_ACTION', playerId: 'p1' }, turn: 1 })
  })

  it('accepts a null playerId (nobody in particular acting)', () => {
    const genesis = newGame()
    const undone = undo(genesis, pick(genesis, 'p1', 3), null)
    expect(undone.actionHistory[1].action).toEqual({ type: 'UNDO_ACTION', playerId: null })
  })

  it('reopens a resolved round', () => {
    const genesis = newGame()
    const resolved = pick(pick(genesis, 'p1', 1), 'p2', 2)
    expect(resolved.turn).toBe(2)

    const undone = undo(genesis, resolved)

    expect(undone.turn).toBe(1)
    expect(undone.game.rounds).toEqual([])
    expect(undone.game.picks).toEqual({ p1: 1, p2: null })
    expect(undone.pendingPlayerIds).toEqual(['p2'])
    // Stamped with the turn the undo was submitted in.
    expect(undone.actionHistory[2].turn).toBe(2)
  })

  it('un-eliminates a player whose concede is undone', () => {
    const genesis = newGame({ players: 3 })
    const undone = undo(genesis, act(genesis, { type: 'CONCEDE', playerId: 'p2' }))
    expect(undone.players[1].eliminated).toBe(false)
    expect(undone.turnOrder).toEqual(['p1', 'p2', 'p3'])
  })

  it('reopens a finished game', () => {
    const genesis = newGame()
    const undone = undo(genesis, act(genesis, { type: 'CONCEDE', playerId: 'p2' }))
    expect(undone.status).toBe('active')
    expect(undone.winnerPlayerIds).toEqual([])
  })

  it('undoes one entry per call, in reverse order', () => {
    const genesis = newGame({ players: 3 })
    const one = pick(genesis, 'p1', 3)
    const two = pick(one, 'p2', 4)

    const back1 = undo(genesis, two)
    expect(gameplay(back1)).toEqual(gameplay(one))
    const back2 = undo(genesis, back1)
    expect(gameplay(back2)).toEqual(gameplay(genesis))
    expect(applyUndoAction(genesis, back2, 'p1').ok).toBe(false)
  })
})

describe('applyRedoAction', () => {
  it('refuses when there is nothing to redo', () => {
    const genesis = newGame()
    expect(applyRedoAction(genesis, pick(genesis, 'p1', 3), 'p1')).toEqual({ ok: false, error: 'Nothing left to redo.' })
  })

  it('re-applies the most recently undone entry', () => {
    const genesis = newGame({ players: 3 })
    const picked = pick(genesis, 'p1', 3)

    const redone = redo(genesis, undo(genesis, picked))

    expect(gameplay(redone)).toEqual(gameplay(picked))
    expect(redone.actionHistory.map((entry) => entry.action.type)).toEqual(['PICK_NUMBER', 'UNDO_ACTION', 'REDO_ACTION'])
    expect(resolveHistory(redone.actionHistory).canRedo).toBe(false)
  })

  it('has nothing to redo once a new action branches off an undo', () => {
    const genesis = newGame({ players: 3 })
    const branched = pick(undo(genesis, pick(genesis, 'p1', 3)), 'p1', 5)

    expect(branched.game.picks.p1).toBe(5)
    expect(applyRedoAction(genesis, branched, 'p1')).toEqual({ ok: false, error: 'Nothing left to redo.' })
  })
})

describe('an undo to an earlier point of the log', () => {
  const genesis = newGame({ players: 3 })
  const first = pick(genesis, 'p1', 3)
  const third = pick(pick(first, 'p2', 4), 'p3', 5)

  it('takes back every move from there on as one entry, and says so', () => {
    const steps = undoStepsTo(third.actionHistory, 1)
    expect(steps).toBe(2)
    const back = applyUndoAction(genesis, third, 'p1', undefined, steps)
    if (!back.ok) throw new Error(back.error)
    expect(gameplay(asGame(back.state))).toEqual(gameplay(first))
    expect(back.state.actionHistory).toHaveLength(4)
    expect(back.state.actionHistory[3].action).toEqual({ type: 'UNDO_ACTION', playerId: 'p1', steps: 2 })
    expect(buildGameLog(genesis, back.state.actionHistory).at(-1)?.message).toBe('{player} undid the last 2 actions.')
    // Redo brings them back one at a time.
    expect(asGame(redo(genesis, asGame(back.state))).game.picks.p2).toBe(4)
  })

  it('counts only moves still in effect', () => {
    const undone = undo(genesis, third)
    expect(undoStepsTo(undone.actionHistory, 0)).toBe(2)
    expect(undoStepsTo(undone.actionHistory, 2)).toBe(0)
    expect(undoStepsTo(undo(genesis, undo(genesis, undone)).actionHistory, 0)).toBe(0)
  })

  it('counts a move a Redo brought back, and finds no way to a point played over since', () => {
    // [p1's, p2's, UNDO, REDO, p3's]
    const redone = pick(redo(genesis, undo(genesis, pick(first, 'p2', 4))), 'p3', 5)
    expect(undoStepsTo(redone.actionHistory, 3)).toBe(2)
    expect(undoStepsTo(redone.actionHistory, 4)).toBe(1)
    // [p1's, p2's 4, UNDO, p2's 5]
    const replaced = pick(undo(genesis, pick(first, 'p2', 4)), 'p2', 5)
    expect(undoStepsTo(replaced.actionHistory, 2)).toBe(0)
    expect(undoStepsTo(replaced.actionHistory, 3)).toBe(1)
  })
})

describe('the log of a game with a move that can no longer be replayed', () => {
  // As when the room's settings were changed after it: here a pick that was never allowed.
  const genesis = newGame({ players: 3 })
  const first = pick(genesis, 'p1', 3)
  const entry = (action: object, i: number) => ({ action, turn: 1, timestamp: `x${i}` }) as unknown as GameState['actionHistory'][number]
  const refused = entry({ type: 'PICK', playerId: 'p2', number: 99 }, 1)
  const undone = entry({ type: 'UNDO_ACTION', playerId: 'p2' }, 2)
  const redone = entry({ type: 'REDO_ACTION', playerId: 'p2' }, 3)
  const next = entry(pick(first, 'p2', 4).actionHistory[1].action, 4)

  it('goes on past it once it was taken back', () => {
    for (const between of [[undone], [undone, redone, undone]]) {
      const history = [...first.actionHistory, refused, ...between, next]
      const log = buildGameLogFrom(genesis, history)
      expect(log.ok).toBe(true)
      expect(log.events[1].message).toBe('{player} made a move that was taken back.')
      expect(asGame(log.state).game.picks).toMatchObject({ p1: 3, p2: 4 })
      expect(log.events.at(-1)!.entryIndex).toBe(history.length - 1)
    }
  })

  it('stops at it while it is in effect', () => {
    expect(buildGameLogFrom(genesis, [...first.actionHistory, refused])).toMatchObject({ ok: false, state: { actionHistory: first.actionHistory } })
    expect(buildGameLogFrom(genesis, [...first.actionHistory, refused, undone, redone]).ok).toBe(false)
  })
})

it('tells an undo across an admin mode switch from the state without the undone move', () => {
  const genesis = newGame({ players: 3 })
  const switched = act(pick(pick(genesis, 'p1', 3), 'p2', 4), { type: 'SET_ADMIN_MODE', playerId: 'p1', enabled: true })
  const undone = undo(genesis, switched)
  const log = buildGameLogFrom(genesis, undone.actionHistory)
  expect(log.ok).toBe(true)
  expect(gameplay(asGame(log.state))).toEqual(gameplay(undone))
  expect(asGame(log.state).game.picks.p2).toBeNull()
})
