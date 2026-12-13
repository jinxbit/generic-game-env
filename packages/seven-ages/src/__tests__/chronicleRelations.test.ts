import { describe, expect, it } from 'vitest'
import { annalsBrief } from '../chronicleAnnals.ts'
import { narrativeFeed } from '../chronicleFeed.ts'
import { CONTINUITY_RULE, firstNear, ladder, LEADUP_RULE, parseRelationsReply, phases, prizes, relationCues, relationPairs, relationsBrief, relationsMarkdown, standingBonds, warOutcome, withRelations } from '../chronicleRelations.ts'
import { empireName } from '../chronicleSources.ts'
import { recordRolls } from '../chronicleRolls.ts'
import { CRISES_ANY, CRISES_MORE, CRISIS_BETRAYAL, LADDER, MEANS } from '../data/chronicleRelations.ts'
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

  it('picks up the thread when asked: the rule, and each pair\'s last key fact; off, the brief as before', () => {
    const kept = withRelations(state, 4, parseRelationsReply(reply(state, 4), state, 4).entries)
    expect(relationsBrief(kept, 5, { continuity: false })!.prompt).toBe(relationsBrief(kept, 5)!.prompt)
    const on = relationsBrief(kept, 5, { continuity: true })!.prompt
    expect(on).toContain(CONTINUITY_RULE)
    expect(on).toContain('- the thread to pick up (period 4): a fact of e27|e69 in period 4')
    // A pair meeting for the first time has no thread.
    expect(on.split('## ').find((s) => s.includes('`e14|e50`'))).not.toContain('- the thread to pick up (')
    // With nothing kept yet, the option changes only the task.
    expect(relationsBrief(state, 4, { continuity: true })!.prompt).not.toContain('- the thread to pick up (')
  })

  it('gives a people its standing bonds: per pair, the latest phase and the last facts, only from earlier periods', () => {
    const kept = withRelations(state, 4, parseRelationsReply(reply(state, 4), state, 4).entries)
    expect(standingBonds(kept, 'e27', 4)).toEqual([])
    expect(standingBonds(kept, 'e27', 5)).toEqual(['- with the Kingdom of Kush (period 4, war breaks out (the crisis)): a fact of e27|e69 in period 4'])
    expect(standingBonds(kept, 'e14', 5)).toEqual(['- with the Phoenicians (period 4, peace): a fact of e14|e21 in period 4'])
    // No fact: the entry's first sentence.
    const bare = withRelations(state, 4, parseRelationsReply(reply(state, 4, (r) => r.forEach((x) => (x.facts = []))), state, 4).entries)
    expect(standingBonds(bare, 'e27', 5)[0]).toMatch(/: Envoys went between the two courts, and the crisis held its course\.$/)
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

  it('keeps a fallen people\'s prizes, and rolls its bonds from them, not the default', () => {
    // Kush (e69) fell in period 5: at the game's end it is in game.fallen, not game.empires.
    expect(state.game.empires.e69).toBeUndefined()
    const kush = state.game.fallen.find((e) => e.id === 'e69')!
    const standing = { ...state, game: { ...state.game, empires: { ...state.game.empires, e69: kush }, fallen: state.game.fallen.filter((e) => e.id !== 'e69') } }
    expect(prizes(state, 'e69').map((p) => p.word)).toEqual(prizes(standing, 'e69').map((p) => p.word))
    expect(prizes(state, 'e69').length).toBeGreaterThan(0)
    // With the other people's card unknown, the bond can only come from Kush's prizes.
    const otherBlank = { ...state, game: { ...state.game, empires: { ...state.game.empires, e27: { ...state.game.empires.e27, cardId: -1 } } } }
    const bond = relationCues(otherBlank, 4).find((c) => c.pair === 'e27|e69')!.bond
    expect(bond.seeker).toBe('e69')
    expect(prizes(state, 'e69').map((p) => p.word)).toContain(bond.prize)
    expect(bond.means).not.toBe('envoys and gifts between the courts')
  })

  describe('the lead-up to the crisis (leadUp)', () => {
    const on = { leadUp: true }
    // Every period kept with a stub reply, so later periods see the earlier crises.
    const played = (() => {
      let s = state
      for (let t = 1; t <= 7; t++) {
        const cues = relationCues(s, t, on)
        if (!cues.length) continue
        const r = '```json\n' + JSON.stringify({ relations: cues.map((c) => ({ pair: c.pair, year: 'c. 1700 BC', text: `Envoys went between the courts in period ${t}.`, facts: [`a fact of ${c.pair} in period ${t}`] })) }) + '\n```'
        const parsed = parseRelationsReply(r, s, t, on)
        expect(parsed.errors).toEqual([])
        s = withRelations(s, t, parsed.entries)
      }
      return s
    })()

    it('changes nothing when off: the same pairs, cues and brief as without it', () => {
      for (let t = 1; t <= 7; t++) {
        expect(relationCues(state, t, { leadUp: false })).toEqual(relationCues(state, t))
        expect(relationsBrief(state, t, { leadUp: false })?.prompt).toEqual(relationsBrief(state, t)?.prompt)
        for (const c of relationCues(state, t)) expect(Object.keys(c)).not.toEqual(expect.arrayContaining(['near']))
      }
      expect(relationsBrief(state, 4)!.prompt).not.toContain(LEADUP_RULE)
    })

    it('tells a pair from when their lands come near, before they meet in the record, with peace first', () => {
      let earlier = 0
      for (let t = 1; t <= 7; t++) {
        const off = new Map(relationCues(state, t).map((c) => [c.pair, c]))
        for (const c of relationCues(state, t, on)) {
          expect(c.near ?? Infinity).toBeGreaterThanOrEqual(1)
          const before = off.get(c.pair)
          // A pair the record has met keeps its phase this period; it may only start earlier.
          if (before) {
            expect(c.phase).toBe(before.phase)
            expect(c.met).toBeLessThanOrEqual(before.met)
          }
          if (c.met < (before?.met ?? Infinity)) {
            earlier++
            expect(c.near).toBe(c.met)
            expect(phases(state, c.empires[0], c.empires[1], t, c.near)[0].phase).toBe('peace')
          }
        }
        expect(relationPairs(state, t, on).length).toBeGreaterThanOrEqual(relationPairs(state, t).length)
      }
      expect(earlier).toBeGreaterThan(0)
      // Near is the map's: a pair told only by the lead-up stood and was near by its first period.
      const only = relationCues(state, 5, on).find((c) => !relationCues(state, 5).some((x) => x.pair === c.pair))
      if (only) expect(firstNear(state, only.empires[0], only.empires[1], 5)).toBe(only.near)
    })

    it('climbs a ladder in peace: the bond sought first, then up in order, holding or stepping back, never past an incident', () => {
      expect(LADDER.map((r) => r.id)).toEqual(['sought', 'sworn', 'fruit', 'friction', 'incident'])
      let seen = 0
      const last = Math.max(...state.game.chronicle.map((e) => e.turn))
      const pairs = new Map(Array.from({ length: last }, (_, i) => relationPairs(state, i + 1, on)).flat().map((p) => [p.join('|'), p]))
      for (const [a, b] of pairs.values()) {
        const ps = phases(state, a, b, last, firstNear(state, a, b, last) ?? undefined)
        const steps = ladder(state, a, b, ps)
        let prev: number | null = null
        for (const p of ps) {
          if (p.phase !== 'peace') {
            prev = p.phase === 'aftermath' ? 0 : null
            continue
          }
          const s = steps.get(p.turn)!
          seen++
          if (prev === null) expect([s.move, s.rung]).toEqual(['start', 0])
          else expect(s.rung - prev).toBe({ up: 1, leap: 2, hold: 0, back: -1 }[s.move as 'up'] ?? NaN)
          expect(s.rung).toBeGreaterThanOrEqual(0)
          expect(s.rung).toBeLessThan(LADDER.length)
          prev = s.rung
        }
      }
      expect(seen).toBeGreaterThan(0)
      // A peace cue carries its rung, and the roll says it.
      for (let t = 1; t <= 7; t++) for (const c of relationCues(state, t, on).filter((x) => x.phase === 'peace')) expect(c.roll.startsWith(LADDER.find((r) => r.id === c.rung)!.roll)).toBe(true)
      // The same game rolls the same.
      expect(relationCues(state, 6, on)).toEqual(relationCues(state, 6, on))
    })

    it('grows each crisis from the lead-up and never rolls a cause twice in a run', () => {
      const crises = (played.game.relations ?? []).filter((r) => r.phase === 'crisis' && r.roll !== CRISIS_BETRAYAL)
      expect(crises.length).toBeGreaterThan(0)
      expect(new Set(crises.map((r) => r.roll)).size).toBe(crises.length)
      const known = [...Object.values(MEANS).flatMap((m) => m.crises), ...CRISES_ANY, ...CRISES_MORE]
      for (const r of crises) expect(known.some((c) => c.split('{')[0] && r.roll!.startsWith(c.split('{')[0]))).toBe(true)
      // A crisis after peace names the lead-up it grows from, from the kept entry of that period; the brief carries it and the rule.
      let grown = 0
      for (let t = 1; t <= 7; t++) {
        const kept = { ...played, game: { ...played.game, relations: (played.game.relations ?? []).filter((r) => r.turn < t) } }
        for (const c of relationCues(kept, t, on).filter((x) => x.phase === 'crisis' && x.grows)) {
          grown++
          expect(c.grows!.turn).toBeLessThan(t)
          expect(c.grows!.text).toContain(`a fact of ${c.pair} in period ${c.grows!.turn}`)
          const brief = relationsBrief(kept, t, on)!.prompt
          expect(brief).toContain(LEADUP_RULE)
          expect(brief).toContain(`- the lead-up the spark grows from (period ${c.grows!.turn}, ${c.grows!.rung}): `)
        }
      }
      expect(grown).toBeGreaterThan(0)
    })

    it('names who won the war in its aftermath, from the record, and the side that lost in the roll', () => {
      // The Phoenicians and Babylonians fight in period 2: period 3 is the aftermath.
      const c = relationCues(state, 3, on).find((x) => x.pair === 'e14|e21')!
      expect(c.phase).toBe('aftermath')
      const battles = state.game.chronicle.filter((e) => e.turn === 2 && e.kind === 'battle' && ['e14', 'e21'].every((id) => e.empires?.includes(id)))
      expect(battles.length).toBeGreaterThan(0)
      const won = battles.map((e) => ((e.data as { winner?: string }).winner === 'active' ? e.empires![0] : e.empires![1]))
      expect(c.outcome!.winner).toBe(won[0])
      expect(c.outcome!.loser).toBe(won[0] === 'e14' ? 'e21' : 'e14')
      expect(c.outcome!.why).toContain('held the field')
      expect(warOutcome(state, 'e14', 'e21', 3, phases(state, 'e14', 'e21', 3))).toEqual(c.outcome)
      const brief = relationsBrief(state, 3, on)!.prompt
      expect(brief).toContain(`- how the war ended (the engine reads it from the record; the rolled shape follows it): won by the ${empireName(state, c.outcome!.winner!)}; the side that lost: the ${empireName(state, c.outcome!.loser!)}.`)
      // A roll that names the side that lost names it.
      for (let t = 1; t <= 7; t++) for (const x of relationCues(state, t, on)) {
        if (x.phase !== 'aftermath') expect(x.outcome).toBeUndefined()
        else if (x.outcome!.loser && x.roll.includes('the side that lost')) expect(x.roll).toContain(`the side that lost (the ${empireName(state, x.outcome!.loser)})`)
      }
      // A capital taken (worth two battles) turns a war of one battle.
      const swapped = { ...state, game: { ...state.game, chronicle: [...state.game.chronicle, { seq: 9999, turn: 2, kind: 'capitalFalls', text: '', empires: [c.outcome!.winner!, c.outcome!.loser!], areas: [], when: 'manoeuvre' } as unknown as (typeof state.game.chronicle)[number]] } }
      expect(warOutcome(swapped, 'e14', 'e21', 3, phases(swapped, 'e14', 'e21', 3)).winner).toBe(c.outcome!.loser)
      // Off: no outcome, no line.
      expect(relationCues(state, 3).find((x) => x.pair === 'e14|e21')!.outcome).toBeUndefined()
      expect(relationsBrief(state, 3)!.prompt).not.toContain('how the war ended')
    })
  })
})
