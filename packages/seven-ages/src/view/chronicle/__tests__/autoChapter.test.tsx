import type { ChronicleAIRequest } from '@game-platform/sdk'
import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { simplestMove } from '../../../bots.ts'
import { annalsEnd, annalsThrough, eventsToTell, unwrittenTurns } from '../../../chronicleAnnals.ts'
import { chronicleAI } from '../../../chronicleAI.ts'
import { arcCues } from '../../../chronicleArcs.ts'
import type { GameState } from '../../../rules.ts'
import { newGame, play } from '../../../testing.ts'
import { isWritingAllAnnals, useAutoChapter, writeAllAnnals } from '../autoChapter.ts'

function playTo(turn: number): GameState {
  let s = newGame({ players: 3, seed: 5, options: { map: 'ce', cardSets: ['ce'] } })
  for (let i = 0; i < 3000 && s.status === 'active' && s.turn < turn; i++) s = play(s, simplestMove(s, 5), 900 + i)
  return s
}

/** A good annals reply for the stretch a request asked for. */
function reply(s: GameState, through: number): string {
  const { tell, context } = eventsToTell(s, through)
  const entries: Record<string, unknown>[] = tell.map((e) => ({ events: [e.seq], year: 'c. 1790 BC', place: 'Somewhere', text: 'It happened.', entities: [], knownTo: [], followsFrom: [] }))
  for (const c of arcCues(s, [...tell, ...context])) entries.push({ arc: c.id, year: 'c. 1790 BC', place: 'Somewhere', text: 'So it was.', entities: [], knownTo: [], followsFrom: [] })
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
    await writeAllAnnals(s, ask)
    expect(isWritingAllAnnals(s.gameId)).toBe(true)
    // The server's answer to each request, stored as the asker's move; the view asks for the next round.
    for (let round = 0; round < 20 && annalsEnd(s) !== null; round++) {
      // With the automatic chronicle on, each round's chapter is asked for too: follow the annals.
      const r = asked.filter((x) => x.kind === 'annals').at(-1)!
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
    expect(isWritingAllAnnals(s.gameId)).toBe(false)
    // One request per round, none twice.
    const throughs = asked.filter((r) => r.kind === 'annals').map((r) => (r.context as { through: number }).through)
    expect(new Set(throughs).size).toBe(throughs.length)
    // Chapters are no longer asked for: the annals are the chronicle.
    expect(asked.filter((r) => r.kind === 'chapter')).toEqual([])
  }, 30000)
})

describe('the automatic narrative, switched off (Lior, 11 Dec 2026)', () => {
  it('asks nothing when a round ends, when annals arrive with rounds untold, or for sources', async () => {
    let s = playTo(2)
    const asked: ChronicleAIRequest[] = []
    const ask = async (r: ChronicleAIRequest) => {
      asked.push(r)
      return { ok: true as const, text: '', stored: false, pending: true }
    }
    const hook = renderHook(({ state }) => useAutoChapter(state, 'p1', ask, null), { initialProps: { state: s } })
    // Play on through round ends, each move p1's where it can be.
    for (let i = 0; i < 3000 && s.status === 'active' && s.turn < 4; i++) {
      s = play(s, simplestMove(s, 5), 5000 + i)
      hook.rerender({ state: s })
    }
    await new Promise((done) => setTimeout(done, 80))
    expect(asked).toEqual([])
    // Annals p1 asked for by hand arrive, with more rounds untold: nothing chains on.
    expect(unwrittenTurns(s)).toBeGreaterThan(1)
    const through = annalsEnd(s)!
    const kept = chronicleAI.keep('annals', reply(s, through), s, { through }, 'p1') as unknown as { ok: boolean; action: never }
    expect(kept.ok).toBe(true)
    s = play(s, kept.action)
    hook.rerender({ state: s })
    await new Promise((done) => setTimeout(done, 80))
    expect(asked).toEqual([])
  }, 30000)
})
