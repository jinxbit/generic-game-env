import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { AUTOMATIC_NARRATIVE, articleHistory, autoChronicleOn, autoChronicleOption, autoSourcesOn, roundEnded, articleRequest, articleStatus, askRequest, chapterBacklog, chapterEnd, chapterRequest, chronicleAI, latestArticles, mentionTerms, retellRequest } from '../chronicleAI.ts'
import { listEntities } from '../chronicleEntities.ts'
import { narrativeFeed } from '../chronicleFeed.ts'
import { NOTEBOOK_TEMPLATE } from '../chronicleGuide.ts'
import { referenceDelta } from '../chronicleRelevance.ts'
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

const keep = chronicleAI.keep

const chapterReply = (s: GameState, title: string, entities: string[] = []) =>
  '```json\n' +
  JSON.stringify({
    title,
    summary: 'What happened.',
    segments: [{ id: 'c1-s1', anchor: { turn: s.turn, age: 1, events: [] }, entities, text: 'The scene.' }],
    notebook: '### Cast\n- nobody yet',
  }) +
  '\n```'

describe('the chapter after every round', () => {
  const { before, after } = roundEnd(newGame({ players: 3, seed: 5 }))

  it('sees a round end, not other moves; the room option reads as on unless switched off', () => {
    expect(roundEnded(before, after)).toBe(true)
    const mid = play(after, simplestMove(after, 5), 900)
    expect(mid.turn).toBe(after.turn)
    expect(roundEnded(after, mid)).toBe(false)
    expect(autoChronicleOption(after)).toBe(true)
    expect(autoChronicleOption({ ...after, options: { ...after.options, autoChronicle: false } })).toBe(false)
    // A room from before the option reads as on.
    const { autoChronicle: _, ...legacy } = after.options
    expect(autoChronicleOption({ ...after, options: legacy as GameState['options'] })).toBe(true)
  })

  it('is due only while the automatic narrative is on (off for now: Lior, 11 Dec 2026)', () => {
    expect(AUTOMATIC_NARRATIVE).toBe(false)
    expect(autoChronicleOn(after)).toBe(false)
    expect(autoSourcesOn(after)).toBe(false)
    expect(chronicleAI.chapterDue!(before, after)).toBe(false)
  })

  it('sends the brief with the chat, and keeps the reply as an auto chapter', () => {
    const req = chapterRequest(after, { chat: [{ author: 'Ana', text: 'Hold the river!', at: '2026-12-08T00:00:00Z' }] })!
    expect(req).toMatchObject({ kind: 'chapter', background: true })
    expect(req.prompt).toContain('Hold the river!')
    const kept = keep('chapter', chapterReply(after, 'The First Year'), after, req.context, 'p2')
    if (!kept.ok || !kept.action) throw new Error(kept.ok ? 'no action' : kept.error)
    const s = play(after, kept.action as GameAction)
    // The finished round only: what the new turn has begun with waits for its own chapter.
    const lastOfRound = after.game.chronicle.filter((e) => e.turn < after.turn).at(-1)!.seq
    expect(s.game.chronicleEntries.at(-1)).toMatchObject({ title: 'The First Year', auto: true, author: 'p2', coversThroughEvent: lastOfRound })
    expect(chapterBacklog(s)).toBe(false)
    const rest = chapterEnd(s)
    expect(rest === null || rest === after.game.chronicle.at(-1)!.seq).toBe(true)
    // A second reply for the same brief is refused.
    expect(keep('chapter', chapterReply(after, 'Again'), s, req.context, 'p2').ok).toBe(false)
  })

  it('asks for a fix when the reply cannot be stored', () => {
    const req = chapterRequest(after)!
    const kept = keep('chapter', '```json\n{ "title": \n```', after, req.context, 'p1')
    expect(kept.ok).toBe(false)
    if (!kept.ok) expect(kept.fix).toMatch(/JSON/)
  })
})

