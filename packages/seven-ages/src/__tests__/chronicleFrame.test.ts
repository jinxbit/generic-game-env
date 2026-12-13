import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { decodeGameStateExport } from '../../../../src/lib/gameStateExport.ts'
import { annalsBrief, UNTOLD_KINDS } from '../chronicleAnnals.ts'
import { narrativeFeed } from '../chronicleFeed.ts'
import { CACHE_MARK, empireActions, frameBrief, parseFrameReply, STANDING_BONDS, toldFixRequest, toldProblems, withFrame } from '../chronicleFrame.ts'
import type { GameState } from '../rules.ts'

const GAME = resolve(process.cwd(), 'packages/seven-ages/src/__tests__/fixtures/annals-game.json')

describe('Translate, Scope, Frame (belief, desire, intention), Tell', async () => {
  const { gameState } = await decodeGameStateExport(readFileSync(GAME, 'utf8'))
  const state = gameState as unknown as GameState
  const feed = narrativeFeed(state)
  const turn = (t: number) => state.game.chronicle.filter((e) => e.turn === t && e.text && !UNTOLD_KINDS.has(e.kind))
  const only = [75, 77, 79]
  const reply = (events: unknown[], o: { season?: string } = {}) => '```json\n' + JSON.stringify({ season: o.season ?? 'A season of one blow, struck south.', events }) + '\n```'
  const frame = (event: number, o: { beliefs?: Record<string, unknown[]> } = {}) => ({
    event,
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
    // No lens, rolled or decided: a contest is the armed clash the record shows (Lior, 12 Dec 2026).
    expect(fb.prompt).not.toMatch(/lens/)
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
  })

  it('drops the beliefs of an event with nothing to rest them on, instead of refusing the frame', () => {
    // #76: the Minoans sail alone, nothing between them and another people last period. A whole-game run stopped on such a
    // belief, a grudge against a people outside the event read from the ledger (13 Dec 2026).
    const alone = { event: 76, beliefs: { 'empire:e27': [{ kind: 'grievance', belief: 'an old wound', from: [] }, { kind: 'grievance', belief: 'the old wound again', from: ['grudge:e27:e69'] }] }, desires: { 'empire:e27': ['the seas'] }, intention: { main: 'to sail', secondary: [], risk: 'storms', tension: '', link: '' } }
    const parsed = parseFrameReply(reply([alone]), state, { only: [76], feed })
    expect(parsed.errors).toEqual([])
    expect(JSON.stringify(parsed)).not.toContain('old wound')
  })

  it('tells from the frame', () => {
    const beliefs = { 'empire:e27': [{ kind: 'threat', belief: 'Kush is beaten and cannot rise again', from: [60], mistaken: 'Kush still held its homeland' }], 'empire:e69': [] }
    const parsed = parseFrameReply(reply([frame(75, { beliefs })]), state, { only, feed })
    expect(parsed.errors).toEqual([])
    const brief = annalsBrief(state, { only, feed })!.prompt
    const told = withFrame(brief, state, parsed)
    expect(told).toMatch(/- Contest at Nubia [^\n]*\(event #77\)\n/)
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

  it('adds the standing bonds when asked, after the cached part: what the relations fixed between the acting people and others before this period', () => {
    const plain = frameBrief(state, { only, feed })!.prompt
    expect(frameBrief(state, { only, feed, standingBonds: true })!.prompt).toBe(plain)
    const entry = { id: 'relation:4:e27|e69', turn: 4, pair: 'e27|e69', empires: ['e27', 'e69'], phase: 'crisis', year: 'c. 1700 BC', text: 'A marriage was broken.', facts: ['A daughter of the Minoan house was promised to a son of Kush.'], events: [], bond: 'a marriage', roll: '' }
    const later = { ...entry, id: 'relation:5:e27|e69', turn: 5, facts: ['From after the action: never shown.'] }
    const withBonds = { ...state, game: { ...state.game, relations: [entry, later] } } as unknown as GameState
    const on = frameBrief(withBonds, { only, feed, standingBonds: true })!.prompt
    expect(on).toContain(STANDING_BONDS.replace('{people}', 'the Minoans'))
    expect(on).toContain('- with the Kingdom of Kush (period 4, war breaks out (the crisis)): A daughter of the Minoan house was promised to a son of Kush.')
    expect(on).not.toContain('never shown')
    // The cached part is the same; the bonds come before the action.
    expect(on.split(CACHE_MARK.trimEnd()).slice(0, 2)).toEqual(plain.split(CACHE_MARK.trimEnd()).slice(0, 2))
    expect(on.indexOf('## Standing bonds')).toBeLessThan(on.indexOf('# The action:'))
    expect(frameBrief(withBonds, { only, feed })!.prompt).toBe(plain)
  })
})
