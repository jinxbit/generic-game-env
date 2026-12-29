// Moments other players may play a card at (rules version 12, hotseat rooms:
// GameData.moreReactions). Lior (2026-12-11): when a player may react, ask
// them at that point, but only the players involved in the action, and only
// those holding a card that could be played now.
//
// A window opens at the start of an action (Production, Manoeuvre, Trade) and
// at the other moments the cards name. The involved players holding a card
// whose event can be played at that moment (CeEventEffect.at), and who
// haven't switched its 'effect' part off, for good or outside their own
// actions (engine/reactions.ts), are asked in
// seat order from the First player (02.002). Each plays an event (PLAY_EVENT,
// which can itself be cancelled: engine/reactions.ts) or passes (PASS_WINDOW).
// When all have passed, the action carries on where it stopped (`resume`).
//
// "Involved" for the start of an action (RULES.md AMBIG-22): the acting
// empire's owner and the owners of the empires within its Range (08.009's
// reach for events), so a card that hurts the actor (Drought, Lost!) can be
// played by a neighbour.

import { CE_ID_BASE } from '../data/cards/ce/index.ts'
import type { ActionMarker, Empire, PlayerId, WindowMoment } from '../types.ts'
import { onlyHelpsMover } from './cardEvents.ts'
import { ceEventEffect } from './events.ts'
import { fail, playerName, playerOrder, say, type Ctx } from './context.ts'
import { empiresInRange } from './query.ts'
import { turnOf, unasked } from './reactions.ts'
import { reserveHolders } from './cardEventsReact.ts'

/** The players a window at the start of an empire's action involves: its owner, and the owners of empires within its Range. */
export function involvedInAction(ctx: Ctx, e: Empire): PlayerId[] {
  const out = new Set<PlayerId>([e.owner])
  for (const other of empiresInRange(ctx, e, Object.values(ctx.g.empires).filter((x) => x.owner !== e.owner))) out.add(other.owner)
  return playerOrder(ctx).filter((p) => out.has(p))
}

/**
 * The cards in a player's hand that could be played at this moment (and that
 * they still want to be asked about). `acting`: the empire whose action it is;
 * from rules version 40 a card that could only help its Manoeuvre asks nobody
 * but its owner, who plays it while planning (RULES.md AMBIG-50). `marker`:
 * the marker acting, which says whose turn it is.
 */
export function windowCards(ctx: Ctx, player: PlayerId, moment: WindowMoment, acting: Empire | null = null, marker: string | null = ctx.g.window?.marker ?? null): number[] {
  const turn = turnOf(ctx.g, marker, acting?.id)
  return (ctx.g.players[player]?.hand ?? []).filter((id) => {
    if (id == null || id < CE_ID_BASE || unasked(ctx.g, player, id, 'effect', turn)) return false
    // The card of the empire being started isn't one to play as an event too: the English carry Shooting Star (rules version 56).
    if (ctx.g.printedSpecials && ctx.g.step.kind === 'startEmpire' && ctx.g.step.picked?.cardId === id) return false
    const effect = ceEventEffect(ctx.g, id)
    // The two sides of a trade play these while choosing the card they put up (rules version 62): no question before that.
    if (effect?.onTrade && moment === 'tradeBegun' && ctx.g.step.kind === 'trade' && ctx.g.step.trade.waiting.includes(player)) return false
    return Boolean(effect?.at.includes(moment)) && !onlyHelpsMover(ctx, effect!, player, moment, acting) && (!effect!.can || effect!.can(ctx, player, moment, acting))
  })
}

/**
 * Open a window at this moment if an involved player could play a card in
 * it. Returns whether it opened: the caller then stops, and `resumeWindow`
 * carries on once everyone has passed. `planner`: the player who plays their
 * cards while planning the action instead, so is not asked (rules version 32).
 */
export function openWindow(ctx: Ctx, moment: WindowMoment, marker: ActionMarker | null, e: Empire | null, involved: PlayerId[], planner: PlayerId | null = null): boolean {
  const g = ctx.g
  if (!g.moreReactions) return false
  // Secret Mobilisation (rules version 13): whoever has units in reserve is asked at the start of every Manoeuvre.
  const holders = moment === 'manoeuvreStart' && g.deepReactions ? reserveHolders(ctx).filter((p) => p !== planner) : []
  const everyone = holders.length ? playerOrder(ctx).filter((p) => involved.includes(p) || holders.includes(p)) : involved
  const asked = everyone.filter((p) => windowCards(ctx, p, moment, e, marker?.id ?? null).length > 0 || holders.includes(p))
  if (!asked.length) return false
  g.window = { moment, marker: marker?.id ?? null, empireId: e?.id ?? null, asked, played: [] }
  say(ctx, `${asked.map((p) => playerName(ctx, p)).join(', ')} may play a card now.`)
  return true
}

/** PASS_WINDOW: the asked player plays nothing (more) at this moment; once everyone has, the action carries on. */
export function passWindow(ctx: Ctx, player: PlayerId, resume: (ctx: Ctx, w: NonNullable<Ctx['g']['window']>) => void): void {
  const w = ctx.g.window
  if (!w) fail('There is nothing to pass on.')
  if (w.asked[0] !== player) fail(`Waiting for ${playerName(ctx, w.asked[0])}.`)
  w.asked.shift()
  // Someone may have gained or lost cards meanwhile: drop those with nothing left to play.
  const holders = w.moment === 'manoeuvreStart' && ctx.g.deepReactions ? reserveHolders(ctx) : []
  const acting = w.empireId ? ctx.g.empires[w.empireId] ?? null : null
  w.asked = w.asked.filter((p) => windowCards(ctx, p, w.moment, acting, w.marker).length > 0 || holders.includes(p))
  if (w.asked.length) return
  delete ctx.g.window
  resume(ctx, w)
}
