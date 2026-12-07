import { applyUndoAction } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { chronicleExport } from '../chronicle.ts'
import { genesisOf, narrativeFeed } from '../chronicleFeed.ts'
import { estimateTokens, worldPack } from '../chronicleWorldPack.ts'
import type { GameState } from '../rules.ts'
import type { GameAction } from '../types.ts'
import { newGame, play } from '../testing.ts'

function playOn(s: GameState, n: number, seed = 0): GameState {
  for (let i = 0; i < n && s.status === 'active'; i++) s = play(s, simplestMove(s, 5), 100 + seed + i)
  return s
}

describe('world pack', () => {
  it('is byte-identical for the same rules, cards and map, whatever the position', () => {
    const a = newGame({ players: 3, seed: 5 })
    const b = playOn(a, 150)
    const other = newGame({ players: 4, seed: 9 })
    expect(worldPack(b).markdown).toBe(worldPack(a).markdown)
    expect(worldPack(other).markdown).toBe(worldPack(a).markdown)
    expect(worldPack(a).key).toMatch(/^seven-ages\/rules-v6\/cards-core-sample\/map-[\w-]+\/[0-9a-f]{8}$/)
    expect(worldPack(a).tokens).toBe(estimateTokens(worldPack(a).markdown))
  })

  it('holds the guide, every card with its text, units, leaders, artefacts and the map', () => {
    const s = newGame({ players: 3, seed: 5 })
    const pack = worldPack(s).markdown
    expect(pack).toContain('Abstract, not literal')
    expect(pack).toContain('## Reading the game record')
    for (const id of s.game.cardIds) expect(pack).toContain(`### \`card:${id}\``)
    expect(pack).toContain('`spear` Spear')
    expect(pack).toContain('## Leaders')
    expect(pack).toContain('`artefact:greatLibrary` Great Library')
    for (const a of s.game.map.areas) expect(pack).toContain(`\`area:${a.id}\` ${a.name}`)
  })

  it('changes with the card set and the map (CE)', () => {
    const ce = newGame({ players: 3, seed: 5, options: { map: 'ce', cardSets: ['ce'] } })
    const pack = worldPack(ce)
    expect(pack.key).toContain('cards-ce/map-')
    expect(pack.markdown).not.toBe(worldPack(newGame({ players: 3, seed: 5 })).markdown)
    expect(pack.markdown).toContain('Pharaonic Egyptians')
    expect(pack.markdown).toContain('New Dynasty')
  })
})

