// "Immediately before acting" powers (option 16): Christianity (02.005),
// Buddhism (02.006), the Oracle (02.007), Satellites (02.008) and Socialist
// Populists (02.009). Mars landing's +1 glory needs no choice and is applied
// in turn.ts. When an empire has any of these, its action opens with a
// `preAction` step; the player uses each power at most once and then goes on.

import type { AreaId, Empire, EmpireId, PlayerId, UnitId } from '../types.ts'
import { areaName, fail, list, playerName, power as chroniclePower, type Ctx } from './context.ts'
import { isLand } from './map.ts'
import { mayEnter, mayVacate } from './manoeuvre.ts'
import { areasOf, controller, disorder, drawCheck, empiresOf, hasEffect, immuneToReligion, inRangeFrom, ix, leadersIn, religionsOf, stackOf, unitsIn, unitsOf, UNIT_TYPE } from './query.ts'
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
  if (hasEffect(ctx, e.id, 'socialism') && (ctx.g.printedArtefacts || !used.includes('populistCalm')) && mine.some((a) => ctx.g.areas[a].disordered && leadersIn(ctx, a, e.id).some((l) => l.types.includes('populist')))) out.push('populistCalm')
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
        // The convert comes before an action, outside any Manoeuvre, and spends no points: a unit
        // moves with its full allowance, not what it has left from the empire's last Manoeuvre.
        const movers = unitsIn(ctx, a, e.id).filter((u) => mayEnter(ctx, e, { ...u, mp: 0 }, a, n) === null)
        // It can't vacate an area it couldn't normally vacate (keep 1 non-aircraft unit in a land area).
        const keep = isLand(m, a) && !(ctx.g.printedArtefacts && mayVacate(ctx, e)) ? 1 : 0
        const nonAir = unitsIn(ctx, a, e.id).filter((u) => UNIT_TYPE[u.type].cls !== 'aircraft').length
        if (movers.length && nonAir - 1 >= keep) convert.push({ area: n, units: movers.map((u) => u.id) })
      } else if (c !== e.id && !religionsOf(ctx.g.empires[c]).includes('christianity') && !immuneToReligion(ctx, c) && !ctx.g.areas[n].disordered) {
        dis.add(n)
      }
    }
  }
  return { convert, disorder: [...dis] }
}

type SpiedStack = { area: AreaId; empireId: EmpireId }

/** The stacks of a player Satellites may look at (02.008): one entry per area an empire of theirs has units in. */
export function satelliteStacks(ctx: Ctx, target: PlayerId): SpiedStack[] {
  const out: SpiedStack[] = []
  for (const x of empiresOf(ctx, target)) for (const area of new Set(unitsOf(ctx, x.id).filter((u) => !u.aboard).map((u) => u.area))) out.push({ area, empireId: x.id })
  return out
}

/** The stacks asked for, checked: the player's, each once. */
function spiedStacks(ctx: Ctx, target: PlayerId, asked: SpiedStack[]): SpiedStack[] {
  const theirs = satelliteStacks(ctx, target)
  const same = (a: SpiedStack, b: SpiedStack) => a.area === b.area && a.empireId === b.empireId
  if (!Array.isArray(asked) || asked.some((s, i) => !theirs.some((x) => same(x, s)) || asked.findIndex((x) => same(x, s)) !== i)) fail(`Choose stacks of ${playerName(ctx, target)}’s units, each once.`)
  return asked.map(({ area, empireId }) => ({ area, empireId }))
}

export function oracleTargets(ctx: Ctx, e: Empire): PlayerId[] {
  const oracle = Object.entries(ctx.g.areas).find(([, a]) => a.artefacts.some((mk) => mk.id === 'oracle' && mk.empireId === e.id))?.[0]
  if (!oracle) return []
  return ctx.seats.filter((p) => p !== e.owner && empiresOf(ctx, p).some((x) => inRangeFrom(ctx, e, oracle, areasOf(ctx, x.id))))
}

