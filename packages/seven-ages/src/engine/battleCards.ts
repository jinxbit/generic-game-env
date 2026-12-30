// The cards played during a battle, kept on the conflict and then on its
// 'battle' chronicle event, so the result can say what each one did. A record
// only: no rule reads it, it draws no random numbers and it changes no
// outcome, so it needs no rules version. Battles fought before it existed have
// no record (view/battleCards.ts falls back to the chronicle for those).

import { CE_ID_BASE } from '../data/cards/ce/index.ts'
import { CE_EVENT_FAMILY_V12, CE_EVENT_FAMILY_V13 } from '../data/cards/ce/events.ts'
import type { BattleCard, Conflict, PlayerId, ReactionPlay } from '../types.ts'
import type { Ctx } from './context.ts'

function fighting(ctx: Ctx): Conflict | null {
  const step = ctx.g.step
  return step.kind === 'conflicts' ? (step.conflict ?? null) : null
}

/** Which side a target names: an empire's side, or undefined for the area (or anything else). */
function sideOf(c: Conflict, target: string | undefined): 'active' | 'defender' | undefined {
  return target === undefined ? undefined : target === c.active.empireId ? 'active' : target === c.defender.empireId ? 'defender' : undefined
}

/** An event card has been played while a battle is being fought: before its effect runs. */
export function recordBattleCard(ctx: Ctx, play: { player: PlayerId; cardId: number; target?: string; moment: string }): void {
  const c = fighting(ctx)
  if (!c) return
  const no = play.cardId - CE_ID_BASE
  const effect = CE_EVENT_FAMILY_V12[no] ?? CE_EVENT_FAMILY_V13[no]
  const side = sideOf(c, play.target)
  c.played = [...(c.played ?? []), { cardId: play.cardId, player: play.player, round: c.round, ...(effect ? { effect } : {}), ...(side ? { side } : {}), ...(play.moment === 'retreat' ? { onRetreat: true as const } : {}), ...(play.moment === 'lastStand' ? { afterRound: true as const } : {}) }]
}

/** The reaction window closed (engine/reactions.ts): the answers to the event, and which of the plays stood. `base` is the event as the answers left it. */
export function recordBattleReactions(ctx: Ctx, plays: ReactionPlay[], stands: boolean[], base: ReactionPlay): void {
  const c = fighting(ctx)
  if (!c?.played || plays[0].artefact) return
  const i = c.played.findLastIndex((p) => p.cardId === plays[0].cardId && p.answers === undefined)
  if (i < 0) return
  const event: BattleCard = { ...c.played[i], ...(stands[0] ? {} : { cancelled: true as const }) }
  const side = sideOf(c, base.target)
  if (side) event.side = side
  else delete event.side
  const answers = plays.slice(1).map((p, k): BattleCard => ({
    cardId: p.cardId,
    player: p.player,
    round: c.round,
    answers: plays[k].cardId,
    ...(p.kind && p.kind !== 'cancel' ? { changes: true as const } : {}),
    ...(stands[k + 1] ? {} : { cancelled: true as const }),
  }))
  c.played = [...c.played.slice(0, i), event, ...c.played.slice(i + 1), ...answers]
}

/** What the card being played says it does (its chronicle line): kept on the event whose effect is running. */
export function battleCardText(ctx: Ctx, text: string): void {
  const p = fighting(ctx)?.played?.findLast((x) => x.answers === undefined)
  if (p && p.text === undefined && !p.cancelled) p.text = text
}

/** Something a card in play on this conflict brought about. `side`: the side it was played on (absent = the area). */
export function battleCardDid(c: Conflict, effect: string, side: 'active' | 'defender' | undefined, text: string): void {
  const p = c.played?.findLast((x) => x.effect === effect && x.side === side && !x.cancelled)
  if (p) p.did = [...(p.did ?? []), text]
}
