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
// cancel part now, a card's other reaction once that is asked too. Or be
// asked only during their own actions (PlayerData.myTurnAsk; Lior, 2026-12-29).
//
// The event's effect is tried on a copy of the game before the window opens,
// so a play the rules would refuse fails at once rather than after others
// have answered it.

import { CE_ID_BASE } from '../data/cards/ce/index.ts'
import { ceEventEffect } from './events.ts'
import { CE_EVENT_FAMILY_V12, CE_EVENT_FAMILY_V13 } from '../data/cards/ce/events.ts'
import { CE_EVENT_EFFECTS_V12 } from './cardEventsReact.ts'
import { ARTEFACT_BY_ID } from '../data/artefacts.ts'
import { cardById } from '../data/cards/index.ts'
import type { PlayerId, ReactionPart, ReactionPlay, WindowMoment } from '../types.ts'

/** The moments other players are asked at (./windows.ts). */
export const WINDOW_MOMENTS: WindowMoment[] = ['productionStart', 'manoeuvreStart', 'tradeStart', 'freeProgress', 'harvest', 'conflict', 'turnStart', 'markersPlaced', 'destinyStart', 'startStart', 'startPicked', 'startChosen', 'actionEnd', 'discard', 'retreat', 'tradeBegun', 'lastStand']
import { recordBattleReactions } from './battleCards.ts'
import { empiresNear } from './query.ts'
import { chronicle, cloneGame, fail, playerName, playerOrder, RuleError, say, type Ctx } from './context.ts'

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

/** The parts of the game the reaction checks read (a plan's preview passes its own). */
type LooseGame = { reactions?: boolean; cardEvents?: boolean; moreCardEvents?: boolean; moreReactions?: boolean; deepReactions?: boolean; printedEvents?: boolean; players: Ctx['g']['players'] }

const BLOWBACK = eventKey('Blowback')
const INTERVENTION = eventKey('Intervention')
const EFFICIENT_MINES = eventKey('Efficient Mines')
const MINES = ['Gold Mine', 'Silver Mine', 'Copper Mine'].map(eventKey)

/**
 * The cards that answer the event at the bottom of the window by changing it
 * rather than cancelling it (rules version 12, RULES.md AMBIG-22): Blowback
 * (c28, "play any time an event card is played: you control its play") and
 * Intervention (c138, "play whenever an event requires a pick from the
 * deck: substitute a card"). From rules version 55 also Efficient Mines
 * (c147, "anytime a Gold, Silver or Copper mine is played to double its
 * value"), RULES.md AMBIG-80. Only the event itself, not an artefact or a
 * cancel, can be answered this way.
 */
export function modifierOf(cardId: number): 'blowback' | 'intervention' | 'efficientMines' | null {
  if (cardId < CE_ID_BASE) return null
  const k = eventKey(cardById(cardId).event.name)
  return k === BLOWBACK ? 'blowback' : k === INTERVENTION ? 'intervention' : k === EFFICIENT_MINES ? 'efficientMines' : null
}

/** Whether `cardId` may change the play `base` (the event at the bottom of the window). Intervention only an event that picks from the deck. */
export function modifiesPlay(g: LooseGame, cardId: number, base: ReactionPlay): boolean {
  if (!g.deepReactions || base.artefact || base.kind) return false
  const m = modifierOf(cardId)
  if (m === 'blowback') return true
  if (m === 'intervention') return Boolean(ceEventEffect(g, base.cardId)?.random)
  if (m === 'efficientMines') return Boolean(g.printedEvents) && MINES.includes(eventKey(cardById(base.cardId).event.name))
  return false
}

/** The cards in a player's hand that would change the event at the bottom (`asking`: only those whose 'effect' part they still want to be asked about). */
export function modifiers(ctx: Ctx, player: PlayerId, base: ReactionPlay, asking = false): number[] {
  return (ctx.g.players[player]?.hand ?? []).filter((id) => id != null && modifiesPlay(ctx.g, id, base) && !(asking && unasked(ctx.g, player, id, 'effect', turnOf(ctx.g, base.marker, base.acting))))
}

