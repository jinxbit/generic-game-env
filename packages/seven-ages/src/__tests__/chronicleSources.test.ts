import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { articleRequest, chronicleAI, critiqueRequest, questionAction, questionRequest, SOURCE_TOOLS, sourcesRequest } from '../chronicleAI.ts'
import type { ChronicleToolResult } from '@game-platform/sdk'
import { annalEmpires, annalSubjects, subjectKind, subjectName, subjectSources, worldGraph, annalsAbout, empireSources, sourceVoice, nextPass, sourceLayer, sourcesGraph, critiqueBrief, empireAnnals, engineAccount, expandBrief, parseCritiqueReply, parseSourcesReply, passMeta, sourceWindow, sourcesDue } from '../chronicleSources.ts'
import type { GameState } from '../rules.ts'
import { play, rejection } from '../testing.ts'
import type { AnnalSource } from '../types.ts'
import { FULL_ANNALS_GAME, fullAnnalsState } from './annalsFixture.ts'

const KUSH = 'empire:e69'

function sourceJson(over: Partial<Record<string, unknown>> = {}): string {
  return JSON.stringify({
    sources: [
      {
        kind: 'oral',
        voice: 'the herders’ songs of the wells',
        confidence: 'probable',
        text: 'The singers say Rennakh came down because the boatmen no longer came up the river.',
        attachesTo: ['annal:30'],
        addresses: ['p1'],
        device: 'boatmen kept downriver',
        adds: ['cause'],
        entities: [KUSH],
        ...over,
      },
    ],
  })
}

