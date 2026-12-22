// Rules version 25 (GameData.exactCards, RULES.md AMBIG-37): Totaler Krieg,
// Kamikaze and Treason! count in a quick conflict (Option 13) as in a full
// one, and Infiltration offers only an event that could be played now.

import { createRandom } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { CE_CARDS, CE_ID_BASE } from '../data/cards/ce/index.ts'
import { PRINTED_CARDS } from '../data/cards/ce/printed.ts'
import { firstLevelOf } from '../data/progress.ts'
import { commit, resumeConflict, startConflicts } from '../engine/conflict.ts'
import type { Ctx } from '../engine/context.ts'
import { windowCards } from '../engine/windows.ts'
import { contextFor, gameDefinition, gameDefinitionV24 } from '../rules.ts'
import { newGame } from '../testing.ts'
import type { Empire } from '../types.ts'

const card = (no: number) => CE_ID_BASE + no
const INFILTRATION = 104
const CRACK_TRADER = 98

function world(exact: boolean): Ctx {
  const s = newGame({ players: 3, playMode: 'hotseat', options: { map: 'ce', cardSets: ['ce'], quickConflict: true } })
  const ctx = contextFor(s, createRandom('exact', 1))
  for (const p of Object.values(ctx.g.players)) p.hand = []
  ctx.g.firstPlayer = 'p1'
  if (!exact) delete ctx.g.exactCards
  return ctx
}

function raise(ctx: Ctx, no: number, owner: string, area: string, units: string[]): Empire {
  const id = `e${no}`
  const e: Empire = {
    id, cardId: card(no), owner, counterSet: owner === 'p2' ? 'blue-dark' : 'red-dark',
    name: CE_CARDS.find((c) => c.id === card(no))!.empire.name, level: firstLevelOf(2), money: 10,
    capital: null, homeland: area, elites: 0, cardArtefacts: [], plusGo: 0, plusGoUsedTurn: 0,
    noCavalry: false, noShips: false, usedWildTurn: 0, tradedTurn: 0, startedTurn: 0, startAge: 2, lostAreaTurn: 0,
    defendedAgainst: [], renouncedReligions: [], passed49At: null,
  }
  ctx.g.empires[id] = e
  ctx.g.areas[area].heldBy = id
  units.forEach((type, i) => { ctx.g.units[`${id}-${i}`] = { id: `${id}-${i}`, empireId: id, type, set: e.counterSet, area, mp: 0 } })
  return e
}

interface Fight { exact?: boolean; effect?: string; side?: 'active' | 'defender'; lead: number; units?: number; attacking?: number; committed?: number; kamikaze?: boolean }

/** p1's spears attack p2's in Egypt: the same units committed, the attacker's total ahead by `lead` through elite markers. */
function fight({ exact = true, effect, side, lead, units = 4, attacking = units, committed = 2, kamikaze = false }: Fight) {
  const ctx = world(exact)
  const e = raise(ctx, 40, 'p1', 'palestine', ['spear'])
  const x = raise(ctx, 41, 'p2', 'egypt', Array(units).fill('spear'))
  // Somewhere for either side to fall back to.
  ctx.g.areas.nubia.heldBy = x.id
  ctx.g.units.back = { id: 'back', empireId: x.id, type: 'spear', set: x.counterSet, area: 'nubia', mp: 0 }
  for (let i = 0; i < attacking; i++) ctx.g.units[`a${i}`] = { id: `a${i}`, empireId: e.id, type: 'spear', set: e.counterSet, area: 'egypt', mp: 0 }
  ctx.g.markers.push({ id: 'mm', owner: 'p1', face: 'manoeuvre', empireId: e.id, flipped: true, usedAs: null })
  startConflicts(ctx, 'mm', 'p1', e, ['egypt'], 'move')
  const st = ctx.g.step
  if (st.kind !== 'conflicts' || !st.conflict) throw new Error('no conflict')
  const c = st.conflict
  if (ctx.g.window) {
    delete ctx.g.window
    resumeConflict(ctx)
  }
  expect(c.sub).toBe('commit')
  // The same card for both, and elites to set the lead (6 for the defender, so a lead of 3 isn't three times its total).
  const same = card(PRINTED_CARDS.find((p) => p.value === 4)!.no)
  c.active.card = c.defender.card = same
  if (effect) c.cards = [{ effect, ...(side ? { side } : {}) }] as typeof c.cards
  const ids = (prefix: string) => Array.from({ length: committed }, (_, i) => `${prefix}${i}`)
  x.elites = 6
  e.elites = 6 + lead
  commit(ctx, 'p1', c.prompt, ids('a'), false, false, undefined, undefined, kamikaze && side === 'active' ? { kamikaze: true } : undefined)
  commit(ctx, 'p2', c.prompt, ids('e41-'), false, false, undefined, undefined, kamikaze && side === 'defender' ? { kamikaze: true } : undefined)
  const left = (id: string, area = 'egypt') => Object.values(ctx.g.units).filter((u) => u.empireId === id && u.area === area).length
  const round = c.log[0]
  return { ctx, round, margin: round.active.total! - round.defender.total!, attackers: left(e.id), defenders: left(x.id), fled: left(x.id, 'nubia') - 1 }
}

