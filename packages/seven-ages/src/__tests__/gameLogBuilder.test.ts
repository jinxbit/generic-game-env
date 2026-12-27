// The narration log is rebuilt after every move (GamePage.tsx). On a long
// game a rebuild from genesis froze the page for seconds, so the SDK's
// GameLogBuilder resumes from the last build and lands undo/redo on a kept
// state instead of a full replay. Pinned here on a real 7 Ages game with
// undos and redos in it: the same log however it was reached, and every
// undo/redo landing on the state a full replay gives.

import { applyRedoAction, applyUndoAction, createGameLogBuilder, replayActions, type GameState as SdkState } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { newGame, play } from '../testing.ts'
import type { GameState } from '../rules.ts'

function playWithUndos(turns: number): { genesis: SdkState; states: SdkState[] } {
  const genesis = newGame({ players: 3, options: { map: 'ce', cardSets: ['ce'] } as never, seed: 5 }) as SdkState
  const states: SdkState[] = []
  let s = genesis
  for (let i = 0; i < 400 && (s as GameState).status === 'active' && (s as GameState).turn < turns; i++) {
    if (i % 7 === 5) {
      const undone = applyUndoAction(genesis, s, null)
      if (undone.ok) {
        s = undone.state
        states.push(s)
        if (i % 14 === 5) {
          const redone = applyRedoAction(genesis, s, null)
          if (redone.ok) {
            s = redone.state
            states.push(s)
          }
        }
        continue
      }
    }
    s = play(s as GameState, simplestMove(s as GameState, 3), 100 + i) as SdkState
    states.push(s)
  }
  return { genesis, states }
}

describe('GameLogBuilder', () => {
  const { genesis, states } = playWithUndos(3)
  const final = states[states.length - 1]

  it('has undos and redos to land on', () => {
    expect(final.actionHistory.filter((e) => e.action.type === 'UNDO_ACTION').length).toBeGreaterThan(3)
    expect(final.actionHistory.filter((e) => e.action.type === 'REDO_ACTION').length).toBeGreaterThan(0)
  })

  it('built move by move gives the same log and state as built once', () => {
    const builder = createGameLogBuilder(genesis)
    let last!: ReturnType<typeof builder.build>
    for (const state of states) last = builder.build(state.actionHistory)
    const once = createGameLogBuilder(genesis).build(final.actionHistory)
    expect(last.ok).toBe(true)
    expect(last.events).toEqual(once.events)
    expect(JSON.stringify(last.state.game)).toBe(JSON.stringify(replayActions(genesis, final.actionHistory).game))
  })

  it('lands every undo and redo on the state a full replay gives', () => {
    const history = final.actionHistory
    const builder = createGameLogBuilder(genesis)
    for (let i = 0; i < history.length; i++) {
      if (history[i].action.type !== 'UNDO_ACTION' && history[i].action.type !== 'REDO_ACTION') continue
      const prefix = history.slice(0, i + 1)
      expect(JSON.stringify(builder.build(prefix).state.game)).toBe(JSON.stringify(replayActions(genesis, prefix).game))
    }
  })

  it('starts again where a history stops matching (a confirmed move replacing a guessed one)', () => {
    const builder = createGameLogBuilder(genesis)
    const history = final.actionHistory
    builder.build(history.slice(0, -1))
    // The same last move, as a different object with another timestamp.
    const replaced = [...history.slice(0, -1), { ...history[history.length - 1], timestamp: '2030-01-01T00:00:00.000Z' }]
    const rebuilt = builder.build(replaced)
    const fresh = createGameLogBuilder(genesis).build(replaced)
    expect(rebuilt.events).toEqual(fresh.events)
    expect(rebuilt.events[rebuilt.events.length - 1].timestamp).toBe('2030-01-01T00:00:00.000Z')
  })

  it('keeps its work when the same history arrives as new objects (a full read)', () => {
    const builder = createGameLogBuilder(genesis)
    const a = builder.build(final.actionHistory)
    const copy = JSON.parse(JSON.stringify(final.actionHistory))
    expect(builder.build(copy).events).toBe(a.events)
  })

  it('returns the same events when nothing changed, and a new array when something did', () => {
    const builder = createGameLogBuilder(genesis)
    const a = builder.build(final.actionHistory)
    expect(builder.build(final.actionHistory).events).toBe(a.events)
    expect(builder.build(final.actionHistory.slice(0, -1)).events).not.toBe(a.events)
  })

  it('gives the same log read a move at a time, dropped and resumed, and from saved work', () => {
    const once = createGameLogBuilder(genesis).build(final.actionHistory)
    const builder = createGameLogBuilder(genesis)
    const dropped = builder.walk(final.actionHistory)
    for (let i = 0; i < 60; i++) dropped.next()
    const saved = structuredClone(builder.save())!
    expect(builder.build(final.actionHistory).events).toEqual(once.events)

    const other = createGameLogBuilder(genesis)
    expect(other.restore(saved, final.actionHistory.slice(1))).toBe(false)
    expect(other.restore(saved, final.actionHistory)).toBe(true)
    const restored = other.build(final.actionHistory)
    expect(restored.events).toEqual(once.events)
    expect(JSON.stringify(restored.state)).toBe(JSON.stringify(once.state))
  })
})
