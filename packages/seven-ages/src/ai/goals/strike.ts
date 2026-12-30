// What an empire could attack with its next Manoeuvre, and with how much, as
// another player at the table would estimate it: the capacity half of a threat
// (./security.ts), and what its desire chooses among (./desire.ts).
//
// A tie in battle leaves the defender in place, so a force no stronger than the
// defence is no capacity at all (Lior, 27 Dec 2026: "an attack with a weak force
// is not really a threat"). Weakening attacks and what cards could do are left
// out, but for a rival with a full hand, who counts as a little stronger.
//
// It counts units next to the area, faster ones two areas away over open land,
// and those a ship beside the area could carry, one staying behind in each area
// they'd leave; not events or new builds. Stacks are seen as a player sees
// them: the top counter and the height.

import type { Ctx } from '../../engine/context.ts'
import { borderBetween } from '../../engine/map.ts'
import { canalBetween } from '../../engine/rivers.ts'
import { ageOfEmpire, allied, ix, stackOf, statsOf, unitType } from '../../engine/query.ts'
import type { AreaId, Empire, EmpireId, PlayerId, Unit } from '../../types.ts'
import { defences, edge, hindered, sorted, stackStrength, strengthOf, winOdds } from '../evaluate.ts'
import { WEIGHTS } from '../weights.ts'

/** Units standing in one area that could join a strike. */
export interface Party {
  from: AreaId
  /** The area it would come in from: `from` itself, or one on the way. */
  via: AreaId
  /** How many could go, one staying behind. */
  units: number
  strength: number
  /** What it would have to cross to get in. */
  over: 'land' | 'river' | 'arrow' | 'sea'
  /** Siege units, whom a city doesn't stop. */
  siege: boolean
}

/** A strike as the battle would count it. */
export interface Strike {
  parties: Party[]
  attack: number
  /** What the attacker's empire adds: elites, a later age, and WEIGHTS.surprise for a full hand. */
  edge: number
  /** What the defence gains by the way they come: +2 for a landing, +1 for a river or a crossing. */
  entry: number
  siege: boolean
}


/** An empire's stacks by area, the top counter first. */
export type Stacks = Map<AreaId, Unit[]>

const isShip = (u: Unit) => unitType(u.type).cls === 'ship'

/** The stacks of each empire, counted once. */
export function stacksOf(ctx: Ctx): Map<EmpireId, Stacks> {
  const out = new Map<EmpireId, Stacks>()
  const { unitsByArea } = sorted(ctx)
  for (const u of Object.values(ctx.g.units)) {
    // What sails aboard a ship is no stack of its own. Counted as one it left an empty stack, and thinking about any position with such a unit broke off.
    if (u.empireId === 'kingdom' || u.aboard) continue
    let areas = out.get(u.empireId)
    if (!areas) out.set(u.empireId, (areas = new Map()))
    if (!areas.has(u.area)) areas.set(u.area, stackOf(ctx.g, u.area, u.empireId, unitsByArea!.get(u.area)))
  }
  return out
}

/** The best fighters of a stack: the weakest stays behind. */
export const best = (stack: readonly Unit[], n: number): Unit[] => [...stack].sort((a, b) => statsOf(b).front - statsOf(a).front).slice(0, n)

/** What units are worth together in an attack on an area. */
export const forceOf = (ctx: Ctx, area: AreaId, units: Unit[]): Pick<Party, 'strength' | 'siege'> => ({ strength: strengthOf(units, hindered(ctx, area, units[0].empireId)), siege: units.some((u) => Boolean(unitType(u.type).siege)) })

/** The units an empire could send into an area with one Manoeuvre. `open`: the stacks are the player's own, every unit known. */
export function strikeOf(ctx: Ctx, area: AreaId, stacks: Stacks, open = false): Party[] {
  const m = ix(ctx)
  const near = m.neighbours.get(area) ?? []
  const land = (a: AreaId) => m.area.get(a)!.kind === 'land'
  const parties = new Map<AreaId, Party>()
  // What stands under the top counter is taken to be like it, as another player would have to.
  const join = (from: AreaId, via: AreaId, limit = Infinity) => {
    const stack = stacks.get(from)
    if (!stack || stack.length < 2 || from === area || parties.has(from)) return 0
    const units = Math.min(stack.length - 1, limit)
    if (units > 0) parties.set(from, { from, units, via, ...forceOf(ctx, area, open ? best(stack, units) : Array<Unit>(units).fill(stack[0])), over: wayIn(ctx, via, area) })
    return units
  }
  if (!land(area)) {
    for (const a of near) if (!land(a) && stacks.has(a)) join(a, a)
    return [...parties.values()]
  }
  const marches = (a: AreaId) => land(a) && Boolean(stacks.get(a)) && !isShip(stacks.get(a)![0])
  for (const a of near) if (marches(a)) join(a, a)
  // Two areas in a movement, over land nobody else holds.
  for (const a of near) {
    const holder = ctx.g.areas[a]?.heldBy
    if (!land(a) || (holder && !stacks.has(a))) continue
    for (const b of m.neighbours.get(a) ?? []) if (marches(b) && statsOf(stacks.get(b)![0]).move >= 2) join(b, a)
  }
  // Across the water, as many as there are ships to carry them.
  for (const sea of near) {
    if (land(sea)) continue
    let ships = stacks.get(sea)?.length ?? 0
    for (const b of m.neighbours.get(sea) ?? []) if (ships > 0 && marches(b)) ships -= join(b, sea, ships)
  }
  return [...parties.values()]
}

