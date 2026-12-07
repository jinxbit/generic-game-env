import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { NOTEBOOK_TEMPLATE } from '../chronicleGuide.ts'
import { referenceDelta } from '../chronicleRelevance.ts'
import { narrativeFeed } from '../chronicleFeed.ts'
import { CHRONICLER_SYSTEM, chronicleWriter } from '../chronicleWriter.ts'
import type { GameState } from '../rules.ts'
import { newGame, play, rejection } from '../testing.ts'
import type { GameAction } from '../types.ts'

function playOn(s: GameState, n: number): GameState {
  for (let i = 0; i < n && s.status === 'active'; i++) s = play(s, simplestMove(s, 5), 100 + i)
  return s
}

/** Plays on until the turn counter moves, returning the states either side of the move that moved it. */
function roundEnd(s: GameState): { before: GameState; after: GameState } {
  for (let i = 0; i < 2000; i++) {
    const next = play(s, simplestMove(s, 5), 300 + i)
    if (next.turn > s.turn) return { before: s, after: next }
    s = next
  }
  throw new Error('No round ended.')
}

const reply = (s: GameState, title: string) =>
  '```json\n' +
  JSON.stringify({
    title,
    summary: 'What happened.',
    segments: [{ id: 'c1-s1', anchor: { turn: s.turn, age: 1, events: [] }, entities: [], text: 'The scene.' }],
    notebook: '### Cast\n- nobody yet',
  }) +
  '\n```'

describe('the server chronicler', () => {
  const start = newGame({ players: 3, seed: 5 })
  const { before, after } = roundEnd(start)

  it('is due when a round ends, not on other moves, and not when switched off', () => {
    expect(chronicleWriter.due(before, after)).toBe(true)
    const mid = play(after, simplestMove(after, 5), 900)
    expect(mid.turn).toBe(after.turn)
    expect(chronicleWriter.due(after, mid)).toBe(false)
    const off = (s: GameState): GameState => ({ ...s, options: { ...s.options, autoChronicle: false } })
    expect(chronicleWriter.due(off(before), off(after))).toBe(false)
    // A room from before the option reads as on.
    const { autoChronicle: _, ...legacy } = after.options
    expect(chronicleWriter.due(before, { ...after, options: legacy as GameState['options'] })).toBe(true)
  })

  it('asks with the brief and stores the reply as an auto chapter', () => {
    const req = chronicleWriter.request(after, { chat: [{ author: 'Ana', text: 'Hold the river!', at: '2026-12-08T00:00:00Z' }] })!
    expect(req.system).toBe(CHRONICLER_SYSTEM)
    expect(req.brief).toContain('Hold the river!')
    const built = chronicleWriter.toAction(reply(after, 'The First Year'), after, req.context)
    if (!built.ok) throw new Error(built.error)
    const s = play(after, built.action as GameAction)
    const entry = s.game.chronicleEntries.at(-1)!
    expect(entry).toMatchObject({ title: 'The First Year', auto: true, coversThroughEvent: after.game.chronicle.at(-1)!.seq })
    expect(s.game.chronicleNotebook).toContain('nobody yet')
    // Nothing new since: no request. A second reply for the same brief is refused.
    expect(chronicleWriter.request(s, { chat: [] })).toBeNull()
    const again = chronicleWriter.toAction(reply(after, 'Again'), s, req.context)
    expect(again.ok).toBe(false)
  })

  it('asks for a fix when the reply cannot be stored', () => {
    const req = chronicleWriter.request(after, { chat: [] })!
    const built = chronicleWriter.toAction('```json\n{ "title": \n```', after, req.context)
    expect(built.ok).toBe(false)
    if (!built.ok) expect(built.fix).toMatch(/JSON/)
  })
})

describe('clearing the chronicle', () => {
  const start = playOn(newGame({ players: 3, seed: 5 }), 60)
  const through = start.game.chronicle.at(-1)!.seq
  const written = play(play(start, { type: 'CHRONICLE', playerId: 'p1', title: 'One', text: 'Prose.', coversThroughEvent: through, notebook: '### Cast\n- Tamar' }), { type: 'NOTE', playerId: 'p2', text: 'A note.', private: false })

  it('removes every chapter and resets the notebook, keeping notes', () => {
    const cleared = play(written, { type: 'CHRONICLE_CLEAR', playerId: 'p3' })
    expect(cleared.game.chronicleEntries).toEqual([])
    expect(cleared.game.chronicleNotebook).toBe(NOTEBOOK_TEMPLATE)
    expect(cleared.game.journal).toHaveLength(written.game.journal.length)
    // The next chapter starts from the first event again.
    expect(rejection(cleared, { type: 'CHRONICLE', playerId: 'p1', title: 'Again', text: 'From the start.', coversThroughEvent: through })).toBeNull()
    expect(rejection(cleared, { type: 'CHRONICLE_CLEAR', playerId: 'p1' })).toMatch(/already empty/)
  })

  it('counts chapters for the reference delta from the last clear', () => {
    const cleared = play(written, { type: 'CHRONICLE_CLEAR', playerId: 'p3' })
    const rewritten = play(cleared, { type: 'CHRONICLE', playerId: 'p1', title: 'Again', text: 'From the start.', coversThroughEvent: through })
    const delta = referenceDelta(rewritten, narrativeFeed(rewritten))
    expect(delta.given.length).toBeGreaterThan(0)
  })
})
