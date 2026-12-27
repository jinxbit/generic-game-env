import type { LoggedAction } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { hasComputerPlayer, loadComputerPlayer } from '../../games/computerPlayers'
import { isComputerPlayer, lastPersonToMove, nextComputerName, redoesOwnMove, undoPastComputers } from '../computerPlayers'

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

  it('finds the player of a game that has one', async () => {
    expect(hasComputerPlayer('seven-ages')).toBe(true)
    expect(hasComputerPlayer('unique-pick')).toBe(false)
    expect(typeof (await loadComputerPlayer('seven-ages'))).toBe('function')
    await expect(loadComputerPlayer('unique-pick')).rejects.toThrow('no computer player')
  })
})
