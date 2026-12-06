// "Immediately before acting" powers (option 16): Christianity (02.005),
// Buddhism (02.006), the Oracle (02.007), Satellites (02.008) and Socialist
// Populists (02.009). Mars landing's +1 glory needs no choice and is applied
// in turn.ts. When an empire has any of these, its action opens with a
// `preAction` step; the player uses each power at most once and then goes on.

import type { AreaId, Empire, PlayerId, UnitId } from '../types.ts'
import { fail, playerName, say, type Ctx } from './context.ts'
import { isLand } from './map.ts'
import { mayEnter } from './manoeuvre.ts'
import { areasOf, controller, disorder, drawCheck, empiresOf, hasEffect, immuneToReligion, inRangeFrom, ix, leadersIn, religionsOf, unitsIn, UNIT_TYPE } from './query.ts'
import { runAction } from './turn.ts'

export type PrePower = 'christianityConvert' | 'christianityDisorder' | 'buddhismCalm' | 'populistCalm' | 'oracle' | 'satellites'

export function availablePreActions(ctx: Ctx, e: Empire, used: string[]): PrePower[] {
  const out: PrePower[] = []
  if (!ctx.opts.artefactEffects) return out
  const mine = areasOf(ctx, e.id)
  if (hasEffect(ctx, e.id, 'christianity') && !used.includes('christianity')) {
    if (christianityTargets(ctx, e).convert.length) out.push('christianityConvert')
    if (christianityTargets(ctx, e).disorder.length) out.push('christianityDisorder')
  }
  if (hasEffect(ctx, e.id, 'buddhism') && !used.includes('buddhismCalm') && mine.some((a) => ctx.g.areas[a].disordered)) out.push('buddhismCalm')
  if (hasEffect(ctx, e.id, 'socialism') && !used.includes('populistCalm') && mine.some((a) => ctx.g.areas[a].disordered && leadersIn(ctx, a, e.id).some((l) => l.types.includes('populist')))) out.push('populistCalm')
  if (hasEffect(ctx, e.id, 'oracle') && !used.includes('oracle') && oracleTargets(ctx, e).length) out.push('oracle')
  if (hasEffect(ctx, e.id, 'satellites') && !used.includes('satellites') && e.money > 0) out.push('satellites')
  return out
}

export function christianityTargets(ctx: Ctx, e: Empire): { convert: { area: AreaId; units: UnitId[] }[]; disorder: AreaId[] } {
  const m = ix(ctx)
  const convert: { area: AreaId; units: UnitId[] }[] = []
  const dis = new Set<AreaId>()
  for (const a of areasOf(ctx, e.id)) {
    for (const n of m.neighbours.get(a) ?? []) {
      if (!isLand(m, n)) continue
      const c = controller(ctx, n)
      if (c === null || c === 'kingdom') {
        const movers = unitsIn(ctx, a, e.id).filter((u) => mayEnter(ctx, e, u, a, n) === null)
        // It can't vacate an area it couldn't normally vacate (keep 1 non-aircraft unit in a land area).
        const keep = isLand(m, a) ? 1 : 0
        const nonAir = unitsIn(ctx, a, e.id).filter((u) => UNIT_TYPE[u.type].cls !== 'aircraft').length
        if (movers.length && nonAir - 1 >= keep) convert.push({ area: n, units: movers.map((u) => u.id) })
      } else if (c !== e.id && !religionsOf(ctx.g.empires[c]).includes('christianity') && !immuneToReligion(ctx, c) && !ctx.g.areas[n].disordered) {
        dis.add(n)
      }
    }
  }
  return { convert, disorder: [...dis] }
}

export function oracleTargets(ctx: Ctx, e: Empire): PlayerId[] {
  const oracle = Object.entries(ctx.g.areas).find(([, a]) => a.artefacts.some((mk) => mk.id === 'oracle' && mk.empireId === e.id))?.[0]
  if (!oracle) return []
  return ctx.seats.filter((p) => p !== e.owner && empiresOf(ctx, p).some((x) => inRangeFrom(ctx, e, oracle, areasOf(ctx, x.id))))
}

