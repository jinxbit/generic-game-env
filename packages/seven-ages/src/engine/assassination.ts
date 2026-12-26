// Assassins (c109, rules version 10): "May attempt assassination during
// Civilise (see 6, Assassin events)", with 2 immediate glory per leader
// assassinated.
//
// The living rules (6, Assassin events): the assassin attempts to
// assassinate a leader whose empire is within Range of theirs. They pick a
// card from the deck; they may keep it or discard it and pick another, and
// must keep the card picked last when they have picked as many as allowed
// (3 for the Assassins). Its value stays hidden. The target empire's player
// then picks in the same way, limited by that empire's Leader number. Both
// cards are revealed: the leader is lost if the assassin's card is higher
// (a tie fails). Both kept cards are discarded afterwards (RULES.md
// AMBIG-17).
//
// ASSASSINATE starts it (once each Civilise, in its cards stage), then each
// side sends ASSASSIN_PICK until it keeps a card. The cards picked are on
// the table (face down to everyone) and on the step, hidden from the other
// player by the redaction until the reveal.

import { cardById } from '../data/cards/index.ts'
import type { AssassinPicks, Assassination, Empire, LeaderId, PlayerId, Step } from '../types.ts'
import { chronicle, fail, laterDid, power, type Ctx } from './context.ts'
import { areasOf, disorder, drawCard, immediateGlory, inRangeOfEmpire, landAreasOf, leaderNumber, loseLeader, specialsOf } from './query.ts'

/** The assassination cards (c9, c19, c116), as their play's line opens. */
const ASSASSIN_CARDS = ['I’m very accident prone Officer', 'Open window?', 'What, this knife?']

type CiviliseStep = Extract<Step, { kind: 'civilise' }>

function civilising(ctx: Ctx): CiviliseStep | null {
  const s = ctx.g.step
  return s.kind === 'civilise' ? s : null
}

/** Leaders the civilising Assassins may target now (none if they can't attempt one). */
export function assassinationTargets(ctx: Ctx, player: PlayerId): LeaderId[] {
  const s = civilising(ctx)
  if (!s || s.player !== player || !s.empireId || s.assassination || s.drawnLeader) return []
  const e = ctx.g.empires[s.empireId]
  // An assassination card (rules version 12) or the Assassins' special, once each Civilise.
  const card = (s.assassins?.left ?? 0) > 0
  if (!e || (!card && (s.used.includes('assassinate') || !specialsOf(ctx, e).assassinate))) return []
  // Its cards stage (0) is where events are played; it is passed once anything later is done.
  if (s.stage > 0) return []
  return Object.values(ctx.g.leaders)
    .filter((l) => l.area && l.empireId !== e.id && !(card && s.assassins!.tried?.includes(l.id)) && ctx.g.empires[l.empireId] && inRangeOfEmpire(ctx, e, l.empireId))
    .map((l) => l.id)
}

/**
 * Uprising (c45, c65; rules version 12), played in the player's own Civilise
 * on an empire within Range: the same picks as an assassination — up to
 * `picks` for the player, up to the empire's leader number for its owner.
 * If the player's card is higher, twice the difference of the empire's areas
 * are disordered (its richest first: AMBIG-22); if equal, one.
 */
export function startUprising(ctx: Ctx, player: PlayerId, target: Empire, picks: number): void {
  const s = civilising(ctx)
  if (!s || s.player !== player || !s.empireId) fail('Play Uprising in your own empire’s Civilise.')
  if (s.assassination) fail('Finish the picks under way first.')
  s.assassination = {
    uprising: true,
    empireId: s.empireId,
    leaderId: '',
    targetEmpireId: target.id,
    assassin: { player, card: null, picked: 0, max: picks, done: false },
    target: { player: target.owner, card: null, picked: 0, max: Math.max(1, leaderNumber(ctx, target)), done: false },
  }
  pick(ctx, s.assassination.assassin)
  advance(ctx, s)
}

export function assassinate(ctx: Ctx, player: PlayerId, leaderId: LeaderId): void {
  const s = civilising(ctx)
  if (!s || s.player !== player || !s.empireId) fail('Only an empire civilising may attempt an assassination.')
  const e = ctx.g.empires[s.empireId]
  const card = (s.assassins?.left ?? 0) > 0
  const sp = card ? { picks: s.assassins!.picks } : specialsOf(ctx, e).assassinate
  if (!sp) fail(`The ${e.name} can’t attempt assassinations.`)
  if (!assassinationTargets(ctx, player).includes(leaderId)) fail('Target a leader of another empire within Range, once each Civilise, before anything but cards.')
  const l = ctx.g.leaders[leaderId]
  const target = ctx.g.empires[l.empireId]
  if (card) {
    s.assassins!.left -= 1
    // What, this knife? (c116): "against two leaders", so not the same one again (rules version 55, AMBIG-80).
    if (ctx.g.printedEvents) s.assassins!.tried = [...(s.assassins!.tried ?? []), leaderId]
  }
  else s.used.push('assassinate')
  s.assassination = {
    ...(card ? { byCard: true as const } : {}),
    empireId: e.id,
    leaderId,
    targetEmpireId: target.id,
    assassin: { player, card: null, picked: 0, max: sp.picks, done: false },
    target: { player: target.owner, card: null, picked: 0, max: Math.max(1, leaderNumber(ctx, target)), done: false },
  }
  power(ctx, 'assassination', { text: `The ${e.name} send an assassin after ${l.name ?? 'a leader'} of the ${target.name}.`, empires: [e.id, target.id], areas: l.area ? [l.area] : [] })
  pick(ctx, s.assassination.assassin)
  advance(ctx, s)
}