/** The cards in a player's hand that would cancel the play (`asking`: only those whose cancel part they still want to be asked about). */
export function cancellers(ctx: Ctx, player: PlayerId, play: ReactionPlay, asking = false): number[] {
  return (ctx.g.players[player]?.hand ?? []).filter((id) => id != null && cancelsPlay(id, play) && !(asking && unasked(ctx.g, player, id, 'cancel', turnOf(ctx.g, play.marker, play.acting))))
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
  const family = CE_EVENT_FAMILY_V12[cardId - CE_ID_BASE] ?? CE_EVENT_FAMILY_V13[cardId - CE_ID_BASE]
  if (family && CE_EVENT_EFFECTS_V12[family]?.at.some((m) => WINDOW_MOMENTS.includes(m as WindowMoment))) out.push('effect')
  else if (modifierOf(cardId)) out.push('effect')
  return out
}

/** In words, when a card's 'effect' part is asked: the window moments its event is played at. */
export function effectText(cardId: number): string {
  const m = modifierOf(cardId)
  if (m) return { blowback: 'an event being played', intervention: 'an event that picks a card from the deck', efficientMines: 'a Gold, Silver or Copper Mine being played' }[m]
  return windowMoments(cardId).map((m) => MOMENT_WORDS[m]).join(', ')
}

/** The window moments a card's event is played at. */
function windowMoments(cardId: number): WindowMoment[] {
  const family = CE_EVENT_FAMILY_V12[cardId - CE_ID_BASE] ?? CE_EVENT_FAMILY_V13[cardId - CE_ID_BASE]
  return (family ? CE_EVENT_EFFECTS_V12[family]?.at ?? [] : []).filter((m): m is WindowMoment => WINDOW_MOMENTS.includes(m as WindowMoment))
}

const MOMENT_WORDS: Record<WindowMoment, string> = { productionStart: 'the start of a Production', manoeuvreStart: 'the start of a Manoeuvre', tradeStart: 'the start of a Trade', freeProgress: 'Free progress', harvest: 'the start of Harvest glory', conflict: 'a round of conflict', turnStart: 'the start of a turn', markersPlaced: 'the end of marker placement', destinyStart: 'the start of a Destiny', startStart: 'the start of a Start empire', startPicked: 'an empire chosen to start', startChosen: 'an empire chosen to start', actionEnd: 'the end of an action', discard: 'an empire being discarded', retreat: 'a side retreating from a conflict', tradeBegun: 'a trade, once the partner is chosen', lastStand: 'a side losing its last units' }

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

/** Whether the player is asked about this part of the card only during their own actions. */
export function onlyMyTurn(g: { players: Ctx['g']['players'] }, player: PlayerId, cardId: number, part: ReactionPart): boolean {
  return Boolean(g.players[player]?.myTurnAsk?.includes(`${cardId}:${part}`))
}

/** Whose action it is: the owner of the marker acting, or of the acting empire; null at a moment of the whole table (a new turn, Free progress, Harvest). */
export function turnOf(g: Pick<Ctx['g'], 'markers' | 'empires'>, marker: string | null | undefined, acting: string | null | undefined): PlayerId | null {
  return g.markers.find((m) => m.id === marker)?.owner ?? (acting ? g.empires[acting]?.owner : null) ?? null
}

/** Whether the player isn't to be asked about this part of the card while it is `turn`'s action: never, or not now. */
export function unasked(g: { players: Ctx['g']['players'] }, player: PlayerId, cardId: number, part: ReactionPart, turn: PlayerId | null): boolean {
  return muted(g, player, cardId, part) || (turn !== player && onlyMyTurn(g, player, cardId, part))
}

/** Whether "only on my turn" means anything for this part: not for an event played only at moments of the whole table (Free progress, Harvest), which are nobody's turn. */
export function hasMyTurn(cardId: number, part: ReactionPart): boolean {
  if (part === 'cancel' || modifierOf(cardId)) return true
  return windowMoments(cardId).some((m) => !TABLE_MOMENTS.includes(m))
}

