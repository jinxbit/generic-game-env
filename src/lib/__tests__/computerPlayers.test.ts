import type { GameState, LoggedAction } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { hasComputerPlayer, loadComputerPlayer } from '../../games/computerPlayers'
import { isComputerPlayer, lastPersonToMove, nextComputerName, redoesOwnMove, stillWanted, undoPastComputers, whoseMove } from '../computerPlayers'

const move = (playerId: string | null, type = 'MOVE', extra: object = {}): LoggedAction => ({ action: { type, playerId, ...extra } }) as unknown as LoggedAction

describe('computer players of a hotseat room', () => {
  it('knows their seats and names the next one', () => {
    expect(isComputerPlayer({ computerPlayers: ['c'] }, 'c')).toBe(true)
    expect(isComputerPlayer({ computerPlayers: ['c'] }, 'a')).toBe(false)
    expect(isComputerPlayer(undefined, 'a')).toBe(false)
    expect(nextComputerName(['Alice'])).toBe('Computer')
    expect(nextComputerName(['computer', 'Computer 2'])).toBe('Computer 3')
  })

  it('takes an Undo back to the last move a person made', () => {
    expect(undoPastComputers([move('a'), move('b'), move('c'), move('c')], ['c'])).toEqual({ from: 1, historyLength: 4 })
    expect(undoPastComputers([move('c'), move('c')], ['c'])).toBeNull()
  })

  it('leaves out moves already undone', () => {
    // b's move and the computer's answer are taken back: the next Undo is of a's.
    expect(undoPastComputers([move('a'), move('b'), move('c'), move('b', 'UNDO_ACTION', { steps: 2 })], ['c'])).toEqual({ from: 0, historyLength: 4 })
  })

  it('knows an undone move of its own from someone else’s', () => {
    const undone = [move('a'), move('c'), move('a', 'UNDO_ACTION', { steps: 2 })]
    expect(redoesOwnMove(undone, 'c')).toBe(false)
    expect(redoesOwnMove([...undone, move('a', 'REDO_ACTION')], 'c')).toBe(true)
    expect(redoesOwnMove([move('a')], 'c')).toBe(false)
  })

  it('keeps the screen with the person who moved last', () => {
    expect(lastPersonToMove([move('a'), move('b'), move('c')], ['c', 'a', 'b'], ['c'])).toBe('b')
    expect(lastPersonToMove([move('c')], ['c', 'a', 'b'], ['c'])).toBe('a')
    expect(lastPersonToMove([], ['c'], ['c'])).toBeNull()
  })

  const at = (pendingPlayerIds: string[], actionHistory: LoggedAction[] = []) => ({ gameId: 'g', status: 'active', pendingPlayerIds, actionHistory }) as unknown as GameState

  it('lets a computer play while a person is still choosing', () => {
    expect(whoseMove(at(['a', 'c', 'b', 'd']), ['c', 'd'])).toEqual({ person: 'a', computer: 'c' })
    expect(whoseMove(at(['c', 'a']), ['c'])).toEqual({ person: 'a', computer: 'c' })
    expect(whoseMove(at(['c']), ['c'])).toEqual({ person: null, computer: 'c' })
    expect(whoseMove(at(['a']), ['c'])).toEqual({ person: 'a', computer: null })
  })

  it('leaves a person’s undone move to be redone, and redoes its own', () => {
    const undone = [move('a'), move('d'), move('a', 'UNDO_ACTION', { steps: 2 })]
    expect(whoseMove(at(['a', 'c', 'd'], undone), ['c', 'd'])).toEqual({ person: 'a', computer: null })
    expect(whoseMove(at(['b', 'c', 'd'], [...undone, move('a', 'REDO_ACTION')]), ['c', 'd'])).toEqual({ person: 'b', computer: 'd' })
    expect(whoseMove(at(['a', 'c', 'd'], [...undone, move('a')]), ['c', 'd'])).toEqual({ person: 'a', computer: 'c' })
    // No person to wait for: it plays on.
    expect(whoseMove(at(['c'], undone), ['c', 'd'])).toEqual({ person: null, computer: 'c' })
  })

  it('still wants a move worked out while the others acting at the same time moved', () => {
    const thought = (pending: string[]) => ({ state: at(pending, [move('b')]), playerId: 'c', move: Promise.reject(new Error()).catch(() => null as never) })
    expect(stillWanted(thought(['a', 'c']), at(['c'], [move('b'), move('a')]), 'c')).toBe(true)
    expect(stillWanted(thought(['a', 'c']), at(['a', 'c'], [move('b')]), 'c')).toBe(true)
    // It was the only one to act, the game went another way, was undone, or it has moved itself.
    expect(stillWanted(thought(['c']), at(['c'], [move('b'), move('a')]), 'c')).toBe(false)
    expect(stillWanted(thought(['a', 'c']), at(['c'], [move('a'), move('a')]), 'c')).toBe(false)
    expect(stillWanted(thought(['a', 'c']), at(['a', 'c'], [move('b'), move('a', 'UNDO_ACTION')]), 'c')).toBe(false)
    expect(stillWanted(thought(['a', 'c']), at(['a', 'c'], [move('b'), move('c')]), 'c')).toBe(false)
    expect(stillWanted(thought(['a', 'c']), at(['c', 'd'], [move('b'), move('a')]), 'd')).toBe(false)
  })

  it('finds the player of a game that has one', async () => {
    expect(hasComputerPlayer('seven-ages')).toBe(true)
    expect(hasComputerPlayer('unique-pick')).toBe(false)
    expect(typeof (await loadComputerPlayer('seven-ages')).choose).toBe('function')
    await expect(loadComputerPlayer('unique-pick')).rejects.toThrow('no computer player')
  })
})
