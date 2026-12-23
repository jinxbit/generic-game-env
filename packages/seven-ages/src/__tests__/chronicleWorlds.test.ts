import { gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { castHistories, historyBrief, storylineHistory, tidyNames } from '../chronicleProcess.ts'
import { narrativeFeed, type NarrativeFeed } from '../chronicleFeed.ts'
import { calendar } from '../chronicleReadings.ts'
import { storylinesOf } from '../chronicleStorylines.ts'
import { castStorylines, checkCast } from '../chronicleTellings.ts'
import { behindLines, scenesOf, worldRecord, worldsMarkdown, worldsOf, worldThreads } from '../chronicleWorlds.ts'
import { SCENE_WANTS, SCENE_WORKS } from '../data/chronicleScenes.ts'
import type { GameState } from '../rules.ts'
import game from './fixtures/annals-game.json' with { type: 'json' }

const state = JSON.parse(gunzipSync(Buffer.from(game.gameStateZipped, 'base64')).toString('utf8')) as GameState
const feed = narrativeFeed(state)
const spans = calendar(state.gameId, feed.records, state.game.turn)
const players = new RegExp(`\\b(${state.players.map((p) => p.displayName).join('|')})\\b`)

/** The game with nothing but these battles: [turn, attacker, defender]. */
const wars = (list: [number, number, number][]) => {
  const ids = Object.keys(state.game.empires)
  const chronicle = list.map(([turn, a, b], k) => ({ seq: k + 1, turn, kind: 'battle', text: '', empires: [ids[a], ids[b]], areas: [state.game.map.areas[0].id], data: { winner: 'active' } }))
  return { s: { ...state, game: { ...state.game, chronicle } } as unknown as GameState, ids }
}
const noFeed = { records: [] } as unknown as NarrativeFeed

describe('the histories of a game', () => {
  it('keeps groups that never touched apart, chains included, and joins them where they meet', () => {
    const { s, ids } = wars([[1, 0, 1], [1, 2, 3], [2, 1, 4], [2, 3, 2], [3, 4, 3], [4, 0, 2]])
    const worlds = worldsOf(s, noFeed)
    expect(worlds.map((w) => w.empires.map((e) => ids.indexOf(e)).sort())).toEqual([[0, 1, 4], [2, 3], [0, 1, 2, 3, 4]])
    expect(worlds[2]).toMatchObject({ of: [worlds[0].id, worlds[1].id], joinedBy: { seq: 5 }, into: null })
    expect(worlds[0].into).toBe(worlds[2].id)
  })
  it('folds a group with a single meeting behind it into the larger', () => {
    const { s } = wars([[1, 0, 1], [2, 1, 0], [2, 2, 3], [3, 1, 2]])
    const worlds = worldsOf(s, noFeed)
    expect(worlds).toHaveLength(1)
    expect(worlds[0].links.map((l) => l.seq)).toEqual([1, 2, 3, 4])
  })
  it('briefs each from public events: no player, no secret, and what each people held', () => {
    const cast = worldThreads(state, feed)
    expect(cast).toHaveLength(worldsOf(state, feed).length)
    expect(checkCast(state, JSON.parse(JSON.stringify(cast)))).toEqual(cast)
    for (const c of cast) {
      expect(c.secretTo).toEqual([])
      expect(c.almost).toEqual([])
      const text = worldRecord(state, c, spans, feed)
      expect(text).toContain('## What each held')
      expect(text).toContain('## Their faiths at the end')
      expect(text).not.toMatch(players)
    }
    expect(worldsMarkdown(state, feed)).toContain('Never touched another people')
  })
  it('stops each history at its turning points, with people there, and gives the rest as bare notes', () => {
    const cast = worldThreads(state, feed, true)
    expect(worldThreads(state, feed, true)).toEqual(cast)
    expect(checkCast(state, JSON.parse(JSON.stringify(cast)))).toEqual(cast)
    const works = cast.flatMap((c) => c.scenes!.flatMap((x) => x.who.map((w) => w.work)))
    expect(works.length).toBeGreaterThan(0)
    expect(new Set(works).size).toBe(works.length)
    // Past the end of the lists too: the least used first, so the two in one scene always differ.
    const used = new Map([...Object.values(SCENE_WORKS).flat(), ...SCENE_WANTS].map((x, k) => [x, k % 7 ? 3 : 2]))
    const [w] = worldsOf(state, feed)
    for (const x of scenesOf(state, feed, w, 2200, used)) {
      expect(x.who[0].work).not.toBe(x.who[1].work)
      expect(x.who[0].wants).not.toBe(x.who[1].wants)
    }
    for (const c of cast) {
      const text = worldRecord(state, c, spans, feed)
      expect(text).toContain('## Where to stop and look')
      expect(text).not.toMatch(/settled in one clash|learned new crafts|commanders’ control/)
      expect(text).not.toMatch(players)
    }
    expect(() => checkCast(state, [{ ...cast[0], scenes: [{ seq: -1 }] }])).toThrow(/scene/)
  })
  it('gives what stood behind a turning point, and keeps a ruler alive who was lost only after it', () => {
    const ids = Object.keys(state.game.empires)
    const area = state.game.map.areas.find((x) => x.kind === 'land')!.id
    const at = (seq: number, turn: number, kind: string, who: number[], data = {}) => ({ seq, turn, kind, text: 'x', empires: who.map((k) => ids[k]), areas: [area], data })
    const chronicle = [at(1, 1, 'battle', [1, 0], { winner: 'active' }), at(2, 3, 'leaderRises', [1], { leader: 'Hammurabi', named: true }), at(3, 4, 'capitalFalls', [1, 0]), at(4, 4, 'leaderLost', [1], { leader: 'Hammurabi', named: true })]
    const s = { ...state, game: { ...state.game, chronicle } } as unknown as GameState
    const who = [0, 1].map((k) => ({ people: ids[k], work: 'a cook', wants: 'to go home' }))
    const lines = behindLines(s, { seq: 3, who, thing: 'a bell', hour: 'dawn' }, (t) => `year ${t}`, undefined, () => []).join('\n')
    expect(lines).toContain('They had last fought about year 1')
    expect(lines).toMatch(/Hammurabi ruled the .* that day, lived through it, and was gone soon after/)
    // Lately risen in the other's own land, and what a people of a new faith had been through.
    const risen = { ...s, game: { ...s.game, chronicle: [at(1, 3, 'empireRises', [0]), at(2, 4, 'battle', [2, 1], { winner: 'active' }), at(3, 4, 'capitalFalls', [1, 0]), at(4, 5, 'artefact', [1])] } } as unknown as GameState
    const name = state.game.map.areas.find((x) => x.id === area)!.name
    expect(behindLines(risen, { seq: 3, who, thing: 'a bell', hour: 'dawn' }, (t) => `year ${t}`, undefined, (id) => (id === ids[1] ? [name] : [])).join('\n')).toMatch(new RegExp(`had risen in ${name} about year 3, a land the .* had held`))
    expect(behindLines(risen, { seq: 4, who: [who[1], who[1]], thing: 'a bell', hour: 'dawn' }, (t) => `year ${t}`, undefined, () => []).join('\n')).toMatch(/Behind it.*fought.*year 4/)
    // Nothing near behind it: the last that bore on them.
    const long = { ...risen, game: { ...risen.game, chronicle: [at(1, 1, 'battle', [2, 1], { winner: 'active' }), at(2, 9, 'artefact', [1])] } } as unknown as GameState
    expect(behindLines(long, { seq: 2, who: [who[1], who[1]], thing: 'a bell', hour: 'dawn' }, (t) => `year ${t}`, undefined, () => []).join('\n')).toMatch(/Behind it.*fought.*year 1/)
  })
})

it('names peoples plainly whatever their cards say', () => {
  const named = { ...state, game: { ...state.game, fallen: [{ ...Object.values(state.game.empires)[0], name: 'Toltecs, Aztecs' }] } } as unknown as GameState
  expect(tidyNames('Zhou (Chou) trade with the The Shogunate.', named)).toBe('Zhou trade with the Shogunate.')
  expect(tidyNames('The Qin (Ch’in) rise in Shensi.', named)).toBe('The Qin rise in Shensi.')
  expect(tidyNames('Yucatan falls to the Toltecs, Aztecs; its treasury is plundered.', named)).toBe('Yucatan falls to the Toltecs and Aztecs; its treasury is plundered.')
})

describe('a thread as history in motion', () => {
  it('gives each step what had been building, the event and what it set going, with no player in it', () => {
    const [c] = castHistories(state, castStorylines(state, storylinesOf(state).slice(0, 1)))
    const text = storylineHistory(state, c, spans, feed)
    for (const h of ['**What had been building**', '**What happened**', '**What it set going**', '## The long view']) expect(text).toContain(h)
    expect(text).not.toMatch(players)
    expect(historyBrief(state, c, text).prompt).toContain(`About ${c.words} words`)
  })
  it('gives every thread another shape and slow change while others are left', () => {
    const [s] = storylinesOf(state)
    const cast = castHistories(state, castStorylines(state, ['a', 'b', 'c'].map((id) => ({ ...s, id }))))
    for (const k of ['shape', 'slow'] as const) expect(new Set(cast.map((c) => c.history![k])).size).toBe(3)
  })
})