/** ASK_REACTION: be asked again, or not, or only during your own actions, about reacting with a part of a card. */
export function askReaction(ctx: Ctx, player: PlayerId, cardId: number, part: ReactionPart, ask: boolean | 'myTurn'): void {
  const g = ctx.g
  if (!g.reactions) fail('Reactions are not asked for in this game.')
  if (!reactionParts(Number(cardId)).includes(part)) fail('That card has no such reaction.')
  if (ask === 'myTurn' && !hasMyTurn(Number(cardId), part)) fail('That card is never played during one player’s action.')
  const p = g.players[player]
  const key = `${cardId}:${part}`
  const keep = (list: 'noAsk' | 'myTurnAsk', on: boolean) => {
    const rest = (p[list] ?? []).filter((k) => k !== key)
    if (on) p[list] = [...rest, key]
    else if (rest.length) p[list] = rest
    else delete p[list]
  }
  keep('noAsk', !ask)
  keep('myTurnAsk', ask === 'myTurn')
  say(ctx, `${playerName(ctx, player)} ${ask ? 'will be asked' : 'won’t be asked'} about ${cardById(cardId).event.name}${ask === 'myTurn' ? ' only on their own turn' : ''}.`)
  // A question already being asked stays asked: "Let it happen" answers it.
}

/** The moments that belong to the whole table rather than to one empire's action. */
const TABLE_MOMENTS: string[] = ['turnStart', 'markersPlaced', 'freeProgress', 'harvest']
const RIDE_TO_GLORY = eventKey('Ride to Glory')

/** Whether an event is played on the whole table (rules version 55, RULES.md AMBIG-80): on nobody in particular at a moment of everybody's (Enlightenment, Glory? Humbug!), on a kind of marker (Slept in, Time Wrinkle), or Ride to Glory, whenever it is played. */
function onEverybody(ctx: Ctx, play: ReactionPlay): boolean {
  if (!ctx.g.printedEvents || play.artefact) return false
  if (eventKey(cardById(play.cardId).event.name) === RIDE_TO_GLORY) return true
  return TABLE_MOMENTS.includes(play.moment ?? '') && (!play.target || ctx.g.markers.some((m) => m.id === play.choice))
}

/**
 * The players an event play involves: who played it, the acting empire's
 * owner, and the owner of its target (an empire, an area's holder, or a
 * player). From rules version 55 also the owner of a second empire it is
 * played on (Side Kick, Partner in Crime), and everybody for an event on the
 * whole table, which nobody could answer before.
 */
export function involvedIn(ctx: Ctx, play: ReactionPlay): PlayerId[] {
  const g = ctx.g
  if (onEverybody(ctx, play)) return playerOrder(ctx)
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
  const second = g.printedEvents && play.choice ? g.empires[play.choice]?.owner : null
  if (second) out.add(second)
  return playerOrder(ctx).filter((p) => out.has(p))
}

/** Whether a card's cancel clause names this event (Bad Augury names none). */
function namesPlay(cardId: number, play: ReactionPlay): boolean {
  return !play.artefact && cancelClause(cardById(cardId).event.text).includes(eventKey(cardById(play.cardId).event.name))
}

/** Whether this player may answer the top play with this card, as far as who they are goes: a neighbour who isn't involved only with a card that names it. The view offers no other. */
export function mayAnswerWith(r: NonNullable<Ctx['g']['reaction']>, player: PlayerId, cardId: number): boolean {
  return r.involved.includes(player) || namesPlay(cardId, r.plays[r.plays.length - 1])
}

/**
 * Whether a player who isn't involved may still cancel this play (rules
 * version 55, RULES.md AMBIG-80): an owner of an empire within Range of the
 * acting one, with a card that names the event (Earthquake on a Gold Mine,
 * Lost! on a Forced March). Bad Augury stays with the players involved.
 */
