// Records and their keepers (chronicleRecords.ts) on the recorded game: the
// Kingdom of Kush falls in turn 5 and the Pirate State is discarded, so their
// archives and songs are lost and their annals outlive them.
import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { ChronicleToolResult } from '@game-platform/sdk'
import { articleRequest, SOURCE_TOOLS } from '../chronicleAI.ts'
import { indexEntries } from '../chronicleIndex.ts'
import { podcastPick } from '../chroniclePodcast.ts'
import { annalRecords, recordPeople, recordsFound, sourceFate, sourceFateNote, sourceLost } from '../chronicleRecords.ts'
import { annalSubjects, annalsAbout, critiqueBrief, sourcesDue, subjectAnnals, subjectKind, subjectName, subjectPeople, worldGraph } from '../chronicleSources.ts'
import type { GameState } from '../rules.ts'
import { play, rejection } from '../testing.ts'
import type { AnnalSource, ChronicleEvent } from '../types.ts'
import { FULL_ANNALS_GAME, fullAnnalsState } from './annalsFixture.ts'

const KUSH = 'empire:e69'
const BABYLON = 'empire:e14'

function source(id: number, over: Partial<AnnalSource>): AnnalSource {
  return {
    id: `source:${id}`,
    subject: KUSH,
    kind: 'inscription',
    voice: 'a boundary stone above the rapids',
    confidence: 'attested',
    text: 'The stone of the herders, set where the cattle came down.',
    attachesTo: ['annal:30'],
    addresses: [],
    device: 'a stone at the ford',
    adds: ['texture'],
    entities: [KUSH],
    meta: { pass: 'sources', writtenAtTurn: 6, knewThroughTurn: 5, throughEvent: 0, guide: 'sources-1', subject: KUSH, layer: 1 },
    ...over,
  }
}

const withSources = (s: GameState, sources: AnnalSource[]): GameState => ({ ...s, game: { ...s.game, annalSources: sources } })
const withEvents = (s: GameState, events: ChronicleEvent[]): GameState => ({ ...s, game: { ...s.game, chronicle: [...s.game.chronicle, ...events], annalsThroughEvent: Math.max(s.game.annalsThroughEvent ?? 0, ...events.map((e) => e.seq)) } })
const reseed = (s: GameState, i: number): GameState => ({ ...s, gameId: `seed-${i}`, game: { ...s.game } })

