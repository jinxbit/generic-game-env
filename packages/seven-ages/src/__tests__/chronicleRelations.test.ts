import { describe, expect, it } from 'vitest'
import { annalsBrief } from '../chronicleAnnals.ts'
import { narrativeFeed } from '../chronicleFeed.ts'
import { parseRelationsReply, relationCues, relationPairs, relationsBrief, relationsMarkdown, withRelations } from '../chronicleRelations.ts'
import { recordRolls } from '../chronicleRolls.ts'
import { CRISES_ANY, MEANS } from '../data/chronicleRelations.ts'
import type { GameState } from '../rules.ts'
import { fullAnnalsState } from './annalsFixture.ts'

// The recorded Ancient Citadel game: the Phoenicians and Babylonians fight in
// period 2; Kush marches on the Minoans in period 4 and the Minoans strike
// back in period 5; the Oxus trade with the Babylonians in period 5.
describe('the relations pass', async () => {
  const state = await fullAnnalsState()
  const reply = (s: GameState, turn: number, edit: (r: Record<string, unknown>[]) => void = () => {}) => {
    const relations = relationCues(s, turn).map((c) => ({ pair: c.pair, year: 'c. 1700 BC', text: `Envoys went between the two courts, and the ${c.phase} held its course.`, facts: [`a fact of ${c.pair} in period ${turn}`] }))
    edit(relations)
    return '```json\n' + JSON.stringify({ relations }) + '\n```'
  }

  it('finds the pairs that have met, and reads each period as peace, war breaking out, war or its aftermath', () => {
    expect(relationPairs(state, 1)).toEqual([])
    expect(relationPairs(state, 2)).toEqual([['e14', 'e21']])
    const phase = (turn: number) => Object.fromEntries(relationCues(state, turn).map((c) => [c.pair, c.phase]))
    expect(phase(2)).toEqual({ 'e14|e21': 'crisis' })
    expect(phase(3)).toEqual({ 'e14|e21': 'aftermath' })
    expect(phase(4)).toEqual({ 'e14|e21': 'peace', 'e27|e69': 'crisis' })
    // Kush fell in period 5 at the Minoans' hands: their war goes on; the Oxus and Babylonians meet in trade.
    expect(phase(5)).toEqual({ 'e14|e21': 'peace', 'e14|e50': 'peace', 'e27|e69': 'war' })
  })

  it('rolls a bond from what the peoples prize and the era, keeps it until a war ends it, and rolls each period', () => {
    const cue = (turn: number, pair: string) => relationCues(state, turn).find((c) => c.pair === pair)!
    // The Phoenicians' and Babylonians' war of period 2 ended in period 3: the bond of periods 3 to 5 is the aftermath's.
    expect(cue(3, 'e14|e21').bond.since).toBe(3)
    expect(cue(5, 'e14|e21').bond).toEqual(cue(3, 'e14|e21').bond)
    expect(cue(2, 'e14|e21').bond.since).toBe(2)
    const all = Object.values(MEANS).flatMap((m) => m.means.flat())
    for (const t of [2, 3, 4, 5]) for (const c of relationCues(state, t)) {
      expect(c.bond.era).toMatch(/^the first kingdoms/)
      expect(all.some((m) => m.split('{')[0] && c.bond.means.startsWith(m.split('{')[0]))).toBe(true)
      expect(c.roll ? c.phase !== 'war' : c.phase === 'war').toBe(true)
    }
    // A crisis's cause is one of its bond's own crises or a general one.
    const crisis = cue(4, 'e27|e69')
    expect([...Object.values(MEANS).flatMap((m) => m.crises), ...CRISES_ANY].some((c) => c.split('{')[0] && crisis.roll.startsWith(c.split('{')[0]))).toBe(true)
    // The same game rolls the same; every roll is recorded for the lab.
    expect(relationCues(state, 4)).toEqual(relationCues(state, 4))
    const { rolls } = recordRolls(() => relationCues(state, 4))
    expect(rolls.map((r) => r.what)).toEqual(expect.arrayContaining(['bond', 'peace', 'crisis']))
  })

  it('writes a brief per period: each pair with its bond, phase and roll, what the annals tell of them, and their story so far', () => {
    const b = relationsBrief(state, 4)!
    expect(b.prompt).toMatch(/^# Relations brief: period 4/)
    expect(b.prompt).toContain('## The Babylonians and the Phoenicians (`e14|e21`)')
    expect(b.prompt).toContain('## The Minoans and the Kingdom of Kush (`e27|e69`)')
    expect(b.prompt).toMatch(/- this period: \*\*war breaks out \(the crisis\)\*\*; the engine's roll: /)
    expect(b.prompt).toMatch(/- what the annals tell of them together this period:\n  - `annal:\d+`/)
    expect(relationsBrief(state, 1)).toBeNull()
    // The annals never read the relations: the annals brief is the same with them kept.
    const kept = withRelations(state, 4, parseRelationsReply(reply(state, 4), state, 4).entries)
    const feed = narrativeFeed(state)
    expect(annalsBrief(kept, { feed })?.prompt).toBe(annalsBrief(state, { feed })?.prompt)
    // The next period's brief carries the pair's story and facts so far.
    const next = relationsBrief(kept, 5)!.prompt
    expect(next).toMatch(/- their story so far:\n  - period 4 \(peace\): Envoys went between/)
    expect(next).toContain('  - a fact of e27|e69 in period 4')
  })

  it('checks a reply: one entry per pair, every pair, in the world\'s words', () => {
    const ok = parseRelationsReply(reply(state, 4), state, 4)
    expect(ok.errors).toEqual([])
    expect(ok.entries.map((e) => [e.id, e.phase])).toEqual([['relation:4:e14|e21', 'peace'], ['relation:4:e27|e69', 'crisis']])
    expect(parseRelationsReply(reply(state, 4, (r) => r.pop()), state, 4).errors).toEqual(['e27|e69: no entry.'])
    expect(parseRelationsReply(reply(state, 4, (r) => r.push({ pair: 'e7|e14', text: 'x' })), state, 4).errors[0]).toMatch(/"e7\|e14" is not a pair of this period/)
    const gamey = parseRelationsReply(reply(state, 4, (r) => (r[0].text = 'The Babylonians took two glory points and drew a card.')), state, 4)
    expect(gamey.problems.join(' ')).toMatch(/game words/)
    const kept = withRelations(state, 4, ok.entries)
    expect(relationsMarkdown(kept)).toContain('## The Minoans and the Kingdom of Kush')
  })
})
