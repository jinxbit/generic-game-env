// Which coast of an isthmus a ship lies on (rules version 41, RULES.md
// AMBIG-51). Suez and Panama part two seas; without their Great Canal no ship
// gets from one to the other (06.012, 06.013). The land between borders both,
// so a ship put into Egypt from the Mediterranean could sail out into the Red
// Sea, in one move or in two. A ship in such an area therefore remembers the
// sea it came from (`Unit.coast`) and leaves only on that side while the canal
// is closed. The same goes for the land beside the canal (Yucatan, the
// rulebook's own example), which no canal ever opens: ships go by the canal.
//
// A ship built there lies on neither coast yet and may leave on either. One
// there when a running game took on these rules lies on the coast its last
// move there brought it to, from version 42 on (settleCoasts).
//
// From version 58 the same holds wherever a land area has two coasts, canal or
// not (Finland between the Baltic and the Arctic Ocean): ships can't move
// across land (AMBIG-140).

import type { AreaId, Empire, PlayerId, Unit } from '../types.ts'
import { CANAL_BANKS } from '../data/rivers.ts'
import { fail, power, say, type Ctx } from './context.ts'
import { borderBetween, isLand, isOcean, isWater, type MapIndex } from './map.ts'
import { addMoney, ageOfEmpire, controller, ix, UNIT_TYPE } from './query.ts'

export const CANAL_NAMES: Record<string, string> = { kiel: 'Kiel', panama: 'Panama', suez: 'Suez' }

/** Whether ships of this empire may sail between two seas joined by a canal (06.013, 06.026). From rules version 46 only while its marker is on the map and on its owner's terms; `mayPay`: a toll it has the money for is no bar (moving, not retreating). */
export function canalOpen(ctx: Ctx, e: Empire, canal: string, mayPay = false): boolean {
  if (ageOfEmpire(e) < 5) return false
  if (!ctx.opts.artefactEffects) return !canalDeniers(ctx, canal).some((x) => x.owner !== e.owner)
  if (!ctx.g.printedArtefacts) return ctx.g.canals.some((c) => c.canal === canal)
  const c = canalOwned(ctx, canal)
  if (!c) return false
  if (c.owner.owner === e.owner || c.price === 0 || paidFor(ctx, canal)) return true
  return mayPay && c.price !== null && e.money >= c.price
}

/** Empires that hold a bank of the canal: without option 16 each may close it to other players' ships (rules version 58). */
export function canalNeighbours(ctx: Ctx, canal: string): Empire[] {
  if (!ctx.g.printedMovement || ctx.opts.artefactEffects) return []
  return [...new Set((CANAL_BANKS[canal] ?? []).map((a) => controller(ctx, a)))].flatMap((id) => (id && ctx.g.empires[id] ? [ctx.g.empires[id]] : []))
}

/** Those of them that do. */
export function canalDeniers(ctx: Ctx, canal: string): Empire[] {
  return canalNeighbours(ctx, canal).filter((e) => ctx.g.canalsDenied?.some((d) => d.canal === canal && d.empireId === e.id))
}

/** A built canal, whose it is, and what it asks of other players' ships (rules version 46): its marker on the map says so. Null while it isn't built. */
export function canalOwned(ctx: Ctx, canal: string): { area: AreaId; owner: Empire; price: number | null } | null {
  for (const c of ctx.g.canals) {
    if (c.canal !== canal) continue
    const mk = ctx.g.areas[c.area]?.artefacts.find((x) => x.id === 'greatCanal')
    const owner = mk && ctx.g.empires[mk.empireId]
    // A price is its owner's: whoever takes the canal starts with it free.
    if (owner) return { area: c.area, owner, price: c.empireId === owner.id && c.price !== undefined ? c.price : 0 }
  }
  return null
}

/** Whether the empire acting has paid the canal's toll in this action. */
function paidFor(ctx: Ctx, canal: string): boolean {
  const paid = ctx.g.canalPaid
  return Boolean(paid && paid.marker === (ctx.g.step as { marker?: string | null }).marker && paid.canals.includes(canal))
}

