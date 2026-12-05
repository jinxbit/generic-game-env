import { describe, expect, it } from 'vitest'
import { chronicleExport, splitChronicleReply } from '../chronicle.ts'
import { NOTEBOOK_TEMPLATE } from '../chronicleGuide.ts'
import { simplestMove } from '../bots.ts'
import { newGame, play, rejection } from '../testing.ts'
import type { GameState } from '../rules.ts'

function playTo(s: GameState, n: number): GameState {
  for (let i = 0; i < n && s.status === 'active'; i++) s = play(s, simplestMove(s, 5), 100 + i)
  return s
}

describe('chronicle: the instructions and the notebook', () => {
  it('starts every game with the empty notebook, and the export carries the instructions and the notebook', () => {
    const s = newGame({ players: 3 })
    expect(s.game.chronicleNotebook).toBe(NOTEBOOK_TEMPLATE)
    const doc = chronicleExport(s)
    expect(doc).toContain('Abstract, not literal')
    expect(doc).toContain('Leaders are characters')
    expect(doc).toContain('## The notebook')
    expect(doc).toContain('### Cast')
    expect(doc).toContain('## Notebook')
    expect(doc).not.toMatch(/Lior/)
  })

  it('records each empire’s chosen action, and lists leader ids and printed Leader numbers', () => {
    const s = playTo(newGame({ players: 3, seed: 5 }), 400)
    expect(s.game.chronicle.some((e) => e.kind === 'action')).toBe(true)
    expect(chronicleExport(s)).toMatch(/printed Leader number \d/)
  })

  it('stores a chapter with its updated notebook, and lets a player edit the notebook', () => {
    let s = playTo(newGame({ players: 3, seed: 5 }), 30)
    const through = s.game.chronicle[s.game.chronicle.length - 1].seq
    const reply = splitChronicleReply('# The Year of Holding On\nThe pass held.\n\n## Notebook\n### Cast\n- Dobrawa [l3], populist, “the Cord-Cutter”')
    expect(reply).toEqual({ title: 'The Year of Holding On', text: 'The pass held.', notebook: '### Cast\n- Dobrawa [l3], populist, “the Cord-Cutter”' })
    s = play(s, { type: 'CHRONICLE', playerId: 'p1', title: reply.title, text: reply.text, coversThroughEvent: through, notebook: reply.notebook! })
    expect(s.game.chronicleEntries.at(-1)?.title).toBe('The Year of Holding On')
    expect(s.game.chronicleNotebook).toContain('Cord-Cutter')
    s = play(s, { type: 'NOTEBOOK', playerId: 'p2', text: '### Table preferences\n- Songs every harvest.' })
    expect(s.game.chronicleNotebook).toBe('### Table preferences\n- Songs every harvest.')
    expect(rejection(s, { type: 'NOTEBOOK', playerId: 'p2', text: '  ' })).toMatch(/empty/)
  })

  it('reads a reply without a title or a notebook as just the chapter', () => {
    expect(splitChronicleReply('Only prose.')).toEqual({ title: '', text: 'Only prose.', notebook: null })
  })
})
