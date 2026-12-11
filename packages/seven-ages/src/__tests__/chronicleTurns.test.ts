import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { chronicleExport } from '../chronicle.ts'
import { narrativeFeed, renderFeedJsonl, type FeedRecord, type NarrativeFeed } from '../chronicleFeed.ts'
import { CHRONICLE_GUIDE, NOTEBOOK_TEMPLATE } from '../chronicleGuide.ts'
import { perspectivesOf, standingsNow, turnByTurn } from '../chronicleTurns.ts'
import type { GameState } from '../rules.ts'
import { newGame, play } from '../testing.ts'
import type { ChronicleEntry } from '../types.ts'

/** The 4-player sample-map bot game of chronicleFeed.test.ts, to turn 10 (area disorder in turn 8, harvests, first contacts). */
function botGame(actions: number): GameState {
  let s = newGame({ players: 4, options: { endAfterTurn: 16 }, seed: 3 })
  for (let i = 0; i < actions && s.status === 'active'; i++) s = play(s, simplestMove(s, 3), 3000 + i)
  return s
}

describe('turn by turn', () => {
  const s = botGame(420)
  const feed = narrativeFeed(s)
  const text = turnByTurn(s, feed, feed.records).join('\n')

  it('gives area disorder with its cause, in the diff and the digest', () => {
    const d = feed.records.flatMap((r) => r.diff.areaDisorder ?? []).find((x) => x.now)
    expect(d?.why).toMatch(/^the battle of /)
    expect(text).toMatch(/Area disorder: \S.* fell into disorder \(the battle of [^)]+\)/)
  })

  it('ranks every harvest category with all its competitors, non-scorers too', () => {
    expect(text).toMatch(/- Harvest \(#\d+\), every category as all its competitors stood/)
    expect(text).toMatch(/ {2}- money: the \S+ \d+ \(1st, \+1\), the \S+ \d+ \(2nd, none\)/)
    expect(text).toMatch(/; nothing: the /)
    expect(text).toMatch(/Nobody had any: ships/)
  })

  it('gives actions, progress and first contacts per turn, and who can reach whom at each turn’s start (kept out of the JSON lines)', () => {
    expect(text).toMatch(/### Turn 8\n- Actions: .*Manoeuvre/)
    expect(text).toMatch(/- Progress: the \S+ \d+ → \d+ \(\+\d+/)
    expect(text).toMatch(/- No progress: /)
    expect(text).toMatch(/- First contact \(in range or bordering for the first time as the turn began\): the /)
    const firsts = new Map<number, FeedRecord>()
    for (const r of feed.records) if (!firsts.has(r.turn)) firsts.set(r.turn, r)
    for (const r of firsts.values()) expect(r.reach).toBeDefined()
    expect(feed.records.filter((r) => r.reach)).toHaveLength(firsts.size)
    expect(renderFeedJsonl(feed.records)).not.toContain('"reach"')
    expect(renderFeedJsonl(feed.records)).toContain('"areaDisorder"')
  })

  it('counts how many turns running an empire chose the same action', () => {
    const empire = Object.keys(s.game.empires)[0]
    const base = s.game.chronicle[s.game.chronicle.length - 1].seq
    const events = [1, 2, 3].map((turn, k) => ({ seq: base + k + 1, turn, when: 'actions', kind: 'action', text: '', empires: [empire], data: { action: 'manoeuvre' } }))
    const state = { ...s, game: { ...s.game, chronicle: [...s.game.chronicle, ...events] } } as GameState
    const records = events.map((e, k): FeedRecord => ({ i: k, turn: e.turn, phase: null, actor: 'p1', action: {}, narration: [], events: [e.seq], diff: {}, entities: [], at: '' }))
    const fake: NarrativeFeed = { records, leaders: {}, empireNames: {}, problem: null }
    const out = turnByTurn(state, fake, records.slice(2)).join('\n')
    expect(out).toContain(`### Turn 3\n- Actions: the ${s.game.empires[empire].name} Manoeuvre (3rd turn running)`)
  })

  it('adds the standings: glory, treasuries, levels, reach with what it allows, and each empire’s wait for a scene', () => {
    const ids = Object.keys(s.game.empires)
    const seg = (id: string, entities: string[]) => ({ id, anchor: { turn: 1, age: 1, events: [] }, entities, text: 'x' })
    const chapters = [
      { seq: 1, turn: 2, author: 'p1', title: 'A', text: 'x', coversThroughEvent: 1, segments: [seg('c1-s1', [`empire:${ids[1]}`, `empire:${ids[0]}`])] },
      { seq: 2, turn: 3, author: 'p1', title: 'B', text: 'x', coversThroughEvent: 2, segments: [seg('c2-s1', [`empire:${ids[0]}`])] },
    ] as unknown as ChronicleEntry[]
    expect([...perspectivesOf(chapters[0])]).toEqual([ids[1]])
    const out = standingsNow(s, feed, chapters).join('\n')
    expect(out).toMatch(/- Glory \(the scoreboard as the world sees it.*\(player:p\d\) \d+/)
    expect(out).toMatch(/- Treasuries, richest first: /)
    expect(out).toMatch(/- Levels, most advanced first: /)
    expect(out).toContain('can trade with another player’s empire')
    expect(out).toMatch(/ {2}- the \S.*: in Range: /)
    const name = (id: string) => s.game.empires[id].name
    expect(out).toContain(`the ${name(ids[0])} in the last chapter`)
    expect(out).toContain(`the ${name(ids[1])} 1 chapter before the last`)
    expect(out).toContain(`the ${name(ids[2])} never`)
  })

  it('names who has yet to act in an unfinished turn, and never calls them idle', () => {
    expect(s.status).toBe('active')
    const out = turnByTurn(s, feed, feed.records).join('\n')
    const last = out.slice(out.lastIndexOf('### Turn'))
    expect(last).toMatch(/- \*\*This turn is not finished.\*\* Still to act: the .*have simply not had their go yet/)
    expect(last).not.toContain('- No progress:')
  })

  it('puts both sections in the chapter brief', () => {
    const brief = chronicleExport(s, { feed })
    expect(brief.indexOf('## Turn by turn')).toBeGreaterThan(brief.indexOf('## The full record since the last chapter'))
    expect(brief.indexOf('## Standings now')).toBeLessThan(brief.indexOf('## The world now'))
    expect(brief).toContain('Put the empire whose perspective the scene takes **first**')
  })

  it('tells every battle since the last chapter round by round, between the record and the turn digest, and the guide says how to read it', () => {
    const brief = chronicleExport(s, { feed })
    const at = brief.indexOf('## Battles, round by round')
    expect(at).toBeGreaterThan(brief.indexOf('## The full record since the last chapter'))
    expect(at).toBeLessThan(brief.indexOf('## Turn by turn'))
    const section = brief.slice(at, brief.indexOf('## Turn by turn'))
    const battles = feed.records.filter((r) => !r.takenBack).flatMap((r) => r.battles ?? [])
    expect(section.match(/^- Battle in /gm)).toHaveLength(battles.length)
    expect(section).toMatch(/ {4}- Result: the .+ lose, by \d+ \((close|clear|decisive)\)/)
    expect(CHRONICLE_GUIDE).toContain('## Telling a battle')
    expect(CHRONICLE_GUIDE).toContain('The cards are circumstances and skill, never luck.')
    expect(CHRONICLE_GUIDE).toContain('each side sees its card before it commits units')
    expect(CHRONICLE_GUIDE).toContain('**How close it was.**')
    expect(CHRONICLE_GUIDE).toContain('**The ground and the bonuses matter.**')
    for (const part of ['**What the forces stand for.**', '**Where it happened.**', '**What led to it.**', '**What it led to.**', '**What area disorder means.**', '**Numbers from proportions.**', '**A card is an event, never a number.**', '## From the game record to the annals', 'the annals can be read by someone who has no knowledge of how the game works', "**The game's own words never appear:**"]) expect(CHRONICLE_GUIDE).toContain(part)
  })
})

describe('earlier battles, continued', () => {
  // A chapter at log entry 200 covers the first battles; the game then runs on to entry 420.
  let s = botGame(200)
  s = play(s, { type: 'CHRONICLE', playerId: 'p1', title: 'One', text: 'One.', coversThroughEvent: s.game.chronicle[s.game.chronicle.length - 1].seq } as never, 9000)
  for (let i = 201; i < 420 && s.status === 'active'; i++) s = play(s, simplestMove(s, 3), 3000 + i)
  const feed = narrativeFeed(s)
  const brief = chronicleExport(s, { feed })

  it('carries battles told in earlier chapters on with what has happened to their place and people since', () => {
    const at = brief.indexOf('## Earlier battles, continued')
    expect(at).toBeGreaterThan(-1)
    const section = brief.slice(at, brief.indexOf('\n## ', at + 5))
    expect(section).toMatch(/- Battle in .+ \(#\d+, turn \d+: the .+ against .+, (the .+ held the field|both armies destroyed)\)\. Since: turn \d+: /)
    expect(CHRONICLE_GUIDE).toContain('**After the battle: the record continues.**')
  })
})

describe('the chronicler’s instructions', () => {
  it('give every empire a story every turn, and carry the new notes: invention, hindsight, predictions, groups, soft range, places, altitude, unfinished turns', () => {
    expect(CHRONICLE_GUIDE).toContain('**A story for every empire, every turn.**')
    expect(CHRONICLE_GUIDE).not.toContain('There is no fixed number')
    expect(CHRONICLE_GUIDE).toContain('## Standing story prompts')
    expect(CHRONICLE_GUIDE).toContain('**The glory lens.**')
    expect(CHRONICLE_GUIDE).toContain('Never name the players')
    expect(CHRONICLE_GUIDE).toContain('**Examples are illustrations, not phrases to reuse.**')
    expect(CHRONICLE_GUIDE).toContain('You may fill those silences with history revealed in hindsight, as long as nothing already written is contradicted.')
    for (const rule of ['**Invent boldly.**', '**Make predictions.**', '**Find groups.**', '**Range is soft for people and ideas.**', '**A counter is a symbol.**', '**Tell the stories of places, not only empires,**', '**Choose your altitude.**', '**An unfinished turn says nothing about inaction.**']) expect(CHRONICLE_GUIDE).toContain(rule)
    expect(NOTEBOOK_TEMPLATE).toContain('### Groups')
  })
})