export function preAction(ctx: Ctx, player: PlayerId, power: PrePower | 'none', args: { area?: AreaId; unitId?: UnitId; target?: PlayerId; cards?: number }): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'preAction' || step.player !== player) fail('There is nothing to do before this action.')
  const marker = g.markers.find((m) => m.id === step.marker)!
  const e = g.empires[marker.empireId!]
  if (power === 'none') return runAction(ctx, marker, step.action)
  if (!availablePreActions(ctx, e, step.used).includes(power)) fail('That power is not available now.')
  const m = ix(ctx)
  switch (power) {
    case 'christianityConvert': {
      const t = christianityTargets(ctx, e).convert.find((c) => c.area === args.area)
      if (!t || !args.unitId || !t.units.includes(args.unitId)) fail('Move one adjacent unit into a neutral land area.')
      const kingdoms = unitsIn(ctx, t.area, 'kingdom')
      if (kingdoms.length && ctx.opts.neutralKingdoms) {
        // Converting a kingdom needs a card ≥ the number of kingdom units (02.005).
        const pick = drawCheck(ctx)
        if (pick < kingdoms.length) {
          say(ctx, `The kingdom of ${m.area.get(t.area)!.name} resists conversion (picked ${pick}).`)
          step.used.push('christianity')
          return
        }
        for (const k of kingdoms) delete g.units[k.id]
      }
      const u = g.units[args.unitId]
      u.area = t.area
      g.areas[t.area].heldBy = e.id
      say(ctx, `${e.name} missionaries convert ${m.area.get(t.area)!.name}.`)
      step.used.push('christianity')
      break
    }
    case 'christianityDisorder': {
      if (!args.area || !christianityTargets(ctx, e).disorder.includes(args.area)) fail('Choose an adjacent land area of a non-Christian empire.')
      disorder(ctx, args.area, `${e.name} spark religious conflict`)
      step.used.push('christianity')
      break
    }
    case 'buddhismCalm':
    case 'populistCalm': {
      const a = args.area
      if (!a || controller(ctx, a) !== e.id || !g.areas[a].disordered) fail('Choose one of your disordered areas.')
      if (power === 'populistCalm' && !leadersIn(ctx, a, e.id).some((l) => l.types.includes('populist'))) fail('A Populist must be in that area.')
      g.areas[a].disordered = false
      say(ctx, `Order returns to ${m.area.get(a)!.name}.`)
      step.used.push(power)
      break
    }
    case 'oracle': {
      if (!args.target || !oracleTargets(ctx, e).includes(args.target)) fail('Choose a player with an empire within Range of the Oracle.')
      const hand = g.players[args.target].hand
      g.peeks.push({ player, target: args.target, cards: [...hand], turn: g.turn, source: 'Oracle' })
      const disorderedCapital = empiresOf(ctx, args.target).some((x) => x.capital && g.areas[x.capital].disordered && inRangeFrom(ctx, e, Object.entries(g.areas).find(([, a]) => a.artefacts.some((mk) => mk.id === 'oracle' && mk.empireId === e.id))![0], areasOf(ctx, x.id)))
      if (disorderedCapital && hand.length) {
        const taken = ctx.rng.pick(hand)
        g.players[args.target].hand = hand.filter((c, i) => c !== taken || hand.indexOf(taken) !== i)
        g.players[player].hand.push(taken)
        say(ctx, `The Oracle reveals ${playerName(ctx, args.target)}'s plans, and ${playerName(ctx, player)} keeps one of their cards.`)
      } else say(ctx, `The Oracle reveals ${playerName(ctx, args.target)}'s plans to ${playerName(ctx, player)}.`)
      step.used.push('oracle')
      break
    }
    case 'satellites': {
      const n = Math.max(0, Math.min(args.cards ?? 0, e.money))
      if (!args.target || args.target === player || !g.players[args.target]) fail('Choose another player to spy on.')
      const hand = [...g.players[args.target].hand]
      const seen = ctx.rng.shuffle(hand).slice(0, n)
      e.money -= seen.length
      g.peeks.push({ player, target: args.target, cards: seen, turn: g.turn, source: 'Satellites' })
      say(ctx, `${e.name} satellites spy on ${seen.length} of ${playerName(ctx, args.target)}'s cards.`)
      step.used.push('satellites')
      break
    }
  }
  if (availablePreActions(ctx, e, step.used).length === 0) runAction(ctx, marker, step.action)
}

