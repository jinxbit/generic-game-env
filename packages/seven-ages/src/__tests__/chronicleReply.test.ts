import { replayActions } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { fixRequest, MAX_CHAPTER, parseChronicleReply, sanitizeChapterParts } from '../chronicleReply.ts'
import { allSegments, entityTimeline, segmentsByEntity, segmentsByEvent } from '../chronicleIndex.ts'
import { narrativeFeed } from '../chronicleFeed.ts'
import { listEntities } from '../chronicleEntities.ts'
import { inventedEntities } from '../chronicleRegistry.ts'
import type { GameState } from '../rules.ts'
import { newGame, play, rejection, withoutTimestamps } from '../testing.ts'
import type { ChronicleSegment } from '../types.ts'

function playTo(s: GameState, n: number): GameState {
  for (let i = 0; i < n && s.status === 'active'; i++) s = play(s, simplestMove(s, 5), 100 + i)
  return s
}

const reply = (chapter: unknown, extra = '') => `Here is the chapter.\n\n\`\`\`json\n${JSON.stringify(chapter, null, 2)}\n\`\`\`\n${extra}`

describe('structured chronicle replies', () => {
  const s = playTo(newGame({ players: 3, seed: 5 }), 120)
  const empire = Object.values(s.game.empires)[0]
  const area = s.game.map.areas[0].id
  const events = s.game.chronicle.slice(0, 3).map((e) => e.seq)

  it('reads a JSON chapter: title, summary, segments, notebook, image prompts', () => {
    const chapter = {
      title: 'The Year of Holding On',
      summary: 'The pass held.',
      segments: [
        { id: 'c1-s1', anchor: { turn: 1, age: 1, events }, dateline: 'The first spring', entities: [`empire:${empire.id}`, `area:${area}`, 'player:p1', 'char:aelia-the-scribe'], text: 'Aelia wrote it down.' },
        { anchor: { turn: 2, age: 1, events: [] }, entities: [], text: 'Second scene.' },
      ],
      notebook: '### Cast\n- Aelia (char:aelia-the-scribe), a scribe.',
      imagePrompts: ['A scribe in a mountain pass.'],
    }
    const r = parseChronicleReply(reply(chapter), s)
    expect(r.structured).toBe(true)
    expect(r.title).toBe('The Year of Holding On')
    expect(r.summary).toBe('The pass held.')
    expect(r.notebook).toContain('char:aelia-the-scribe')
    expect(r.imagePrompts).toEqual(['A scribe in a mountain pass.'])
    expect(r.segments).toHaveLength(2)
    expect(r.segments![1].id).toBe('c1-s2')
    expect(r.text).toBe('*The first spring*\n\nAelia wrote it down.\n\nSecond scene.')
    expect(r.unknownEntities).toEqual([])
    expect(r.problems).toEqual([])
  })

  it('reports unknown entity ids, unregistered characters and events out of range, without failing', () => {
    const r = parseChronicleReply(reply({ title: 'T', segments: [{ anchor: { turn: 1, age: 1, events: [999999] }, entities: ['empire:nope', 'char:ghost', 'leader:l1', 'banana'], text: 'x' }] }), s)
    expect(r.structured).toBe(true)
    expect(r.unknownEntities).toEqual(['empire:nope', 'banana'])
    expect(r.problems.join(' ')).toMatch(/Unknown entity ids/)
    expect(r.fixes.join(' ')).toMatch(/char:ghost is tagged but never introduced/)
    expect(r.fixes.join(' ')).toMatch(/No notebook line for char:ghost/)
    expect(fixRequest(r)).toMatch(/^The game checked your chapter[\s\S]*Unknown entity ids: empire:nope, banana[\s\S]*send the whole chapter again/)
    expect(r.problems.join(' ')).toMatch(/#999999/)
  })

  it('falls back to free text without a JSON block, or with a broken one', () => {
    const free = parseChronicleReply('# A Title\nThe pass held.\n\n## Notebook\n### Cast', s)
    expect(free).toMatchObject({ title: 'A Title', text: 'The pass held.', notebook: '### Cast', structured: false, segments: null })
    const broken = parseChronicleReply('# T\n```json\n{ nope\n```', s)
    expect(broken.structured).toBe(false)
    expect(broken.errors[0]).toMatch(/doesn't parse.*line 1/)
  })

  it('stores a structured chapter through the CHRONICLE action, round trip', () => {
    const r = parseChronicleReply(reply({ title: 'One', summary: 'Sum.', segments: [{ anchor: { turn: 1, age: 1, events }, entities: [`empire:${empire.id}`], text: 'Scene.' }] }), s)
    const through = s.game.chronicle[s.game.chronicle.length - 1].seq
    const after = play(s, { type: 'CHRONICLE', playerId: 'p1', title: r.title, text: r.text, coversThroughEvent: through, summary: r.summary!, segments: r.segments! })
    const entry = after.game.chronicleEntries.at(-1)!
    expect(entry.summary).toBe('Sum.')
    expect(entry.segments).toEqual(r.segments)
    expect(withoutTimestamps(replayActions(newGame({ players: 3, seed: 5 }), after.actionHistory))).toEqual(withoutTimestamps(after))
  })

  it('shapes and caps what the action stores; absent parts add no fields', () => {
    expect(sanitizeChapterParts(1, {})).toEqual({})
    expect(sanitizeChapterParts(1, { summary: '  ', segments: [{ text: '' }, 'x'], imagePrompts: [] })).toEqual({})
    const parts = sanitizeChapterParts(3, { segments: [{ id: 'a', text: 'x', anchor: { turn: 2.7, events: [5, 5, -1, 'x'] }, entities: ['a', 'a', 7] }, { id: 'a', text: 'y' }] })
    expect(parts.segments).toEqual([
      { id: 'a', anchor: { turn: 2, age: 0, events: [5] }, entities: ['a'], text: 'x' },
      { id: 'a-2', anchor: { turn: 0, age: 0, events: [] }, entities: [], text: 'y' },
    ])
  })

  it('stores a plain chapter exactly as before, and old games replay identically', () => {
    const through = s.game.chronicle[s.game.chronicle.length - 1].seq
    const after = play(s, { type: 'CHRONICLE', playerId: 'p1', title: 'Plain', text: 'Prose.', coversThroughEvent: through })
    expect(Object.keys(after.game.chronicleEntries.at(-1)!).sort()).toEqual(['author', 'coversThroughEvent', 'seq', 'text', 'title', 'turn'])
    // A state saved before these fields existed (no summary/segments anywhere) replays to the same state.
    expect(withoutTimestamps(replayActions(newGame({ players: 3, seed: 5 }), after.actionHistory))).toEqual(withoutTimestamps(after))
  })
})

describe('chronicle indexes', () => {
  const base = playTo(newGame({ players: 3, seed: 5 }), 200)
  const [e1, e2] = Object.values(base.game.empires)
  const ev = base.game.chronicle
  const seg = (id: string, turn: number, events: number[], entities: string[]): ChronicleSegment => ({ id, anchor: { turn, age: 1, events }, entities, text: id })
  let s = play(base, { type: 'CHRONICLE', playerId: 'p1', title: 'One', text: 'x', coversThroughEvent: ev[5].seq, segments: [seg('c1-s2', 2, [ev[4].seq], [`empire:${e1.id}`]), seg('c1-s1', 1, [ev[1].seq], [`empire:${e1.id}`, `empire:${e2.id}`])] })
  s = play(s, { type: 'CHRONICLE', playerId: 'p2', title: 'Two', text: 'y', coversThroughEvent: ev[ev.length - 1].seq, segments: [seg('c2-s1', 1, [ev[2].seq], [`empire:${e2.id}`])] })

  it('orders scenes by game time, not by chapter', () => {
    expect(allSegments(s.game.chronicleEntries).map((r) => r.segment.id)).toEqual(['c1-s1', 'c2-s1', 'c1-s2'])
    expect(segmentsByEntity(s.game.chronicleEntries).get(`empire:${e1.id}`)!.map((r) => r.segment.id)).toEqual(['c1-s1', 'c1-s2'])
    expect(segmentsByEvent(s.game.chronicleEntries).get(ev[2].seq)!.map((r) => r.chapter)).toEqual([2])
  })

  it('builds an entity’s timeline: its scenes and its un-narrated events, in game order', () => {
    const feed = narrativeFeed(s)
    const t = entityTimeline(s, `empire:${e1.id}`, feed)
    const scenes = t.filter((x) => x.kind === 'segment').map((x) => (x.kind === 'segment' ? x.segment.id : ''))
    expect(scenes).toEqual(['c1-s1', 'c1-s2'])
    const events = t.flatMap((x) => (x.kind === 'event' ? [x.event] : []))
    expect(events.length).toBeGreaterThan(0)
    for (const e of events) expect([ev[1].seq, ev[2].seq, ev[4].seq]).not.toContain(e.seq)
    for (let i = 1; i < t.length; i++) {
      const turn = (x: (typeof t)[number]) => (x.kind === 'event' ? x.event.turn : x.segment.anchor.turn)
      expect(turn(t[i])).toBeGreaterThanOrEqual(turn(t[i - 1]))
    }
  })
})

// The reply that was rejected in play (chronicle-turn4.json): bare JSON, 13
// long segments sharing events, a turn-0 anchor, a string notebook starting
// "## Notebook", plain-string image prompts, char:/player-UUID/leader ids.
// Synthetic text of the same lengths.
describe('a long chapter reply as Claude actually wrote it', () => {
  const s = playTo(newGame({ players: 3, seed: 5 }), 120)
  const lastEvent = s.game.chronicle[s.game.chronicle.length - 1].seq
  const empires = Object.keys(s.game.empires)
  const filler = (n: number) => 'The river rose and the reeds bent. '.repeat(Math.ceil(n / 35)).slice(0, n)
  const lengths = [866, 3257, 2100, 1800, 2600, 2900, 1900, 2200, 2500, 2400, 1700, 2000, 2300]
  const shared = [6, 7, 8, 9, 10].filter((e) => e <= lastEvent)
  const notebook = `## Notebook\n### Cast\n- **Aelia** (char:aelia-the-scribe), a scribe.\n### Threads\n- **The Reed Ford** (thread:reed-ford), who holds the crossing.\n${filler(7300)}`
  const chapter = {
    title: 'The Reeds Remember',
    summary: filler(1000),
    segments: lengths.map((n, i) => ({
      id: `c1-s${i + 1}`,
      anchor: { turn: i === 0 ? 0 : 1 + (i >> 2), age: 1, events: i === 0 ? [1, 2, 3, 4] : shared },
      dateline: `The ${i + 1}th spring`,
      entities: [`empire:${empires[i % empires.length]}`, 'char:aelia-the-scribe', 'thread:reed-ford', 'player:421a8048-db0f-47b9-baab-0b919341b4d5', 'leader:l16', 'area:nowhere-land'],
      text: filler(n),
    })),
    notebook,
    imagePrompts: ['A ford at dawn.', 'A scribe by lamplight.'],
  }
  const raw = JSON.stringify(chapter, null, 2)
  const through = lastEvent

  const store = (r: ReturnType<typeof parseChronicleReply>) =>
    play(s, { type: 'CHRONICLE', playerId: 'p1', title: r.title, text: r.segments ? '' : r.text, coversThroughEvent: through, ...(r.notebook ? { notebook: r.notebook } : {}), ...(r.summary ? { summary: r.summary } : {}), ...(r.segments ? { segments: r.segments } : {}), ...(r.imagePrompts ? { imagePrompts: r.imagePrompts } : {}) })

  it.each([
    ['bare', raw],
    ['fenced', '```json\n' + raw + '\n```'],
    ['fenced without a language', 'Here it is:\n```\n' + raw + '\n```'],
    ['bare after a line of chat', 'Here is chapter one.\n\n' + raw],
    ['wrapped in a chapter object', JSON.stringify({ chapter: { title: chapter.title, summary: chapter.summary }, segments: chapter.segments, notebook, imagePrompts: chapter.imagePrompts })],
  ])('reads it %s, with warnings only, and stores it', (_label, text) => {
    const r = parseChronicleReply(text, s)
    expect(r.errors).toEqual([])
    expect(r.structured).toBe(true)
    expect(r.title).toBe('The Reeds Remember')
    expect(r.segments).toHaveLength(13)
    expect(r.segments![0].anchor).toMatchObject({ turn: 0, events: [1, 2, 3, 4] })
    expect(r.notebook).toBe(notebook)
    expect(r.imagePrompts).toEqual(chapter.imagePrompts)
    // Registered char:/thread: ids, the seat ids and minted leaders are known; only the made-up area is not.
    expect(r.unknownEntities).toEqual(['player:421a8048-db0f-47b9-baab-0b919341b4d5', 'area:nowhere-land'])
    const after = store(r)
    const entry = after.game.chronicleEntries.at(-1)!
    expect(entry.text).toBe(r.text)
    expect(entry.segments).toHaveLength(13)
    expect(after.game.chronicleNotebook).toBe(notebook)
    // The log carries the chapter once: its text is rebuilt from the scenes.
    expect((after.actionHistory.at(-1)!.action as unknown as { text: string }).text).toBe('')
    expect(withoutTimestamps(replayActions(newGame({ players: 3, seed: 5 }), after.actionHistory))).toEqual(withoutTimestamps(after))
  })

  it('takes a chapter twice that size', () => {
    const twice = { ...chapter, segments: [...chapter.segments, ...chapter.segments.map((x, i) => ({ ...x, id: `c1-s${14 + i}` }))] }
    const r = parseChronicleReply(JSON.stringify(twice), s)
    expect(r.errors).toEqual([])
    expect(r.text.length).toBeGreaterThan(55000)
    expect(store(r).game.chronicleEntries.at(-1)!.segments).toHaveLength(26)
  })

  it('takes lenient parts: notebook changes, prompt objects, event strings and ranges', () => {
    const r = parseChronicleReply(
      JSON.stringify({
        title: 'T',
        segments: [{ id: 'c1-s1', anchor: { turn: '2', age: 1, events: ['#1', '2-3', 'soon'] }, entities: [], text: 'x' }],
        notebook: { added: ['Aelia (char:aelia-the-scribe), a scribe'], changed: 'The ford is lost' },
        imagePrompts: [{ segment: 'c1-s1', prompt: 'A ford.' }, 'A scribe.'],
      }),
      s,
    )
    expect(r.errors).toEqual([])
    expect(r.segments![0].anchor).toEqual({ turn: 2, age: 1, events: [1, 2, 3] })
    expect(r.problems.join(' ')).toMatch(/segment c1-s1: anchor\.events must be event numbers; ignored "soon"/)
    expect(r.notebook).toContain('### Updates with chapter 1')
    expect(r.notebook).toContain('- Aelia (char:aelia-the-scribe), a scribe')
    expect(r.notebook).toContain('- changed: The ford is lost')
    expect(r.imagePrompts).toEqual(['(c1-s1) A ford.', 'A scribe.'])
  })

  it('says what is wrong, and where, when it really is invalid', () => {
    const broken = parseChronicleReply(raw.replace('"title"', 'title'), s)
    expect(broken.errors[0]).toMatch(/doesn't parse.*line 2, column 3/)
    expect(parseChronicleReply('{ "title": "T", "segments": [{ "text": "" }, 7] }', s).errors[0]).toMatch(/no scenes/)
    const skipped = parseChronicleReply('{ "title": "T", "segments": [{ "id": "c1-s4", "text": "" }, 7, { "text": "ok" }] }', s)
    expect(skipped.errors).toEqual([])
    expect(skipped.problems).toEqual(expect.arrayContaining(['segment c1-s4: no `text`; skipped.', 'segment #2: not an object; skipped.']))
    expect(parseChronicleReply('[1, 2]', s).errors).toEqual([])
    expect(parseChronicleReply('```json\n[1, 2]\n```', s).errors[0]).toMatch(/a list/)
    const huge = parseChronicleReply(JSON.stringify({ title: 'T', segments: Array.from({ length: 5 }, () => ({ text: filler(50000) })) }), s)
    expect(huge.errors[0]).toMatch(new RegExp(`limit is ${MAX_CHAPTER}`))
    expect(rejection(s, { type: 'CHRONICLE', playerId: 'p1', title: 'T', text: filler(MAX_CHAPTER + 1), coversThroughEvent: through })).toMatch(/too long/)
  })
})

describe('invented entities, registered by use', () => {
  const s = playTo(newGame({ players: 3, seed: 5 }), 60)
  const notebook = [
    '## Notebook',
    '### Cast',
    '- Aelia (char:aelia-the-scribe), a scribe.',
    '### World-wide threads',
    '- **The Three Dawns** — three omens seen across the world.',
    '- The Peoples Not Called: those no empire claims.',
    '- motif:salt-roads, the salt roads.',
  ].join('\n')
  const seg = (entities: string[], text = 'x') => ({ anchor: { turn: 1, age: 1, events: [] }, entities, text })

  it('names an id from a notebook heading or bullet without the id written in (the turn-4 reply): no warning', () => {
    const r = parseChronicleReply(JSON.stringify({ title: 'T', segments: [seg(['char:the-three-dawns', 'char:the-peoples-not-called', 'char:aelia-the-scribe'])], notebook }), s)
    expect(r.unknownEntities).toEqual([])
    expect(r.problems).toEqual([])
    const reg = inventedEntities(notebook, [{ text: '', segments: r.segments! }])
    expect(reg.find((e) => e.id === 'char:the-three-dawns')).toMatchObject({ name: 'The Three Dawns', named: true, notebook: ['- **The Three Dawns** — three omens seen across the world.'] })
    expect(reg.find((e) => e.id === 'char:the-peoples-not-called')).toMatchObject({ name: 'The Peoples Not Called', named: true })
    expect(reg.find((e) => e.id === 'char:aelia-the-scribe')).toMatchObject({ name: 'Aelia', named: true })
  })

  it('asks for a fix when a scene links an id it does not tag, and stays quiet when all is in order', () => {
    const bad = parseChronicleReply(JSON.stringify({ title: 'T', segments: [seg(['char:aelia-the-scribe'], 'As [Aelia](char:aelia-the-scribe) saw, [Mara](char:mara) did not.')], notebook: `${notebook}\n- Mara (char:mara).` }), s)
    expect(bad.fixes).toEqual(['Scene c1-s1 links char:mara in its text but doesn\'t list it in its `entities`.'])
    expect(fixRequest(bad)).toContain('Scene c1-s1 links char:mara')
    const good = parseChronicleReply(JSON.stringify({ title: 'T', segments: [seg(['char:aelia-the-scribe'], 'As [Aelia](char:aelia-the-scribe) saw.')], notebook }), s)
    expect(good.fixes).toEqual([])
    expect(fixRequest(good)).toBe('')
  })

  it('names from a link first, reads motif: as thread:, and title-cases a bare slug with a warning', () => {
    const r = parseChronicleReply(JSON.stringify({ title: 'T', segments: [seg(['motif:salt-roads', 'char:new-one', 'thread:silent-one'], 'Then [Mara of the Ford](char:new-one) came.')], notebook }), s)
    expect(r.segments![0].entities).toEqual(['thread:salt-roads', 'char:new-one', 'thread:silent-one'])
    expect(r.unknownEntities).toEqual([])
    expect(r.problems).toEqual([])
    expect(r.fixes).toEqual(['New thread:silent-one is tagged but never introduced in the text with a [Name](id) link.', 'No notebook line for char:new-one, thread:silent-one: every char: and thread: id needs a line in the notebook that contains it.'])
    const reg = inventedEntities(notebook, [{ text: '', segments: r.segments! }])
    expect(reg.find((e) => e.id === 'char:new-one')!.name).toBe('Mara of the Ford')
    expect(reg.find((e) => e.id === 'thread:salt-roads')).toMatchObject({ name: 'The salt roads', notebook: ['- motif:salt-roads, the salt roads.'] })
    expect(reg.find((e) => e.id === 'thread:silent-one')).toMatchObject({ name: 'Silent One', named: false })
  })

  it('makes stored chapters linkable: their tags and links register the ids, with no new stored state', () => {
    const through = s.game.chronicle[s.game.chronicle.length - 1].seq
    const r = parseChronicleReply(JSON.stringify({ title: 'T', segments: [seg(['thread:reed-ford'], 'At [the Reed Ford](thread:reed-ford).')] }), s)
    const after = play(s, { type: 'CHRONICLE', playerId: 'p1', title: 'T', text: '', coversThroughEvent: through, segments: r.segments! })
    const ids = listEntities(after).filter((e) => e.kind === 'thread')
    expect(ids).toEqual([{ id: 'thread:reed-ford', kind: 'thread', name: 'the Reed Ford' }])
    // Game ids that don't exist are still reported.
    expect(parseChronicleReply(JSON.stringify({ title: 'T', segments: [seg(['empire:nope', 'thread:reed-ford'])] }), after).unknownEntities).toEqual(['empire:nope'])
  })
})
