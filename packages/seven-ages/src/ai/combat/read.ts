// The battle being fought, read from the game for ./model.ts: only what its
// player may know. In a battle both armies lie open (`redact`, ../../rules.ts);
// the other side's card and what it sends in this round do not (a Spy's news of
// the card is taken in by ./index.ts, a Deserter's of the units isn't yet). The
// cards still to come are counted by what the player hasn't seen: the discard
// pile is open, its own hand is its own.

import { cardById } from '../../data/cards/index.ts'
import type { Ctx } from '../../engine/context.ts'
import { modified, retreatOptions, standingBonus } from '../../engine/conflict.ts'
import { effectiveTerrain } from '../../data/terrain.ts'
import { ageOfEmpire, deck, hasLeaderIn, ix, statsOf, unitsIn, unitType } from '../../engine/query.ts'
import type { Conflict, PlayerId, Unit, UnitId } from '../../types.ts'
import { total, type Battle, type Commitment, type Fighter, type Force, type Kind, type Pair, type Position, type Side } from './model.ts'

export interface Read {
  battle: Battle
  at: Position
  /** The units of each kind still free, as many as `at.free` counts. */
  free: Pair<UnitId[][][]>
  /** The chance of each value for a card still to be picked. */
  unseen: number[]
}

/** Units no reckoning of rounds fits: a nuke destroys both armies, Star Wars waits for one. */
const APART = ['nuke', 'starwars']
/** Cards that change how a round is won or lost in ways the model doesn't know. */
const STRANGE = ['kamikaze', 'outflank', 'austerlitz', 'totalerKrieg']

/** Null where the model doesn't fit the battle. `stake`: what holding the area is worth, in ordinary units. */
export function readBattle(ctx: Ctx, me: PlayerId, stake: Pair<number>): Read | null {
  const c = ctx.g.step.kind === 'conflicts' ? ctx.g.step.conflict : null
  if (!c || ctx.opts.quickConflict || c.cards?.some((x) => STRANGE.includes(x.effect))) return null
  const pairs = ([c.active, c.defender] as const).map((side) => ({ side, units: unitsIn(ctx, c.area, side.empireId) }))
  if (pairs.some(({ units }) => !units.length || units.some((u) => APART.includes(unitType(u.type).cls)))) return null
  const mine = c.active.player === me ? c.active.card : c.defender.player === me ? c.defender.card : null
  const cards = unseen(ctx, me, mine)
  const read = pairs.map(({ side, units }, s) => {
    const kinds = new Map<string, { kind: Kind; free: UnitId[][]; set: number }>()
    const aboard = new Map<UnitId, Unit[]>()
    const here = new Set(units.map((u) => u.id))
    const water = ix(ctx).area.get(c.area)!.kind !== 'land'
    for (const u of units) if (water && u.aboard && here.has(u.aboard)) aboard.set(u.aboard, [...(aboard.get(u.aboard) ?? []), u])
    for (const u of units) {
      if (water && u.aboard && here.has(u.aboard)) continue
      const group = [u, ...(aboard.get(u.id) ?? [])]
      const fighters = group.map((x) => fighter(ctx, c, s as Side, x))
      const key = JSON.stringify(fighters)
      let k = kinds.get(key)
      if (!k) kinds.set(key, (k = { kind: { units: fighters, worth: fighters.reduce((n, f) => n + f.worth, 0) }, free: [], set: 0 }))
      if (side.setAside.includes(u.id)) k.set += 1
      else k.free.push(group.map((x) => x.id))
    }
    const { bonus, city } = standingBonus(ctx, c, s === 0 ? 'active' : 'defender')
    const tactician = side.empireId !== 'kingdom' && hasLeaderIn(ctx, side.empireId, 'tactician', c.area)
    const list = [...kinds.values()]
    const force: Force = { kinds: list.map((k) => k.kind), bonus, city, tactician, escape: side.empireId !== 'kingdom' && units.some((u) => retreatOptions(ctx, c.area, u).length > 0), stake: stake[s], cards: tactician ? pickedAgain(cards) : cards }
    return { force, list, side, tactician }
  })
  const terrain = ix(ctx).area.get(c.area)!.terrain
  const land = terrain && c.defender.empireId !== 'kingdom' ? effectiveTerrain(terrain, ageOfEmpire(ctx.g.empires[c.defender.empireId]), ctx.g.climateCollapsed) : terrain
  return {
    battle: { sides: [read[0].force, read[1].force], pursuit: !ctx.opts.pursuit ? false : land === 'mountain' || land === 'forest' ? land : 'open' },
    at: {
      free: [read[0].list.map((k) => k.free.length), read[1].list.map((k) => k.free.length)],
      set: [read[0].list.map((k) => k.set), read[1].list.map((k) => k.set)],
      disorder: [c.active.conflictDisorder, c.defender.conflictDisorder],
      tactician: [read[0].tactician, read[1].tactician],
    },
    free: [read[0].list.map((k) => k.free), read[1].list.map((k) => k.free)],
    unseen: cards,
  }
}

function fighter(ctx: Ctx, c: Conflict, s: Side, u: Unit): Fighter {
  const t = unitType(u.type)
  const { front, support } = modified(ctx, c, s === 0 ? c.active : c.defender, u, [])
  const printed = Boolean(ctx.g.printedCombat)
  const plain = statsOf(u)
  return {
    front,
    support,
    foot: t.cls === 'infantry' || t.cls === 'missile',
    fast: t.cls === 'cavalry' || t.cls === 'aircraft' || (printed && t.cls === 'elephant'),
    elephant: t.cls === 'elephant',
    shy: ['chariot', 'ltHorse', 'hsArcher'].includes(u.type),
    siege: Boolean(t.siege),
    worth: worthOfUnit(plain),
  }
}

/** By how well it fights and marches, as ../evaluate.ts weighs units: 1 is an ordinary ancient one. */
export const worthOfUnit = (s: { front: number; support: number; move: number }): number => 0.5 + (s.front + s.support) / 12 + s.move / 20

/** The chance of each value among the cards this player hasn't seen. */
export function unseen(ctx: Ctx, me: PlayerId, mine: number | null = null): number[] {
  const n = new Array(8).fill(0) as number[]
  const add = (id: number) => {
    n[Math.min(7, Math.max(0, cardById(id).value))] += 1
  }
  // The deck and the other hands together, which is all a player can tell; the cards on the table are among them.
  deck(ctx).forEach(add)
  for (const [p, { hand }] of Object.entries(ctx.g.players)) if (p !== me) hand.forEach(add)
  ctx.g.table.filter((id) => id !== mine).forEach(add)
  const all = total(n)
  return all ? n.map((x) => x / all) : n.map(() => 1 / 8)
}

/** With a Tactician a poor card is picked again (06.033). */
export const LOW = 3
export function pickedAgain(cards: number[]): number[] {
  const low = cards.reduce((n, p, v) => n + (v <= LOW ? p : 0), 0)
  return cards.map((p, v) => (v <= LOW ? 0 : p) + low * p)
}

/** The units a way of ./model.ts stands for. */
export function unitsOf(read: Read, side: Side, way: Commitment): UnitId[] {
  return way.counts.flatMap((n, k) => read.free[side][k].slice(0, n).flat())
}