/** The side picking now, if an assassination is under way. */
export function pendingAssassinSide(a: Assassination | undefined): 'assassin' | 'target' | null {
  if (!a) return null
  if (!a.assassin.done) return 'assassin'
  if (!a.target.done) return 'target'
  return null
}

export function assassinPick(ctx: Ctx, player: PlayerId, keep: boolean): void {
  const s = civilising(ctx)
  const which = pendingAssassinSide(s?.assassination)
  if (!s || !which || s.assassination![which].player !== player) fail('You have no assassination card to pick.')
  const side = s.assassination![which]
  if (keep) side.done = true
  else {
    if (side.card !== null) {
      ctx.g.table = ctx.g.table.filter((c) => c !== side.card)
      ctx.g.discard.push(side.card)
    }
    pick(ctx, side)
  }
  advance(ctx, s)
}

/** Pick a card for a side; the last one allowed is kept. */
function pick(ctx: Ctx, side: AssassinPicks): void {
  const card = drawCard(ctx)
  side.card = card
  side.picked++
  if (card !== null) ctx.g.table.push(card)
  if (card === null || side.picked >= side.max) side.done = true
}

function advance(ctx: Ctx, s: CiviliseStep): void {
  const a = s.assassination!
  if (!a.assassin.done) return
  if (!a.target.done) {
    if (a.target.picked === 0) {
      pick(ctx, a.target)
      return advance(ctx, s)
    }
    return
  }
  reveal(ctx, s, a)
}

function value(card: number | null): number {
  return card === null ? 0 : cardById(card).value
}

/** Both cards are shown and the attempt settled; its outcome also goes on the record of the card that brought it (not for the Assassins' own special). */
function reveal(ctx: Ctx, s: CiviliseStep, a: Assassination): void {
  const from = ctx.g.lastEvents.length
  settle(ctx, s, a)
  const lines = ctx.g.lastEvents.slice(from)
  if (a.uprising) laterDid(ctx, 'Uprising:', lines)
  else if (a.byCard) laterDid(ctx, ASSASSIN_CARDS.map((x) => `${x}: an assassin is hired`), lines)
}

function settle(ctx: Ctx, s: CiviliseStep, a: Assassination): void {
  const g = ctx.g
  const e: Empire = g.empires[a.empireId]
  const target = g.empires[a.targetEmpireId]
  const l = g.leaders[a.leaderId]
  const mine = value(a.assassin.card)
  const theirs = value(a.target.card)
  for (const c of [a.assassin.card, a.target.card]) {
    if (c === null) continue
    g.table = g.table.filter((x) => x !== c)
    g.discard.push(c)
  }
  delete s.assassination
  if (a.uprising) {
    if (!target) return
    const n = mine > theirs ? 2 * (mine - theirs) : mine === theirs ? 1 : 0
    // Only land can be in disorder: from rules version 55 a sea area no longer takes one of the places (AMBIG-80).
    const areas = (g.printedEvents ? landAreasOf : areasOf)(ctx, target.id).filter((x) => !g.areas[x].disordered).sort((x, y) => g.areas[y].city - g.areas[x].city).slice(0, n)
    let hit = 0
    for (const x of areas) if (disorder(ctx, x, 'an uprising')) hit++
    chronicle(ctx, { kind: 'event', text: hit ? `Uprising in the lands of the ${target.name}: ${hit} area${hit > 1 ? 's' : ''} in disorder (${mine} against ${theirs}).` : `The ${target.name} put down the uprising (${mine} against ${theirs}).`, players: [e.owner, target.owner], empires: [target.id], areas })
    return
  }
  const name = l?.name ?? 'the leader'
  if (l && target && mine > theirs) {
    loseLeader(ctx, l.id, `assassinated by the ${e.name}`)
    chronicle(ctx, { kind: 'assassination', text: `The ${e.name}' assassin strikes down ${name} of the ${target.name} (${mine} against ${theirs}).`, players: [e.owner, target.owner], empires: [e.id, target.id], data: { assassin: mine, guard: theirs, success: true } })
    immediateGlory(ctx, e, 'assassinate')
  } else {
    chronicle(ctx, { kind: 'assassination', text: `${name} of the ${target?.name ?? 'empire'} escapes the ${e.name}' assassin (${mine} against ${theirs}).`, players: [e.owner, ...(target ? [target.owner] : [])], empires: [e.id, ...(target ? [target.id] : [])], data: { assassin: mine, guard: theirs, success: false } })
  }
}