describe.skipIf(!existsSync(FULL_ANNALS_GAME))('annal sources on the recorded game', async () => {
  const state = existsSync(FULL_ANNALS_GAME) ? await fullAnnalsState() : (null as unknown as GameState)
  const me = state?.players[0].id
  const meta = () => passMeta(state, KUSH, 'sources', { mode: 'two-call' })

  it('builds a meta-annal per empire, one turn late', () => {
    expect(annalEmpires(state)).toContain(KUSH)
    expect(empireAnnals(state, KUSH).map((x) => x.entry.id)).toEqual(['annal:30', 'annal:59', 'annal:75', 'annal:76'])
    const w = sourceWindow(state, KUSH)
    expect(w.window.map((a) => a.id)).toEqual(['annal:30', 'annal:59'])
    expect(w.after.map((a) => a.id)).toEqual(['annal:75', 'annal:76'])
    expect(w.throughTurn).toBe(4)
    expect(sourcesDue(state)).toContain(KUSH)
    // The Shang appear only in the latest turn: nothing to reinforce yet.
    expect(sourceWindow(state, 'empire:e137').throughTurn).toBeNull()
  })

  it('briefs carry the window, the known future and the realism, never the engine’s account', () => {
    const b = critiqueBrief(state, KUSH)!.prompt
    expect(b).toMatch(/`annal:59` .*\[WINDOW\]/)
    expect(b).toMatch(/`annal:75` .*\[AFTER\]/)
    expect(b).toMatch(/internal logic/)
    expect(critiqueBrief(state, KUSH, { realism: 'historical' })!.prompt).toMatch(/real history/)
    expect(b).not.toMatch(/# This stretch/)
    expect(expandBrief(state, KUSH)!.prompt).toMatch(/Step 1: the critique[\s\S]*Step 2: the sources/)
  })

  it('reads a critique and keeps only points on the window', () => {
    const reply = JSON.stringify({ points: [{ id: 'p1', kind: 'gap', at: ['annal:59', 'annal:75'], severity: 3, problem: 'Thirty years pass in silence.' }, { id: 'p2', kind: 'gap', at: ['annal:75'], severity: 2, problem: 'After only.' }] })
    const c = parseCritiqueReply(reply, state, KUSH, passMeta(state, KUSH, 'critique'))
    expect(c.points.map((p) => p.id)).toEqual(['crit:1'])
    expect(c.renamed.get('p1')).toBe('crit:1')
    expect(c.errors).toHaveLength(1)
  })

  it('checks every source against the annals before keeping it', () => {
    const ok = parseSourcesReply(sourceJson(), state, KUSH, meta(), new Map([['p1', 'crit:1']]))
    expect(ok.sources).toHaveLength(1)
    expect(ok.sources[0]).toMatchObject({ id: 'source:1', subject: KUSH, addresses: ['crit:1'], meta: { pass: 'sources', mode: 'two-call', passFrom: 1 } })
    const reject = (over: Record<string, unknown>) => parseSourcesReply(sourceJson(over), state, KUSH, meta()).rejected[0]?.errors.join('; ') ?? ''
    expect(reject({ text: 'He came with 4711 cattle.' })).toMatch(/numbers the annals don't have/)
    expect(reject({ text: 'The player moved a unit there.' })).toMatch(/game words/)
    expect(reject({ text: 'In 1500 BC the singers said so.' })).toMatch(/later than the entries/)
    expect(reject({ attachesTo: ['annal:75'] })).toMatch(/\[WINDOW\]/)
    expect(reject({ kind: 'rival', entities: ['empire:e14'] })).toMatch(/known to/)
    expect(reject({ kind: 'rival', entities: ['empire:e27'] })).toBe('')
    expect(reject({ confidence: 'certain' })).toMatch(/confidence/)
    const flagged = parseSourcesReply(sourceJson({ text: 'Rennakh took Assyria from its lords.' }), state, KUSH, meta())
    expect(flagged.problems.join(' ')).toMatch(/may change who controls/)
  })

  it('keeps a pass, then deletes or reopens it to regenerate', () => {
    const s0 = parseSourcesReply(sourceJson(), state, KUSH, meta()).sources
    const points = parseCritiqueReply(JSON.stringify({ points: [{ id: 'p1', kind: 'gap', at: ['annal:30', 'annal:59'], severity: 2, problem: 'Silence.' }] }), state, KUSH, passMeta(state, KUSH, 'critique')).points
    const after = play(state, { type: 'CHRONICLE_SOURCES', playerId: me, subject: KUSH, throughTurn: 4, points, sources: s0 })
    expect(after.game.annalSources).toHaveLength(1)
    expect(after.game.annals).toEqual(state.game.annals)
    expect(sourceWindow(after, KUSH).throughTurn).toBeNull()
    expect(rejection(after, { type: 'CHRONICLE_SOURCES', playerId: me, subject: KUSH, throughTurn: 4, points: [], sources: [] })).toMatch(/already critiqued/)
    const one = play(after, { type: 'CHRONICLE_SOURCES_DELETE', playerId: me, subject: KUSH, ids: ['source:1'] })
    expect(one.game.annalSources).toEqual([])
    expect(one.game.annalCritiques).toHaveLength(1)
    const reopened = play(after, { type: 'CHRONICLE_SOURCES_DELETE', playerId: me, subject: KUSH, reopenFrom: 1 })
    expect(reopened.game.annalSources).toEqual([])
    expect(reopened.game.annalCritiques).toEqual([])
    expect(sourceWindow(reopened, KUSH).throughTurn).toBe(4)
    // Articles use and cite the sources (records off: every source kept).
    const kept = { ...after, game: { ...after.game, annalRecordsOff: true as const } }
    const article = articleRequest(kept, KUSH).prompt
    expect(article).toMatch(/The annals and sources about it/)
    expect(article).toMatch(/`source:1` Oral tradition/)
    expect(annalsAbout(kept, KUSH).sources.map((x: AnnalSource) => x.id)).toEqual(['source:1'])
    // With records on, the Kush songs died with the Kingdom of Kush: the article doesn't see them.
    expect(articleRequest(after, KUSH).prompt).not.toMatch(/`source:1`/)
  })

  it('digs a deeper layer: sources from sources, still checked', () => {
    const s1 = parseSourcesReply(sourceJson(), state, KUSH, meta()).sources
    const one = play(state, { type: 'CHRONICLE_SOURCES', playerId: me, subject: KUSH, throughTurn: 4, points: [], sources: s1 })
    expect(nextPass(one, KUSH)).toEqual({ layer: 2, throughTurn: 4 })
    expect(critiqueBrief(one, KUSH, { layer: 2 })!.prompt).toMatch(/deeper layer: the sources are read too/)
    const meta2 = passMeta(one, KUSH, 'sources', { mode: 'two-call', layer: 2 })
    const deeper = parseSourcesReply(sourceJson({ text: 'A later scribe doubts the singers.', kind: 'historian', confidence: 'disputed', restsOn: ['source:1', 'source:99'], stance: 'disputes' }), one, KUSH, meta2)
    expect(deeper.sources[0]).toMatchObject({ id: 'source:2', restsOn: ['source:1'], stance: 'disputes', meta: { layer: 2 } })
    expect(deeper.problems.join(' ')).toMatch(/links dropped/)
    expect(parseSourcesReply(sourceJson({ text: 'A scribe counts 4711 herds.', restsOn: ['source:1'] }), one, KUSH, meta2).rejected).toHaveLength(1)
    expect(rejection(one, { type: 'CHRONICLE_SOURCES', playerId: me, subject: KUSH, throughTurn: 4, layer: 3, points: [], sources: deeper.sources })).toMatch(/next layer/)
    const two = play(one, { type: 'CHRONICLE_SOURCES', playerId: me, subject: KUSH, throughTurn: 4, layer: 2, points: [], sources: deeper.sources })
    expect(sourceLayer(two, KUSH)).toBe(2)
    expect(sourcesGraph(two, KUSH).edges).toContainEqual({ from: 'source:2', to: 'source:1', type: 'disputes' })
    const back = play(two, { type: 'CHRONICLE_SOURCES_DELETE', playerId: me, subject: KUSH, layerFrom: 2 })
    expect(back.game.annalSources!.map((x) => x.id)).toEqual(['source:1'])
    expect(nextPass(back, KUSH)).toEqual({ layer: 2, throughTurn: 4 })
  })

  it('files another people’s voice in their annals too', () => {
    const minoan = parseSourcesReply(sourceJson({ kind: 'historian', voiceOf: 'empire:e27', text: 'A scribe of Utana writes of the herders.' }), state, KUSH, meta())
    expect(minoan.sources[0]).toMatchObject({ subject: KUSH, voiceOf: 'empire:e27' })
    expect(parseSourcesReply(sourceJson({ voiceOf: 'empire:e14' }), state, KUSH, meta()).rejected[0].errors.join(' ')).toMatch(/known to/)
    const after = play(state, { type: 'CHRONICLE_SOURCES', playerId: me, subject: KUSH, throughTurn: 4, points: [], sources: minoan.sources })
    expect(empireSources(after, 'empire:e27').map((x) => x.id)).toEqual(['source:1'])
    expect(sourceVoice(after.game.annalSources![0])).toBe('empire:e27')
    expect(critiqueBrief(after, 'empire:e27')!.prompt).toMatch(/voice of empire:e27; written for the empire:e69 annals/)
  })

  it('asks the server in two calls and keeps the second as a move', () => {
    const critique = critiqueRequest(state, KUSH)!
    expect(critique.kind).toBe('critique')
    const reply = JSON.stringify({ points: [{ id: 'p1', kind: 'gap', at: ['annal:30', 'annal:59'], severity: 2, problem: 'Silence.' }] })
    expect(chronicleAI.keep('critique', reply, state, critique.context, me)).toMatchObject({ ok: true, action: null })
    const sources = sourcesRequest(state, KUSH, reply)!
    expect(sources.prompt).toMatch(/`crit:1` \(gap/)
    const kept = chronicleAI.keep('sources', sourceJson(), state, sources.context, me)
    expect(kept).toMatchObject({ ok: true, action: { type: 'CHRONICLE_SOURCES', subject: KUSH, throughTurn: 4 } })
  })

  it('shows the engine’s account of an entry for reading', () => {
    const entry = state.game.annals!.find((a) => a.id === 'annal:59')!
    const account = engineAccount(state, entry)!
    expect(account.record).toMatch(/^# This stretch: only events/)
    expect(account.prompt).toMatch(/^# Historical Simulation Brief/)
  })

  it('makes people and places subjects like empires, joined in one graph', () => {
    expect(subjectKind(state, 'char:rhadamys')).toBe('person')
    expect(subjectKind(state, 'char:gubla')).toBe('place')
    expect(subjectKind(state, 'area:nubia')).toBe('place')
    expect(subjectKind(state, 'char:year-of-dur-nabium')).toBeNull()
    expect(subjectName(state, 'char:abrimu')).toBe('Abrimu')
    const subjects = annalSubjects(state)
    expect(subjects[0].kind).toBe('empire')
    expect(subjects.map((x) => x.kind)).toEqual(expect.arrayContaining(['person', 'place']))
    // A drill-in pass on a place: the same window, one turn late, and a source kept for it is read by the empire too.
    expect(nextPass(state, 'char:abrimu')).toEqual({ layer: 1, throughTurn: 4 })
    expect(critiqueBrief(state, 'char:abrimu')!.prompt).toMatch(/drills into a place: Abrimu/)
    const place = parseSourcesReply(sourceJson({ entities: ['char:abrimu'] }), state, 'char:abrimu', passMeta(state, 'char:abrimu', 'sources', { mode: 'two-call' }))
    expect(place.errors).toEqual([])
    const after = play(state, { type: 'CHRONICLE_SOURCES', playerId: me, subject: 'char:abrimu', throughTurn: 4, points: [], sources: place.sources })
    expect(after.game.annalSources![0].subject).toBe('char:abrimu')
    expect(subjectSources(after, KUSH).map((x) => x.id)).toEqual(['source:1'])
    expect(critiqueBrief(after, KUSH)!.prompt).toMatch(/written for the char:abrimu annals/)
    expect(nextPass(after, KUSH)).toEqual({ layer: 1, throughTurn: 4 })
    const edge = worldGraph(after).edges.find((e) => [e.a, e.b].includes('char:abrimu') && [e.a, e.b].includes(KUSH))
    expect(edge).toMatchObject({ sources: 1 })
    expect(rejection(state, { type: 'CHRONICLE_SOURCES', playerId: me, subject: 'card:12', throughTurn: 4, points: [], sources: place.sources })).toMatch(/empire, a person or a place/)
  })

  it('switches the empires’ reinforcing after each round off and on', () => {
    const off = play(state, { type: 'CHRONICLE_SETTINGS', playerId: me, autoSources: false })
    expect(off.game.annalSourcesAutoOff).toBe(true)
    expect(play(off, { type: 'CHRONICLE_SETTINGS', playerId: me, autoSources: true }).game.annalSourcesAutoOff).toBeUndefined()
  })
  it('answers a player’s question about a meta-annal with checked sources, beside the windows', () => {
    const q = 'Why did the herders come down to the river?'
    const req = questionRequest(state, KUSH, q, me)!
    expect(req.prompt).toMatch(/answer a player's question/)
    expect(req.prompt).toContain(q)
    const built = questionAction(sourceJson({ addresses: ['q1'] }), state, KUSH, q, me)
    if (!built.ok) throw new Error(built.error)
    const after = play(state, built.action)
    const [point] = after.game.annalCritiques!
    expect(point).toMatchObject({ kind: 'question', problem: q, subject: KUSH })
    expect(after.game.annalSources![0]).toMatchObject({ addresses: [point.id], meta: { mode: 'player', asked: q } })
    // It moves no window: the first pass is still due.
    expect(nextPass(after, KUSH)).toEqual({ layer: 1, throughTurn: 4 })
    // Canon still holds: a new number is rejected.
    expect(questionAction(sourceJson({ text: 'They came with 4000 goats.' }), state, KUSH, q, me).ok).toBe(false)
    const kept = chronicleAI.keep!('question', '```json\n' + sourceJson() + '\n```', state, req.context, me)
    expect(kept.ok).toBe(true)
  })
  it('lets the connector explore the graph and act for the caller’s seat, with the same checks', () => {
    const tool = (name: string) => SOURCE_TOOLS.find((t) => t.name === name)!
    const run = (name: string, args: Record<string, unknown>, st: GameState = state, playerId: string | null = me): ChronicleToolResult => {
      const r = tool(name).run(st, args, { playerId })
      return typeof r === 'string' ? { text: r } : r
    }
    expect(run('list_subjects', { kind: 'person' }).text).toContain('**Rhadamys** (`char:rhadamys`)')
    expect(run('read_annals', { subject: 'Kush' }).text).toMatch(/annal:30/)
    expect(run('explore_graph', {}).text).toMatch(/The world graph/)
    expect(run('explore_graph', { subject: 'Gubla' }).text).toMatch(/## Neighbours/)
    expect(run('start_pass', { subject: 'char:abrimu' }).text).toMatch(/drills into a place: Abrimu/)
    expect(run('ask_annals', { subject: KUSH, question: 'Why?' }).text).toMatch(/answer a player's question/)
    // Writes: refused without a seat; with one, an action that the rules accept.
    expect(run('keep_answer', { subject: KUSH, question: 'Why?', sources: sourceJson() }, state, null)).toMatchObject({ isError: true })
    const kept = run('keep_answer', { subject: KUSH, question: 'Why?', sources: sourceJson() })
    expect(kept.action).toBeDefined()
    const after = play(state, kept.action as never)
    expect(after.game.annalSources).toHaveLength(1)
    expect(run('keep_answer', { subject: KUSH, question: 'Why?', sources: sourceJson({ text: 'They came with 4000 goats.' }) })).toMatchObject({ isError: true })
    const del = run('delete_sources', { subject: KUSH, ids: [after.game.annalCritiques![0].id] }, after)
    expect(tool('delete_sources').destructive).toBe(true)
    expect(play(after, del.action as never).game.annalSources).toHaveLength(0)
    expect(run('article_brief', { entity: KUSH }).text).toMatch(/encyclopedia article/)
  })
})