function neighbourCancels(ctx: Ctx, player: PlayerId, play: ReactionPlay): boolean {
  const g = ctx.g
  const acting = play.acting ? g.empires[play.acting] : null
  if (!g.printedEvents || play.artefact || !acting || player === play.player) return false
  if (!cancellers(ctx, player, play, true).some((id) => namesPlay(id, play))) return false
  return empiresNear(ctx, acting, Object.values(g.empires).filter((e) => e.owner === player)).length > 0
}

/** Who is asked about the top play: the involved players, but not the one who made it, holding a card that cancels it (or changes the event). Efficient Mines goes with a player's own mine too. */
function askFor(ctx: Ctx, involved: PlayerId[], plays: ReactionPlay[]): PlayerId[] {
  const top = plays[plays.length - 1]
  const raises = (p: PlayerId) => plays.length === 1 && modifiers(ctx, p, top, true).some((id) => modifierOf(id) === 'efficientMines')
  const may = playerOrder(ctx).filter((p) => involved.includes(p) || neighbourCancels(ctx, p, top))
  return may.filter((p) => raises(p) || (p !== top.player && (cancellers(ctx, p, top, true).length > 0 || (plays.length === 1 && modifiers(ctx, p, top, true).length > 0))))
}

/** Whether any other player holds a card that could cancel or change this card's event, or the player Efficient Mines for their own mine: a plan sends an event like that rather than planning past it (hotseat, where every hand is on the table anyway). */
export function reactionPossible(g: LooseGame, player: PlayerId, cardId: number, artefact = false): boolean {
  if (!g.reactions || cardId < CE_ID_BASE) return false
  const play = { cardId, ...(artefact ? { artefact: { empireId: '' } } : {}) } as ReactionPlay
  return Object.values(g.players).some((p) => p.hand.some((id) => id != null && (p.id !== player ? cancelsPlay(id, play) || modifiesPlay(g, id, play) : modifierOf(id) === 'efficientMines' && modifiesPlay(g, id, play))))
}

const tryRng = { next: () => 0, int: (min: number) => min, pick: <T>(items: readonly T[]) => items[0], shuffle: <T>(items: readonly T[]) => [...items] }

/** Try a play first on a copy, so one the rules refuse fails now. */
export function tryOut(ctx: Ctx, trial: (ctx: Ctx) => void): void {
  try {
    trial({ ...ctx, g: cloneGame(ctx.g), rng: tryRng as unknown as Ctx['rng'] })
  } catch (err) {
    if (err instanceof RuleError) throw err
  }
}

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
  const asked = askFor(ctx, involved, [play])
  if (!asked.length) return false
  tryOut(ctx, trial)
  g.reaction = { plays: [play], involved, asked }
  say(ctx, `${playName(play)}: ${asked.map((p) => playerName(ctx, p)).join(', ')} may react.`)
  return true
}

/**
 * REACT: the asked player cancels the top play with a card from their hand,
 * changes the event at the bottom (Blowback with a new `target`/`choice`,
 * Intervention with the card to substitute as `choice`, Efficient Mines as it
 * is), or passes (no card).
 */
