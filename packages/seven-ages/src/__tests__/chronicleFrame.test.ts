import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { decodeGameStateExport } from '../../../../src/lib/gameStateExport.ts'
import { annalsBrief, UNTOLD_KINDS } from '../chronicleAnnals.ts'
import { narrativeFeed } from '../chronicleFeed.ts'
import { CACHE_MARK, empireActions, frameBrief, lensesOf, parseFrameReply, toldFixRequest, toldProblems, withFrame } from '../chronicleFrame.ts'
import type { GameState } from '../rules.ts'

const GAME = resolve(process.cwd(), 'packages/seven-ages/src/__tests__/fixtures/annals-game.json')

describe('Translate, Scope, Frame (belief, desire, intention), Tell', async () => {
  const { gameState } = await decodeGameStateExport(readFileSync(GAME, 'utf8'))
  const state = gameState as unknown as GameState
  const feed = narrativeFeed(state)
  const turn = (t: number) => state.game.chronicle.filter((e) => e.turn === t && e.text && !UNTOLD_KINDS.has(e.kind))
  const only = [75, 77, 79]
  const reply = (events: unknown[], o: { season?: string } = {}) => '```json\n' + JSON.stringify({ season: o.season ?? 'A season of one blow, struck south.', events }) + '\n```'
  // The Minoans and Kush contested in period 4, so period 5's contest is a later one: its lens is Frame's to decide.
  const frame = (event: number, o: { beliefs?: Record<string, unknown[]>; lens?: unknown } = {}) => ({
    event,
    lens: 'lens' in o ? o.lens : { lens: 'Trade or debt', why: 'the herds Kush owed for the gifts seized at Sakhet' },
    beliefs: o.beliefs ?? { 'empire:e27': [], 'empire:e69': [] },
    desires: { 'empire:e27': ['the river road', 'safety for the grain town, which pulls against the fleet'], 'empire:e69': ['its homeland'] },
    intention: { main: 'to end the threat from the south', secondary: ['the river road'], risk: 'Crete left with few defenders', tension: '', link: 'the clash at the walls last period' },
  })

  it('translates a turn into empire actions, and each action into events by opponent', () => {
    const minoans = empireActions(turn(5)).find((a) => a.actor === 'e27')!
    // The march on Nubia, its contest, the land left empty and the fall of Kush are one event; the sailing is another.
    expect(minoans.groups.map((g) => [g.events, g.met ?? null])).toEqual([[[75, 77, 78, 79], 'e69'], [[76], null]])
    expect(empireActions(turn(4)).find((a) => a.actor === 'e69')!.events).toEqual([59, 60])
  })

  it("scopes an event with last period's events between the same peoples and the stakes in glory; the instructions come first, marked for caching", () => {
    const fb = frameBrief(state, { only, feed })!
    expect(fb.told.map((g) => g.events)).toEqual([[75, 77, 79]])
    expect(fb.scopes[0].past.map((p) => p.seq)).toEqual([59, 60])
    expect(fb.prompt.split(CACHE_MARK.trimEnd())).toHaveLength(3)
    expect(fb.prompt).toMatch(/^# Frame brief\n\n## Your task/)
    expect(fb.prompt).toContain('## For event #75: last period, the Minoans (`empire:e27`) and the Kingdom of Kush (`empire:e69`)')
    expect(fb.prompt).toMatch(/- #60 \(period 4, the same peoples and the same lands\): Battle of Egypt/)
    // The stakes: where, not how many; the place in glory and in each icon, the gaps, and what the period's harvest changed.
    expect(fb.prompt).toContain('## the Minoans\n\n- holds: in Europe, Crete; in Africa, Egypt; its homeland Crete held\n- glory at the last harvest: joint 4th of 11 peoples (with the Australians); 1 behind the Bantu; 1 ahead of the Early Finns\n- the seas of the wide world (the first 2 places score): none at all; by this period\'s harvest: more, now 1st; scoring\n- ships at sea (the first 2 places score): 2nd, 1 behind the Sea People; scoring')
    expect(fb.prompt).toContain('- the lands of Africa (the first place scores): 3rd (level with the Minoans), 2 behind the Bantu; not scoring')
    expect(fb.prompt).not.toMatch(/strength \d|bodies of troops|Standing intentions/)
    expect(fb.prompt).toMatch(/Also in the same season[^\n]*\n\n- #76: The Minoans sail from Crete/)
    // The contest's lens, as the annals brief rolled it, binds the frame too.
    const lenses = lensesOf(annalsBrief(state, { only, feed })!.prompt)
    expect(Object.keys(lenses)).toEqual(['77'])
    // Their second contest: not rolled; Frame decides it.
    expect(frameBrief(state, { only, feed, lenses })!.prompt).toContain("- the contest's lens: **yours to decide** (they have contested before")
    // Kush's first contest with the Minoans (period 4) keeps its rolled lens.
    const first = { only: [59, 60], feed, lenses: lensesOf(annalsBrief(state, { only: [59, 60], feed })!.prompt) }
    expect(frameBrief(state, first)!.prompt).toContain(`- the contest's lens: **${first.lenses[60]}** (binding`)
    // What the engine gathered (after the instructions) carries no game words.
    expect(fb.prompt.split(CACHE_MARK)[1]).not.toMatch(/Harvest|Manoeuvre|\bplayers?\b|\bturn\b/)
  })

  it('checks the frame: beliefs only from the scope, desires for the actor, a main intention and its risk', () => {
    expect(parseFrameReply(reply([frame(75)]), state, { only, feed }).errors).toEqual([])
    const bad = parseFrameReply(reply([frame(75, { beliefs: { 'empire:e69': [{ kind: 'grievance', belief: 'an old wound', from: [30] }], 'empire:e14': [] } })], { season: '' }), state, { only, feed })
    const errors = bad.errors.join('\n')
    expect(errors).toMatch(/must rest on the scope's events or its grudges' grievances \(#59, #60\)/)
    expect(errors).toMatch(/beliefs for "empire:e14"/)
    expect(errors).toMatch(/No season/)
    expect(parseFrameReply(reply([]), state, { only, feed }).errors).toContain('Event #75 has no frame.')
    expect(parseFrameReply(reply([frame(75, { lens: undefined })]), state, { only, feed }).errors.join('\n')).toMatch(/lens is yours to decide/)
  })

  it('tells from the frame', () => {
    const beliefs = { 'empire:e27': [{ kind: 'threat', belief: 'Kush is beaten and cannot rise again', from: [60], mistaken: 'Kush still held its homeland' }], 'empire:e69': [] }
    const parsed = parseFrameReply(reply([frame(75, { beliefs })]), state, { only, feed })
    expect(parsed.errors).toEqual([])
    const brief = annalsBrief(state, { only, feed })!.prompt
    const told = withFrame(brief, state, parsed)
    // The frame's lens replaces the rolled one on the contest's sheet.
    expect(told).toMatch(/- Contest at Nubia [^\n]*\(event #77\), lens: trade or debt \(not rolled: they have contested before, and the frame decided it: the herds Kush owed/)
    expect(told).toContain('**Tell the frame.**')
    expect(told).not.toContain('No why beyond the record')
    expect(told).toMatch(/- #75 [^\n]*\n  - intention \(the frame\): to end the threat from the south; also: the river road; risk: Crete left with few defenders; the past: the clash at the walls last period\n  - desired by the Minoans: the river road; safety for the grain town, which pulls against the fleet\n  - desired by the Kingdom of Kush: its homeland\n  - believed by the Minoans: threat: Kush is beaten and cannot rise again \(mistaken: Kush still held its homeland\)\n  - the season: A season of one blow/)
    // The title names the period, so it moves after the cache mark; everything before the mark is the same for every action.
    const [fixed, rest] = told.split(CACHE_MARK)
    expect(fixed).not.toMatch(/period 5/)
    expect(rest.split('\n')[0]).toBe(brief.split('\n')[0])
  })

  it('sends back a telling that gives a strength ratio, turns on a sickness, leaves the dead nowhere, or keeps a person acting long past their time', () => {
    const ledger = '### Names\n\n- `char:sakaye` Sakaye, first king of Kush; prominent c. 1720 BC\n'
    const problems = toldProblems([
      { id: 'annal:75', year: 'c. 1636 BC', text: 'The Cretans came with about twice the strength Kush could gather. Their captain had a fever. Sakaye still ruled at Tamhuret, and the Kushite dead were left with no one to bury them.' },
      { id: 'annal:76', year: 'c. 1700 BC', text: 'Sakaye sent herds north to the river towns.' },
    ], ledger)
    expect(problems).toHaveLength(4)
    expect(toldProblems([{ id: 'annal:9', year: 'c. 1636 BC', text: 'Dorykos led about 9,000 men, twice what Kush could field.' }], ledger).join('')).toMatch(/strength ratio \("twice what Kush could field"\)/)
    expect(problems.join('\n')).toMatch(/strength ratio \("twice the strength"\)[\s\S]*sickness \("fever"\)[\s\S]*dead nowhere[\s\S]*Sakaye, who came to prominence c\. 1720 BC, 84 years before/)
    expect(toldFixRequest(problems)).toMatch(/^Your annals can be kept, but fix these first:/)
    expect(toldFixRequest([])).toBeNull()
  })
})
