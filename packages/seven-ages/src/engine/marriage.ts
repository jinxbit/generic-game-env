// Hapsburgs (c46, rules version 10): "During each of your actions you may
// place your marriage marker on an empire's card. It loses 3 glory if it moves
// into any Hapsburg area(s) in its next action."
//
// The marker is placed with MARRY during any action of the Hapsburgs
// themselves (once per action; placing it again moves it). It stays on the
// target until the target's next action ends: if that action moves a stack
// into (or through) an area the Hapsburgs control, the target loses the
// glory once and the marker comes off (RULES.md AMBIG-17).

import type { AreaId, Empire, EmpireId, PlayerId } from '../types.ts'
import { fail, power, type Ctx } from './context.ts'
import { claimSpecialOnce, empireGlory, specialsOf } from './query.ts'

/** The Hapsburg empire acting now, if its owner may place the marriage marker. */
function actingHapsburgs(ctx: Ctx, player: PlayerId): { e: Empire; marker: string } | null {
  const s = ctx.g.step
  if (!('empireId' in s) || !('marker' in s) || !('player' in s) || s.player !== player || !s.empireId) return null
  const e = ctx.g.empires[s.empireId as EmpireId]
  if (!e || e.owner !== player || !specialsOf(ctx, e).marriage) return null
  return { e, marker: s.marker as string }
}

/** Empires the acting Hapsburgs may place the marker on now (none if they placed it this action). */
export function marriageTargets(ctx: Ctx, player: PlayerId): EmpireId[] {
  const h = actingHapsburgs(ctx, player)
  if (!h || (h.e.specialsUsed ?? []).includes(`marriage:${h.marker}`)) return []
  return Object.keys(ctx.g.empires).filter((id) => id !== h.e.id)
}

export function marry(ctx: Ctx, player: PlayerId, target: EmpireId): void {
  const h = actingHapsburgs(ctx, player)
  if (!h) fail('Only the Hapsburgs place a marriage marker, during one of their actions.')
  if (!marriageTargets(ctx, player).includes(target)) fail('The marriage marker can go on another empire once each Hapsburg action.')
  claimSpecialOnce(h.e, `marriage:${h.marker}`)
  h.e.marriage = { target, placedIn: h.marker }
  const x = ctx.g.empires[target]
  power(ctx, 'marriage', { text: `The ${h.e.name} offer a marriage to the ${x.name}.`, empires: [h.e.id, x.id] })
}

/** A stack of `e` moved through `areas` (held by `heldBefore` before it moved) in an action (marker `marker`): a married empire entering Hapsburg lands pays. */
export function marriageMove(ctx: Ctx, e: Empire, marker: string, areas: AreaId[], heldBefore: (string | null)[]): void {
  for (const h of Object.values(ctx.g.empires)) {
    const m = h.marriage
    if (!m || m.target !== e.id || m.placedIn === marker || !specialsOf(ctx, h).marriage) continue
    if (!heldBefore.some((c) => c === h.id)) continue
    empireGlory(ctx, e, -specialsOf(ctx, h).marriage!.glory, `marrying into the ${h.name}`)
    power(ctx, 'marriagePenalty', { text: `The ${e.name} march into the lands of the ${h.name}, their would-be in-laws, and lose face.`, empires: [e.id, h.id], areas })
    delete h.marriage
  }
}

/** An action ended: the target's next action is over, so the marker comes off. */
export function marriageActionEnds(ctx: Ctx, empireId: EmpireId | null, marker: string): void {
  if (!empireId) return
  for (const h of Object.values(ctx.g.empires)) if (h.marriage && h.marriage.target === empireId && h.marriage.placedIn !== marker) delete h.marriage
}
