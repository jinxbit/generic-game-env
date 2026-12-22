import { gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { narrativeFeed, type FeedRecord, type NarrativeFeed } from '../chronicleFeed.ts'
import { storylinesOf, type Storyline } from '../chronicleStorylines.ts'
import { castStoryline, castStorylines, checkCast, pickStorylines, readStorylineReply, recalledOrders, storylineRecord } from '../chronicleTellings.ts'
import type { GameState } from '../rules.ts'
import game from './fixtures/annals-game.json' with { type: 'json' }

const state = JSON.parse(gunzipSync(Buffer.from(game.gameStateZipped, 'base64')).toString('utf8')) as GameState
const [a, b, c] = state.game.map!.areas.map((x) => x.id)
const empire = Object.keys(state.game.empires)[0]
const march = (to: string[], takenBack = false, turn = 2): FeedRecord => ({ turn, actor: 'p1', takenBack, diff: { moved: [{ empire, type: 'x', from: a, to: to[0], n: 1 }] }, action: { type: 'MOVES', moves: to.map((x) => ({ unitIds: ['u'], path: [a, x] })) } }) as unknown as FeedRecord
const feed = (records: FeedRecord[]) => ({ records }) as unknown as NarrativeFeed
const line = (id: string, kind: Storyline['kind'], score: number, seqs: number[]): Storyline => ({ id, kind, gist: id, empires: [empire], areas: [], beats: seqs.map((seq) => ({ seq, turn: 1, what: 'x' })), knownAt: seqs.at(-1)!, score })

describe('orders taken back', () => {
  it('tells a march called back, and where the army went instead', () => {
    const [o] = recalledOrders(state, feed([march([b], true), march([b], true), march([c])]))
    expect(o).toMatchObject({ kind: 'march', times: 2, empire, areas: [b, c] })
    expect(o.what).toContain('called back')
    expect(o.instead).toContain('marched to')
  })
  it('says nothing of a march simply given again, or of another turn', () => {
    expect(recalledOrders(state, feed([march([b], true), march([b, c])]))).toEqual([])
    expect(recalledOrders(state, feed([march([b], true), march([b], false, 3)]))).toHaveLength(1)
  })
})

it('reads past an undone move that today\'s rules refuse, and stops at it without the option', () => {
  const at = state.actionHistory.findIndex((e) => e.turn >= 2)
  const refused = { ...state.actionHistory[at], action: { type: 'MOVES', playerId: 'nobody', moves: [] } } as unknown as GameState['actionHistory'][number]
  const undo = { ...refused, action: { type: 'UNDO_ACTION', playerId: 'nobody' } } as unknown as typeof refused
  const played = { ...state, actionHistory: [...state.actionHistory.slice(0, at), refused, { ...refused }, undo, undo, ...state.actionHistory.slice(at)] }
  expect(narrativeFeed(played).problem).toMatch(/Replay stopped/)
  const read = narrativeFeed(played, { skipUndone: true })
  expect(read.problem ?? null).toBeNull()
  expect(read.records).toHaveLength(narrativeFeed(state).records.length)
})

describe('picking and casting', () => {
  it('spreads the pick over kinds and events, and keeps to a slice', () => {
    const all = [line('one', 'ring', 10, [1, 2, 3]), line('same', 'ring', 9, [1, 2, 3]), line('other', 'faith', 6, [7, 8])]
    expect(pickStorylines(all, 2).map((s) => s.id)).toEqual(['one', 'other'])
    expect(pickStorylines(all, 5, new Set([7])).map((s) => s.id)).toEqual(['other'])
  }, 20_000)
  it('casts a real thread the same way every time, its hinge and unknown among its events', () => {
    const [s] = storylinesOf(state)
    const cast = castStoryline(state, s)
    expect(castStoryline(state, s)).toEqual(cast)
    expect(checkCast(state, JSON.parse(JSON.stringify([cast])))).toEqual([cast])
    expect(() => checkCast(state, [{ ...cast, people: 'e999' }])).toThrow(/peoples are empires/)
    expect(storylineRecord(state, cast, [])).toContain(s.beats[0].what)
  })
  it('gives the thread in years, never turns', () => {
    const [s] = storylinesOf(state)
    const cast = { ...castStoryline(state, s), gist: 'The Kush feared the Minoans 3 turns before they came' }
    const spans = s.beats.map((b) => ({ turn: b.turn, from: -1000 + b.turn * 100, to: -900 + b.turn * 100 })) as Parameters<typeof storylineRecord>[2]
    expect(storylineRecord(state, cast, spans)).toMatch(/feared the Minoans some \d+ years before/)
    expect(storylineRecord(state, cast, [])).toContain('a while before')
  })
  it('has the teller live through the last event, and repeats no form or stake while others are left', () => {
    const [s] = storylinesOf(state)
    const three = castStorylines(state, [s, { ...s, id: 'story:b' }, { ...s, id: 'story:c' }])
    for (const k of ['form', 'stake', 'passing'] as const) expect(new Set(three.map((x) => x[k])).size).toBe(3)
    const last = state.game.chronicle.find((e) => e.seq === s.beats.at(-1)!.seq)!
    for (const x of three) expect(last.empires).toContain(x.people)
  })
  it('keeps a recalled order private to its ruler, and only in the turns and peoples of the thread', () => {
    const [s] = storylinesOf(state)
    const order = { turn: s.beats[0].turn, empire: s.empires[0], kind: 'march' as const, times: 1, what: 'the army was ordered on, and called back', instead: null, areas: [] }
    const cast = castStoryline(state, s, [order, { ...order, turn: 99 }])
    expect(cast.almost).toEqual([order])
    expect(cast.secretTo).toContain(s.empires[0])
  })
})

it('reads a reply as a title and a piece', () => {
  expect(readStorylineReply('# The gate\n\nOne two.', 2)).toMatchObject({ title: 'The gate', text: 'One two.', errors: [], problems: [] })
  expect(readStorylineReply('Only a line', 300).errors).toHaveLength(1)
})
