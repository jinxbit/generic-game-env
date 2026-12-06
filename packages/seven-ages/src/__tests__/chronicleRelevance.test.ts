import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { chronicleExport } from '../chronicle.ts'
import { narrativeFeed } from '../chronicleFeed.ts'
import { recordsThrough, referenceDelta, relevantEntries } from '../chronicleRelevance.ts'
import { worldPack, worldPackEntries, worldPackIds } from '../chronicleWorldPack.ts'
import type { GameState } from '../rules.ts'
import { newGame, play } from '../testing.ts'

function playOn(s: GameState, n: number, seed = 0): GameState {
  for (let i = 0; i < n && s.status === 'active'; i++) s = play(s, simplestMove(s, 5), 100 + seed + i)
  return s
}

const chapter = (s: GameState, title: string): GameState => play(s, { type: 'CHRONICLE', playerId: 'p1', title, text: `${title}.`, coversThroughEvent: s.game.chronicle[s.game.chronicle.length - 1].seq })

describe('relevant reference', () => {
  const start = newGame({ players: 3, seed: 5 })
  const s = playOn(start, 150)
  const feed = narrativeFeed(s)
  const now = relevantEntries(s, feed)

  it('starts with the guide alone, and grows with what is played', () => {
    expect(relevantEntries(start, narrativeFeed(start))).toEqual(['guide'])
    expect(now[0]).toBe('guide')
    const kinds = new Set(now.map((id) => id.split(':')[0]))
    for (const k of ['card', 'unit', 'area', 'region']) expect(kinds).toContain(k)
    expect(now.length).toBeLessThan(worldPackIds(s).length)
  })

  it('holds the cards of every empire played, the units built, and each touched area with its neighbours', () => {
    for (const e of [...Object.values(s.game.empires), ...s.game.fallen]) expect(now).toContain(`card:${e.cardId}`)
    for (const u of Object.values(s.game.units)) expect(now).toContain(`unit:${u.type}`)
    const touched = new Set(feed.records.flatMap((r) => r.entities.filter((id) => id.startsWith('area:'))))
    for (const b of s.game.map.borders) {
      if (touched.has(`area:${b.a}`)) expect(now).toContain(`area:${b.b}`)
      if (touched.has(`area:${b.b}`)) expect(now).toContain(`area:${b.a}`)
    }
    if (Object.keys(s.game.leaders).length) expect(now).toContain('leaders')
    // In pack order.
    const order = worldPackIds(s)
    expect([...now].sort((a, b) => order.indexOf(a) - order.indexOf(b))).toEqual(now)
  })

  it('leaves hands out', () => {
    const inHand = s.players.flatMap((p) => s.game.players[p.id]?.hand ?? []).filter((c) => !feed.records.some((r) => r.entities.includes(`card:${c}`)))
    const played = new Set([...Object.values(s.game.empires), ...s.game.fallen].map((e) => e.cardId))
    for (const c of inHand) if (!played.has(c)) expect(now).not.toContain(`card:${c}`)
  })

  it('through an earlier event is what was relevant then: a subset of now', () => {
    const mid = s.game.chronicle[Math.floor(s.game.chronicle.length / 2)].seq
    const then = relevantEntries(s, feed, mid)
    expect(then.length).toBeLessThan(now.length)
    for (const id of then) expect(now).toContain(id)
    expect(recordsThrough(feed, mid).length).toBeLessThan(feed.records.length)
    expect(relevantEntries(s, feed, 0)).toEqual(relevantEntries(start, narrativeFeed(start)))
  })

  it('renders a part of the pack deterministically, in pack order, with its own key', () => {
    const a = worldPack(s, { only: now })
    const b = worldPack(s, { only: [...now].reverse() })
    expect(a.markdown).toBe(b.markdown)
    expect(a.ids).toEqual(now)
    expect(a.key.startsWith(`${worldPack(s).key}/only-`)).toBe(true)
    expect(a.tokens).toBeLessThan(worldPack(s).tokens)
    expect(worldPack(s, { only: worldPackIds(s) }).markdown.split('\n').slice(4).join('\n')).toBe(worldPack(s).markdown.split('\n').slice(4).join('\n').replace(/^## The cards \((\d+)\)/m, (_m, n) => `## The cards (${n} of ${n})`))
  })
})

describe('reference delta across chapters', () => {
  const s0 = playOn(newGame({ players: 3, seed: 5 }), 60)
  const c1 = chapter(s0, 'One')
  const s1 = playOn(c1, 90, 60)
  const c2 = chapter(s1, 'Two')
  const s2 = playOn(c2, 60, 150)

  it('first chapter: everything relevant so far, nothing assumed', () => {
    const d = referenceDelta(s0, narrativeFeed(s0))
    expect(d.given).toEqual([])
    expect(d.fresh).toEqual(relevantEntries(s0, narrativeFeed(s0)))
    const brief = chronicleExport(s0, { worldPack: 'delta' })
    expect(brief).toContain('## The reference so far')
    expect(brief).toContain(worldPackEntries(s0, d.fresh))
    expect(brief).not.toContain('Given with earlier chapters')
    expect(brief).toContain('ask for it by id')
  })

  it('second chapter: only what is new since the first, the rest listed by id', () => {
    const f = narrativeFeed(s1)
    const d = referenceDelta(s1, f)
    // What chapter one was given is what was relevant when it was posted (the records before it), and covers its events.
    expect(d.given).toEqual(relevantEntries(s0, narrativeFeed(s0)))
    for (const id of relevantEntries(s1, f, c1.game.chronicleEntries[0].coversThroughEvent)) expect(d.given).toContain(id)
    expect(d.fresh.length).toBeGreaterThan(0)
    for (const id of d.fresh) expect(d.given).not.toContain(id)
    const brief = chronicleExport(s1, { worldPack: 'delta' })
    expect(brief).toContain('## New reference since the last chapter')
    expect(brief).toContain(`Given with earlier chapters (${d.given.length} entries`)
    for (const id of d.fresh.filter((x) => x.startsWith('card:'))) expect(brief).toContain(`### \`${id}\``)
    for (const id of d.given.filter((x) => x.startsWith('card:'))) expect(brief).not.toContain(`### \`${id}\``)
    expect(brief).not.toContain('# The chronicler’s instructions')
  })

  it('third chapter builds on the second; the brief is deterministic', () => {
    const f = narrativeFeed(s2)
    const d = referenceDelta(s2, f)
    expect(d.given).toEqual(relevantEntries(s1, narrativeFeed(s1)))
    expect(chronicleExport(s2, { worldPack: 'delta', feed: f })).toBe(chronicleExport(s2, { worldPack: 'delta' }))
  })
})

describe('the brief for a new Claude chat', () => {
  const s0 = playOn(newGame({ players: 3, seed: 5 }), 60)
  const s1 = playOn(chapter(s0, 'One'), 60, 60)

  it('carries the whole reference so far, with nothing assumed given', () => {
    const f = narrativeFeed(s1)
    const d = referenceDelta(s1, f)
    const brief = chronicleExport(s1, { feed: f, worldPack: 'relevant' })
    expect(brief).toContain('## The reference so far')
    expect(brief).not.toContain('Given with earlier chapters')
    expect(brief).toContain(worldPackEntries(s1, d.now))
    expect(brief.length).toBeGreaterThan(chronicleExport(s1, { feed: f, worldPack: 'delta' }).length)
  })
})
