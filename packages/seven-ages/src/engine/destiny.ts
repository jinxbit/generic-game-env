// 5. Destiny (07.001-07.004): discard unwanted cards, draw up to the hand
// limit (6), with extra draws for Philosophers and Enhanced Play that are
// discarded again after looking. Option 7 (Technology) changes the limit.

import type { ActionMarker, PlayerId } from '../types.ts'
import { fail, halve, say, type Ctx } from './context.ts'
import { addMoney, areasOf, drawInto, leaderTypeCount, specialsOf, takeFromHand } from './query.ts'
import { finishMarker } from './turn.ts'

export const HAND_LIMIT = 6

/**
 * Option 7 (07.004): with one taker of Destiny this turn it fills to 7;
 * otherwise the most advanced taker fills to 7, the non-empire Destiny marker
 * (or else the least advanced taker) to 5, everybody else 6. "Takers" are the
 * markers showing Destiny this turn (a Wild card used as Destiny isn't known
 * in advance, AMBIG-14).
 */
export function technologyLimit(ctx: Ctx, marker: ActionMarker): number {
  const takers = ctx.g.markers.filter((m) => m.face === 'destiny')
  if (takers.length <= 1) return 7
  const level = (m: ActionMarker) => (m.empireId ? ctx.g.empires[m.empireId]?.level ?? 0 : -1)
  const withEmpire = takers.filter((m) => m.empireId && ctx.g.empires[m.empireId])
  const top = Math.max(...withEmpire.map(level))
  const mostAdvanced = withEmpire.find((m) => level(m) === top)
  if (mostAdvanced?.id === marker.id) return 7
  const nonEmpire = takers.find((m) => m.empireId === null)
  const low = nonEmpire ?? [...withEmpire].sort((a, b) => level(a) - level(b))[0]
  if (low?.id === marker.id) return 5
  return HAND_LIMIT
}

export function beginDestiny(ctx: Ctx, marker: ActionMarker): void {
  const limit = ctx.opts.technology ? technologyLimit(ctx, marker) : HAND_LIMIT
  const e = marker.empireId ? ctx.g.empires[marker.empireId] : null
  const philosophers = e ? leaderTypeCount(ctx, e.id, 'philosopher') : 0
  const extra = philosophers + (ctx.opts.enhancedPlay ? 1 : 0)
  // Special (Koreans, c71): money equal to half of each undisordered city, each Korean Destiny.
  if (e && specialsOf(ctx, e).destinyCityMoney) {
    const money = areasOf(ctx, e.id).reduce((n, a) => n + (ctx.g.areas[a].disordered ? 0 : halve(ctx.g.areas[a].city)), 0)
    if (money > 0) {
      addMoney(e, money)
      say(ctx, `${e.name} receive ${money} money from their cities.`)
    }
  }
  ctx.g.step = { kind: 'destiny', marker: marker.id, player: marker.owner, limit, extra }
}

/** Discard the unwanted cards, then draw (07.001-07.003). */
export function destiny(ctx: Ctx, player: PlayerId, discard: number[]): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'destiny' || step.player !== player) fail('It is not your Destiny.')
  if (new Set(discard).size !== discard.length) fail('Discard each card once.')
  for (const c of discard) {
    takeFromHand(ctx, player, c)
    g.discard.push(c)
  }
  const hand = g.players[player].hand
  // Corrupt Administration (c72, rules version 12): 3 fewer cards drawn (min. 0).
  const corrupt = g.turnCards?.turn === g.turn && g.turnCards.markerEffects?.some((x) => x.marker === step.marker && x.effect === 'corrupt') ? 3 : 0
  const want = Math.max(0, Math.max(0, step.limit - hand.length) + step.extra - corrupt)
  const drawn = drawInto(ctx, player, want)
  say(ctx, `${ctx.names[player] ?? player} discard ${discard.length} and draw ${drawn.length} card${drawn.length === 1 ? '' : 's'}.`)
  if (hand.length > step.limit) {
    g.step = { kind: 'destinyDiscard', marker: step.marker, player, limit: step.limit }
    return
  }
  done(ctx, step.marker)
}

/** After looking at the extra cards, discard down to the limit (07.002). */
export function destinyDiscard(ctx: Ctx, player: PlayerId, discard: number[]): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'destinyDiscard' || step.player !== player) fail('You have nothing to discard now.')
  const hand = g.players[player].hand
  if (new Set(discard).size !== discard.length) fail('Discard each card once.')
  if (hand.length - discard.length !== step.limit) fail(`Discard down to exactly ${step.limit} cards.`)
  for (const c of discard) {
    takeFromHand(ctx, player, c)
    g.discard.push(c)
  }
  done(ctx, step.marker)
}

function done(ctx: Ctx, markerId: string | null): void {
  const marker = ctx.g.markers.find((m) => m.id === markerId)
  if (marker) finishMarker(ctx, marker)
}
