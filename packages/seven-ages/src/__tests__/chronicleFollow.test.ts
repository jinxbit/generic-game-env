import { replayActions } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { appearsWith, entityAliases, entityDirectory, indexEntries, indexGroup, notebookLines, segmentsByEntity } from '../chronicleIndex.ts'
import { parseRetellingReply, retellingBrief, retellingStatus } from '../chronicleRetelling.ts'
import type { GameState } from '../rules.ts'
import { newGame, play, rejection, withoutTimestamps } from '../testing.ts'
import type { ChronicleSegment } from '../types.ts'

function playTo(s: GameState, n: number, seed = 0): GameState {
  for (let i = 0; i < n && s.status === 'active'; i++) s = play(s, simplestMove(s, 5), 100 + seed + i)
  return s
}

const seg = (id: string, turn: number, entities: string[], text: string, events: number[] = []): ChronicleSegment => ({ id, anchor: { turn, age: 1, events }, entities, text })

describe('follow pages: index helpers', () => {
  const base = playTo(newGame({ players: 3, seed: 5 }), 120)
  const [e1, e2] = Object.keys(base.game.empires)
  const last = () => base.game.chronicle[base.game.chronicle.length - 1].seq
  const s = play(base, {
    type: 'CHRONICLE',
    playerId: 'p1',
    title: 'One',
    text: '',
    coversThroughEvent: last(),
    notebook: '## Notebook\n### Cast\n- **Aelia** (char:aelia), a scribe of the Reed Ford.\n### Threads\n- **The Reed Ford** — who holds the crossing.',
    segments: [
      seg('c1-s1', 1, [`empire:${e1}`, 'char:aelia'], 'At [the Reed Ford](thread:reed-ford), [Aelia](char:aelia) wrote.'),
      seg('c1-s2', 2, [`empire:${e1}`, `empire:${e2}`, 'thread:reed-ford'], 'The [old scribe](char:aelia) saw the ford fall.'),
      seg('c1-s3', 3, [`empire:${e2}`], 'Quiet years.'),
    ],
  })

  it('finds scenes by tag and by link in the text, with names, aliases and notebook lines', () => {
    const byEntity = segmentsByEntity(s.game.chronicleEntries)
    expect(byEntity.get('char:aelia')!.map((r) => r.segment.id)).toEqual(['c1-s1', 'c1-s2'])
    expect(byEntity.get('thread:reed-ford')!.map((r) => r.segment.id)).toEqual(['c1-s1', 'c1-s2'])
    const names = entityDirectory(s)
    expect(names.get('char:aelia')!.name).toBe('Aelia')
    expect(names.get('thread:reed-ford')!.name).toBe('the Reed Ford')
    expect(entityAliases(s.game.chronicleEntries, s.game.chronicleNotebook, 'char:aelia', 'Aelia')).toEqual(['old scribe'])
    expect(notebookLines(s, 'thread:reed-ford')).toEqual(['- **The Reed Ford** — who holds the crossing.'])
    expect(notebookLines(s, 'char:aelia')).toEqual(['- **Aelia** (char:aelia), a scribe of the Reed Ford.'])
  })

  it('ranks who appears with whom, and groups the index', () => {
    expect(appearsWith(s.game.chronicleEntries, 'char:aelia')).toEqual([
      { id: `empire:${e1}`, scenes: 2 },
      { id: 'thread:reed-ford', scenes: 2 },
      { id: `empire:${e2}`, scenes: 1 },
    ])
    const index = indexEntries(s)
    expect(index.people.map((e) => e.id)).toEqual(['char:aelia'])
    expect(index.threads).toEqual([{ id: 'thread:reed-ford', name: 'the Reed Ford', scenes: 2 }])
    expect(index.empires.map((e) => e.scenes)).toEqual([2, 2])
    expect(indexGroup('leader:l3')).toBe('people')
    expect(indexGroup('card:4')).toBe('items')
    expect(indexGroup('area:rome')).toBe('places')
  })

  it('keeps a retelling with CHRONICLE_RETELLING, marks it out of date when newer scenes come, and the update brief sends only those', () => {
    const brief = retellingBrief(s, 'char:aelia')
    expect(brief.update).toBe(false)
    expect(brief.covers).toEqual(['c1-s1', 'c1-s2'])
    expect(brief.text).toContain('## The scenes, in game order')
    expect(brief.text).toContain('### c1-s1')
    expect(brief.text).toContain('- **Aelia** (char:aelia)')
    expect(brief.text).toContain('# Title')
    expect(retellingBrief(s, 'char:aelia').text).toBe(brief.text)
    expect(retellingStatus(s, 'char:aelia')).toMatchObject({ latest: null, outOfDate: false })

    const reply = parseRetellingReply('```markdown\n# The Scribe of the Ford\nAelia, who wrote it all down.\n```')
    expect(reply).toEqual({ title: 'The Scribe of the Ford', text: 'Aelia, who wrote it all down.' })
    const kept = play(s, { type: 'CHRONICLE_RETELLING', playerId: 'p2', entityId: 'char:aelia', coversSegments: brief.covers, title: reply.title, text: reply.text })
    expect(kept.game.chronicleRetellings).toEqual([{ seq: 1, turn: kept.game.turn, author: 'p2', entityId: 'char:aelia', title: 'The Scribe of the Ford', text: 'Aelia, who wrote it all down.', coversSegments: ['c1-s1', 'c1-s2'] }])
    expect(retellingStatus(kept, 'char:aelia')).toMatchObject({ outOfDate: false, newer: [] })
    // The rules state is untouched apart from the stored text.
    const { chronicleRetellings: _r, lastEvents: _l, ...rulesAfter } = kept.game
    const { lastEvents: _l2, ...rulesBefore } = s.game
    void _r, void _l, void _l2
    expect(rulesAfter).toEqual(rulesBefore)

    const later = playTo(kept, 30, 500)
    const next = play(later, { type: 'CHRONICLE', playerId: 'p1', title: 'Two', text: '', coversThroughEvent: later.game.chronicle[later.game.chronicle.length - 1].seq, segments: [seg('c2-s1', 5, ['char:aelia'], 'Aelia grew old.')] })
    const status = retellingStatus(next, 'char:aelia')
    expect(status.outOfDate).toBe(true)
    expect(status.newer.map((r) => r.segment.id)).toEqual(['c2-s1'])
    const update = retellingBrief(next, 'char:aelia', { update: true })
    expect(update.update).toBe(true)
    expect(update.covers).toEqual(['c1-s1', 'c1-s2', 'c2-s1'])
    expect(update.text).toContain('## The retelling so far: The Scribe of the Ford')
    expect(update.text).toContain('### c2-s1')
    expect(update.text).not.toContain('### c1-s1')

    // Replays identically, and an old game (no retellings) has no field at all.
    expect(withoutTimestamps(replayActions(newGame({ players: 3, seed: 5 }), next.actionHistory))).toEqual(withoutTimestamps(next))
    expect('chronicleRetellings' in s.game).toBe(false)
    expect(rejection(s, { type: 'CHRONICLE_RETELLING', playerId: 'p1', entityId: 'char:aelia', coversSegments: [], title: 'T', text: '  ' })).toMatch(/empty/)
    expect(rejection(s, { type: 'CHRONICLE_RETELLING', playerId: 'p1', entityId: 'not an id', coversSegments: [], title: 'T', text: 'x' })).toMatch(/by its id/)
  })
})
