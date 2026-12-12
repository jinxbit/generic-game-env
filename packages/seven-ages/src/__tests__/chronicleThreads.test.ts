import { describe, expect, it } from 'vitest'
import { annalsCauseSection, parseThreadsReply, threadsBrief, threadsDue } from '../chronicleThreads.ts'
import { withRelations } from '../chronicleRelations.ts'
import { CRISIS_BETRAYAL } from '../data/chronicleRelations.ts'
import { THREAD_SEEDS } from '../data/chronicleThreads.ts'
import type { GameState } from '../rules.ts'
import { fullAnnalsState } from './annalsFixture.ts'

// The recorded Ancient Citadel game (see chronicleRelations.test.ts): the
// Phoenicians and Babylonians fight in period 2; Kush and the Minoans in
// periods 4 and 5; the Oxus meet the Babylonians in trade in period 5.
describe('the relations pass, looking back', async () => {
  const state = await fullAnnalsState()
  const reply = (s: GameState, turn: number, last: number, edit: (r: Record<string, unknown>[]) => void = () => {}) => {
    const threads = threadsDue(s, turn, last).map((c) => ({ pair: c.pair, year: 'c. 1700 BC', text: 'Envoys went between the two courts for a generation, and what they carried grew heavier each time.', facts: [`a fact of ${c.pair}`] }))
    edit(threads)
    return '```json\n' + JSON.stringify({ threads }) + '\n```'
  }

  it('writes a thread only when a war breaks out or a rivalry ends, never in a quiet period', () => {
    const due = (turn: number, last = 5) => Object.fromEntries(threadsDue(state, turn, last).map((c) => [c.pair, c.ending]))
    expect(due(1)).toEqual({})
    expect(due(2)).toEqual({ 'e14|e21': 'war' })
    // The aftermath and the peace after it are quiet: their beats wait for the thread's end.
    expect(due(3)).toEqual({})
    expect(due(4)).toEqual({ 'e27|e69': 'war' })
    // At the run's last period, the rivalries still at peace end as stories of peace; a war going on has nothing due.
    expect(due(5)).toEqual({ 'e14|e21': 'peace', 'e14|e50': 'peace' })
    expect(due(4, 4)).toEqual({ 'e14|e21': 'peace', 'e27|e69': 'war' })
  })

  it('rolls one beat per quiet period, from the first period both stood, and makes the seed that grew furthest the cause', () => {
    const war = threadsDue(state, 4, 5).find((c) => c.pair === 'e27|e69')!
    expect(war.covers.length).toBeGreaterThan(0)
    expect(war.covers.every((t) => t < 4)).toBe(true)
    expect(war.beats.map((b) => b.turn)).toEqual(war.covers)
    const cause = war.seeds.find((s) => s.cause)
    if (cause) expect(war.cause).toBe(THREAD_SEEDS.find((s) => s.id === cause.id)!.crisis)
    else expect(war.cause).toBeTruthy()
    // After the war, the aftermath opens the next thread.
    const peace = threadsDue(state, 5, 5).find((c) => c.pair === 'e14|e21')!
    expect(peace.covers).toEqual([3, 4, 5])
    expect(peace.beats[0].kind).toBe('aftermath')
    expect(peace.cause).toBeUndefined()
    // The same game rolls the same beats.
    expect(threadsDue(state, 4, 5)).toEqual(threadsDue(state, 4, 5))
  })

  it('lets seeds go nowhere, so not every peace ends in war', () => {
    // Over many games, some seed goes nowhere, and a war's cause is often a seed that grew.
    let nowhere = 0
    let grown = 0
    for (let i = 0; i < 40; i++) {
      const s = { ...state, gameId: `${state.gameId}-${i}` }
      for (const c of [...threadsDue(s, 4, 5), ...threadsDue(s, 5, 5)]) {
        nowhere += c.seeds.filter((x) => x.nowhere).length
        grown += c.seeds.filter((x) => x.cause).length
        if (c.cause && !c.seeds.some((x) => x.cause)) expect(c.cause === CRISIS_BETRAYAL || c.beats.every((b) => b.kind !== 'plant' && b.kind !== 'grow') || c.seeds.every((x) => x.nowhere)).toBe(true)
      }
    }
    expect(nowhere).toBeGreaterThan(0)
    expect(grown).toBeGreaterThan(0)
  })

  it('gives the annals each war\'s cause in one line, from the record alone', () => {
    const section = annalsCauseSection(state, 4, 5)
    expect(section).toMatch(/^# Why the wars of this stretch began/)
    expect(section).toContain(`the Minoans and the Kingdom of Kush (events #${threadsDue(state, 4, 5)[0].events.join(', #')}): ${threadsDue(state, 4, 5)[0].cause}`)
    expect(annalsCauseSection(state, 3, 5)).toBe('')
    expect(annalsCauseSection(state, 4, 5, [1])).toBe('')
  })

  it('builds the brief, checks the reply, and keeps the threads apart from the annals', () => {
    const b = threadsBrief(state, 5, 5)!
    expect(b.prompt).toMatch(/^# Looking back: the threads that end in period 5/)
    expect(b.prompt).toContain('(`e14|e21`): ending in peace')
    expect(b.prompt).toContain('the last war’s aftermath')
    expect(threadsBrief(state, 3, 5)).toBeNull()
    const ok = parseThreadsReply(reply(state, 5, 5), state, 5, 5)
    expect(ok.errors).toEqual([])
    expect(ok.entries.map((e) => [e.pair, e.phase, e.covers])).toEqual([['e14|e21', 'peace', [3, 4, 5]], ['e14|e50', 'peace', threadsDue(state, 5, 5)[1].covers]])
    const missing = parseThreadsReply(reply(state, 5, 5, (r) => r.pop()), state, 5, 5)
    expect(missing.errors).toEqual(['e14|e50: no thread.'])
    const gamey = parseThreadsReply(reply(state, 5, 5, (r) => (r[0].text = 'In turn 3 they spent glory points.')), state, 5, 5)
    expect(gamey.problems.join(' ')).toMatch(/game words/)
    // An earlier thread is carried into the next brief.
    const war = parseThreadsReply(reply(state, 2, 5), state, 2, 5)
    expect(war.entries[0]).toMatchObject({ phase: 'crisis', cause: threadsDue(state, 2, 5)[0].cause })
    expect(threadsBrief(withRelations(state, 2, war.entries), 5, 5)!.prompt).toMatch(/- their earlier threads:\n  - to period 2: Envoys went/)
  })
})
