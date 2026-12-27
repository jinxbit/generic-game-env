// Cards whose start areas are a rule, not named areas (03.009; RULES.md
// AMBIG-18): Aryans, Steppe Nomads, Huns (any steppe area), Modern Chinese
// (China), United States (North America), Inuits (North American tundra),
// Pirate State, Free State, Sea People, Crusaders, India and Successor State.
// Each can start, from the areas its rule allows only; the areas picked are
// the empire's start areas for set-up, the capital and the chronicle.

import { describe, expect, it } from 'vitest'
import { CE_CARDS, CE_ID_BASE } from '../data/cards/ce/index.ts'
import { cardById } from '../data/cards/index.ts'
import { firstLevelOf } from '../data/progress.ts'
import { indexMap } from '../engine/map.ts'
import { startOptions } from '../engine/start.ts'
import { contextFor, type GameState } from '../rules.ts'
import { arrange, newGame, play, rejection } from '../testing.ts'
import type { AreaId, Empire, GameData } from '../types.ts'
import { gameLog } from '../view/table/gameLog.ts'

const card = (no: number) => CE_ID_BASE + no

/** A CE-map game, two players, nothing on the map. */
function world(): GameState {
  return newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'] } })
}

let seq = 0

/** Puts an empire (card `no`, owner p2 unless said) on the map holding `areas`, one spear each, at `age`. */
function raise(g: GameData, no: number, areas: AreaId[], opts: { age?: number; owner?: string; capital?: AreaId; disordered?: AreaId[] } = {}): Empire {
  const id = `x${no}`
  const set = opts.owner === 'p1' ? 'red-dark' : 'blue-dark'
  const e = {
    id,
    cardId: card(no),
    owner: opts.owner ?? 'p2',
    counterSet: set,
    name: CE_CARDS.find((c) => c.id === card(no))!.empire.name,
    level: firstLevelOf(opts.age ?? 3),
    money: 10,
    capital: opts.capital ?? null,
    homeland: opts.capital ?? areas[0] ?? null,
    elites: 0,
    cardArtefacts: [],
    plusGo: 0,
    plusGoUsedTurn: 0,
    noCavalry: false,
    noShips: false,
    usedWildTurn: 0,
    tradedTurn: 0,
    startedTurn: 0,
    startAge: opts.age ?? 3,
    lostAreaTurn: 0,
    defendedAgainst: [],
    renouncedReligions: [],
    passed49At: null,
  } as Empire
  g.empires[id] = e
  for (const a of areas) {
    g.areas[a].heldBy = id
    const uid = `s${++seq}`
    g.units[uid] = { id: uid, empireId: id, type: 'spear', set, area: a, mp: 0 }
  }
  if (opts.capital) g.areas[opts.capital].capitalOf = id
  for (const a of opts.disordered ?? []) g.areas[a].disordered = true
  return e
}

/** p1 is starting an empire, with card `no` in hand. */
function atStart(s: GameState, no: number, edit: (g: GameData) => void = () => {}): GameState {
  return arrange(s, (g) => {
    g.players.p1.hand = [card(no)]
    g.markers = [{ id: 'mk', owner: 'p1', face: 'start', empireId: null, flipped: true, usedAs: 'start' }]
    g.step = { kind: 'startEmpire', marker: 'mk', player: 'p1' }
    edit(g)
  })
}

const options = (s: GameState, no: number) => startOptions(contextFor(s, null), cardById(card(no)))
const area = (s: GameState, id: AreaId) => indexMap(s.game.map).area.get(id)!
const startAction = (no: number, starts?: AreaId[]) => ({ type: 'START_EMPIRE' as const, playerId: 'p1', cardId: card(no), counterSet: 'red-dark', ...(starts ? { starts } : {}) })
const started = (s: GameState, no: number) => Object.values(s.game.empires).find((e) => e.cardId === card(no))!

/** START_EMPIRE in `starts`, a spear in each, END_ACTION, and the capital in the first if asked. */
function startAndSetUp(s: GameState, no: number, starts: AreaId[]): GameState {
  let t = play(s, startAction(no, starts))
  const e = started(t, no)
  for (const a of starts) if (!Object.values(t.game.units).some((u) => u.area === a && u.empireId === e.id)) t = play(t, { type: 'BUILD', playerId: 'p1', unitType: 'spear', area: a })
  t = play(t, { type: 'END_ACTION', playerId: 'p1' })
  if (t.game.step.kind === 'setup' && t.game.step.stage === 'capital') t = play(t, { type: 'SETUP_CAPITAL', playerId: 'p1', area: starts[0] })
  return t
}