describe('questions, retellings and articles', () => {
  const start = playOn(newGame({ players: 3, seed: 5 }), 80)
  const empire = Object.values(start.game.empires)[0]
  const id = `empire:${empire.id}`
  const s = play(start, { type: 'CHRONICLE', playerId: 'p1', title: 'One', text: '', coversThroughEvent: start.game.chronicle.at(-1)!.seq, summary: 'Sum.', segments: [{ id: 'c1-s1', anchor: { turn: 1, age: 1, events: [] }, entities: [id], text: 'The scene.' }] } as GameAction)

  it('answers a question without keeping anything', () => {
    const req = askRequest(s, 'Who rules?', [{ question: 'Earlier?', answer: 'Yes.' }])
    expect(req.prompt).toMatch(/do not write a chapter/)
    expect(req.prompt.endsWith('Who rules?')).toBe(true)
    expect(keep('ask', '  The king.  ', s, req.context, 'p1')).toEqual({ ok: true, action: null, text: 'The king.' })
  })

  it('keeps a retelling written by Claude', () => {
    const req = retellRequest(s, id)
    const kept = keep('retell', '# The Long Road\nThey walked.', s, req.context, 'p3')
    if (!kept.ok || !kept.action) throw new Error('not kept')
    const after = play(s, kept.action as GameAction)
    expect(after.game.chronicleRetellings?.at(-1)).toMatchObject({ entityId: id, title: 'The Long Road', coversSegments: ['c1-s1'] })
  })

  it('keeps an article per entity with its earlier revisions, and marks it out of date after later chapters', () => {
    const req = articleRequest(s, id)
    expect(req.prompt).toContain('The scene.')
    const reply = (title: string) =>
      '```json\n' + JSON.stringify({ title, lead: 'A kingdom.', infobox: [['Capital', 'Ur'], ['bad']], sections: [{ heading: 'Origins', text: 'Old.' }], seeAlso: ['area:ur', 'nonsense'], media: [{ caption: 'A tablet', prompt: 'A clay tablet, photographed.' }], references: ['The Chronicle, chapter 1.', 7, ' '] }) + '\n```'
    expect(req.prompt).toContain('about the **state and its land**, not the people')
    expect(req.prompt).toContain('**Footnotes.**')
    const kept = keep('article', reply('Kingdom'), s, req.context, 'p2')
    if (!kept.ok || !kept.action) throw new Error('not kept')
    let after = play(s, kept.action as GameAction)
    const article = articleStatus(after, id)
    expect(article.article).toMatchObject({ title: 'Kingdom', infobox: [['Capital', 'Ur']], seeAlso: ['area:ur'], chapters: 1, references: ['The Chronicle, chapter 1.'] })
    expect(article.outOfDate).toBe(false)
    const again = keep('article', reply('Kingdom, revised'), after, req.context, 'p2')
    if (!again.ok || !again.action) throw new Error('not kept')
    after = play(after, again.action as GameAction)
    expect(articleStatus(after, id).article?.title).toBe('Kingdom, revised')
    expect(articleHistory(after, id).map((a) => a.title)).toEqual(['Kingdom', 'Kingdom, revised'])
    expect(latestArticles(after)).toHaveLength(1)
    const wished = articleRequest(after, id, { request: '  Shorter, please.  ' })
    expect(wished.prompt).toContain('“Shorter, please.”')
    expect(wished.prompt).toContain('## The current revision')
    expect(articleRequest(after, id).prompt).not.toContain('## The current revision')
    const shorter = keep('article', reply('Kingdom, short'), after, wished.context, 'p2')
    if (!shorter.ok || !shorter.action) throw new Error('not kept')
    expect(articleHistory(play(after, shorter.action as GameAction), id).at(-1)).toMatchObject({ title: 'Kingdom, short', request: 'Shorter, please.' })
    let many = after
    for (let i = 0; i < 12; i++) many = play(many, again.action as GameAction)
    expect(articleHistory(many, id)).toHaveLength(10)
    after = play(after, { type: 'CHRONICLE', playerId: 'p1', title: 'Two', text: '', coversThroughEvent: after.game.chronicle.at(-1)!.seq, segments: [{ id: 'c2-s1', anchor: { turn: 2, age: 1, events: [] }, entities: [id], text: 'Later.' }] } as GameAction)
    expect(articleStatus(after, id).outOfDate).toBe(true)
    const bad = keep('article', 'not json', s, req.context, 'p2')
    expect(bad.ok).toBe(false)
    if (!bad.ok) expect(bad.fix).toBeTruthy()
  })

  it('adds the other players’ private notes for a redacted viewer', () => {
    const noted = play(play(s, { type: 'NOTE', playerId: 'p2', text: 'I will betray them.', private: true }), { type: 'NOTE', playerId: 'p1', text: 'Mine.', private: true })
    const hidden = chronicleAI.hiddenContext!(noted, 'p1')
    expect(hidden).toContain('I will betray them.')
    expect(hidden).not.toContain('Mine.')
    expect(chronicleAI.hiddenContext!(s, 'p1')).toBe('')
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
    expect(referenceDelta(rewritten, narrativeFeed(rewritten)).given.length).toBeGreaterThan(0)
  })
})