export function preAction(ctx: Ctx, player: PlayerId, power: PrePower | 'none', args: { area?: AreaId; unitId?: UnitId; target?: PlayerId; cards?: number; stacks?: SpiedStack[] }): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'preAction' || step.player !== player) fail('There is nothing to do before this action.')
  const marker = g.markers.find((m) => m.id === step.marker)!
  const e = g.empires[marker.empireId!]
  if (power === 'none') return runAction(ctx, marker, step.action)
  if (!availablePreActions(ctx, e, step.used).includes(power)) fail('That power is not available now.')
  const m = ix(ctx)
  /** The chronicle's entry for this use, with the marker acted on: an empire may take the same action twice in a turn (Time Wrinkle, an action taken again). */
  const tell = (id: PrePower, event: Parameters<typeof chroniclePower>[2]) => chroniclePower(ctx, id, { ...event, data: { ...event.data, marker: marker.id } })
  switch (power) {
    case 'christianityConvert': {
      // One entry per area the unit may come from: several of the empire's areas can border the same neutral one.
      const t = christianityTargets(ctx, e).convert.find((c) => c.area === args.area && c.units.includes(args.unitId ?? ''))
      if (!t || !args.unitId) fail('Move one adjacent unit into a neutral land area.')
      const kingdoms = unitsIn(ctx, t.area, 'kingdom')
      /** The card its kingdom was tested with, when it has one. */
      let picked: number | null = null
      if (kingdoms.length && ctx.opts.neutralKingdoms) {
        // Converting a kingdom needs a card ≥ the number of kingdom units (02.005).
        const pick = drawCheck(ctx)
        picked = pick
        if (pick < kingdoms.length) {
          tell('christianityConvert', { text: `Christianity: the ${e.name} send missionaries to ${m.area.get(t.area)!.name}, but its kingdom resists conversion (picked ${pick}, needed ${kingdoms.length}).`, players: [player], empires: [e.id], areas: [t.area], data: { outcome: 'resisted', pick, kingdomUnits: kingdoms.length } })
          step.used.push('christianity')
          // Nothing is left to do before the action (from rules version 53): it goes on.
          if (g.printedFaiths) break
          return
        }
        for (const k of kingdoms) delete g.units[k.id]
      }
      const u = g.units[args.unitId]
      const from = u.area
      u.area = t.area
      g.areas[t.area].heldBy = e.id
      const won = kingdoms.length && ctx.opts.neutralKingdoms ? kingdoms.length : 0
      tell('christianityConvert', {
        text: `Christianity: the ${e.name} convert ${m.area.get(t.area)!.name}${won ? `, winning over its kingdom (${won} unit${won === 1 ? '' : 's'}; picked ${picked}, needed ${won})` : ''}; their ${UNIT_TYPE[u.type]?.name ?? u.type} goes in from ${m.area.get(from)!.name}.`,
        players: [player],
        empires: [e.id],
        areas: [t.area, from],
        data: { outcome: 'converted', unitType: u.type, from, kingdomUnits: won, ...(picked === null ? {} : { pick: picked }) },
      })
      step.used.push('christianity')
      break
    }
    case 'christianityDisorder': {
      if (!args.area || !christianityTargets(ctx, e).disorder.includes(args.area)) fail('Choose an adjacent land area of a non-Christian empire.')
      const victim = controller(ctx, args.area)
      const victimName = victim && victim !== 'kingdom' ? g.empires[victim]?.name : null
      const hit = disorder(ctx, args.area, `${e.name} spark religious conflict`)
      tell('christianityDisorder', { text: `Christianity: the ${e.name} spark religious conflict in ${m.area.get(args.area)!.name}${victimName ? ` of the ${victimName}` : ''}${hit ? ', which falls into disorder' : ', but it holds'}.`, players: [player], empires: [e.id, ...(victim && victim !== 'kingdom' ? [victim] : [])], areas: [args.area], data: { disordered: hit } })
      step.used.push('christianity')
      break
    }
    case 'buddhismCalm':
    case 'populistCalm': {
      const a = args.area
      if (!a || controller(ctx, a) !== e.id || !g.areas[a].disordered) fail('Choose one of your disordered areas.')
      if (power === 'populistCalm' && !leadersIn(ctx, a, e.id).some((l) => l.types.includes('populist'))) fail('A Populist must be in that area.')
      g.areas[a].disordered = false
      const populist = power === 'populistCalm' ? leadersIn(ctx, a, e.id).find((l) => l.types.includes('populist')) : undefined
      tell(power, { text: `${populist ? `${populist.name}, a Populist,` : 'Buddhism'} returns order to ${m.area.get(a)!.name} of the ${e.name}.`, players: [player], empires: [e.id], areas: [a], data: populist ? { leader: populist.name } : {} })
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
        tell('oracle', { text: `The Oracle of the ${e.name} reveals ${playerName(ctx, args.target)}'s plans, and ${playerName(ctx, player)} keeps one of their cards (a capital of theirs is in disorder).`, players: [player, args.target], empires: [e.id], data: { target: args.target, tookCard: true } })
      } else tell('oracle', { text: `The Oracle of the ${e.name} reveals ${playerName(ctx, args.target)}'s plans to ${playerName(ctx, player)}.`, players: [player, args.target], empires: [e.id], data: { target: args.target, tookCard: false } })
      step.used.push('oracle')
      break
    }
    case 'satellites': {
      if (!args.target || args.target === player || !g.players[args.target]) fail('Choose another player to spy on.')
      const stacks = g.printedArtefacts ? spiedStacks(ctx, args.target, args.stacks ?? []) : []
      if (stacks.length > e.money) fail(`Each stack costs 1 money: the ${e.name} have ${e.money}.`)
      if (g.printedArtefacts && (args.cards ?? 0) + stacks.length < 1) fail('Choose a card or a stack of units to look at.')
      const n = Math.max(0, Math.min(args.cards ?? 0, e.money - stacks.length))
      const hand = [...g.players[args.target].hand]
      const seen = ctx.rng.shuffle(hand).slice(0, n)
      const cost = seen.length + stacks.length
      e.money -= cost
      g.peeks.push({ player, target: args.target, cards: seen, turn: g.turn, source: 'Satellites', ...(stacks.length ? { stacks: stacks.map((s) => ({ ...s, types: stackOf(g, s.area, s.empireId).map((u) => u.type) })) } : {}) })
      const units = stacks.length ? `${seen.length ? ' and' : ''} ${playerName(ctx, args.target)}'s units in ${list(stacks.map((s) => areaName(ctx, s.area)))}` : ''
      tell('satellites', { text: `Satellites of the ${e.name} spy on${seen.length || !stacks.length ? ` ${seen.length} of ${playerName(ctx, args.target)}'s cards` : ''}${units} (for ${cost} money).`, players: [player, args.target], empires: [e.id], data: { target: args.target, cards: seen.length, ...(stacks.length ? { stacks: stacks.length } : {}) } })
      step.used.push('satellites')
      break
    }
  }
  if (availablePreActions(ctx, e, step.used).length === 0) runAction(ctx, marker, step.action)
}