/** Ships sail through these canals: what isn't paid yet in this action goes to their owners. */
export function payCanals(ctx: Ctx, e: Empire, canals: string[], marker: string): void {
  if (!ctx.g.printedArtefacts) return
  for (const canal of new Set(canals)) {
    const c = canalOwned(ctx, canal)
    if (!c || !c.price || c.owner.owner === e.owner || paidFor(ctx, canal)) continue
    if (e.money < c.price) fail(`The ${CANAL_NAMES[canal] ?? canal} canal asks ${c.price} money of the ${e.name}, who have ${e.money}.`)
    addMoney(e, -c.price)
    addMoney(c.owner, c.price)
    ctx.g.canalPaid = { marker, canals: [...(ctx.g.canalPaid?.marker === marker ? ctx.g.canalPaid.canals : []), canal] }
    power(ctx, 'greatCanal', { text: `The ${e.name} pay the ${c.owner.name} ${c.price} money to use the ${CANAL_NAMES[canal] ?? canal} canal.`, players: [e.owner, c.owner.owner], empires: [e.id, c.owner.id], areas: [c.area], data: { canal, paid: c.price } })
  }
}

/** The most a canal's owner may ask: more than the treasury can hold closes it anyway. */
export const MAX_TOLL = 99

/** SET_CANAL: the owner of a canal says what other players' ships pay to use it, any time (rules version 46). */
export function setCanal(ctx: Ctx, player: PlayerId, canal: string, price: number | null): void {
  const name = CANAL_NAMES[canal] ?? canal
  if (!ctx.opts.artefactEffects) {
    const mine = canalNeighbours(ctx, canal).filter((e) => e.owner === player)
    if (!mine.length) fail('You hold no land beside that canal.')
    if (price !== null && price !== 0) fail('You may only open or close it: a price needs a Great Canal (option 16).')
    ctx.g.canalsDenied = [...(ctx.g.canalsDenied ?? []).filter((d) => d.canal !== canal || !mine.some((e) => e.id === d.empireId)), ...(price === null ? mine.map((e) => ({ canal, empireId: e.id })) : [])]
    say(ctx, `The ${mine.map((e) => e.name).join(' and the ')} ${price === null ? 'close the' : 'open the'} ${name} canal to other players’ ships.`)
    return
  }
  const c = ctx.g.printedArtefacts ? canalOwned(ctx, canal) : null
  if (!c || c.owner.owner !== player) fail('That canal is not yours.')
  if (price !== null && (!Number.isInteger(price) || price < 0 || price > MAX_TOLL)) fail(`Ask 0 to ${MAX_TOLL} money, or close the canal.`)
  ctx.g.canals = ctx.g.canals.map((x) => (x.canal === canal && x.area === c.area ? { canal, area: x.area, empireId: c.owner.id, price } : x))
  say(ctx, price === null ? `The ${c.owner.name} close the ${name} canal to others.` : price ? `The ${c.owner.name} ask ${price} money for the ${name} canal.` : `The ${c.owner.name} open the ${name} canal to all.`)
}

/** Whether two seas are one or meet in open water, not only by a canal. */
function meets(m: MapIndex, x: AreaId, y: AreaId): boolean {
  const border = borderBetween(m, x, y)
  return x === y || Boolean(border && (!border.canal || border.strait))
}

/** Whether two seas a land area borders are on one coast of it: joined by open water through the seas it borders. */
function oneCoast(near: AreaId[], m: MapIndex, a: AreaId, b: AreaId): boolean {
  const seen = new Set([a])
  for (const x of seen) for (const w of near) if (isWater(m, w) && meets(m, x, w)) seen.add(w)
  return seen.has(b)
}

/**
 * The canal that parts two seas which a land area borders; `beside` when the
 * area lies on the canal itself. From rules version 58 (`all`) also two coasts
 * that no canal joins, `canal` then being null. Null when nothing parts them:
 * they are one, or meet in open water.
 */
function partedBy(m: MapIndex, land: AreaId, a: AreaId, b: AreaId, all: boolean): { canal: string | null; beside: boolean } | null {
  if (a === b) return null
  const near = m.neighbours.get(land) ?? []
  if (meets(m, a, b)) return null
  for (const c of m.border.values()) {
    if (!c.canal || c.strait) continue
    if ((meets(m, a, c.a) && meets(m, b, c.b)) || (meets(m, a, c.b) && meets(m, b, c.a))) return { canal: c.canal, beside: near.includes(c.a) && near.includes(c.b) }
  }
  return all && near.includes(a) && near.includes(b) && !oneCoast(near, m, a, b) ? { canal: null, beside: false } : null
}

/** The sea whose coast a ship in `area` lies on, if that is known. */
export function coastOf(u: Unit, area: AreaId): AreaId | undefined {
  return u.coast?.area === area ? u.coast.sea : undefined
}

/**
 * One step of a ship lying on `coast` of `from` (if that is known): the coast
 * it lies on in `to`, or the canal that closes the way. A step from land to
 * land hugs the coast of a sea both areas face (AMBIG-27), so that sea must be
 * on the ship's side.
 */
