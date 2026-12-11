// Card reactions (rules version 11, hotseat rooms only: GameData.reactions).
//
// When a CE event is played, the players involved in it — the player who
// played it and the owner of what it targets (an empire, an area's holder, a
// player) — may answer it with a card from their hand that cancels it: Bad
// Augury cancels any event (∞), and some 40 cards open with "Cancel X, Y or Z"
// (the cancel clause, the card's alternative to its own effect). Lior
// (2026-12-11): ask only the players involved in the action, and only those
// who hold a card that could react now; for a hotseat room the device is
// passed to them (the pass gate reads `pendingPlayerIds`).
//
// The window (`GameData.reaction`) holds the plays in the order made: the
// event first, then each cancel on top of the one below it. The involved
// players who hold a card that cancels the top play — everyone but the one
// who played it — are asked in seat order from the First player (02.002);
// each REACTs with a card or passes. A new cancel starts a new round of asks
// against it. When everyone asked has passed, the chain resolves from the top:
// each cancel that stands stops the play below it, and the event's effect
// runs only if it still stands (RULES.md AMBIG-21). A player can switch off
// the asks for one part of one card (ASK_REACTION, PlayerData.noAsk): the
// cancel part now, a card's other reaction once that is asked too.
//
// The event's effect is tried on a copy of the game before the window opens,
// so a play the rules would refuse fails at once rather than after others
// have answered it.

import { CE_ID_BASE } from '../data/cards/ce/index.ts'
import { CE_EVENT_FAMILY_V12 } from '../data/cards/ce/events.ts'
import { CE_EVENT_EFFECTS_V12 } from './cardEventsReact.ts'
import { ARTEFACT_BY_ID } from '../data/artefacts.ts'
import { cardById } from '../data/cards/index.ts'
import type { PlayerId, ReactionPart, ReactionPlay, WindowMoment } from '../types.ts'

/** The moments other players are asked at (./windows.ts). */
export const WINDOW_MOMENTS: WindowMoment[] = ['productionStart', 'manoeuvreStart', 'tradeStart', 'freeProgress', 'harvest', 'conflict', 'turnStart', 'markersPlaced', 'destinyStart', 'startStart', 'actionEnd', 'discard']
import { chronicle, clone, fail, playerName, playerOrder, RuleError, say, type Ctx } from './context.ts'

/** An event name as the cancel clauses write it: lower case, letters only, without the "(C)" timing notes. */
export function eventKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const BAD_AUGURY = eventKey('Bad Augury')

/** The event names a card's cancel clause names ("Cancel Fire, Flood (C) or Drought. Alternatively, …"); empty if it has none. */
export function cancelClause(text: string): string[] {
  const m = /^Cancel (.*?)(?:\.?\s*Alternatively\b|\.\s*$|$)/.exec(text.trim())
  if (!m) return []
  const names = m[1].replace(/Gold, Silver or Copper mine/i, 'Gold mine, Silver mine or Copper mine')
  return names
    .split(/,\s*(?:or\s+)?|\s+or\s+/)
    .map((n) => eventKey(n).replace(/^a /, ''))
    .filter(Boolean)
}

/** Whether `cardId`'s event can cancel the event of `playedId` (Bad Augury cancels any event). */
export function cancels(cardId: number, playedId: number): boolean {
  if (cardId < CE_ID_BASE || playedId < CE_ID_BASE) return false
  const own = cardById(cardId).event
  if (eventKey(own.name) === BAD_AUGURY) return true
  return cancelClause(own.text).includes(eventKey(cardById(playedId).event.name))
}

const STRANGE_OMEN = eventKey('Strange Omen')

/** Whether `cardId` can cancel this play: an artefact being played only by Strange Omen (c84), an event by Bad Augury or a cancel clause naming it. */
export function cancelsPlay(cardId: number, play: ReactionPlay): boolean {
  if (play.artefact) return cardId >= CE_ID_BASE && eventKey(cardById(cardId).event.name) === STRANGE_OMEN
  return cancels(cardId, play.cardId)
}

/** The cards in a player's hand that would cancel the play (`asking`: only those whose cancel part they still want to be asked about). */
export function cancellers(ctx: Ctx, player: PlayerId, play: ReactionPlay, asking = false): number[] {
  return (ctx.g.players[player]?.hand ?? []).filter((id) => id != null && cancelsPlay(id, play) && !(asking && muted(ctx.g, player, id, 'cancel')))
}

/** What a play is called in the prompts: the event's name, or "<artefact> (artefact)". */
export function playName(play: ReactionPlay): string {
  return play.artefact ? `${ARTEFACT_BY_ID[cardById(play.cardId).artefact]?.name ?? 'the artefact'} (artefact)` : cardById(play.cardId).event.name
}