describe.skipIf(!existsSync(FULL_ANNALS_GAME))('records and their keepers', async () => {
  const base = existsSync(FULL_ANNALS_GAME) ? await fullAnnalsState() : (null as unknown as GameState)
  const kushStone = source(1, {})
  const kushSong = source(2, { kind: 'oral', voice: 'the herders’ songs of the wells', confidence: 'probable' })
  const babylonTally = source(3, { subject: BABYLON, voice: 'a temple tally', entities: [BABYLON], attachesTo: ['annal:9'] })
  const historian = source(4, { kind: 'historian', voice: 'a later historian' })
  const state = withSources(base, [kushStone, kushSong, babylonTally, historian])

  it('gives every people its annals, and an archive and songs for the sources it keeps, each with a keeper', () => {
    const recs = annalRecords(state)
    const ids = recs.map((r) => r.id)
    expect(ids).toEqual(expect.arrayContaining(['record:annals:e69', 'record:archive:e69', 'record:songs:e69', 'record:annals:e14', 'record:archive:e14']))
    expect(ids).not.toContain('record:songs:e14')
    const archive = recs.find((r) => r.id === 'record:archive:e69')!
    expect(archive).toMatchObject({ people: KUSH, keeper: 'keeper:e69', sources: ['source:1'], at: 'nubia' })
    expect(recs.find((r) => r.id === 'record:songs:e69')).toMatchObject({ keeper: 'keeper:e69-singers', sources: ['source:2'] })
    // A historian's commentary is later: no record holds it.
    expect(recs.some((r) => r.sources.includes('source:4'))).toBe(false)
    // A people without a capital keeps its annals in song.
    expect(recs.find((r) => r.id === 'record:annals:e7')).toMatchObject({ written: false, keeper: 'keeper:e7' })
    expect(recordPeople('keeper:e69-singers')).toBe(KUSH)
  })

  it('reads fates from the board: Kush falls, its archive and songs are lost, its annals outlive it', () => {
    const recs = annalRecords(state)
    const annals = recs.find((r) => r.id === 'record:annals:e69')!
    expect(annals.lost).toBe(false)
    expect(annals.steps.at(-1)!.kind).toBe('outlived')
    expect(recs.find((r) => r.id === 'record:archive:e69')!.lost).toBe(true)
    expect(recs.find((r) => r.id === 'record:songs:e69')!.lost).toBe(true)
    expect(sourceFate(state, kushStone)!.status).toBe('lost')
    expect(sourceFateNote(state, kushStone)).toMatch(/^lost with the archive of the Kingdom of Kush \(.*\); known only as once told, never attested$/)
    // Babylon stands: its tally is kept.
    expect(sourceFate(state, babylonTally)!.status).toBe('kept')
    expect(sourceFate(state, historian)).toBeNull()
    // Every year comes from the annals.
    for (const r of recs) for (const st of r.steps) expect(st.year).toMatch(/BC/)
  })

  it('shows lost sources in the briefs as once told, and keeps them out of the wiki and podcasts', () => {
    const brief = critiqueBrief(state, KUSH)!.prompt
    expect(brief).toContain('# The records and their keepers')
    expect(brief).toContain('The archive of the Kingdom of Kush')
    expect(brief).toMatch(/source:1.*\*\*lost with /)
    expect(annalsAbout(state, KUSH).sources.map((s) => s.id)).not.toContain('source:1')
    expect(annalsAbout(state, BABYLON).sources.map((s) => s.id)).toContain('source:3')
    expect(podcastPick(state, 'the Kingdom of Kush').items.map((i) => i.id)).not.toContain('source:1')
  })

  it('never knows the future: events after what the annals told change nothing', () => {
    const early = { ...state, game: { ...state.game, annalsThroughEvent: 70 } }
    expect(annalRecords(early).find((r) => r.id === 'record:archive:e69')!.lost).toBe(false)
  })

  it('carries off, destroys or hides an archive when its place falls, by seeded rolls; the annals always survive', () => {
    // The Phoenicians take Mesopotamia from the Babylonians, hard.
    const sack: ChronicleEvent = { seq: 1000, turn: 6, when: 'manoeuvre', kind: 'battle', text: 'Battle of Mesopotamia', empires: ['e21', 'e14'], areas: ['mesopotamia'], data: { winner: 'active', losses: { active: 0, defender: 3 } } }
    const seen = new Set<string>()
    for (let i = 0; i < 80; i++) {
      const s = withEvents(reseed(state, i), [sack])
      const recs = annalRecords(s)
      const annals = recs.find((r) => r.id === 'record:annals:e14')!
      const archive = recs.find((r) => r.id === 'record:archive:e14')!
      expect(annals.lost).toBe(false)
      seen.add(archive.steps.at(-1)!.kind)
      if (archive.steps.at(-1)!.kind === 'carried') expect(archive).toMatchObject({ holder: 'empire:e21', at: 'syria' })
      if (archive.lost) expect(sourceLost(s, babylonTally)).toBe(true)
      // Same game, same path.
      expect(annalRecords(withEvents(reseed(state, i), [sack])).find((r) => r.id === 'record:archive:e14')!.steps).toEqual(archive.steps)
    }
    expect([...seen].sort()).toEqual(['carried', 'destroyed', 'hidden'])
  })

  it('lets a later people find a lost archive at its place, and a find brings a pass', () => {
    const dig: ChronicleEvent = { seq: 1000, turn: 6, when: 'civilise', kind: 'cityFounded', text: 'The Minoans found a city in Nubia.', empires: ['e27'], areas: ['nubia'] }
    let found = 0
    for (let i = 0; i < 40; i++) {
      const s = withEvents(reseed(state, i), [dig])
      const archive = annalRecords(s).find((r) => r.id === 'record:archive:e69')!
      // The songs come back only as re-learned, never found.
      expect(annalRecords(s).find((r) => r.id === 'record:songs:e69')!.steps.some((x) => x.kind === 'found')).toBe(false)
      if (archive.lost) continue
      found++
      expect(archive.steps.at(-1)).toMatchObject({ kind: 'found', holder: 'empire:e27', by: 'empire:e27' })
      expect(sourceFate(s, kushStone)!.status).toBe('found')
      expect(sourceFateNote(s, kushStone)).toMatch(/^came to light with the archive of the Kingdom of Kush \(came to light at Nubia when the Minoans dug the foundations/)
      expect(recordsFound(s).map((r) => r.id)).toContain('record:archive:e69')
      expect(sourcesDue(s)).toContain('record:archive:e69')
    }
    expect(found).toBeGreaterThan(5)
    expect(found).toBeLessThan(40)
  })

  it('makes records subjects, and keepers people, in the world graph', () => {
    const subjects = annalSubjects(state)
    expect(subjects.find((x) => x.id === 'record:archive:e69')).toMatchObject({ kind: 'record', name: 'The archive of the Kingdom of Kush' })
    expect(subjects.find((x) => x.id === 'keeper:e69')).toMatchObject({ kind: 'person', name: 'The scribes of the Kingdom of Kush' })
    expect(subjectKind(state, 'record:annals:e14')).toBe('record')
    expect(subjectName(state, 'keeper:e69-singers')).toBe('The singers of the Kingdom of Kush')
    expect(subjectPeople(state, 'record:archive:e69')).toBe(KUSH)
    // About the archive: the entries its sources read with and the ones its path passes through.
    const about = subjectAnnals(state, 'record:archive:e69').filter((x) => x.about).map((x) => x.entry.id)
    expect(about).toContain('annal:30')
    expect(about.length).toBeGreaterThan(1)
    const g = worldGraph(state)
    expect(g.edges.find((e) => [e.a, e.b].includes('record:archive:e69') && [e.a, e.b].includes(KUSH))?.path).toBeGreaterThan(0)
    expect(g.edges.find((e) => [e.a, e.b].includes('record:archive:e69') && [e.a, e.b].includes('keeper:e69'))?.path).toBeGreaterThan(0)
    // A record's own pass drills into it.
    expect(critiqueBrief(state, 'record:archive:e69')!.prompt).toMatch(/drills into a record: the archive of the Kingdom of Kush/)
  })

  it('lists the records for the connector', () => {
    const tool = SOURCE_TOOLS.find((t) => t.name === 'list_records')!
    const run = (args: Record<string, unknown>) => {
      const r = tool.run(state, args, { playerId: null }) as string | ChronicleToolResult
      return typeof r === 'string' ? r : r.text
    }
    expect(run({})).toMatch(/records \(\d+ lost\)/)
    const kush = run({ subject: KUSH })
    expect(kush).toContain('record:archive:e69')
    expect(kush).not.toContain('record:annals:e14')
    expect(run({ subject: 'record:songs:e69' })).toMatch(/line of singers was broken|died out/)
  })

  it('switches records off and on for the table', () => {
    const me = state.players[0].id
    const off = play(state, { type: 'CHRONICLE_SETTINGS', playerId: me, records: false })
    expect(off.game.annalRecordsOff).toBe(true)
    expect(annalRecords(off)).toEqual([])
    expect(sourceLost(off, kushStone)).toBe(false)
    expect(rejection(off, { type: 'CHRONICLE_SETTINGS', playerId: me, records: false })).toMatch(/already off/)
    expect(play(off, { type: 'CHRONICLE_SETTINGS', playerId: me, records: true }).game.annalRecordsOff).toBeUndefined()
  })

  it('builds the wiki from the annals: their subjects are its entries, and an article reads only the annals and surviving sources', () => {
    const index = indexEntries(state)
    expect(state.game.chronicleEntries).toHaveLength(0)
    expect(index.empires.map((e) => e.id)).toContain(KUSH)
    expect(index.items.map((e) => e.id)).toContain('record:archive:e69')
    expect(index.people.some((e) => e.id === 'keeper:e14')).toBe(true)
    const prompt = articleRequest(state, BABYLON).prompt
    expect(prompt).toContain('Where the article comes from')
    expect(prompt).toContain('source:3')
    expect(prompt).not.toContain('## Its events in the game record')
    expect(prompt).not.toContain('## The scenes about it')
  })
})
