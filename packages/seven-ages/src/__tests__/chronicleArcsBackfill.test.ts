// The arc backfill (chronicleAnnals.ts missingArcs/arcsBackfillBrief/
// parseArcsReply, rules CHRONICLE_ARCS): a game whose annals were written
// before ambitions, customs and results were told gets them added beside the
// written annals, which stay exactly as they were.
import { describe, expect, it } from 'vitest'
import { arcsBackfillBrief, missingArcs, parseArcsReply } from '../chronicleAnnals.ts'
import { arcsRequest, chronicleAI } from '../chronicleAI.ts'
import type { GameState } from '../rules.ts'
import { play } from '../testing.ts'
import type { GameAction } from '../types.ts'
import { fullAnnalsState } from './annalsFixture.ts'

function replyFor(s: GameState, edit: (r: { entries: Record<string, unknown>[]; serves: Record<string, unknown>[] }) => void = () => {}): string {
  const deed = (s.game.annals ?? []).find((a) => !/:(ambition|custom|result):/.test(a.id))!
  const cues = missingArcs(s)
  const ambition = cues.find((c) => c.kind === 'ambition')!
  const r = {
    entries: cues.map((c) => ({ arc: c.id, year: 'c. 1790 BC', place: 'Somewhere', text: 'So it was, as the record says.', entities: [], knownTo: [], followsFrom: [] }) as Record<string, unknown>),
    serves: [{ entry: deed.id, ambition: ambition.id }] as Record<string, unknown>[],
  }
  edit(r)
  return '```json\n' + JSON.stringify(r) + '\n```'
}

describe('adding arc entries to annals already written', () => {
  it('finds the missing arcs, briefs them, and adds them without changing the written annals', async () => {
    const s = await fullAnnalsState()
    const before = s.game.annals!
    const cues = missingArcs(s)
    expect(cues.length).toBeGreaterThan(0)
    expect(cues.some((c) => c.kind === 'ambition')).toBe(true)
    expect(cues.some((c) => c.kind === 'result')).toBe(true)
    const brief = arcsBackfillBrief(s)!
    for (const c of cues) expect(brief.prompt).toContain(c.id)
    expect(arcsRequest(s)?.kind).toBe('arcs')

    const kept = chronicleAI.keep('arcs', replyFor(s), s, {}, s.players[0].id) as { ok: true; action: GameAction }
    expect(kept.ok).toBe(true)
    const after = play(s, kept.action)
    const annals = after.game.annals!
    expect(annals.length).toBe(before.length + cues.length)
    // written entries are unchanged, except the one deed now serving an ambition
    const served = annals.filter((a) => a.serves?.length)
    expect(served.length).toBe(1)
    for (const a of before) {
      const now = annals.find((x) => x.id === a.id)!
      expect({ ...now, serves: undefined }).toEqual({ ...a, serves: undefined })
    }
    expect(before.every((a) => !a.serves?.length)).toBe(true)
    expect(after.game.annalsThroughEvent).toBe(s.game.annalsThroughEvent)
    for (let i = 1; i < annals.length; i++) expect(annals[i - 1].turn).toBeLessThanOrEqual(annals[i].turn)
    expect(missingArcs(after)).toEqual([])
    expect(arcsBackfillBrief(after)).toBeNull()

    // a second backfill of the same arcs is refused
    expect(() => play(after, kept.action)).toThrow()
  })

  it('refuses replies that skip an arc, write one twice or read as a game', async () => {
    const s = await fullAnnalsState()
    expect(parseArcsReply(replyFor(s, (r) => r.entries.pop()), s).errors.join(' ')).toMatch(/missing/)
    expect(parseArcsReply(replyFor(s, (r) => r.entries.push({ ...r.entries[0] })), s).errors.join(' ')).toMatch(/twice/)
    expect(parseArcsReply(replyFor(s, (r) => (r.entries[0].text = 'They drew a 1 and lost two counters.')), s).errors.join(' ')).toMatch(/uses the simulation’s labels/)
    const bad = parseArcsReply(replyFor(s, (r) => r.serves.push({ entry: 'annal:99999', ambition: 'annal:1:ambition:x' })), s)
    expect(bad.errors).toEqual([])
    expect(bad.serves.length).toBe(1)
    expect(bad.problems.length).toBe(1)
    const refused = chronicleAI.keep('arcs', replyFor(s, (r) => r.entries.pop()), s, {}, s.players[0].id)
    expect(refused.ok).toBe(false)
  })
})
