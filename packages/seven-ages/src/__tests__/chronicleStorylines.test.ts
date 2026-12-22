import { describe, expect, it } from 'vitest'
import { findStorylines } from '../chronicleStorylines.ts'
import type { StorySource } from '../chronicleStorylines.ts'
import type { ChronicleEvent, Stance, StanceEntry } from '../types.ts'

const NAMES: Record<string, string> = { m: 'Mitanni', e: 'Elamites', b: 'Babylonians', s: 'Sumerians', n: 'Norte Chico', a: 'Aryans' }
const ev = (seq: number, turn: number, kind: string, empires: string[], areas: string[] = [], data: Record<string, unknown> = {}): ChronicleEvent => ({ seq, turn, when: 'manoeuvre', kind, text: kind, empires, areas, data })
const battle = (seq: number, turn: number, attacker: string, defender: string, area: string, winner: 'active' | 'defender' | null = 'active') => ev(seq, turn, 'battle', [attacker, defender], [area], { winner })
const stance = (seq: number, turn: number, at: number, holder: string, target: string, s: Stance): StanceEntry => ({ seq, turn, at, author: 'p1', holder, target, stance: s, private: false })
const source = (chronicle: ChronicleEvent[], stances: StanceEntry[] = []): StorySource => ({ chronicle, stances, nameOf: (id) => NAMES[id] ?? id, areaName: (id) => id })
const kinds = (s: StorySource, through?: number) => findStorylines(s, through).map((x) => x.kind)

/** The shape of a real game (22 Dec 2026): a ring of four conquerors, and the faith one of them left. */
const RING = [
  ev(1, 1, 'empireRises', ['m'], ['alamut']),
  ev(2, 1, 'empireRises', ['e'], ['persia']),
  ev(3, 2, 'empireRises', ['b'], ['mesopotamia']),
  ev(4, 2, 'movement', ['e'], ['persia', 'parthia'], { moves: [{ from: 'persia', to: 'parthia' }] }),
  battle(5, 2, 'e', 'm', 'parthia'),
  battle(6, 3, 'b', 'e', 'persia'),
  ev(7, 3, 'capitalFalls', ['e', 'b'], ['persia']),
  ev(8, 3, 'artefact', ['m'], [], { artefact: 'pantheism' }),
  ev(9, 6, 'empireRises', ['s'], ['mesopotamia']),
  battle(10, 6, 's', 'b', 'mesopotamia'),
  ev(11, 6, 'capitalFalls', ['b', 's'], ['mesopotamia']),
  ev(12, 10, 'adopt', ['s'], [], { artefact: 'pantheism' }),
  ev(13, 12, 'artefact', ['s'], [], { artefact: 'judaism' }),
  battle(14, 13, 'm', 's', 'mesopotamia'),
  ev(15, 13, 'capitalFalls', ['s', 'm'], ['mesopotamia']),
]

describe('storylines', () => {
  it('finds the ring of conquerors and ranks it first', () => {
    const [ring] = findStorylines(source(RING))
    expect(ring).toMatchObject({ id: 'story:ring:m>e>b>s>m', kind: 'ring', empires: ['m', 'e', 'b', 's'], knownAt: 15 })
    expect(ring.beats.map((b) => b.seq)).toEqual([5, 7, 11, 15])
    expect(ring.beats[1].what).toBe('the Babylonians take persia, the capital of the Elamites')
  })

  it('never uses a later event for what was known at the time', () => {
    const before = findStorylines(source(RING), 13)
    expect(before.map((s) => s.kind)).toContain('conquerorConquered')
    expect(before.map((s) => s.kind)).not.toContain('ring')
    expect(before.every((s) => s.knownAt <= 13 && s.beats.every((b) => b.seq <= 13))).toBe(true)
  })

  it('ties a faith left behind to the war that follows', () => {
    const found = findStorylines(source(RING))
    expect(found.find((s) => s.kind === 'faithLeft')?.gist).toBe('The Sumerians left Pantheism for Judaism')
    expect(found.find((s) => s.kind === 'faithWar')?.beats.map((b) => b.seq)).toEqual([8, 12, 13, 15])
  })

  it('sees a land in many hands, and a capital that fell while its army was away', () => {
    const found = findStorylines(source(RING))
    expect(found.find((s) => s.kind === 'place')).toMatchObject({ areas: ['mesopotamia'], empires: ['b', 's', 'm'] })
    expect(found.find((s) => s.kind === 'emptyCapital')?.gist).toBe('persia fell to the Babylonians while the army of the Elamites was away in parthia')
  })

  it('reads a fear as foresight only when they had not fought before', () => {
    expect(findStorylines(source(RING, [stance(1, 8, 11, 's', 'm', 'threat')])).find((s) => s.kind === 'fearBorneOut')?.gist).toBe('The Sumerians feared the Mitanni 5 turns before they came')
    const fought = [battle(1, 1, 'b', 'e', 'persia'), battle(2, 3, 'b', 'e', 'parthia')]
    expect(kinds(source(fought, [stance(1, 1, 1, 'e', 'b', 'threat')]))).not.toContain('fearBorneOut')
  })

  it('tells a friend struck from a fear', () => {
    expect(kinds(source([battle(3, 4, 'm', 'b', 'persia')], [stance(1, 3, 2, 'm', 'b', 'shared')]))).toContain('friendStruck')
    // A friendship withdrawn before the blow is no betrayal.
    expect(kinds(source([battle(3, 4, 'm', 'b', 'persia')], [stance(1, 3, 1, 'm', 'b', 'shared'), stance(2, 3, 2, 'm', 'b', 'threat')]))).not.toContain('friendStruck')
  })

  it('finds an attack that failed and was answered, a draw included', () => {
    const [s] = findStorylines(source([battle(1, 4, 'n', 'm', 'egypt', 'defender'), battle(2, 5, 'm', 'n', 'nubia', null), ev(3, 5, 'empireFalls', ['n'])]))
    expect(s).toMatchObject({ kind: 'struckBack', gist: 'The Norte Chico marched on the Mitanni and failed; then the Mitanni came for them, and it was their end' })
  })

  it('knows a long peace only once it has been long', () => {
    const quiet = [ev(1, 2, 'empireRises', ['n'], ['peru']), ...[4, 6, 8, 10, 12].map((t, i) => ev(i + 2, t, 'turn', []))]
    expect(findStorylines(source(quiet)).find((s) => s.kind === 'peaceful')).toMatchObject({ gist: 'The Norte Chico lived 10 turns without a battle', knownAt: 5 })
    expect(kinds(source(quiet), 4)).not.toContain('peaceful')
  })

  it('follows no storyline of independent rulers', () => {
    expect(findStorylines(source([battle(1, 1, 'm', 'kingdom', 'x'), battle(2, 2, 'e', 'm', 'x'), battle(3, 3, 'kingdom', 'e', 'x')]))).toEqual([])
  })
})