export function react(ctx: Ctx, player: PlayerId, cardId: number | undefined, run: ReactionRun, target?: string, choice?: string): void {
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
    if (!mayAnswerWith(r, player, cardId)) fail(`${cardById(cardId).event.name} is for the players involved: from here only a card that names ${playName(top)} cancels it.`)
    const modify = !cancelsPlay(cardId, top) && r.plays.length === 1 && modifiesPlay(g, cardId, top) ? modifierOf(cardId) : null
    if (!modify && !cancelsPlay(cardId, top)) fail(`${cardById(cardId).event.name} can’t ${r.plays.length === 1 && modifierOf(cardId) ? 'answer' : 'cancel'} ${playName(top)}.`)
    let play: ReactionPlay
    if (modify === 'blowback') {
      if (!target) fail('Blowback: choose the new target.')
      const changed: ReactionPlay = { ...top, target, ...(choice ? { choice } : {}) }
      if (!choice) delete changed.choice
      tryPlay(ctx, run, changed)
      play = { player, cardId, target, ...(choice ? { choice } : {}), moment: top.moment, acting: top.acting, marker: top.marker, kind: 'blowback' }
    } else if (modify === 'intervention') {
      const sub = choice ? Number(choice) : cardId
      if (sub !== cardId && (!hand.includes(sub) || !Number.isFinite(sub))) fail('Intervention: substitute a card from your hand, or this one.')
      play = { player, cardId, choice: String(sub), moment: top.moment, acting: top.acting, marker: top.marker, kind: 'intervention' }
    } else if (modify === 'efficientMines') play = { player, cardId, moment: top.moment, acting: top.acting, marker: top.marker, kind: 'efficientMines' }
    else play = { player, cardId, target: undefined, moment: top.moment, acting: top.acting, marker: top.marker, ...(g.moreReactions ? { kind: 'cancel' as const } : {}) }
    hand.splice(hand.indexOf(cardId), 1)
    g.discard.push(cardId)
    const aim = play.target ? (g.empires[play.target]?.name ?? (g.players[play.target] ? playerName(ctx, play.target) : play.target)) : null
    chronicle(ctx, {
      kind: 'event',
      text:
        modify === 'blowback'
          ? `${playerName(ctx, player)} played Blowback to take over ${playName(top)}${aim ? ` and turn it on ${aim}` : ''}.`
          : modify === 'intervention'
            ? `${playerName(ctx, player)} played Intervention to put ${Number(play.choice) === cardId ? 'it' : 'a card of their own'} in place of the card ${playName(top)} picks.`
            : modify === 'efficientMines'
              ? `${playerName(ctx, player)} played Efficient Mines to make ${playName(top)} richer.`
              : `${playerName(ctx, player)} played ${cardById(cardId).event.name} to cancel ${playName(top)}.`,
      players: [player],
      data: { cardId, event: cardById(cardId).event.name, ...(play.target ? { newTarget: play.target } : {}), ...(modify ? { changes: top.cardId } : { cancels: top.cardId }), implemented: true },
    })
    r.plays.push(play)
    // A neighbour who answered is part of it from now on, and may defend their card.
    if (!r.involved.includes(player)) r.involved = [...r.involved, player]
    r.asked = askFor(ctx, r.involved, r.plays)
  }
  if (r.asked.length) return
  resolve(ctx, run)
}

/** Try a changed play on a copy of the game, so one the rules refuse fails now. */
function tryPlay(ctx: Ctx, run: ReactionRun, play: ReactionPlay): void {
  try {
    run({ ...ctx, g: cloneGame(ctx.g), rng: tryRng as unknown as Ctx['rng'] }, play, true)
  } catch (err) {
    if (err instanceof RuleError) throw err
  }
}

/**
 * Everyone asked has passed: from the top, each standing cancel stops the
 * play below it (a Blowback, Intervention or Efficient Mines changes the event rather than
 * stopping it); the event runs if it still stands, changed by the answers
 * to it that stand.
 */
function resolve(ctx: Ctx, run: ReactionRun): void {
  const g = ctx.g
  const plays = g.reaction!.plays
  delete g.reaction
  const stands = plays.map(() => true)
  for (let i = plays.length - 1; i > 0; i--) {
    const cancel = !plays[i].kind || plays[i].kind === 'cancel'
    if (cancel && stands[i]) say(ctx, `${cardById(plays[i].cardId).event.name} cancels ${playName(plays[i - 1])}.`)
    stands[i - 1] = cancel ? !stands[i] : true
  }
  let base = plays[0]
  for (let i = 1; i < plays.length; i++) {
    const p = plays[i]
    if (!stands[i] || !stands[0]) continue
    if (p.kind === 'blowback') {
      base = { ...base, target: p.target }
      if (p.choice) base.choice = p.choice
      else delete base.choice
    }
    if (p.kind === 'efficientMines') base = { ...base, richer: true }
    if (p.kind === 'intervention') g.intervention = { cardId: Number(p.choice), player: p.player }
  }
  recordBattleReactions(ctx, plays, stands, base)
  try {
    run(ctx, base, stands[0])
  } finally {
    delete g.intervention
  }
}
