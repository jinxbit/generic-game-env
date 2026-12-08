import { replayActions } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { chronicleExport, storyExport } from '../chronicle.ts'
import { annalsOf, parseAnnalsReply, pendingAnnals } from '../chronicleAnnals.ts'
import { CHRONICLE_GUIDE } from '../chronicleGuide.ts'
import type { GameState } from '../rules.ts'
import { newGame, play, rejection } from '../testing.ts'
import type { GameAction } from '../types.ts'

function playOn(s: GameState, n: number): GameState {
  for (let i = 0; i < n && s.status === 'active'; i++) s = play(s, simplestMove(s, 5), 100 + i)
  return s
}

const start = playOn(newGame({ players: 3, seed: 5 }), 60)
const through = start.game.chronicle.at(-1)!.seq
const reply = '```json\n' + JSON.stringify({
  title: 'The First Years',
  annals: [
    { turn: 1, year: 'c. 2000 BC', events: [1, 2], text: 'In that year the men of the river built walls.' },
    { turn: 2, date: 'c. 1990 BC', events: [3, 'x'], text: 'Eight thousand marched north.' },
    { turn: 3, text: '' },
  ],
  notebook: '### Calendar\n- Turn 1: c. 2000 BC',
}) + '\n```'
const parsed = parseAnnalsReply(reply)
const annalsAction = { type: 'CHRONICLE_ANNALS', playerId: 'p1', title: parsed.title, coversThroughEvent: through, entries: parsed.entries, notebook: parsed.notebook! } as GameAction
const withAnnals = play(start, annalsAction)

describe('the annals reply', () => {
  it('reads annals, year or date, and flags what it skips', () => {
    expect(parsed.isAnnals).toBe(true)
    expect(parsed.errors).toEqual([])
    expect(parsed.entries).toHaveLength(2)
    expect(parsed.entries[1]).toMatchObject({ turn: 2, year: 'c. 1990 BC', events: [3] })
    expect(parsed.problems.join(' ')).toMatch(/entry 2: .*event numbers/)
    expect(parsed.problems.join(' ')).toMatch(/entry 3: no `text`/)
  })

  it('is not annals when it is a chapter or free text', () => {
    expect(parseAnnalsReply('```json\n{"title":"T","segments":[]}\n```').isAnnals).toBe(false)
    expect(parseAnnalsReply('# A chapter\n\nProse.').isAnnals).toBe(false)
    expect(parseAnnalsReply('{"annals": []}').errors.join(' ')).toMatch(/no entries/)
  })
})

describe('keeping the annals', () => {
  it('stores them, updates the notebook, and replays to the same state', () => {
    expect(withAnnals.game.chronicleAnnals).toHaveLength(1)
    expect(withAnnals.game.chronicleAnnals![0]).toMatchObject({ seq: 1, title: 'The First Years', coversThroughEvent: through, author: 'p1' })
    expect(withAnnals.game.chronicleNotebook).toContain('Turn 1: c. 2000 BC')
    expect(withAnnals.game.chronicleEntries).toEqual([])
    expect(pendingAnnals(withAnnals)?.seq).toBe(1)
    expect(pendingAnnals(start)).toBeNull()
    const replayed = replayActions(start, [{ action: annalsAction }] as never) as GameState
    expect(replayed.game.chronicleAnnals).toEqual(withAnnals.game.chronicleAnnals)
  })

  it('refuses annals that cover nothing new or nothing at all', () => {
    expect(rejection(start, { ...annalsAction, coversThroughEvent: through + 1 } as GameAction)).toMatch(/annals cover events/)
    expect(rejection(start, { ...annalsAction, entries: [] } as GameAction)).toMatch(/\S/)
  })

  it('matches a chapter to its annals, after which none are pending', () => {
    const chapter = play(withAnnals, { type: 'CHRONICLE', playerId: 'p2', title: 'One', text: 'The story.', coversThroughEvent: through })
    expect(pendingAnnals(chapter)).toBeNull()
    expect(annalsOf(chapter, chapter.game.chronicleEntries[0])?.title).toBe('The First Years')
  })

  it('is cleared with the chronicle', () => {
    const cleared = play(withAnnals, { type: 'CHRONICLE_CLEAR', playerId: 'p3' })
    expect(cleared.game.chronicleAnnals ?? []).toEqual([])
  })
})

describe('the two briefs', () => {
  it('the annals brief carries the record and asks only for annals', () => {
    const brief = chronicleExport(start, { pass: 'annals' })
    expect(brief).toContain('first of two passes')
    expect(brief).toContain('"annals": [')
    expect(brief).toContain('## The full record since the last chapter')
    expect(brief).not.toContain('"segments"')
  })

  it('the one-pass brief is unchanged: it asks for a chapter', () => {
    const brief = chronicleExport(start)
    expect(brief).toContain('"segments"')
    expect(brief).not.toContain('first of two passes')
  })

  it('the story brief carries the annals alone, no game record', () => {
    expect(storyExport(start)).toBeNull()
    const brief = storyExport(withAnnals)!
    expect(brief).toContain('second of two passes')
    expect(brief).toContain('## The annals to tell')
    expect(brief).toContain('Eight thousand marched north.')
    expect(brief).toContain('"segments"')
    expect(brief).toContain('Turn 1: c. 2000 BC')
    expect(brief).toContain(`up to #${through}`)
    for (const gamey of ['## The full record since the last chapter', '```jsonl', '## Battles, round by round', '## Table talk', '## The world now']) expect(brief).not.toContain(gamey)
    expect(brief).not.toContain(CHRONICLE_GUIDE.slice(0, 200))
    expect(storyExport(withAnnals, { full: true })).toContain(CHRONICLE_GUIDE.slice(0, 200))
  })
})
