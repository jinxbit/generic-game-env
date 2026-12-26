// A player leaves the game while three or more play (CONCEDE), from rules
// version 24 (`GameData.tidyEnds`, RULES.md AMBIG-36). Their empires are
// discarded (09.002) and the game goes on for the others from wherever it was:
//
//   1. what only they were asked is answered for them, the plainest way (they
//      pass on a card, keep the card they drew, settle a trade already won
//      without a gift), while their empires are still there to be acted on;
//   2. their empires and face-down markers go;
//   3. the step the game was at is freed of them. Their own action is broken
//      off; in someone else's, only their part of it is.
//
// Before version 24 (rules.ts `eliminate`) a leaver the game was waiting for
// often ended it for everyone, and one who left before bidding stopped it.

import type { PlayerId } from '../types.ts'
import { answerForLeaver, settleChoices } from './artefactChoices.ts'
import { playerName, say, type Ctx } from './context.ts'
import { answerNineLives } from './cardEventsReact.ts'
import { leaveConflicts } from './conflict.ts'
import { presentIn, removeUnit, unitsOf } from './query.ts'
import { leaveSetup } from './setup.ts'
import { leaveTrade, tradeSettle } from './trade.ts'
import { abandonAction, leaveTurn, type LeaverSeat } from './turn.ts'
import { discardEmpire } from './upkeep.ts'

/** How rules.ts answers for a player: a reaction, and a card window. */
export interface LeaveAnswers {
  passReaction(ctx: Ctx, player: PlayerId): void
  passWindow(ctx: Ctx, player: PlayerId): void
}

/** Whether the action under way is this player's. */
function acting(ctx: Ctx, player: PlayerId): boolean {
  const { step, window, markers } = ctx.g
  if (window?.marker && markers.find((m) => m.id === window.marker)?.owner === player) return true
  return 'marker' in step && step.player === player
}

/** Answers one thing only this player is asked, in their place. Returns whether there was one. */
function answerFor(ctx: Ctx, player: PlayerId, answers: LeaveAnswers): boolean {
  const g = ctx.g
  // An event on them, or theirs, is settled before they go: nobody else adds a card to it.
  if (g.reaction?.involved.includes(player)) {
    answers.passReaction(ctx, g.reaction.asked[0])
    return true
  }
  if (g.nineLives?.player === player) {
    answerNineLives(ctx, player, false)
    return true
  }
  if (g.plague?.chooser === player) {
    delete g.plague
    say(ctx, 'The plague dies out.')
    return true
  }
  if (answerForLeaver(ctx, player)) return true
  if (g.reaction || g.plague || g.nineLives || g.choices?.length) return false
  // A trade already decided is completed, both sides taking what they won.
  if (g.step.kind === 'trade' && g.step.trade.result && g.step.trade.settling.length) {
    const t = g.step.trade
    if ([t.empireId, t.partner].some((id) => g.empires[id]?.owner === player)) {
      tradeSettle(ctx, t.settling[0], 0, undefined, undefined)
      return true
    }
  }
  if (g.window?.asked[0] === player && !acting(ctx, player)) {
    answers.passWindow(ctx, player)
    return true
  }
  return false
}

/** Take `player` out of the game; `before` is the seating with them in it, `ctx.seats` the one without. */
export function leaveGame(ctx: Ctx, player: PlayerId, before: PlayerId[], answers: LeaveAnswers): void {
  const g = ctx.g
  const after = ctx.seats
  ctx.seats = before
  for (let guard = 0; guard < 100 && answerFor(ctx, player, answers); guard++);
  ctx.seats = after
  if (g.step.kind === 'gameOver') return

  const i = before.indexOf(player)
  const round = [...before.slice(before.indexOf(g.firstPlayer)), ...before.slice(0, before.indexOf(g.firstPlayer))]
  const seat: LeaverSeat = { next: before[(i + 1) % before.length], previous: round[round.indexOf(player) - 1] ?? null, wasFirst: g.firstPlayer === player }
  const theirAction = acting(ctx, player)

  for (const e of Object.values(g.empires)) {
    if (e.owner !== player) continue
    // Units in an area with someone else's just go: no kingdom rises in the middle of a conflict.
    for (const u of unitsOf(ctx, e.id)) if (presentIn(ctx, u.area).length > 1) removeUnit(ctx, u.id)
    discardEmpire(ctx, e, `${playerName(ctx, player)} left the game`)
  }
  // An area they contested belongs to the one empire still there.
  for (const [id, a] of Object.entries(g.areas)) {
    const there = a.heldBy ? [] : presentIn(ctx, id)
    if (there.length === 1) a.heldBy = there[0]
  }
  g.markers = g.markers.filter((m) => m.owner !== player || m.flipped)
  if (seat.wasFirst) g.firstPlayer = seat.next
  if (g.turnCards?.bribed?.player === player) delete g.turnCards.bribed
  if (g.window) {
    g.window.asked = g.window.asked.filter((p) => p !== player)
  }

  if (theirAction) return abandonAction(ctx, seat.next)
  if (g.step.kind === 'civilise' && g.step.assassination && !g.empires[g.step.assassination.targetEmpireId]) {
    const { assassin, target } = g.step.assassination
    const cards = [assassin.card, target.card].filter((c) => c !== null)
    g.table = g.table.filter((c) => !cards.includes(c))
    g.discard.push(...cards)
    delete g.step.assassination
  }
  leaveTrade(ctx)
  leaveConflicts(ctx, player)
  leaveSetup(ctx, player, before)
  leaveTurn(ctx, player, seat)
  // Questions about an empire of theirs fall away.
  settleChoices(ctx)
}