describe('named events', () => {
  it('finds a page asked for by name in the scenes that mention it', () => {
    expect(mentionTerms('The Battle of Tel Ashur')).toEqual(['the battle of tel ashur', 'tel ashur'])
    const start = playOn(newGame({ players: 3, seed: 5 }), 40)
    const s = play(start, { type: 'CHRONICLE', playerId: 'p1', title: 'One', text: '', coversThroughEvent: start.game.chronicle.at(-1)!.seq, summary: 'Sum.', segments: [{ id: 'c1-s1', anchor: { turn: 1, age: 1, events: [start.game.chronicle[0].seq] }, entities: [], text: 'The walls of Tel Ashur held for a day.' }] } as GameAction)
    const req = articleRequest(s, 'event:battle-of-tel-ashur', { title: 'Battle of Tel Ashur' })
    expect(req.prompt).toContain('# Write the encyclopedia article on Battle of Tel Ashur')
    expect(req.prompt).toContain('The walls of Tel Ashur held for a day.')
    expect(req.prompt).toContain(`#${start.game.chronicle[0].seq} `)
  })

  it('takes event: ids the notebook registers as entities', () => {
    const s = newGame({ players: 3, seed: 5 })
    s.game.chronicleNotebook = '### Named events\n- [Battle of Tel Ashur](event:battle-of-tel-ashur), turn 3'
    expect(listEntities(s, {}).find((e) => e.id === 'event:battle-of-tel-ashur')).toMatchObject({ kind: 'event', name: 'Battle of Tel Ashur' })
  })
})

describe('a backlog of rounds, one chapter per round', () => {
  it('stops the next chapter at the end of the first untold turn', () => {
    let s = newGame({ players: 3, seed: 5 })
    for (let i = 0; i < 3000 && s.status === 'active' && s.game.turn < 3; i++) s = play(s, simplestMove(s, 5), 500 + i)
    const turns = [...new Set(s.game.chronicle.map((e) => e.turn))]
    expect(turns.length).toBeGreaterThan(1)
    const end = chapterEnd(s)!
    const first = s.game.chronicle.find((e) => e.seq === end)!
    expect(first.turn).toBe(turns[0])
    expect(s.game.chronicle.filter((e) => e.turn === first.turn).every((e) => e.seq <= end)).toBe(true)
    const req = chapterRequest(s)!
    expect(req.context).toEqual({ through: end })
    expect(req.prompt).toContain(`This chapter covers turn ${first.turn} only.`)
    expect(chapterBacklog(s)).toBe(true)
    const kept = keep('chapter', chapterReply(s, 'First'), s, req.context, 'p1')
    if (!kept.ok || !kept.action) throw new Error(kept.ok ? 'nothing kept' : kept.error)
    const after = play(s, kept.action as GameAction)
    expect(after.game.chronicleEntries.at(-1)!.coversThroughEvent).toBe(end)
    expect(chapterEnd(after)!).toBeGreaterThan(end)
  })
})

describe('pictures in the encyclopedia', () => {
  it('puts a stored picture into a frame and keeps it in the next revision', () => {
    let s = newGame({ players: 3, seed: 5 })
    const id = `empire:${Object.values(s.game.empires)[0]?.id ?? 'x'}`
    const article = { type: 'CHRONICLE_ARTICLE', playerId: 'p1', entityId: id, title: 'A', lead: 'L.', infobox: [], sections: [], seeAlso: [], media: [{ caption: 'c', prompt: 'p' }, { caption: 'd', prompt: 'q' }] } as unknown as GameAction
    s = play(s, article)
    const url = 'https://x.supabase.co/storage/v1/object/public/chronicle-images/g1/abc.webp'
    expect(rejection(s, { type: 'CHRONICLE_IMAGE', playerId: 'p2', entityId: id, media: 0, url: 'https://evil.example/x.png' } as GameAction)).toBeTruthy()
    expect(rejection(s, { type: 'CHRONICLE_IMAGE', playerId: 'p2', entityId: id, media: 5, url } as GameAction)).toBeTruthy()
    s = play(s, { type: 'CHRONICLE_IMAGE', playerId: 'p2', entityId: id, media: 1, url } as GameAction)
    expect(articleStatus(s, id).article!.media[1].image).toBe(url)
    s = play(s, article)
    expect(articleStatus(s, id).article!.media[1].image).toBe(url)
    expect(articleHistory(s, id)).toHaveLength(2)
  })
})
