import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { annalsRequest, chronicleAI } from '../chronicleAI.ts'
import { ANNALS_LEDGER_TEMPLATE, annalsBacklog, annalsBrief, annalsEnd, annalsThrough, eventsToTell, gameWords, parseAnnalsReply } from '../chronicleAnnals.ts'
import { narrativeFeed } from '../chronicleFeed.ts'
import { CHRONICLE_GUIDE, RECORD_TO_ANNALS } from '../chronicleGuide.ts'
import type { GameState } from '../rules.ts'
import { newGame, play, rejection } from '../testing.ts'
import type { AnnalEntry } from '../types.ts'

/** Plays on until turn `turn` has begun. */
function playTo(turn: number): GameState {
  let s = newGame({ players: 3, seed: 5, options: { map: 'ce', cardSets: ['ce'] } })
  for (let i = 0; i < 3000 && s.status === 'active' && s.turn < turn; i++) s = play(s, simplestMove(s, 5), 900 + i)
  return s
}

/** A reply that tells each event to tell in its own entry, naming its empires. */
function replyFor(s: GameState, through: number, edit: (e: Record<string, unknown>[]) => void = () => {}, ledger = `${ANNALS_LEDGER_TEMPLATE}\n- \`char:the-old-ford\` The old ford (Assyria)`): string {
  const entries: Record<string, unknown>[] = eventsToTell(s, through).tell.map((e) => ({
    events: [e.seq],
    year: 'c. 1790 BC',
    place: 'Somewhere',
    text: 'It happened, as the record says.',
    entities: (e.empires ?? []).map((x) => `empire:${x}`),
    knownTo: (e.empires ?? []).map((x) => `empire:${x}`),
    followsFrom: [],
  }))
  edit(entries)
  return '```json\n' + JSON.stringify({ entries, ledger }) + '\n```'
}

describe('the annals pass', () => {
  const s = playTo(3)
  const feed = narrativeFeed(s)
  const through = annalsEnd(s)!

  it('tells one round at a time, from the first untold turn', () => {
    expect(annalsThrough(s)).toBe(0)
    expect(s.game.chronicle.find((e) => e.seq === through)?.turn).toBe(1)
    expect(annalsBacklog(s)).toBe(true)
    expect(eventsToTell(s, through).tell.length).toBeGreaterThan(0)
    expect(eventsToTell(s, through).context.map((e) => e.kind)).not.toContain('empireRises')
  })

  it('briefs Claude with the translation rules and the round’s record, without identities or chapters', () => {
    const brief = annalsBrief(s, { feed })!
    expect(brief.through).toBe(through)
    expect(brief.prompt).toContain(RECORD_TO_ANNALS)
    expect(CHRONICLE_GUIDE).toContain(RECORD_TO_ANNALS)
    expect(brief.prompt).toContain('## Events to tell')
    expect(brief.prompt).toContain('## The ledger')
    expect(brief.prompt).not.toContain('Who the peoples are')
    expect(brief.prompt).not.toContain('The story so far')
    for (const e of eventsToTell(s, through).tell) expect(brief.prompt).toContain(`#${e.seq} `)
    expect(annalsRequest(s, { feed })).toMatchObject({ kind: 'annals', context: { through }, background: true })
  })

  it('keeps a good reply, which moves the annals on', () => {
    const kept = chronicleAI.keep('annals', replyFor(s, through), s, { through }, 'p1')
    expect(kept.ok).toBe(true)
    const after = play(s, (kept as unknown as { action: never }).action)
    expect(annalsThrough(after)).toBe(through)
    expect(after.game.annals?.length).toBe(eventsToTell(s, through).tell.length)
    expect(after.game.annals?.[0].id).toBe(`annal:${after.game.annals?.[0].events[0]}`)
    expect(after.game.annalsLedger).toContain('char:the-old-ford')
    // The next pass starts where this one stopped, and links back are kept.
    const next = annalsEnd(after)!
    expect(next).toBeGreaterThan(through)
    const first = after.game.annals![0].id
    const linked = parseAnnalsReply(replyFor(after, next, (es) => (es[0].followsFrom = [first, 'annal:99999'])), after, next)
    expect(linked.errors).toEqual([])
    expect(linked.entries[0].followsFrom).toEqual([first])
    expect(linked.problems.join(' ')).toContain('annal:99999')
    // The same stretch can't be stored twice.
    expect(rejection(after, (kept as unknown as { action: never }).action)).toMatch(/already reach/)
  })

  it('refuses a reply that misses an event, tells one twice, reads as a game or uses unknown ids, and asks for a fix', () => {
    const missing = parseAnnalsReply(replyFor(s, through, (es) => es.pop()), s, through)
    expect(missing.errors.join(' ')).toMatch(/told in no entry/)
    const twice = parseAnnalsReply(replyFor(s, through, (es) => es.push({ ...es[0] })), s, through)
    expect(twice.errors.join(' ')).toMatch(/in two entries/)
    const gamey = parseAnnalsReply(replyFor(s, through, (es) => (es[0].text = 'They drew a 1 and lost two counters in the second round.')), s, through)
    expect(gamey.errors.join(' ')).toMatch(/reads as a game: counter, drew a number, round/)
    const unknown = parseAnnalsReply(replyFor(s, through, (es) => (es[0].entities = ['char:nobody-registered'])), s, through)
    expect(unknown.errors.join(' ')).toMatch(/char:nobody-registered/)
    const kept = chronicleAI.keep('annals', replyFor(s, through, (es) => es.pop()), s, { through }, 'p1')
    expect(kept).toMatchObject({ ok: false })
    expect((kept as { fix?: string }).fix).toMatch(/can’t be kept yet/)
  })

  it('finds game words in prose but not in link targets', () => {
    expect(gameWords('The [Babylonians](card:1107) held the ford.')).toEqual([])
    expect(gameWords('Manoeuvre came next, at level 3, in turn 4.')).toEqual(['level', 'turn N', 'an action name'])
    expect(gameWords('A thousand men crossed under fire; the walls held.')).toEqual([])
  })

  it('is cleared with the rest of the chronicle', () => {
    const kept = chronicleAI.keep('annals', replyFor(s, through), s, { through }, 'p1') as unknown as { action: never }
    const cleared = play(play(s, kept.action), { type: 'CHRONICLE_CLEAR', playerId: 'p1' })
    expect(cleared.game.annals).toBeUndefined()
    expect(annalsThrough(cleared)).toBe(0)
  })

  it('caps what the rules store, and only events of the stretch', () => {
    const entry: AnnalEntry = { id: 'x', turn: 1, events: [through + 5], year: '', place: '', text: 'Later.', entities: [], knownTo: [], followsFrom: [] }
    expect(rejection(s, { type: 'CHRONICLE_ANNALS', playerId: 'p1', entries: [entry], coversThroughEvent: through })).toMatch(/at least one event of this stretch/)
  })
})
