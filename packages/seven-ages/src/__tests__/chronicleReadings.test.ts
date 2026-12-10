import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { annalsBrief, ANNALS_GUIDE } from '../chronicleAnnals.ts'
import { feedNames, narrativeFeed, recordsForViewer } from '../chronicleFeed.ts'
import { annalWeight, calendar, closingsFor, lensesOf, originsOf, pairKey, presenceOf, storyTag, untracked, yearText } from '../chronicleReadings.ts'
import { LENSES, START_YEAR, TURN_SPANS, UNTRACKED } from '../data/chronicleTerms.ts'
import { UNIT_TYPES } from '../data/units.ts'
import type { GameState } from '../rules.ts'
import { newGame, play } from '../testing.ts'
import type { ChronicleEvent } from '../types.ts'

function playTo(turn: number): GameState {
  let s = newGame({ players: 3, seed: 5, options: { map: 'ce', cardSets: ['ce'] } })
  for (let i = 0; i < 4000 && s.status === 'active' && s.turn < turn; i++) s = play(s, simplestMove(s, 5), 900 + i)
  return s
}

describe('the engine’s readings for the annals', () => {
  const s = playTo(4)
  const feed = narrativeFeed(s)
  const records = recordsForViewer(feed.records, null, true)
  const names = feedNames(s, feed)

  it('rolls a calendar from the start year, the same every time, within each age’s spans', () => {
    const spans = calendar(s.gameId, records, 4)
    expect(spans[0].from).toBe(START_YEAR)
    expect(calendar(s.gameId, records, 4)).toEqual(spans)
    for (const x of spans) {
      const span = TURN_SPANS[x.age]
      expect(x.years).toBeGreaterThanOrEqual(span.min)
      expect(x.years).toBeLessThanOrEqual(span.max + 5)
    }
    for (let i = 1; i < spans.length; i++) expect(spans[i].from).toBe(spans[i - 1].to)
    expect(new Set(Array.from({ length: 6 }, (_, i) => calendar(`game-${i}`, records, 2)[0].years)).size).toBeGreaterThan(1)
    expect(yearText(-1799)).toBe('1800 BC')
  })

  it('reads forces abroad as qualities, never by unit name', () => {
    const lines = [1, 2, 3].flatMap((t) => presenceOf(s, records, t, names.area).flatMap((p) => p.lines)).join('\n')
    expect(lines.length).toBeGreaterThan(0)
    const unitNames = UNIT_TYPES.map((u) => names.unit(u.id).toLowerCase())
    for (const n of unitNames) expect(lines.toLowerCase()).not.toMatch(new RegExp(`\\b${n}\\b`))
  })

  it('rolls one lens per pair per turn from the pool, and lets a game’s own list replace it', () => {
    for (let t = 1; t <= 3; t++) {
      const lenses = lensesOf(s, records, t, '')
      for (const l of lenses.values()) expect(LENSES.map((x) => x.id)).toContain(l)
      expect(lensesOf(s, records, t, '')).toEqual(lenses)
      const own = lensesOf(s, records, t, '### Lenses\n- a feud of clans\n- a bride-price\n- a holy war\n')
      for (const l of own.values()) expect(['a feud of clans', 'a bride-price', 'a holy war']).toContain(l)
    }
    expect(pairKey('e2', 'e1')).toBe(pairKey('e1', 'e2'))
  })

  it('rolls an origin for each empire that rose', () => {
    const rose = records.filter((r) => r.turn === 1).flatMap((r) => r.diff.empires?.rose ?? [])
    const origins = originsOf(s, records, 1)
    for (const e of rose) expect(origins.get(e)).toBeTruthy()
  })

  it('tags betrayals and calls unheld lands lands outside any tracked state', () => {
    expect(storyTag({ kind: 'event', data: { event: 'Treachery' } } as unknown as ChronicleEvent)).toMatch(/betrayal/)
    expect(storyTag({ kind: 'event', data: { event: 'Flood' } } as unknown as ChronicleEvent)).toBeNull()
    expect(untracked('Egypt, held by nobody')).toContain(UNTRACKED.nobody)
    expect(untracked('a neutral kingdom rose')).toContain(UNTRACKED.kingdom)
  })

  it('puts the cues in the annals brief, and no single examples in the guide', () => {
    const brief = annalsBrief(s, { feed })!.prompt
    expect(brief).toMatch(/## Period \d+: c\. \d+ BC to c\. \d+ BC/)
    expect(brief).toContain('interpret the cues together into a local story')
    expect(brief).not.toMatch(/a round is a day|wrong ford|### Scale/i)
    expect(ANNALS_GUIDE).not.toMatch(/fever|fog|Tell Hadid/)
  })
})

describe('the annals brief, happening by happening', () => {
  it('keeps each event with what it changed and its contest sheet, with no raw record, players or unit names', async () => {
    const { annalsBrief: brief, eventsToTell } = await import('../chronicleAnnals.ts')
    const s = playTo(5)
    const through = s.game.chronicle.filter((e) => e.turn === 4).at(-1)!.seq
    const text = brief(s, { through })!.prompt
    const stretch = text.slice(text.indexOf('# This stretch'))
    for (const e of eventsToTell(s, through).tell) expect(stretch).toContain(`#${e.seq} `)
    expect(stretch).not.toContain('```jsonl')
    for (const p of s.players) expect(stretch).not.toContain(p.displayName)
    expect(stretch).not.toMatch(/\bSpears?\b/)
    const battle = eventsToTell(s, through).tell.find((e) => e.kind === 'battle')
    if (battle) {
      const at = stretch.indexOf(`#${battle.seq} `)
      const sheet = stretch.indexOf(`(event #${battle.seq})`)
      expect(sheet).toBeGreaterThan(at)
      expect(stretch.slice(at, sheet)).not.toMatch(/\n- #/)
    }
    expect(stretch).toMatch(/raised forces at|sent forces from/)
  })
})

describe('the story pass: weight and closings', () => {
  it('weighs an empire’s end as great and a quiet happening as minor', () => {
    const s = playTo(2)
    const rise = s.game.chronicle.find((e) => e.kind === 'empireRises')!
    const entry = (seq: number) => ({ id: `annal:${seq}`, events: [seq], turn: 1, year: '', place: '', text: '', entities: [], knownTo: [], followsFrom: [] })
    expect(annalWeight(s, entry(rise.seq) as never)).toBe('notable')
    const fall = { ...s, game: { ...s.game, chronicle: [...s.game.chronicle, { ...rise, seq: 9999, kind: 'empireFalls' }] } } as typeof s
    expect(annalWeight(fall, entry(9999) as never)).toBe('great')
    const quiet = s.game.chronicle.find((e) => e.kind === 'leaderRises')
    if (quiet) expect(annalWeight(s, entry(quiet.seq) as never)).toBe('minor')
  })

  it('rolls closings that vary and move away from ones the notebook recorded', () => {
    const peoples = ['e1', 'e2', 'e3', 'e4', 'e5', 'e6']
    const a = closingsFor('g', 3, peoples, '')
    expect(closingsFor('g', 3, peoples, '')).toEqual(a)
    expect(new Set(a.values()).size).toBeGreaterThan(2)
    const used = [...a.values()][0]
    const notebook = `### Closings\n${Array.from({ length: 6 }, (_, i) => `- chapter ${i}, x: ${used}`).join('\n')}`
    const counts = (nb: string) => Array.from({ length: 40 }, (_, i) => closingsFor(`g${i}`, 1, ['e1'], nb).get('e1')).filter((c) => c === used).length
    expect(counts(notebook)).toBeLessThan(counts(''))
  })
})