export function coastStep(ctx: Ctx, e: Empire, from: AreaId, to: AreaId, coast: AreaId | undefined, galleys: boolean, mayPay = false): { sea?: AreaId; canal?: string } | { closed: string | null; beside: boolean } {
  if (!ctx.g.shipsKeepCoast) return {}
  const m = ix(ctx)
  const all = Boolean(ctx.g.printedMovement)
  const closed = (land: AreaId, a: AreaId, b: AreaId) => {
    const parted = partedBy(m, land, a, b, all)
    return parted && !(parted.beside && parted.canal && canalOpen(ctx, e, parted.canal, mayPay)) ? { closed: parted.canal, beside: parted.beside } : null
  }
  if (!isLand(m, from)) return isLand(m, to) ? { sea: from } : {}
  if (!isLand(m, to)) {
    const shut = coast && closed(from, coast, to)
    if (shut) return shut
    const by = coast ? partedBy(m, from, coast, to, all) : null
    return by?.canal ? { canal: by.canal } : {}
  }
  const shared = (m.neighbours.get(from) ?? []).filter((w) => isWater(m, w) && !(galleys && isOcean(m, w)) && (m.neighbours.get(to) ?? []).includes(w))
  const ways = coast ? shared.filter((w) => !closed(from, coast, w)) : shared
  if (coast && shared.length && !ways.length) return closed(from, coast, shared[0])!
  // Both sides are open to it (from an area where its coast isn't known): it still isn't.
  return ways.length && !ways.some((w) => partedBy(m, to, ways[0], w, all)) ? { sea: ways[0] } : {}
}

/** Puts a ship that has arrived in its area on the coast of `sea`. Kept only where it matters: in an area whose seas a canal parts. */
export function setCoast(ctx: Ctx, u: Unit, sea: AreaId | undefined): void {
  const m = ix(ctx)
  if (sea && isLand(m, u.area) && (m.neighbours.get(u.area) ?? []).some((w) => isWater(m, w) && partedBy(m, u.area, sea, w, Boolean(ctx.g.printedMovement)))) u.coast = { area: u.area, sea }
  else delete u.coast
}

/**
 * A running game takes on version 42: each ship already in an area whose seas
 * a canal parts, with no coast yet, is put on the one it came to. The chronicle's movement
 * events say where each move started and ended, not the seas between, so the
 * coast is the one nearer to its start over open water. A ship with no such
 * move (built there) keeps its choice.
 */
export function settleCoasts(ctx: Ctx): void {
  for (const u of Object.values(ctx.g.units)) if (UNIT_TYPE[u.type]?.cls === 'ship' && !coastOf(u, u.area)) setCoast(ctx, u, arrivedFrom(ctx, u, u.area, ctx.g.chronicle.length))
}

/** The sea by which a ship came into `area`, from its last movement there before the chronicle's event `before`; undefined when that can't be told. */
function arrivedFrom(ctx: Ctx, u: Unit, area: AreaId, before: number): AreaId | undefined {
  const m = ix(ctx)
  const seasOf = (a: AreaId) => (m.neighbours.get(a) ?? []).filter((w) => isWater(m, w))
  if (!isLand(m, area)) return undefined
  for (let i = before - 1; i >= 0; i--) {
    const event = ctx.g.chronicle[i]
    if (event.kind !== 'movement') continue
    const moves = (event.data?.moves ?? []) as { from: AreaId; to: AreaId; unitIds?: string[] }[]
    const last = moves.filter((x) => x.unitIds?.includes(u.id)).pop()
    if (!last) continue
    if (last.to !== area) return undefined
    // Out from the start over open water, until a sea of `area` is reached.
    const seas = seasOf(area)
    const seen = new Set(isLand(m, last.from) ? seasOf(last.from) : [last.from])
    let edge = [...seen]
    while (edge.length) {
      const reached = edge.filter((w) => seas.includes(w))
      if (reached.length) {
        if (!reached.some((w) => partedBy(m, area, reached[0], w, Boolean(ctx.g.printedMovement)))) return reached[0]
        // It started between the same two seas: the coast it lay on there.
        const sea = arrivedFrom(ctx, u, last.from, i)
        return sea && reached.includes(sea) ? sea : undefined
      }
      edge = edge.flatMap((w) => (m.neighbours.get(w) ?? []).filter((n) => isWater(m, n) && meets(m, w, n) && !seen.has(n)))
      for (const w of edge) seen.add(w)
    }
    return undefined
  }
  return undefined
}