describe('start rules: which areas each card may start in', () => {
  it('steppe cards (Aryans c7, Steppe Nomads c19, Huns c68) start in any steppe area, and only there', () => {
    const s = world()
    for (const no of [7, 19, 68]) {
      const o = options(s, no)
      expect(o.length).toBeGreaterThan(0)
      for (const [a] of o) expect(area(s, a).terrain).toBe('steppe')
    }
  })

  it('Modern Chinese (c29) start in China; United States (c50) in North America; Inuits (c88) on North American tundra', () => {
    const s = world()
    const ix = indexMap(s.game.map)
    for (const [a] of options(s, 29)) expect(ix.regionsOf.get(a)!.has('china')).toBe(true)
    for (const [a] of options(s, 50)) expect(ix.regionsOf.get(a)!.has('northAmerica')).toBe(true)
    const inuit = options(s, 88)
    expect(inuit.length).toBeGreaterThan(0)
    for (const [a] of inuit) expect([area(s, a).terrain, ix.regionsOf.get(a)!.has('northAmerica')]).toEqual(['tundra', true])
    expect(options(s, 29).length).toBeGreaterThan(0)
    expect(options(s, 50).length).toBeGreaterThan(0)
  })

  it('Sea People (c144) and Crusaders (c146) start on a coast of the Eastern Mediterranean; Crusaders only where no leader is', () => {
    const s = world()
    const ix = indexMap(s.game.map)
    const sea = options(s, 144).map(([a]) => a)
    expect(sea.length).toBeGreaterThan(0)
    for (const a of sea) expect(ix.neighbours.get(a)).toContain('easternMediterranean')
    const led = arrange(s, (g) => {
      g.leaders.l1 = { id: 'l1', counter: 'strategist', name: 'Strategist', types: ['strategist'], named: false, empireId: 'nobody', area: sea[0] }
    })
    expect(options(led, 146).map(([a]) => a)).not.toContain(sea[0])
    expect(options(led, 144).map(([a]) => a)).toContain(sea[0])
  })

  it('says why the Crusaders (c146) win a start area over, and what they gain there', () => {
    const s = arrange(world(), (g) => {
      const x = raise(g, 12, ['palestine', 'syria'], { age: 3, capital: 'syria' })
      x.cardArtefacts.push('christianity')
      Object.assign(g.areas.palestine, { city: 3, fort: true, temple: { religion: 'pantheism', empireId: x.id } })
    })
    const t = play(atStart(s, 146), startAction(146, ['palestine']))
    const e = t.game.chronicle.find((x) => x.data?.power === 'convertStart')!
    expect(e.text).toBe('The Crusaders convert the Christian Romans in Palestine without a battle: 1 spear is now theirs, with the city, the fort and the temple.')
    const log = gameLog([{ id: '0', turn: t.turn, playerId: 'p1', message: '', timestamp: '', entryIndex: 0, data: { ev: [e.seq, e.seq] } }] as never, t)
    expect(log.flatMap((x) => x.beats.flatMap((b) => b.details))).toContain(e.text)
  })

  it('Pirate State (c98) needs a neutral coast within 3 areas of an empire that may build ships', () => {
    const s = world()
    expect(options(s, 98)).toEqual([])
    expect(rejection(atStart(s, 98), startAction(98, ['latium']))).toMatch(/No area fits where the Pirate State may start/)
    const ix = indexMap(s.game.map)
    const port = [...ix.coastal].find((a) => ix.regionsOf.get(a)!.has('italy'))!
    const t = arrange(s, (g) => void raise(g, 12, [port], { age: 3 }))
    const o = options(t, 98).map(([a]) => a)
    expect(o.length).toBeGreaterThan(0)
    expect(o).not.toContain(port) // held: not neutral
    for (const a of o) expect(ix.coastal.has(a)).toBe(true)
  })

  it('Free State (c99) starts in a leaderless disordered area held by an empire whose capital is on another continent', () => {
    const s = world()
    const ix = indexMap(s.game.map)
    const land = (region: string) => s.game.map.areas.filter((a) => a.kind === 'land' && ix.regionsOf.get(a.id)!.has(region)).map((a) => a.id)
    const [rome, colony] = [land('italy')[0], land('africa')[0]]
    const t = arrange(s, (g) => void raise(g, 12, [rome, colony], { capital: rome, disordered: [colony] }))
    expect(options(t, 99)).toEqual([[colony]])
    const home = arrange(s, (g) => void raise(g, 12, [rome, land('italy')[1]], { capital: rome, disordered: [land('italy')[1]] }))
    expect(options(home, 99)).toEqual([])
  })
})

