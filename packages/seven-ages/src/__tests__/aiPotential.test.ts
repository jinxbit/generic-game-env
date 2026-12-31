// What an empire could still earn (ai/analysis/potential.ts), and a computer
// player that goes by it alone (WEIGHTS.greedy): the goals it
// picks, religions that mostly pay the others, units moving up.

import { beforeAll, describe, expect, it } from 'vitest'
import { foothold, footing, potentialOf, sharesOf } from '../ai/analysis/potential.ts'
import { ALL_CARDS } from '../data/cards/index.ts'
import { judge } from '../ai/goals/index.ts'
import { rankStarts } from '../ai/plans.ts'
import { chooseMove, explain } from '../ai/player.ts'
import { tuned } from '../ai/weights.ts'
import { simplestMove } from '../bots.ts'
import { productionBuilds } from '../engine/production.ts'
import { ix } from '../engine/query.ts'
import { contextFor, NEW_ROOM_OPTIONS, type GameState } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'
import type { AreaId, EmpireId, GameData, PlayerId, UnitId } from '../types.ts'

let placing: GameState
beforeAll(() => {
  let s = newGame({ players: 3, seed: 5, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, deusVult: true, endAfterTurn: 14 } })
  for (let i = 0; !(s.game.turn >= 6 && s.game.step.kind === 'markers' && !s.game.window) && i < 4000; i++) s = play(s, simplestMove(s, 5), i)
  placing = s
}, 60_000)

/** The first empire alone with `units` Spears in an area that has free land on two sides at least. */
function alone(units: number, edit: (g: GameData, id: EmpireId, home: AreaId, beside: AreaId[]) => void = () => {}) {
  const { game } = placing
  const mine = Object.values(game.empires)[0]
  const m = ix(contextFor(placing, null))
  const taken = new Set(Object.values(game.units).map((u) => u.area))
  const free = (a: AreaId) => m.area.get(a)!.kind === 'land' && !taken.has(a) && !game.areas[a]?.heldBy
  const besideOf = (a: AreaId) => (m.neighbours.get(a) ?? []).filter(free)
  const home = Object.keys(game.areas).find((a) => free(a) && besideOf(a).length >= 2)!
  const state = arrange(placing, (g) => {
    for (const u of Object.values(g.units)) if (u.empireId === mine.id) delete g.units[u.id]
    for (const l of Object.values(g.leaders)) if (l.empireId === mine.id) delete g.leaders[l.id]
    for (const a of Object.values(g.areas)) if (a.heldBy === mine.id) Object.assign(a, { heldBy: null, city: 0, temple: null, capitalOf: null })
    for (let i = 0; i < units; i++) {
      const id = `alone-${i}` as UnitId
      g.units[id] = { id, empireId: mine.id, type: 'spear', set: mine.counterSet, area: home, mp: 0 }
    }
    Object.assign(g.areas[home], { heldBy: mine.id, disordered: false, city: 0 })
    Object.assign(g.empires[mine.id], { startedTurn: 1, level: 0, money: 0, homeland: null, capital: null, cardArtefacts: [], plusGo: 0 })
    edit(g, mine.id, home, besideOf(home))
  })
  return { state, me: mine.owner as PlayerId, id: mine.id, home, beside: besideOf(home) }
}

const chosen = (s: GameState, me: PlayerId, id: EmpireId) => {
  const move = chooseMove(s, me)
  if (move.type !== 'PLACE_MARKERS') throw new Error(move.type)
  const { face, plan } = move.placements.find((m) => m.empireId === id)!
  return plan ?? face
}

describe('an empire’s potential', () => {
  it('sees that one march brings an empty homeland back, and the empire is not done for', () => {
    const { state, me, id } = alone(5, (g, id, _, [first]) => (g.empires[id].homeland = first))
    const p = potentialOf(contextFor(state, null), id, 8)
    expect(p.now).toBeLessThan(0)
    expect(p.aims[0].label).toBe('Homeland')
    expect(p.acts[0]).toBe('manoeuvre')
    tuned({ greedy: 1 }, () => {
      expect(chosen(state, me, id)).toBe('manoeuvre')
      expect(JSON.stringify(explain(state, me, chooseMove(state, me)))).toContain('it goes for Homeland')
    })
  })

  it('is not there without a unit to spare', () => {
    const { state, id } = alone(1, (g, id, _, [first]) => (g.empires[id].homeland = first))
    expect(potentialOf(contextFor(state, null), id, 8).first.find((x) => x.act === 'manoeuvre')).toBeUndefined()
  })
})

