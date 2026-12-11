import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { decodeGameStateExport } from '../../../../src/lib/gameStateExport.ts'
import { annalsBrief } from '../chronicleAnnals.ts'
import { digestOf, earlierContests, parseReasonsReply, reasonsBrief, venturesOf, withReasons } from '../chronicleReasons.ts'
import type { GameState } from '../rules.ts'

const GAME = resolve(process.cwd(), 'packages/seven-ages/src/__tests__/fixtures/annals-game.json')

describe('why first: the reasons behind a stretch', async () => {
  const { gameState } = await decodeGameStateExport(readFileSync(GAME, 'utf8'))
  const state = gameState as unknown as GameState
  const events = (seqs: number[]) => state.game.chronicle.filter((e) => seqs.includes(e.seq))
  const only = [75, 76, 77, 78, 79]
  const reply = (reasons: unknown[]) => '```json\n' + JSON.stringify({ reasons, motives: ['`annal:75` the Minoans: to answer the attack (strong)'] }) + '\n```'
  const reason = (evs: number[], people: string, extra: Record<string, unknown> = {}) => ({ events: evs, people, whose: 'the captains', wanted: 'to answer the attack', expected: 'a quick end', from: 'contest', strength: 'strong', explains: 'the march', ...extra })

  it('groups a march with the contest it led to, and a sailing alone', () => {
    expect(venturesOf(events(only)).map((v) => [v.events, v.mover, v.met ?? null])).toEqual([[[75, 77], 'e27', 'e69'], [[76], 'e27', null]])
  })

  it('finds the earlier contest between the same peoples, next door (Lior: "the previous battle in the same space")', () => {
    const [march] = venturesOf(events(only))
    expect(earlierContests(state, march).map((e) => e.seq)).toContain(60)
    const brief = reasonsBrief(state, { only })!.prompt
    expect(brief).toMatch(/^# Reasons Brief \(period 5\)/)
    expect(brief).toMatch(/Earlier contests[^\n]*\n- #60, period 4, Egypt: Battle of Egypt: Kingdom of Kush against Minoans/)
    expect(brief).toContain('What the Kingdom of Kush strove for')
    expect(brief).toContain('ambitions (equals, none ranked above the others): its homeland')
    expect(brief).not.toContain('above all')
    expect(brief).not.toMatch(/\bgames?\b|\bplayers?\b/i)
  })

  it('digests what the annals already hold between the two peoples', () => {
    const [march] = venturesOf(events(only))
    const told = { id: 'annal:59', events: [59, 60], turn: 4, year: 'c. 1660 BC', place: 'before the walls of the delta', text: 'The host of Kush came down the river and was destroyed before the walls.', entities: ['empire:e69', 'empire:e27', 'area:egypt'], knownTo: ['empire:e69', 'empire:e27'], followsFrom: [] }
    const other = { ...told, id: 'annal:65', events: [65], entities: ['empire:e14', 'area:alamut'] }
    const ledger = '### Threads\n- the claim of Kush on Egypt, from `annal:59`\n- the Babylonians and their canals\n'
    const s = { ...state, game: { ...state.game, annals: [told, other], annalsLedger: ledger } } as unknown as GameState
    const d = digestOf(s, march)
    expect(d.entries.map((a) => a.id)).toEqual(['annal:59'])
    expect(d.ledger).toEqual(['- the claim of Kush on Egypt, from `annal:59`'])
    expect(reasonsBrief(s, { only })!.prompt).toMatch(/as the annals and the ledger hold it:\n- `annal:59` c\. 1660 BC, before the walls of the delta: The host of Kush/)
  })

  it('keeps every reason, and asks for one for the people that moved', () => {
    const ok = parseReasonsReply(reply([reason([75, 77], 'empire:e27'), reason([75, 77], 'empire:e69', { strength: 'partial' }), reason([76], 'empire:e27')]), state, { only })
    expect(ok.errors).toEqual([])
    expect(ok.reasons).toHaveLength(3)
    const missing = parseReasonsReply(reply([reason([75, 77], 'empire:e69')]), state, { only })
    expect(missing.errors.join(' ')).toMatch(/#75, #77 has no reason for empire:e27/)
    expect(parseReasonsReply(reply([reason([75], 'empire:e7')]), state, { only }).errors.join(' ')).toMatch(/is not empire:e27 or empire:e69/)
    expect(parseReasonsReply(reply([reason([75, 77], 'empire:e27', { strength: 'huge' })]), state, { only }).errors.join(' ')).toMatch(/strong, partial or faint/)
  })

  it('puts the reasons under their events in the annals brief, strongest first', () => {
    const parsed = parseReasonsReply(reply([reason([75, 77], 'empire:e27', { strength: 'faint', whose: 'the granaries', wanted: 'the river road' }), reason([75, 77], 'empire:e27'), reason([76], 'empire:e27')]), state, { only })
    const brief = withReasons(annalsBrief(state, { only })!.prompt, state, parsed)
    expect(brief).toContain('**The reasons come first.**')
    expect(brief).not.toContain('No why beyond the record')
    expect(brief).toMatch(/- #75 [^\n]*\n  - reasons, the Minoans: the captains, to answer the attack, expecting a quick end \(strong\); the granaries, the river road, expecting a quick end \(faint\)/)
    expect(brief).toContain('## Motives for the ledger')
  })
})