describe('layered chronicle export', () => {
  let s = playOn(newGame({ players: 3, seed: 5 }), 200)
  const e1 = Object.values(s.game.empires)[0]
  const ev = s.game.chronicle
  const chapter = (title: string, through: number, seg: string, summary?: string): GameAction =>
    ({ type: 'CHRONICLE', playerId: 'p1', title, text: `${title} text.`, coversThroughEvent: through, ...(summary ? { summary } : {}), segments: [{ id: seg, anchor: { turn: 1, age: 1, events: [] }, entities: [`empire:${e1.id}`], text: `${seg} scene.` }] })
  s = play(s, chapter('First', ev[3].seq, 'c1-s1', 'First summary.'))
  s = play(s, { type: 'CHRONICLE', playerId: 'p1', title: 'Second', text: 'Second text, no summary.', coversThroughEvent: ev[6].seq })
  s = play(s, chapter('Third', ev[9].seq, 'c3-s1'))
  s = play(s, chapter('Fourth', ev[12].seq, 'c4-s1'))
  s = play(s, { type: 'NOTE', playerId: 'p2', text: 'We should hold the river.', private: false })
  s = play(s, { type: 'NOTEBOOK', playerId: 'p3', text: '### Cast\n- Aelia (char:aelia-the-scribe)' })
  s = playOn(s, 60, 500)
  const genesis = genesisOf(s)
  const undone = applyUndoAction(genesis, s, null)
  if (!undone.ok) throw new Error(undone.error)
  s = undone.state as GameState
  const feed = narrativeFeed(s)
  const doc = chronicleExport(s, { chat: [{ author: 'Bob', text: 'Nice pass.', at: '2026-01-01T00:00:00Z' }], feed })

  it('has every layer, in order', () => {
    const order = ['## How to reply', '# 7 Ages — world pack', '## The notebook', '## The story so far', '## The last chapters, in full', '## Earlier scenes of who and what appears now', '## What happened since', '## The full record since the last chapter', '## The rulers’ notes', '## Moves taken back', '## Table talk', '## The world now', '## Ids in play']
    let at = -1
    for (const h of order) {
      const i = doc.indexOf(h)
      expect(i, h).toBeGreaterThan(at)
      at = i
    }
  })

  it('sends summaries for older chapters (full text when there is none), and the last two in full', () => {
    const story = doc.slice(doc.indexOf('## The story so far'), doc.indexOf('## The last chapters, in full'))
    expect(story).toContain('First summary.')
    expect(story).not.toContain('First text.')
    expect(story).toContain('Second text, no summary.')
    const last = doc.slice(doc.indexOf('## The last chapters, in full'), doc.indexOf('## Earlier scenes'))
    expect(last).toContain('Third text.')
    expect(last).toContain('Fourth text.')
  })

  it('brings back earlier scenes of the entities the new record touches', () => {
    const earlier = doc.slice(doc.indexOf('## Earlier scenes'), doc.indexOf('## What happened since'))
    expect(earlier).toContain('c1-s1 scene.')
    expect(earlier).toContain(`empire:${e1.id}`)
    expect(earlier).not.toContain('c4-s1 scene.')
  })

  it('carries the reply shape, the player-edited notebook, the record, notes, undos and chat', () => {
    expect(doc).toContain('"segments"')
    expect(doc).toContain('char:aelia-the-scribe')
    expect(doc).toContain('```jsonl')
    expect(doc).toContain('"takenBack":true')
    expect(doc).toContain('We should hold the river.')
    expect(doc).toContain('Bob: Nice pass.')
    expect(doc).toContain(`\`empire:${e1.id}\``)
  })

  it('leaves the world pack out on request, naming its key', () => {
    const lean = chronicleExport(s, { feed, worldPack: 'omit' })
    expect(lean).not.toContain('Abstract, not literal')
    expect(lean).toContain(worldPack(s).key)
    expect(lean).toContain('Given separately: the rules and cards pack')
    expect(lean).toContain('ask for it')
    expect(lean.length).toBeLessThan(doc.length)
  })

  it('is deterministic', () => {
    expect(chronicleExport(s, { chat: [{ author: 'Bob', text: 'Nice pass.', at: '2026-01-01T00:00:00Z' }] })).toBe(doc)
  })
})

describe('private notes in the brief', () => {
  let s = playOn(newGame({ players: 3, seed: 5 }), 40)
  s = play(s, { type: 'NOTE', playerId: 'p1', text: 'P1 secret plan: betray the Celts.', private: true })
  s = play(s, { type: 'NOTE', playerId: 'p2', text: 'P2 secret doubt about the harvest.', private: true })
  s = play(s, { type: 'NOTE', playerId: 'p3', text: 'P3 public speech.', private: false })

  it('leaves out other players’ private notes while the game runs, keeping the viewer’s own, marked', () => {
    const doc = chronicleExport(s, { viewer: 'p1' })
    expect(doc).toContain('P1 secret plan')
    expect(doc).toMatch(/\[private\], turn \d+: P1 secret plan/)
    expect(doc).not.toContain('P2 secret doubt')
    expect(doc).toContain('P3 public speech.')
    // In the record too: only the author's private note carries its text.
    const record = doc.slice(doc.indexOf('```jsonl'))
    expect(record).toContain('P1 secret plan')
    expect(record).not.toContain('P2 secret doubt')
  })

  it('leaves out every private note for an unknown viewer (the platform hook)', () => {
    const doc = chronicleExport(s)
    expect(doc).not.toContain('secret plan')
    expect(doc).not.toContain('secret doubt')
    expect(doc).toContain('P3 public speech.')
  })

  it('includes them all once the game is over', () => {
    const over = { ...s, status: 'completed' as const }
    const doc = chronicleExport(over, { viewer: 'p3' })
    expect(doc).toContain('P1 secret plan')
    expect(doc).toContain('P2 secret doubt')
  })
})