describe('an army', () => {
  it('leads to more the longer the game goes on, and to less where it lives on nothing', () => {
    const [few, many] = [alone(2), alone(5)].map(({ state, id }) => ({ ctx: contextFor(state, null), id }))
    const at = (x: typeof few, turns: number) => footing(x.ctx, x.id, turns)
    expect(at(many, 10)).toBeGreaterThan(at(few, 10))
    // One unit more is worth less than a tenth of a glory with two turns to go, and never as much as it seems to cost nothing.
    expect(at(many, 2) - at(few, 2)).toBeLessThan(0.3)
    expect((at(many, 10) - at(few, 10)) / 3).toBeLessThan(1)
  })
})

describe('an artefact in hand', () => {
  it('is a sure step for an empire whose card scores them, and is played', () => {
    const egypt = ALL_CARDS.find((c) => c.empire.name === 'Pharaonic Egyptians')!
    // One of a late empire: a card whose empire could start now is kept for the free place.
    const forum = ALL_CARDS.find((c) => c.artefact === 'forum' && Math.min(...c.empire.ages) > 2)!
    const scoring = (card: number[]) => alone(2, (g, id, home) => {
      g.empires[id].cardId = egypt.id
      g.areas[home].city = 2
      for (const u of Object.values(g.areas)) u.artefacts = []
      for (const e of Object.values(g.empires)) e.cardArtefacts = []
      g.players[g.empires[id].owner].hand = card
    })
    const pyramid = scoring([forum.id]), none = scoring([])
    const gain = ({ state, id }: typeof none) => potentialOf(contextFor(state, null), id, 8).aims.find((x) => x.label === 'Artefacts')
    expect(gain(pyramid)!.by).toBe(1)
    expect(gain(none)?.gain ?? 0).toBeLessThan(gain(pyramid)!.gain)
    tuned({ greedy: 1 }, () => expect(chosen(pyramid.state, pyramid.me, pyramid.id)).toBe('civilise'))
  })
})

describe('a religion', () => {
  /** Two rivals follow Pantheism, the one in front with temples in `temples` rich areas of its own; ours has one area to build one in. */
  const faithful = (temples: number) => alone(2, (g, id, home, beside) => {
    Object.assign(g.areas[home], { city: 3 })
    g.empires[id].level = 8
    const rivals = Object.values(g.empires).filter((e) => e.owner !== g.empires[id].owner)
    const [first, second] = rivals
    for (const e of [first, second]) if (e) e.cardArtefacts = ['pantheism']
    // One of them stands next door, so that ours can hear of it.
    const guest = Object.values(g.units).find((u) => u.empireId === first.id && u.type !== 'galley')!
    guest.area = beside[0]
    Object.assign(g.areas[beside[0]], { heldBy: first.id, disordered: false, city: 0, temple: null })
    let n = 0
    for (const u of Object.values(g.units)) if (u.empireId === first.id && n < temples && g.areas[u.area] && !g.areas[u.area].temple && u.type !== 'galley') {
      Object.assign(g.areas[u.area], { heldBy: first.id, disordered: false, city: 6, temple: { religion: 'pantheism', empireId: first.id } })
      n++
    }
    // With no temples, nowhere to build any either.
    if (!temples) for (const a of Object.values(g.areas)) if (rivals.some((e) => e.id === a.heldBy)) a.disordered = true
    g.players[first.owner].glory = 200
  })

  it('counts what it hands to the player in front for more than what it hands the others', () => {
    const { state, me } = faithful(3)
    const shares = [...sharesOf(contextFor(state, null), me).values()].sort((a, b) => b - a)
    expect(shares[0]).toBeGreaterThan(shares[1])
  })

  it('is taken up where it pays its own', () => {
    const { state, id } = faithful(0)
    expect(potentialOf(contextFor(state, null), id, 8).religion).toMatchObject({ religion: 'pantheism', adopt: true })
  })

  it('is left alone where a follower more mostly pays the others', () => {
    const { state, id } = faithful(3)
    const p = potentialOf(contextFor(state, null), id, 8)
    expect(p.religion?.adopt ?? false).toBe(false)
  })
})