/** The parts of a card that can react: 'cancel' for a cancel clause or Bad Augury. ('effect', its other reaction, comes with the reactions to manoeuvre, trade and the rest.) */
export function reactionParts(cardId: number): ReactionPart[] {
  if (cardId < CE_ID_BASE) return []
  const ev = cardById(cardId).event
  const out: ReactionPart[] = eventKey(ev.name) === BAD_AUGURY || eventKey(ev.name) === STRANGE_OMEN || cancelClause(ev.text).length ? ['cancel'] : []
  // Its event played at another player's moment (rules version 12, ./windows.ts).
  const family = CE_EVENT_FAMILY_V12[cardId - CE_ID_BASE]
  if (family && CE_EVENT_EFFECTS_V12[family]?.at.some((m) => WINDOW_MOMENTS.includes(m as WindowMoment))) out.push('effect')
  return out
}

/** In words, when a card's 'effect' part is asked: the window moments its event is played at. */
export function effectText(cardId: number): string {
  const family = CE_EVENT_FAMILY_V12[cardId - CE_ID_BASE]
  const at = (family ? CE_EVENT_EFFECTS_V12[family]?.at ?? [] : []).filter((m) => WINDOW_MOMENTS.includes(m as WindowMoment))
  return at.map((m) => MOMENT_WORDS[m as WindowMoment]).join(', ')
}

const MOMENT_WORDS: Record<WindowMoment, string> = { productionStart: 'the start of a Production', manoeuvreStart: 'the start of a Manoeuvre', tradeStart: 'the start of a Trade', freeProgress: 'Free progress', harvest: 'the start of Harvest glory', conflict: 'a round of conflict', turnStart: 'the start of a turn', markersPlaced: 'the end of marker placement', destinyStart: 'the start of a Destiny', startStart: 'the start of a Start empire', actionEnd: 'the end of an action', discard: 'an empire being discarded' }

/** In words, what a card's cancel part cancels. */
export function cancelText(cardId: number): string {
  const ev = cardById(cardId).event
  if (eventKey(ev.name) === BAD_AUGURY) return 'any event'
  if (eventKey(ev.name) === STRANGE_OMEN) return 'an artefact being played'
  const m = /^Cancel (.*?)(?:\.?\s*Alternatively\b|\.\s*$|$)/.exec(ev.text.trim())
  return m ? m[1] : ''
}

/** Whether the player asked not to be asked about this part of the card. */
export function muted(g: { players: Ctx['g']['players'] }, player: PlayerId, cardId: number, part: ReactionPart): boolean {
  return Boolean(g.players[player]?.noAsk?.includes(`${cardId}:${part}`))
}

/** ASK_REACTION: be asked again, or not, about reacting with a part of a card. */
export function askReaction(ctx: Ctx, player: PlayerId, cardId: number, part: ReactionPart, ask: boolean): void {
  const g = ctx.g
  if (!g.reactions) fail('Reactions are not asked for in this game.')
  if (!reactionParts(Number(cardId)).includes(part)) fail('That card has no such reaction.')
  const p = g.players[player]
  const key = `${cardId}:${part}`
  const rest = (p.noAsk ?? []).filter((k) => k !== key)
  if (ask) {
    if (rest.length) p.noAsk = rest
    else delete p.noAsk
  } else p.noAsk = [...rest, key]
  say(ctx, `${playerName(ctx, player)} ${ask ? 'will be asked' : 'won’t be asked'} about ${cardById(cardId).event.name}.`)
  // A question already being asked stays asked: "Let it happen" answers it.
}

/** The players an event play involves: who played it, the acting empire's owner, and the owner of its target (an empire, an area's holder, or a player). */
export function involvedIn(ctx: Ctx, play: ReactionPlay): PlayerId[] {
  const g = ctx.g
  const out = new Set<PlayerId>([play.player])
  if (play.acting) {
    const owner = g.empires[play.acting]?.owner
    if (owner) out.add(owner)
  }
  for (const id of [play.artefact?.empireId, play.artefact?.secondEmpireId]) {
    const owner = id ? g.empires[id]?.owner : null
    if (owner) out.add(owner)
  }
  const t = play.target
  if (t) {
    if (g.empires[t]?.owner) out.add(g.empires[t].owner!)
    else if (g.areas[t]?.heldBy && g.empires[g.areas[t].heldBy!]?.owner) out.add(g.empires[g.areas[t].heldBy!].owner!)
    else if (g.players[t]) out.add(t)
  }
  return playerOrder(ctx).filter((p) => out.has(p))
}