describe('start rules: starting through the rules', () => {
  it('Huns (c68): picked steppe area becomes the start area, the homeland and the chronicle’s place', () => {
    const s = atStart(world(), 68)
    const [steppe] = options(s, 68)[0]
    expect(rejection(s, startAction(68))).toMatch(/Pick where the Huns start/)
    expect(rejection(s, startAction(68, ['latium']))).toMatch(/isn't a start area/)
    const t = startAndSetUp(s, 68, [steppe])
    const huns = started(t, 68)
    expect(huns.starts).toEqual([steppe])
    expect(huns.homeland).toBe(steppe)
    expect(t.game.chronicle.find((c) => c.kind === 'empireRises')!.areas).toEqual([steppe])
  })

  it('Pirate State (c98): starts on a neutral coast near a ship-building empire', () => {
    const base = world()
    const ix = indexMap(base.game.map)
    const port = [...ix.coastal].find((a) => ix.regionsOf.get(a)!.has('italy'))!
    const s = atStart(base, 98, (g) => void raise(g, 12, [port], { age: 3 }))
    const [coast] = options(s, 98)[0]
    const t = startAndSetUp(s, 98, [coast])
    const pirates = started(t, 98)
    expect(pirates.starts).toEqual([coast])
    expect(pirates.capital).toBe(coast)
  })

  it('India (c151): one area or two adjacent leaderless non-capital areas, converting the units there', () => {
    const base = world()
    const ix = indexMap(base.game.map)
    const a = base.game.map.areas.find((x) => x.kind === 'land' && ix.regionsOf.get(x.id)!.has('india'))!.id
    const b = ix.neighbours.get(a)!.find((n) => ix.area.get(n)!.kind === 'land')!
    // An age-7 empire holds b (age 7 is India's age); its capital elsewhere can't be picked.
    const far = base.game.map.areas.find((x) => x.kind === 'land' && ix.regionsOf.get(x.id)!.has('europe'))!.id
    const s = atStart(base, 151, (g) => void raise(g, 12, [b, far], { age: 7, capital: far }))
    const o = options(s, 151)
    expect(o.some((x) => x.length === 2 && x.includes(a) && x.includes(b))).toBe(true)
    expect(o.some((x) => x.includes(far))).toBe(false)
    expect(rejection(s, startAction(151, [a, far]))).toMatch(/isn't a start area/)
    const t = startAndSetUp(s, 151, [a, b])
    const india = started(t, 151)
    expect(india.starts).toEqual([a, b])
    expect(Object.values(t.game.units).filter((u) => u.area === b).every((u) => u.empireId === india.id)).toBe(true)
  })

  it('Successor State (c162): takes every disordered area of one leaderless empire', () => {
    const base = world()
    const ix = indexMap(base.game.map)
    const lands = base.game.map.areas.filter((x) => x.kind === 'land' && ix.regionsOf.get(x.id)!.has('europe')).map((x) => x.id)
    const [c, d1, d2] = lands
    const s = atStart(base, 162, (g) => {
      raise(g, 12, [c, d1, d2], { capital: c, disordered: [d1, d2] })
    })
    const o = options(s, 162)
    expect(o.map((x) => [...x].sort())).toEqual([[d1, d2].sort()])
    expect(rejection(s, startAction(162, [d1]))).toMatch(/isn't a start area/)
    const t = startAndSetUp(s, 162, o[0])
    const heir = started(t, 162)
    expect([...heir.starts!].sort()).toEqual([d1, d2].sort())
    expect([d1, d2].every((x) => Object.values(t.game.units).filter((u) => u.area === x).every((u) => u.empireId === heir.id))).toBe(true)
    // An empire with a leader is not leaderless: no choice then.
    const led = arrange(s, (g) => {
      g.leaders.l1 = { id: 'l1', counter: 'strategist', name: 'Strategist', types: ['strategist'], named: false, empireId: 'x12', area: c }
    })
    expect(options(led, 162)).toEqual([])
  })

  it('every one of the twelve cards can start somewhere in a suitable position', () => {
    const base = world()
    const ix = indexMap(base.game.map)
    const port = [...ix.coastal].find((a) => ix.regionsOf.get(a)!.has('italy'))!
    const africa = base.game.map.areas.find((x) => x.kind === 'land' && ix.regionsOf.get(x.id)!.has('africa'))!.id
    const age = (n: number) => (g: GameData) => void raise(g, 12, [port, africa], { age: n, capital: port, disordered: [africa] })
    const ages: Record<number, number> = { 7: 2, 19: 2, 68: 2, 29: 6, 50: 6, 88: 2, 98: 3, 99: 3, 144: 2, 146: 3, 151: 7, 162: 3 }
    for (const [no, a] of Object.entries(ages)) {
      const s = atStart(base, Number(no), age(a))
      const o = options(s, Number(no))
      expect(o.length, `card ${no}`).toBeGreaterThan(0)
      const t = play(s, startAction(Number(no), o[0]))
      expect(started(t, Number(no)).starts, `card ${no}`).toEqual(o[0])
    }
  })
})