describe('an empire on a single area', () => {
  it('has less glory ahead, as one battle could end it', () => {
    const one = alone(4)
    const two = alone(4, (g, id, _, [first]) => {
      g.units['alone-3' as UnitId].area = first
      Object.assign(g.areas[first], { heldBy: id, disordered: false, city: 0 })
    })
    // Without `beside`, which judges it by who stands next to it instead.
    const kept = (x: { state: GameState; id: EmpireId }, turns: number) => tuned({ beside: 0 }, () => foothold(contextFor(x.state, null), x.id, turns))
    expect(kept(one, 8)).toBeLessThan(kept(two, 8))
    // The less of the game is left, the less can happen to it.
    expect(kept(one, 1)).toBeGreaterThan(kept(one, 8))
  })
})

describe('cities under temples', () => {
  it('are a reason to Civilise again with no place for another temple', () => {
    const { state, id } = alone(4, (g, id, home) => {
      const e = g.empires[id]
      e.level = 3
      e.cardArtefacts = ['judaism']
      Object.assign(g.areas[home], { city: 0, temple: { religion: 'judaism', empireId: id } })
      // Three others follow it, all just ahead.
      const lands = (x: EmpireId) => Object.entries(g.areas).filter(([a, st]) => st.heldBy === x && ix(contextFor(placing, null)).area.get(a)!.kind === 'land')
      for (const rival of Object.values(g.empires).filter((x) => x.owner !== e.owner && lands(x.id).length).slice(0, 3)) {
        rival.cardArtefacts = ['judaism']
        for (const [i, [, st]] of lands(rival.id).entries()) Object.assign(st, { disordered: i > 0, city: i ? 0 : 1, temple: i ? null : { religion: 'judaism', empireId: rival.id } })
      }
    })
    const p = potentialOf(contextFor(state, null), id, 6)
    const by = (act: string) => p.first.find((x) => x.act === act)!.value
    expect(by('civilise')).toBeGreaterThan(by('wait'))
    expect(p.religion?.religion).toBe('judaism')
  })
})

describe('free land', () => {
  it('is worth less later where a rival stands beside it', () => {
    /** What is left of the gain from marching home if it goes a turn later. */
    const kept = (rival: boolean) => {
      const { state, id } = alone(3, (g, id, _, [first]) => (g.empires[id].homeland = first))
      const m = ix(contextFor(state, null))
      const home = state.game.empires[id].homeland!
      const other = Object.values(state.game.empires).find((e) => e.owner !== state.game.empires[id].owner)!
      const beside = (m.neighbours.get(home) ?? []).filter((a) => m.area.get(a)!.kind === 'land' && !state.game.areas[a].heldBy)
      const next = arrange(state, (g) => {
        if (rival) for (const a of beside) Object.assign(g.areas[a], { heldBy: other.id })
      })
      const { first, idle } = tuned({ fleeting: 1 }, () => potentialOf(contextFor(next, null), id, 8))
      const of = (act: string) => first.find((x) => x.act === act)!.value - idle
      return of('wait') / of('manoeuvre')
    }
    expect(kept(true)).toBeLessThan(kept(false) - 0.1)
  })
})

describe('an empire with its last counters on the map', () => {
  it('counts what the next level lets it build, if it may build that', () => {
    const { state, id, home } = alone(1)
    const free = Object.keys(state.game.areas).filter((a) => a !== home && ix(contextFor(state, null)).area.get(a)!.kind === 'land' && !state.game.areas[a].heldBy && !Object.values(state.game.units).some((u) => u.area === a))
    const at = (noCavalry: boolean) => arrange(state, (g) => {
      const e = g.empires[id]
      // Chariots come with level 3.
      Object.assign(e, { level: 2, money: 30, noCavalry })
      const left = (type: string) => productionBuilds(contextFor({ ...state, game: g }, null), e).find((b) => b.id === type)?.pool?.left ?? 0
      let i = 0
      for (const type of ['spear', 'archer']) while (left(type) > 0 && i < free.length) {
        const unit = `more-${i}` as UnitId
        g.units[unit] = { id: unit, empireId: id, type, set: e.counterSet, area: free[i], mp: 0 }
        Object.assign(g.areas[free[i++]], { heldBy: id, disordered: false })
      }
    })
    const gain = (noCavalry: boolean) => {
      const p = tuned({ unlocks: 1 }, () => potentialOf(contextFor(at(noCavalry), null), id, 8))
      return p.value - p.idle
    }
    expect(gain(true)).toBe(0)
    expect(gain(false)).toBeGreaterThan(0.5)
  })
})

