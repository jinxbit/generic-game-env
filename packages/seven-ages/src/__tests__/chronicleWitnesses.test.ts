import { describe, expect, it } from 'vitest'
import { UNTOLD_KINDS } from '../chronicleAnnals.ts'
import { eventText } from '../chronicleHappenings.ts'
import { BIG_EVENT } from '../data/chronicleWitnesses.ts'
import { checkWitnessPlan, compileBrief, compileMaterial, compileTriggers, nameSheet, parseNamesReply, recordFate, recordsAsOf, witnessBrief, witnessCandidates, witnessPlan, type WitnessPlan } from '../chronicleWitnesses.ts'
import { fullAnnalsState } from './annalsFixture.ts'

// The recorded Ancient Citadel game: the Phoenicians and Babylonians fight in
// period 2; Kush marches on the Minoans in period 4 and falls in period 5.
describe('the witnesses and compilers', async () => {
  const state = await fullAnnalsState()
  const told = state.game.chronicle.filter((e) => e.text && !UNTOLD_KINDS.has(e.kind)).map((e) => e.seq)
  const lastTurn = Math.max(...state.game.chronicle.map((e) => e.turn))
  const turns = [...new Set(state.game.chronicle.filter((e) => told.includes(e.seq)).map((e) => e.turn))].sort((a, b) => a - b)
  const planAll = (o: { accounts?: number; twoSides?: boolean } = {}) => {
    const plans: WitnessPlan[] = []
    for (const t of turns) plans.push(witnessPlan(state, t, { ...o, told, lastTurn }, plans))
    return plans
  }
  const years = (t: number) => `period ${t} years`
  const toldText = new Map(state.game.chronicle.map((e) => [e.seq, eventText(e, state)]))

  it('plans the same accounts every time, seeded by the game, from the period\'s told events only', () => {
    const a = planAll()
    expect(planAll()).toEqual(a)
    expect(a.some((p) => p.entries.length > 0)).toBe(true)
    for (const p of a) {
      expect(p.entries.length).toBeLessThanOrEqual(10)
      for (const e of p.entries) {
        expect(e.events.every((s) => told.includes(s) && state.game.chronicle.find((x) => x.seq === s)!.turn === p.turn)).toBe(true)
        expect(e.biases.length).toBeGreaterThanOrEqual(1)
        expect(checkWitnessPlan(state, JSON.parse(JSON.stringify(p)), p.turn)).toEqual(p)
      }
    }
    // Fewer asked, fewer planned; two sides adds the other side of a big contest.
    expect(planAll({ accounts: 2 }).every((p) => p.entries.length <= 2)).toBe(true)
    const two = planAll({ twoSides: true }).flatMap((p) => p.entries)
    const once = a.flatMap((p) => p.entries)
    expect(two.length).toBeGreaterThanOrEqual(once.length)
  })

  it('rolls a record\'s fate only when it happens, never reading ahead', () => {
    const plans = planAll()
    const all = plans.flatMap((p) => p.entries)
    // A plan holds only what has happened by its own period.
    for (const p of plans) for (const e of p.entries) if (e.lostTurn !== undefined) expect(e.lostTurn).toBe(p.turn)
    // Later, the same rolls come in as their periods come.
    const atEnd = recordsAsOf(state, all, lastTurn)
    const struck = atEnd.filter((e) => e.lostTurn !== undefined)
    expect(struck.length).toBeGreaterThan(0)
    for (const e of struck) {
      expect(recordsAsOf(state, [all.find((x) => x.id === e.id)!], e.lostTurn! - 1)[0].lostWhy).toBeUndefined()
      expect(recordFate(state, e, e.lostTurn!)).toEqual({ fate: e.fate, lostTurn: e.lostTurn, lostWhy: e.lostWhy })
    }
  })

  it('tells each war from both sides before the small events', () => {
    for (const p of planAll()) {
      const wars = new Set(witnessCandidates(state, p.turn, told).filter((c) => c.winner && c.loser && c.weight >= BIG_EVENT).map((c) => [c.winner, c.loser].sort().join('|')))
      if (wars.size * 2 > p.accounts) continue
      for (const w of wars) {
        const sides = new Set(p.entries.filter((e) => w.split('|').includes(e.people) && (e.side === 'winner' || e.side === 'loser')).map((e) => e.side))
        expect(sides, `period ${p.turn}, ${w}`).toEqual(new Set(['winner', 'loser']))
      }
    }
  })

  it('carries a series while its author lives, and ends it when their people falls', () => {
    const plans = planAll()
    for (const [i, p] of plans.entries())
      for (const e of p.entries.filter((x) => x.continues)) {
        const before = plans.slice(0, i).flatMap((x) => x.entries).find((x) => x.id === e.continues)!
        expect(before.author).toBe(e.author)
        expect(before.people).toBe(e.people)
      }
    for (const p of plans) for (const a of p.authors.filter((x) => x.diedTurn === p.turn)) expect(a.died).toBeTruthy()
  })

  it('compiles when a people falls and at the end, and a lost record drops out', () => {
    const plans = planAll()
    const falls = state.game.chronicle.filter((e) => e.kind === 'empireFalls')
    for (const f of falls) expect(compileTriggers(state, f.turn, lastTurn).map((t) => t.id)).toContain(`fall-${f.empires![0]}`)
    expect(compileTriggers(state, lastTurn, lastTurn).map((t) => t.id)).toContain('end')
    const end = compileTriggers(state, lastTurn, lastTurn).find((t) => t.id === 'end')!
    // Mark one account lost before the end: it is missing from the material and from the brief.
    const lostOne = { ...plans[0].entries[0], fate: 'lost' as const, lostTurn: 1, lostWhy: 'lost when the seat fell' }
    const edited = [{ ...plans[0], entries: [lostOne, ...plans[0].entries.slice(1)] }, ...plans.slice(1)]
    const m = compileMaterial(state, end, edited)
    expect(m.lost.map((e) => e.id)).toContain(lostOne.id)
    expect(m.kept.map((e) => e.id)).not.toContain(lostOne.id)
    const accounts = m.kept.map((entry) => ({ entry, setting: 'Name: Ashur', text: `THE ACCOUNT OF ${entry.id}` }))
    const brief = compileBrief(state, end, { setting: 'Name: Tacitus', accounts, onceTold: [], names: nameSheet(state, lastTurn, years), years }).prompt
    expect(brief).not.toContain(`THE ACCOUNT OF ${lostOne.id}`)
    expect(brief).toContain(`THE ACCOUNT OF ${m.kept[0].id}`)
    // Known only as once told: named, its text not given.
    const once = compileBrief(state, end, { setting: 'Name: Tacitus', accounts: accounts.slice(1), onceTold: [{ entry: accounts[0].entry, setting: 'Name: Ashur' }], names: '', years }).prompt
    expect(once).toContain('## Known only as once told')
    expect(once).not.toContain(`THE ACCOUNT OF ${accounts[0].entry.id}`)
    // A record lost only after the compile is still whole then: no word of its later loss.
    const later = { ...accounts[0], entry: { ...accounts[0].entry, fate: 'once told' as const, lostTurn: end.turn + 1, lostWhy: 'LOST LATER' } }
    expect(compileBrief(state, end, { setting: 'Name: Tacitus', accounts: [later], onceTold: [], names: '', years }).prompt).not.toContain('LOST LATER')
  })

  it('gives a witness no fact beyond its own events', () => {
    for (const p of planAll())
      for (const e of p.entries) {
        const brief = witnessBrief(state, e, { setting: 'Name: Ashur', culture: 'Pride: the river', names: nameSheet(state, p.turn, years), years: years(p.turn), told: toldText }).prompt
        const own = new Set(e.events.map((s) => toldText.get(s)!))
        for (const s of e.events) expect(brief).toContain(toldText.get(s)!)
        for (const s of told) {
          const text = toldText.get(s)!
          if (e.events.includes(s) || own.has(text) || [...own].some((o) => o.includes(text))) continue
          expect(brief, `${e.id} tells event ${s}`).not.toContain(text)
        }
      }
  })

  it('reads the names a history fixes, and its warnings', () => {
    const r = parseNamesReply('NAMES\nperson | Ashur-dan | a scribe of Tabilu\nplace | Kar-Ninurta | a fort on the river\nevent | <name> | <what>\n\nWARNINGS\n- the war is won by the wrong side\n', 'end', 7)
    expect(r.names.map((n) => n.name)).toEqual(['Ashur-dan', 'Kar-Ninurta'])
    expect(r.warnings).toEqual(['the war is won by the wrong side'])
    expect(parseNamesReply('NAMES\nWARNINGS\nnone', 'end', 7)).toEqual({ names: [], warnings: [] })
    // A fixed name reaches witnesses only after the period of its history.
    const kept = r.names
    expect(nameSheet(state, 7, years, kept)).not.toContain('Ashur-dan')
    expect(nameSheet(state, 8, years, kept)).toContain('Ashur-dan')
  })
})
