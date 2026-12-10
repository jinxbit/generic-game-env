import { arcCues } from '../chronicleArcs.ts'
import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { annalsRequest, chronicleAI, storyRequest } from '../chronicleAI.ts'
import { ANNALS_LEDGER_TEMPLATE, annalsBacklog, annalsBrief, annalsEnd, annalsEndAll, annalsMarkdown, annalsReplyThrough, annalsThrough, chapterAnnals, eventsToTell, gameWords, parseAnnalsReply, storyAnnals, unwrittenTurns } from '../chronicleAnnals.ts'
import { storyExport } from '../chronicle.ts'
import { narrativeFeed, type BattleRecord, type FeedNames } from '../chronicleFeed.ts'
import { lossWord, outsideControl, renderBattleSheet } from '../chronicleBattleSheet.ts'
import { OUTSIDE_CONTROL } from '../data/chronicleTerms.ts'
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
  const { tell, context } = eventsToTell(s, through)
  const entries: Record<string, unknown>[] = tell.map((e) => ({
    events: [e.seq],
    year: 'c. 1790 BC',
    place: 'Somewhere',
    text: 'It happened, as the record says.',
    entities: (e.empires ?? []).map((x) => `empire:${x}`),
    knownTo: (e.empires ?? []).map((x) => `empire:${x}`),
    followsFrom: [],
  }))
  for (const c of arcCues(s, [...tell, ...context])) entries.push({ arc: c.id, year: 'c. 1790 BC', place: 'Somewhere', text: 'So it was, as the record says.', entities: [], knownTo: [], followsFrom: [] })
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
    // The brief speaks of a historical simulation, never of a game; the chapter guide keeps its own record-to-annals section.
    expect(brief.prompt).toMatch(/^# Historical Simulation Brief \(period /)
    expect(brief.prompt).toContain('## From the simulation record to the annals')
    expect(brief.prompt).not.toContain(RECORD_TO_ANNALS)
    expect(CHRONICLE_GUIDE).toContain(RECORD_TO_ANNALS)
    expect(brief.prompt).not.toMatch(/\bgames?\b|\bplayers?\b|\bturn \d/i)
    expect(brief.prompt).toContain('## Period 1: c. 1800 BC')
    expect(brief.prompt).not.toContain('```jsonl')
    for (const p of s.players) expect(brief.prompt).not.toContain(p.displayName)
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
    const stretch = eventsToTell(s, through)
    const arcs = arcCues(s, [...stretch.tell, ...stretch.context])
    expect(arcs.some((c) => c.kind === 'ambition') && arcs.some((c) => c.kind === 'result')).toBe(true)
    // Every event told once, and an arc entry for each people's ambition, customs and harvest, under its own id.
    expect(after.game.annals?.length).toBe(stretch.tell.length + arcs.length)
    expect(after.game.annals?.filter((a) => /:(ambition|custom|result):/.test(a.id)).map((a) => a.id).sort()).toEqual(arcs.map((c) => c.id).sort())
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

  it('refuses a reply that misses an event, tells one twice, uses the simulation’s labels or unknown ids, and asks for a fix', () => {
    const missing = parseAnnalsReply(replyFor(s, through, (es) => es.splice(es.findIndex((e) => !e.arc), 1)), s, through)
    expect(missing.errors.join(' ')).toMatch(/told in no entry/)
    const noArc = parseAnnalsReply(replyFor(s, through, (es) => es.splice(es.findIndex((e) => e.arc), 1)), s, through)
    expect(noArc.errors.join(' ')).toMatch(/arc entries are missing: annal:\d+:(ambition|custom|result):/)
    const twice = parseAnnalsReply(replyFor(s, through, (es) => es.push({ ...es[0] })), s, through)
    expect(twice.errors.join(' ')).toMatch(/in two entries/)
    const gamey = parseAnnalsReply(replyFor(s, through, (es) => (es[0].text = 'They drew a 1 and lost two counters in the second round.')), s, through)
    expect(gamey.errors.join(' ')).toMatch(/uses the simulation’s labels: counter, drew a number, round/)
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

  it('tells every unwritten turn in one brief, and reads its reply against that stretch', () => {
    const all = annalsEndAll(s)!
    expect(all).toBe(s.game.chronicle.at(-1)!.seq)
    expect(all).toBeGreaterThan(through)
    expect(unwrittenTurns(s)).toBeGreaterThan(1)
    const brief = annalsBrief(s, { feed, through: all })!
    expect(brief.through).toBe(all)
    expect(brief.prompt).toMatch(/Every unwritten period at once, periods 1 to \d/)
    for (const e of eventsToTell(s, all).tell) expect(brief.prompt).toContain(`#${e.seq} `)
    // A reply to the full brief is read to its own end; one to the next round, to the round's.
    const full = replyFor(s, all)
    expect(annalsReplyThrough(s, full)).toBe(all)
    expect(annalsReplyThrough(s, replyFor(s, through))).toBe(through)
    expect(parseAnnalsReply(full, s, all).errors).toEqual([])
    const after = play(s, { type: 'CHRONICLE_ANNALS', playerId: 'p1', entries: parseAnnalsReply(full, s, all).entries, coversThroughEvent: all })
    expect(annalsThrough(after)).toBe(all)
    expect(annalsEnd(after)).toBeNull()
    expect(annalsEndAll(after)).toBeNull()
    expect(unwrittenTurns(after)).toBe(0)
    expect(annalsReplyThrough(after, full)).toBeNull()
  })

  it('caps what the rules store, and only events of the stretch', () => {
    const entry: AnnalEntry = { id: 'x', turn: 1, events: [through + 5], year: '', place: '', text: 'Later.', entities: [], knownTo: [], followsFrom: [] }
    expect(rejection(s, { type: 'CHRONICLE_ANNALS', playerId: 'p1', entries: [entry], coversThroughEvent: through })).toMatch(/at least one event of this stretch/)
  })
})

describe('the story pass', () => {
  const s = playTo(3)
  const through = annalsEnd(s)!
  const kept = chronicleAI.keep('annals', replyFor(s, through), s, { through }, 'p1')
  const after = play(s, (kept as unknown as { action: never }).action)

  it('has nothing to tell before any annals are written', () => {
    expect(storyAnnals(s).entries).toEqual([])
    expect(storyExport(s)).toBeNull()
  })

  it('tells the stored annals with the notebook and identities, and no game record', () => {
    const story = storyAnnals(after)
    expect(story.through).toBe(through)
    expect(story.entries.length).toBe(after.game.annals!.length)
    const brief = storyExport(after)!
    expect(brief).toContain('second of two passes')
    expect(brief).toContain('## The annals to tell')
    expect(brief).toContain(after.game.annals![0].id)
    expect(brief).toContain('## The notebook')
    expect(brief).toContain('char:the-old-ford')
    expect(brief).toContain(`up to #${through}`)
    expect(brief).not.toContain('```jsonl')
    expect(brief).not.toContain('Battles, round by round')
    expect(brief).not.toContain('Table talk')
    expect(brief).not.toContain('# The chronicler’s guide')
    expect(storyExport(after, { full: true })).toContain('# The chronicler’s guide')
  })

  it('is done once a chapter covers the annals, which the chapter then shows', () => {
    const chapter = play(after, { type: 'CHRONICLE', playerId: 'p1', title: 'The first year', text: 'It began.', coversThroughEvent: through } as never)
    expect(storyAnnals(chapter).entries).toEqual([])
    expect(storyExport(chapter)).toBeNull()
    const seq = chapter.game.chronicleEntries.at(-1)!.seq
    expect(chapterAnnals(chapter, seq).length).toBe(after.game.annals!.length)
    expect(annalsMarkdown(chapterAnnals(chapter, seq))).toContain('**Somewhere.**')
  })
})

describe('numbers only where size is the story', () => {
  const s = playTo(3)
  const through = annalsEnd(s)!

  it('asks for numbers only in battles, judged from the people, with no fixed table', () => {
    const brief = annalsBrief(s)!.prompt
    expect(brief).toContain('Numbers only where size is the story')
    expect(brief).not.toMatch(/first age ≈ 1,000 men/)
    expect(CHRONICLE_GUIDE).toContain('only where size is the story')
  })

  it('flags counts of men outside a battle, and the same round figure repeated', () => {
    const peaceful = parseAnnalsReply(replyFor(s, through, (es) => (es[0].text = 'They raised about 4,000 spearmen and 2,000 archers.')), s, through)
    expect(peaceful.errors).toEqual([])
    expect(peaceful.problems.join(' ')).toMatch(/numbers outside a battle/)
    const repeated = parseAnnalsReply(replyFor(s, through, (es) => es.forEach((e) => (e.text = 'A host of 3,000 gathered.'))), s, through)
    if (repeated.entries.length >= 3) expect(repeated.problems.join(' ')).toMatch(/same round figures repeat \(3,000\)/)
    expect(parseAnnalsReply(replyFor(s, through), s, through).problems.join(' ')).not.toMatch(/numbers|round figures/)
  })
})

describe('the chapter after the annals, and clearing the chapters only', () => {
  const s = playTo(4)
  let after = s
  for (let i = 0; i < 2; i++) {
    const through = annalsEnd(after)!
    after = play(after, (chronicleAI.keep('annals', replyFor(after, through), after, { through }, 'p1') as unknown as { action: never }).action)
  }

  it('asks for one turn of annals at a time, told from the annals', () => {
    expect(new Set(storyAnnals(after).entries.map((a) => a.turn)).size).toBe(2)
    const one = storyAnnals(after, { oneTurn: true })
    expect(new Set(one.entries.map((a) => a.turn)).size).toBe(1)
    expect(one.through).toBeLessThan(annalsThrough(after))
    const request = storyRequest(after)!
    expect(request).toMatchObject({ kind: 'chapter', context: { through: one.through }, background: true })
    expect(request.prompt).toContain('## The annals to tell')
    expect(request.prompt).not.toContain('```jsonl')
  })

  it('clears the chapters and keeps the annals, so the chapters can be told again', () => {
    const one = storyAnnals(after, { oneTurn: true })
    const told = play(after, { type: 'CHRONICLE', playerId: 'p1', title: 'One', text: 'It began.', coversThroughEvent: one.through } as never)
    const cleared = play(told, { type: 'CHRONICLE_CLEAR', playerId: 'p1', only: 'chapters' } as never)
    expect(cleared.game.chronicleEntries).toEqual([])
    expect(cleared.game.annals).toEqual(after.game.annals)
    expect(annalsThrough(cleared)).toBe(annalsThrough(after))
    expect(storyRequest(cleared)).not.toBeNull()
    expect(play(told, { type: 'CHRONICLE_CLEAR', playerId: 'p1' } as never).game.annals).toBeUndefined()
  })

  it('clears the annals and keeps the chapters, so the annals are written again from the start', () => {
    const one = storyAnnals(after, { oneTurn: true })
    const told = play(after, { type: 'CHRONICLE', playerId: 'p1', title: 'One', text: 'It began.', coversThroughEvent: one.through } as never)
    const cleared = play(told, { type: 'CHRONICLE_CLEAR', playerId: 'p1', only: 'annals' } as never)
    expect(cleared.game.annals).toBeUndefined()
    expect(annalsThrough(cleared)).toBe(0)
    expect(cleared.game.chronicleEntries).toEqual(told.game.chronicleEntries)
    expect(annalsEnd(cleared)).not.toBeNull()
    expect(rejection(cleared, { type: 'CHRONICLE_CLEAR', playerId: 'p1', only: 'annals' } as never)).toMatch(/no annals/)
  })
})

describe('the battle sheet', () => {
  // A battle much like the Keftiu Wall: four Kushite forces against three Minoan ones behind walls, one bout.
  const b = {
    event: 59, area: 'egypt', terrain: null, city: 1, fort: true, winner: 'defender', text: '',
    active: { empire: 'e27', forces: {}, army: [1, 2, 3, 4].map(() => ({ type: 'spear', set: 'red-1', front: 1, support: 1 })), leaders: [], lost: 4 },
    defender: { empire: 'e69', forces: {}, army: [1, 2, 3].map(() => ({ type: 'spear', set: 'blue-3', front: 3, support: 1 })), leaders: [], lost: 0 },
    deck: { min: 0, median: 3, max: 7 },
    rounds: [{ round: 1, loser: 'active', margin: 5, decidedBy: ['fort'], active: { card: 0, cardBetterThan: 0, total: 4, units: ['spear', 'spear', 'spear', 'spear'], tactician: false }, defender: { card: 4, cardBetterThan: 55, total: 9, units: ['spear', 'spear', 'spear'], tactician: false } }],
  } as unknown as BattleRecord
  const names = { player: (x: string) => x, empire: (x: string) => (x === 'e27' ? 'Kushites' : 'Minoans'), area: () => 'Egypt', unit: (x: string) => x, artefact: (x: string) => x, card: (x: string) => x } as unknown as FeedNames
  const sheet = renderBattleSheet(b, names, 'trade or debt').join('\n')

  it('gives the lens, proportions, bouts and losses in words, never the game’s numbers or unit names', () => {
    expect(sheet).toContain('lens: trade or debt')
    expect(sheet).toContain('about four for every three')
    expect(sheet).toContain('more lightly armed')
    expect(sheet).toContain('How it went, as one arc: it was settled in one clash: the Kushites were thrown back, clearly')
    expect(sheet).not.toMatch(/Bout \d|committed a part/)
    expect(sheet).toContain('the fortifications')
    expect(sheet).toMatch(/Minoans, light losses/)
    expect(sheet).not.toMatch(/card|counter|round \d|\bluck|\bspears?\b|spearm/i)
  })

  it('says only that something lay outside their control, for a card well off the middle, and leaves what it was to the narrator', () => {
    expect(outsideControl(b, 1, 'active')).toBe(OUTSIDE_CONTROL.disaster)
    expect(sheet).toContain(`The Kushites put everything in from the start; ${OUTSIDE_CONTROL.disaster}`)
    expect(outsideControl(b, 1, 'defender')).toBeNull()
    expect(lossWord(b.defender, true)).not.toMatch(/no one|none/)
  })

  it('merges several bouts into one arc, with each side’s spending told once', () => {
    const r1 = { ...b.rounds[0], loser: 'none', margin: 0, decidedBy: [], active: { ...b.rounds[0].active, units: ['spear'], reserve: ['spear', 'spear', 'spear'] } }
    const r2 = { ...b.rounds[0], round: 2 }
    const two = renderBattleSheet({ ...b, rounds: [r1, r2] } as unknown as BattleRecord, names).join('\n')
    expect(two).toContain('first neither gave way, and at last the Kushites were thrown back, clearly')
    expect(two).toContain('The Kushites held back at first, then put everything in')
    expect(two.match(new RegExp(OUTSIDE_CONTROL.disaster, 'g'))?.length).toBe(1)
  })

  it('flags luck in an annals reply', () => {
    const s = playTo(3)
    const through = annalsEnd(s)!
    const lucky = parseAnnalsReply(replyFor(s, through, (es) => (es[0].text = 'Neither side had any notable luck.')), s, through)
    expect(lucky.problems.join(' ')).toMatch(/luck or fortune/)
  })
})
