// CE events played at other players' moments (rules version 12, hotseat
// rooms: GameData.moreReactions), at the windows of ./windows.ts, plus a few
// own-moment ones that needed the same engine work. Readings: RULES.md
// AMBIG-22. Card numbers are the printed ones.

import type { Empire } from '../types.ts'
import { addActionEffect, ownActing, targetEmpire, type CeEventEffect, type CeEventPlay } from './cardEvents.ts'
import { chronicle, fail, type Ctx } from './context.ts'
import { addMoney } from './query.ts'
import { incomeOf, isWaterArea } from './production.ts'

/** The empire whose action the window is at: an event "played on an empire during Production" names that one. */
function actingTarget(ctx: Ctx, play: CeEventPlay): Empire {
  const e = targetEmpire(ctx, play)
  if (!play.acting || play.acting.id !== e.id) fail(`Play this on the ${play.acting?.name ?? 'acting empire'}, whose action it is.`)
  return e
}

export const CE_EVENT_EFFECTS_V12: Record<string, CeEventEffect> = {
  // c100 Drought (P): halve all its income from land areas (cities included) this action. Played before its income (AMBIG-22).
  drought: {
    at: ['productionStart'],
    run(ctx, play) {
      const e = actingTarget(ctx, play)
      addActionEffect(e, 'drought', play.marker)
      chronicle(ctx, { kind: 'event', text: `Drought: the ${e.name}’s land yields half this Production.`, players: [e.owner], empires: [e.id] })
    },
  },

  // c25 Something's Fishy (P): at the start of Production, sea and ocean areas (oil there too) earn half this action.
  somethingsFishy: {
    at: ['productionStart'],
    run(ctx, play) {
      const e = play.acting
      if (!e) fail('Something’s Fishy is played at the start of an empire’s Production.')
      if (!ctx.g.lateSpecials) fail('Sea and ocean areas earn no income in this game.')
      addActionEffect(e, 'somethingsFishy', play.marker)
      chronicle(ctx, { kind: 'event', text: `Something’s fishy: the ${e.name}’s seas yield half this Production.`, players: [e.owner], empires: [e.id] })
    },
  },

  // c158 Fruits de Mer (P): on an empire during Production, double its income from sea and ocean areas (oil included). Own moment, after the income: the extra is paid.
  fruitsDeMer: {
    at: ['production'],
    run(ctx, play) {
      const e = targetEmpire(ctx, play)
      ownActing(play, e)
      const income = incomeOf(ctx, e)
      const sea = income.areas.filter((a) => isWaterArea(ctx, a.area)).reduce((n, a) => n + a.value, 0)
      const extra = Math.floor(sea / 2 ** income.halvings.length + 0.5)
      if (extra <= 0) fail(`${e.name} earn nothing from the sea this Production.`)
      addMoney(e, extra)
      chronicle(ctx, { kind: 'eventMoney', text: `${e.name} gain ${extra} money: fruits de mer.`, players: [e.owner], empires: [e.id], data: { amount: extra, why: 'fruits de mer' } })
    },
  },
}
