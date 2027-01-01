// How the computer player judges a government by the way an empire lives (ai/analysis/governments.ts, WEIGHTS.govern).

import { beforeAll, describe, expect, it } from 'vitest'
import { conquestPrice, governmentPays, habits } from '../ai/analysis/governments.ts'
import { potentialOf } from '../ai/analysis/potential.ts'
import { tuned } from '../ai/weights.ts'
import { simplestMove } from '../bots.ts'
import { leaderNumber } from '../engine/query.ts'
import { contextFor, NEW_ROOM_OPTIONS, type GameState } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'
import type { EmpireId, GameData } from '../types.ts'

let start: GameState
let [mine, theirs]: EmpireId[] = []
beforeAll(() => {
  let s = newGame({ players: 3, seed: 5, playMode: 'hotseat', options: NEW_ROOM_OPTIONS })
  for (let i = 0; !(s.game.turn >= 5 && s.game.step.kind === 'markers') && i < 4000; i++) s = play(s, simplestMove(s, 5), i)
  start = s
  const all = Object.values(s.game.empires)
  mine = all[0].id
  theirs = all.find((e) => e.owner !== all[0].owner)!.id
}, 60_000)

/** The position with the empire under a government, and with what else is changed. */
const under = (government: string | null, edit: (g: GameData) => void = () => {}) => contextFor(arrange(start, (g) => {
  Object.assign(g.empires[mine], { cardArtefacts: government ? [government] : [], defendedAgainst: [] })
  g.leaders = {}
  edit(g)
}), null)
const land = (g: GameData) => Object.values(g.units).find((u) => u.empireId === mine && g.areas[u.area])!.area
/** So many battles won against the rival in the last two turns, for a land area each. */
const conquers = (many: number) => (g: GameData) => {
  for (let i = 0; i < many; i++) g.chronicle.push({ seq: 100000 + i, turn: g.turn - (i % 2), when: 'manoeuvre', kind: 'battle', text: '', empires: [mine, theirs], areas: [land(g)], data: { winner: 'active', losses: { active: 1, defender: 2 } } })
}
const promoted = (many: number) => (g: GameData) => {
  for (let i = 0; i < many; i++) g.leaders[`l${i}`] = { id: `l${i}`, empireId: mine, area: land(g), name: 'A leader', named: false, types: ['builder'] } as GameData['leaders'][string]
}

describe('what a government is worth to an empire', () => {
  it('reads from the last turns how much it conquers and loses', () => {
    const [quiet, busy] = [habits(under(null), mine), habits(under(null, conquers(4)), mine)]
    expect(busy.taken).toBeGreaterThan(quiet.taken)
    expect(busy.units).toBeGreaterThan(quiet.units)
    expect(habits(under(null, conquers(4)), theirs).fallen).toBeGreaterThan(habits(under(null), theirs).fallen)
  })

  it('has a Democracy pay for land it takes from an empire, unless that one attacked it', () => {
    const at = under('democracy')
    expect(conquestPrice(at, at.g.empires[mine], theirs)).toBe(1)
    expect(conquestPrice(at, at.g.empires[mine], 'kingdom')).toBe(0)
    const attacked = under('democracy', (g) => { g.empires[mine].defendedAgainst = [{ empireId: theirs, turn: g.turn }] })
    expect(conquestPrice(attacked, attacked.g.empires[mine], theirs)).toBe(0)
    const none = under(null)
    expect(conquestPrice(none, none.g.empires[mine], theirs)).toBe(0)
  })

  it('counts Democracy for a settled empire with all its leaders, not for a conqueror or one with places left', () => {
    const places = leaderNumber(under(null), start.game.empires[mine])
    const pays = (leaders: number, taken: number) => governmentPays(under('democracy', (g) => { promoted(leaders)(g); conquers(taken)(g) }), mine, 13, 6)
    expect(pays(places, 0)).toBeGreaterThan(pays(places - 1, 0))
    expect(pays(places, 0)).toBeGreaterThan(0)
    expect(pays(places, 6)).toBeLessThan(0)
  })

  it('counts Socialism more for an empire that loses units', () => {
    const pays = (battles: number) => governmentPays(under('socialism', conquers(battles)), mine, 13, 6)
    expect(pays(6)).toBeGreaterThan(pays(0))
  })

  it('has a Capitalist plan ahead for the glory of the trades it wins', () => {
    const gains = (govern: number) => tuned({ greedy: 1, govern }, () => Object.values(start.game.empires).map(({ id }) => {
      const worth = (cardArtefacts: string[]) => potentialOf(contextFor(arrange(start, (g) => { g.empires[id].cardArtefacts = cardArtefacts }), null), id, 3).value
      return worth(['capitalism']) - worth([])
    }))
    // Some have nobody to trade with, or better things to do.
    expect(Math.min(...gains(1))).toBeGreaterThanOrEqual(0)
    expect(Math.max(...gains(1))).toBeGreaterThan(Math.max(...gains(0)))
  })
})
