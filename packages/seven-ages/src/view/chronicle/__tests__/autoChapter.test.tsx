import type { ChronicleAIRequest } from '@game-platform/sdk'
import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { simplestMove } from '../../../bots.ts'
import { annalsEnd, annalsThrough, eventsToTell, unwrittenTurns } from '../../../chronicleAnnals.ts'
import { chapterEnd, chapterTurnsLeft, chronicleAI } from '../../../chronicleAI.ts'
import type { GameState } from '../../../rules.ts'
import { newGame, play } from '../../../testing.ts'
import { requestAllAnnals, requestAllChapters, useAutoChapter, writingAllAnnals, writingAllChaptersOf } from '../autoChapter.ts'

function playTo(turn: number): GameState {
  let s = newGame({ players: 3, seed: 5, options: { map: 'ce', cardSets: ['ce'] } })
  for (let i = 0; i < 3000 && s.status === 'active' && s.turn < turn; i++) s = play(s, simplestMove(s, 5), 900 + i)
  return s
}

/** A good annals reply for the stretch a request asked for. */
function reply(s: GameState, through: number): string {
  const entries = eventsToTell(s, through).tell.map((e) => ({ events: [e.seq], year: 'c. 1790 BC', place: 'Somewhere', text: 'It happened.', entities: [], knownTo: [], followsFrom: [] }))
  return JSON.stringify({ entries, ledger: '### Calendar\n- c. 1790 BC' })
}

describe('write all missing annals', () => {
  it('asks for one round at a time, and for the next as each arrives, until the annals are up to date', async () => {
    let s = playTo(4)
    expect(unwrittenTurns(s)).toBeGreaterThan(2)
    const asked: ChronicleAIRequest[] = []
    const ask = async (r: ChronicleAIRequest) => {
      asked.push(r)
      return { ok: true as const, text: '', stored: false, pending: true }
    }
    const hook = renderHook(({ state }) => useAutoChapter(state, 'p1', ask, null), { initialProps: { state: s } })
    await requestAllAnnals(s, ask)
    expect(writingAllAnnals(s)).toBe(true)
    // The server's answer to each request, stored as the asker's move; the view asks for the next round.
    for (let round = 0; round < 20 && annalsEnd(s) !== null; round++) {
      const r = asked.at(-1)!
      expect(r.kind).toBe('annals')
      const through = (r.context as { through: number }).through
      expect(through).toBe(annalsEnd(s))
      const kept = chronicleAI.keep('annals', reply(s, through), s, { through }, 'p1') as unknown as { ok: boolean; action: never }
      expect(kept.ok).toBe(true)
      s = play(s, kept.action)
      hook.rerender({ state: s })
      await new Promise((done) => setTimeout(done, 80))
    }
    expect(annalsEnd(s)).toBeNull()
    expect(eventsToTell(s, s.game.chronicle.at(-1)!.seq).tell).toEqual([])
    expect(annalsThrough(s)).toBeGreaterThan(0)
    expect(writingAllAnnals(s)).toBe(false)
    // One request per round, none twice.
    const throughs = asked.map((r) => (r.context as { through: number }).through)
    expect(new Set(throughs).size).toBe(throughs.length)
  }, 30000)

  it('writes all missing chapters the same way, one round per request', async () => {
    let s = playTo(4)
    expect(chapterTurnsLeft(s)).toBeGreaterThan(2)
    const asked: ChronicleAIRequest[] = []
    const ask = async (r: ChronicleAIRequest) => {
      asked.push(r)
      return { ok: true as const, text: '', stored: false, pending: true }
    }
    const hook = renderHook(({ state }) => useAutoChapter(state, 'p1', ask, null), { initialProps: { state: s } })
    await requestAllChapters(s, ask, null)
    expect(writingAllChaptersOf(s)).toBe(true)
    for (let round = 0; round < 20 && chapterEnd(s) !== null; round++) {
      const r = asked.filter((x) => x.kind === 'chapter').at(-1)!
      const through = (r.context as { through: number }).through
      expect(through).toBe(chapterEnd(s))
      const text = '```json\n' + JSON.stringify({ title: `Round ${round}`, summary: 'S.', segments: [{ id: 'c1-s1', anchor: { turn: 1, age: 1, events: [] }, entities: [], text: 'The scene.' }], notebook: '### Cast' }) + '\n```'
      const kept = chronicleAI.keep('chapter', text, s, { through }, 'p1') as unknown as { ok: boolean; action: never }
      expect(kept.ok).toBe(true)
      s = play(s, kept.action)
      hook.rerender({ state: s })
      await new Promise((done) => setTimeout(done, 80))
    }
    expect(chapterEnd(s)).toBeNull()
    expect(chapterTurnsLeft(s)).toBe(0)
    expect(writingAllChaptersOf(s)).toBe(false)
    const throughs = asked.filter((x) => x.kind === 'chapter').map((r) => (r.context as { through: number }).through)
    expect(new Set(throughs).size).toBe(throughs.length)
  }, 30000)
})