describe('where to start an empire', () => {
  it('looks at more places of a card that offers many than the two with the most units, and keeps off land another card in the hand will want', () => {
    const me = Object.keys(placing.game.players)[0] as PlayerId
    const raiders = ALL_CARDS.find((c) => c.empire.name === 'Sea People')!
    const starting = (hand: number[]): GameState => {
      const s = arrange(placing, (g) => {
        g.players[me].hand = hand
        const mine = new Set(Object.values(g.empires).filter((e) => e.owner === me).map((e) => e.id))
        for (const u of Object.values(g.units)) if (u.empireId && mine.has(u.empireId)) delete g.units[u.id]
        for (const l of Object.values(g.leaders)) if (l.empireId && mine.has(l.empireId)) delete g.leaders[l.id]
        for (const a of Object.values(g.areas)) if (a.heldBy && mine.has(a.heldBy as EmpireId)) Object.assign(a, { heldBy: null, city: 0, temple: null, capitalOf: null })
        for (const id of mine) delete g.empires[id]
        g.markers = [{ id: 'now', owner: me, face: 'start', empireId: null, flipped: false, usedAs: null }, { id: 'later', owner: me, face: 'discard', empireId: null, flipped: false, usedAs: null }]
        g.step = { kind: 'startEmpire', marker: 'now', player: me }
      })
      return { ...s, pendingPlayerIds: [me] }
    }
    const state = starting([raiders.id])
    const places = tuned({ greedy: 1 }, () => rankStarts(state, me, judge(contextFor(state, null), me)).map((x) => x.action.starts?.join()))
    expect(new Set(places).size).toBeGreaterThan(2)
    const alone = tuned({ greedy: 1 }, () => chooseMove(state, me))
    if (alone.type !== 'START_EMPIRE') throw new Error(alone.type)
    const [place] = alone.starts!
    const rival = ALL_CARDS.find((c) => c.id !== raiders.id && c.empire.starts.includes(place))
    if (!rival) throw new Error(`no card starts in ${place}`)
    const both = tuned({ greedy: 1, apart: 1 }, () => chooseMove(starting([raiders.id, rival.id]), me))
    expect(both.type === 'START_EMPIRE' && both.cardId === raiders.id && both.starts?.includes(place)).toBe(false)
  })
})

describe('units moving up', () => {
  it('let the one in front march on, its place taken from behind', () => {
    const { state, me, id, home } = alone(3)
    const m = ix(contextFor(state, null))
    const taken = new Set(Object.values(state.game.units).map((u) => u.area))
    /** The free areas around one, by how many steps off. */
    const around = (from: AreaId, most: number) => {
      const steps = new Map<AreaId, number>([[from, 0]])
      for (const [a, n] of steps) if (n < most) for (const b of m.neighbours.get(a) ?? []) if (!steps.has(b) && m.area.get(b)!.kind === 'land' && !taken.has(b) && !state.game.areas[b]?.heldBy) steps.set(b, n + 1)
      return steps
    }
    // The front unit stands where a homeland lies in its reach that those at the back can't come to.
    const near = around(home, 6)
    const front = [...near].filter(([, n]) => n === 1).map(([a]) => a).find((a) => [...around(a, 1)].some(([b]) => near.get(b) === 2))!
    const homeland = [...around(front, 1)].find(([b]) => near.get(b) === 2)![0]
    const ready = arrange(state, (g) => {
      const [a] = Object.values(g.units).filter((u) => u.empireId === id)
      a.area = front
      // Not a place to leave empty.
      Object.assign(g.areas[front], { heldBy: id, disordered: false, city: 5, capitalOf: id })
      g.empires[id].capital = front
      g.specials = false
      g.empires[id].homeland = homeland
      g.markers = [{ id: 'now', owner: me, face: 'manoeuvre', empireId: id, flipped: true, usedAs: 'manoeuvre' }]
      g.step = { kind: 'flip', action: 'manoeuvre', player: me, passed: [] }
      g.markers[0].flipped = false
    })
    const moving = play({ ...ready, pendingPlayerIds: [me] }, { type: 'FLIP', playerId: me, markerId: 'now' }, 1)
    const move = tuned({ relay: 1 }, () => chooseMove(moving, me))
    const done = play(moving, move, 1)
    const at = Object.values(done.game.units).filter((u) => u.empireId === id).map((u) => u.area)
    expect(at).toContain(homeland)
    expect(at).toContain(front)
  })
})