/** The lead in elites that gives this margin in the totals (terrain helps the defender). */
const leadFor = (margin: number, more: Partial<Fight> = {}) => margin - fight({ lead: 0, ...more }).margin

describe('quick conflict with battle cards (rules version 25)', () => {
  it('is on from version 25; version 24 keeps the old way', () => {
    expect(gameDefinition.rulesVersion).toBeGreaterThanOrEqual(25)
    expect(gameDefinitionV24.rulesVersion).toBe(24)
    expect(newGame({ players: 3 }).game.exactCards).toBe(true)
  })

  it('without a card nothing changes', () => {
    for (const margin of [1, 2]) {
      const lead = leadFor(margin)
      const now = fight({ lead })
      const before = fight({ lead, exact: false })
      expect(now.margin).toBe(margin)
      // The attacker loses 1 of 4; the defender 2 committed and 1 of 2 reserves, the last one falls back.
      expect([now.attackers, now.defenders, now.fled]).toEqual([3, 0, 1])
      expect([before.attackers, before.defenders, before.fled]).toEqual([3, 0, 1])
    }
  })

  it('Totaler Krieg: won by 1 is a tie, so both lose what they committed and the attacker falls back', () => {
    const lead = leadFor(1)
    const now = fight({ lead, effect: 'totalerKrieg' })
    expect(now.margin).toBe(1)
    expect(now.round.loser).toBe('both')
    expect([now.attackers, now.defenders]).toEqual([0, 2])
    const before = fight({ lead, effect: 'totalerKrieg', exact: false })
    expect([before.attackers, before.defenders]).toEqual([3, 0])
  })

  it('Totaler Krieg: won by 2, the winner loses one more', () => {
    const lead = leadFor(2)
    expect(fight({ lead, effect: 'totalerKrieg' }).attackers).toBe(2)
    expect(fight({ lead, effect: 'totalerKrieg', exact: false }).attackers).toBe(3)
    expect(fight({ lead: leadFor(3), effect: 'totalerKrieg' }).attackers).toBe(3)
  })

  it('Kamikaze: the committed units are lost even when they win', () => {
    const more = { effect: 'kamikaze', side: 'active', kamikaze: true } as const
    const lead = leadFor(4, more)
    const now = fight({ lead, ...more })
    expect(now.margin).toBe(4)
    expect(now.attackers).toBe(2)
    expect(fight({ lead, ...more, exact: false }).attackers).toBe(3)
  })

  it('Kamikaze: a winner with nothing left leaves the area to the other side', () => {
    const more = { effect: 'kamikaze', side: 'active', kamikaze: true, attacking: 2 } as const
    const now = fight({ lead: leadFor(4, more), ...more })
    expect([now.attackers, now.defenders, now.fled]).toEqual([0, 2, 0])
    expect(now.ctx.g.areas.egypt.heldBy).toBe('e41')
  })

  it('Treason!: the winner gains a unit like one its opponent lost', () => {
    const lead = leadFor(4)
    const now = fight({ lead, effect: 'treason', side: 'active' })
    expect(now.attackers).toBe(4)
    expect(fight({ lead, effect: 'treason', side: 'active', exact: false }).attackers).toBe(3)
    // On the losing side it does nothing.
    expect(fight({ lead, effect: 'treason', side: 'defender' }).attackers).toBe(3)
  })
})

describe('Infiltration (rules version 25)', () => {
  function trading(exact: boolean) {
    const ctx = world(exact)
    raise(ctx, CRACK_TRADER, 'p2', 'egypt', ['spear'])
    ctx.g.players.p1.hand.push(card(INFILTRATION))
    return ctx
  }

  it('offers Crack Trader once the partner is chosen, not at the start of the Trade', () => {
    const ctx = trading(true)
    expect(windowCards(ctx, 'p1', 'tradeStart')).toEqual([])
    expect(windowCards(ctx, 'p1', 'tradeBegun')).toEqual([card(INFILTRATION)])
  })

  it('version 24 offered it at both', () => {
    expect(windowCards(trading(false), 'p1', 'tradeStart')).toEqual([card(INFILTRATION)])
  })
})