/** Whether a peace treaty or an alliance keeps two empires from attacking each other. */
export function bound(ctx: Ctx, a: EmpireId, b: EmpireId): boolean {
  return allied(ctx, a, b) || ctx.g.peaceTreaties.some((t) => (t.a === a && t.b === b) || (t.a === b && t.b === a))
}

/** What units coming in from one area to another have to cross. */
export function wayIn(ctx: Ctx, from: AreaId, to: AreaId): Party['over'] {
  const m = ix(ctx)
  if (m.area.get(to)!.kind !== 'land') return 'land'
  if (m.area.get(from)!.kind !== 'land') return 'sea'
  const border = borderBetween(m, from, to)
  return border?.arrow ? 'arrow' : border?.river || canalBetween(ctx, from, to) ? 'river' : 'land'
}

/** The best an empire could make of the parties in reach, of which there is at least one: all of them, or only those that don't help the defence by landing or crossing. */
export function bestStrike(ctx: Ctx, parties: Party[], rival: Empire, defender: Empire | undefined): Strike {
  const strikes = [parties, parties.filter((p) => p.over !== 'sea'), parties.filter((p) => p.over === 'land')].filter((some) => some.length).map((some) => {
    const entry = (some.some((p) => p.over === 'sea') ? 2 : 0) + (some.some((p) => p.over === 'river') ? 1 : 0) + (some.some((p) => p.over === 'arrow') ? 1 : 0)
    return { parties: some, attack: some.reduce((n, p) => n + p.strength, 0), entry, siege: some.some((p) => p.siege), edge: edgeOf(ctx, rival, defender) }
  })
  return strikes.reduce((a, b) => (b.attack - b.entry > a.attack - a.entry ? b : a))
}

/** What a rival has in battle beyond its units. */
export const edgeOf = (ctx: Ctx, rival: Empire, defender: Empire | undefined): number => edge(rival, defender) + surprise(ctx, rival)

/** What a rival's cards might add to its battle. */
export const surprise = (ctx: Ctx, rival: Empire): number => ((ctx.g.players[rival.owner]?.hand.length ?? 0) >= WEIGHTS.fullHand ? WEIGHTS.surprise : 0)

/** What a strike would meet in an area, as `me` sees it. */
export function defenceAgainst(ctx: Ctx, area: AreaId, holder: EmpireId | 'kingdom', strike: Strike, rival: Empire, me: PlayerId): number {
  const own = holder === 'kingdom' ? rival : ctx.g.empires[holder]
  return stackStrength(ctx, area, holder, me) + defences(ctx, area, holder, ageOfEmpire(own)) - (strike.siege ? (ctx.g.areas[area]?.city ?? 0) : 0) + strike.entry
}

/** Units by empire and area, of the places asked about only: the goals' `worth` counts them thousands of times a turn. */
export class Muster {
  private readonly of = new Map<string, Map<AreaId, Unit[]>>()

  constructor(places: Iterable<[EmpireId, AreaId]>) {
    for (const [e, a] of places) {
      const areas = this.of.get(e)
      if (areas) areas.set(a, [])
      else this.of.set(e, new Map([[a, []]]))
    }
  }

  count(ctx: Ctx): void {
    const { unitsByArea } = sorted(ctx)
    for (const [e, areas] of this.of) for (const a of areas.keys()) areas.set(a, unitsByArea!.get(a)?.filter((u) => u.empireId === e) ?? [])
  }

  at(e: EmpireId, a: AreaId): readonly Unit[] {
    return this.of.get(e)!.get(a)!
  }
}

/** The chance that a force this much stronger than the defence wins: none if it isn't stronger. */
export const capacityOf = (lead: number): number => (lead > 0 ? winOdds(lead) : 0)