/** Who is asked about the top play: the involved players, but not the one who made it, holding a card that cancels it. */
function askFor(ctx: Ctx, involved: PlayerId[], top: ReactionPlay): PlayerId[] {
  return involved.filter((p) => p !== top.player && cancellers(ctx, p, top, true).length > 0)
}

/** Whether any other player holds a card that could cancel this card's event: a plan sends an event like that rather than planning past it (hotseat, where every hand is on the table anyway). */
export function reactionPossible(g: { reactions?: boolean; players: Ctx['g']['players'] }, player: PlayerId, cardId: number, artefact = false): boolean {
  if (!g.reactions || cardId < CE_ID_BASE) return false
  const play = { cardId, ...(artefact ? { artefact: { empireId: '' } } : {}) } as ReactionPlay
  return Object.values(g.players).some((p) => p.id !== player && p.hand.some((id) => id != null && cancelsPlay(id, play)))
}

const tryRng = { next: () => 0, int: (min: number) => min, pick: <T>(items: readonly T[]) => items[0], shuffle: <T>(items: readonly T[]) => [...items] }

/**
 * After a CE event is played (and discarded), open the reaction window if an
 * involved player could cancel it. Returns whether it opened; if it did, the
 * effect waits for the window to close (`react`).
 */
/** Runs the play at the bottom of the window once it closes: `stands` = it wasn't cancelled. */
export type ReactionRun = (ctx: Ctx, base: ReactionPlay, stands: boolean) => void

/**
 * After an event is played (and discarded), or before an artefact is put
 * into play, open the reaction window if an involved player could cancel it.
 * Returns whether it opened; if it did, the play waits for the window to
 * close (`react`). `trial` tries the play on a copy first.
 */
export function openReaction(ctx: Ctx, play: ReactionPlay, trial: (ctx: Ctx) => void): boolean {
  const g = ctx.g
  if (!g.reactions || play.cardId < CE_ID_BASE) return false
  const involved = involvedIn(ctx, play)
  const asked = askFor(ctx, involved, play)
  if (!asked.length) return false
  // Try the play first on a copy, so one the rules refuse fails now.
  try {
    trial({ ...ctx, g: clone(g), rng: tryRng as unknown as Ctx['rng'] })
  } catch (err) {
    if (err instanceof RuleError) throw err
  }
  g.reaction = { plays: [play], involved, asked }
  say(ctx, `${playName(play)}: ${asked.map((p) => playerName(ctx, p)).join(', ')} may react.`)
  return true
}

/** REACT: the asked player cancels the top play with a card from their hand, or passes (no card). */
export function react(ctx: Ctx, player: PlayerId, cardId: number | undefined, run: ReactionRun): void {
  const g = ctx.g
  const r = g.reaction
  if (!r) fail('There is nothing to react to.')
  if (r.asked[0] !== player) fail(`Waiting for ${playerName(ctx, r.asked[0])} to react.`)
  const top = r.plays[r.plays.length - 1]
  if (cardId == null) {
    r.asked.shift()
    say(ctx, `${playerName(ctx, player)} let ${playName(top)} stand.`)
  } else {
    const hand = g.players[player].hand
    if (!hand.includes(cardId)) fail('That card is not in your hand.')
    if (!cancelsPlay(cardId, top)) fail(`${cardById(cardId).event.name} can’t cancel ${playName(top)}.`)
    hand.splice(hand.indexOf(cardId), 1)
    g.discard.push(cardId)
    const play: ReactionPlay = { player, cardId, target: undefined, moment: top.moment, acting: top.acting, marker: top.marker }
    chronicle(ctx, {
      kind: 'event',
      text: `${playerName(ctx, player)} play ${cardById(cardId).event.name} to cancel ${playName(top)}.`,
      players: [player],
      data: { cardId, event: cardById(cardId).event.name, cancels: top.cardId, implemented: true },
    })
    r.plays.push(play)
    r.asked = askFor(ctx, r.involved, play)
  }
  if (r.asked.length) return
  resolve(ctx, run)
}

/** Everyone asked has passed: each standing cancel stops the play below it, from the top; the event runs if it still stands. */
function resolve(ctx: Ctx, run: ReactionRun): void {
  const g = ctx.g
  const plays = g.reaction!.plays
  delete g.reaction
  let stands = true
  for (let i = plays.length - 1; i > 0; i--) {
    if (stands) say(ctx, `${cardById(plays[i].cardId).event.name} cancels ${playName(plays[i - 1])}.`)
    stands = !stands
  }
  run(ctx, plays[0], stands)
}
