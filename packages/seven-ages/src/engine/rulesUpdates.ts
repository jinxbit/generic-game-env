// Newer rules for a game under way (GameDefinition.rulesUpdates; Lior,
// 23 Dec 2026: rules that change in the middle of the game "without breaking
// replay or history").
//
// Which rules apply is kept as flags on the game (GameData.tighterAsks, …),
// set at genesis from the room's version. A running game that moves to newer
// rules gets the flags of the versions in between at the start of its next
// turn, when no action, window or battle is half done under the old ones.
//
// A new rules version adds its line to LATER_RULES. rulesUpdates.test.ts fails
// without it: a game moved to the newest rules must end up with the rules a
// new room starts with. This replaces the `…FromTurn` options (../types.ts),
// which stay for the games that have them.

import type { GameState } from '@game-platform/sdk'
import type { GameData, GameOptions } from '../types.ts'
import type { Ctx } from './context.ts'
import { withLateBorders } from './map.ts'
import { trimKingdoms } from './upkeep.ts'

/** Games of older versions stay on them: their rules differ in more than the flags below. */
export const UPDATES_FROM = 14

const LATER_RULES: { version: number; note: string; takeOn: (ctx: Ctx) => void }[] = [
  { version: 15, note: 'Battle cards are asked for only when they could matter (Rout as a side retreats).', takeOn: ({ g }) => void (g.tighterAsks = true) },
  { version: 16, note: 'Friendly Natives and Loyal Satrap are played once the empire to start is chosen.', takeOn: ({ g }) => void (g.chosenStart = true) },
  { version: 17, note: 'A discarded empire’s temples stay on the map, and a temple passes to whoever takes its area.', takeOn: ({ g }) => void (g.templesStay = true) },
  { version: 18, note: 'Shooting Star is played once the empire to start is chosen.', takeOn: ({ g }) => void (g.starAfterChoice = true) },
  { version: 19, note: 'The Black Sea borders the Eastern Mediterranean.', takeOn: ({ g }) => void (g.map = withLateBorders(g.map, 19, 19)) },
  {
    version: 20,
    note: 'Kingdom units are limited to the counters in the box; any over that leave the map.',
    takeOn: (ctx) => {
      if (ctx.g.kingdomPool) return
      ctx.g.kingdomPool = true
      trimKingdoms(ctx)
    },
  },
  { version: 21, note: 'A discarded empire’s forts leave the map, also where a kingdom remains.', takeOn: ({ g }) => void (g.discardForts = true) },
  { version: 22, note: 'Crack Trader is played once the trade partner is chosen.', takeOn: ({ g }) => void (g.crackTraderAtTrade = true) },
  { version: 23, note: 'A side’s last unit commits itself when there is nothing else to choose.', takeOn: ({ g }) => void (g.loneCommit = true) },
  { version: 24, note: 'Nothing is left over when a nuke ends a battle, a Great Temple is lost or a player concedes.', takeOn: ({ g }) => void (g.tidyEnds = true) },
  { version: 25, note: 'Totaler Krieg, Kamikaze and Treason! count in full in a quick conflict, and Infiltration offers only what can be played.', takeOn: ({ g }) => void (g.exactCards = true) },
  { version: 26, note: 'The Pillars of Hercules border the Western Mediterranean.', takeOn: ({ g }) => void (g.map = withLateBorders(g.map, 26, 26)) },
  { version: 27, note: 'When only infantry and missiles fight only cavalry and aircraft, the front value they add for conflict disorder is halved too.', takeOn: ({ g }) => void (g.halvedDisorder = true) },
]

export const RULES_NOTES: Record<number, string> = Object.fromEntries(LATER_RULES.map((r) => [r.version, r.note]))

/** RulesUpdates.adopt: the change waits on the game for the next turn (takeOnNewRules). A second change before then goes on from the first. */
export function adoptRules(state: GameState<GameData, GameOptions>, fromVersion: number): GameState<GameData, GameOptions> {
  return { ...state, game: { ...state.game, newRules: { from: state.game.newRules?.from ?? fromVersion, to: state.rulesVersion } } }
}

/** At the start of a turn: the rules the game moved to since the last one begin to count. */
export function takeOnNewRules(ctx: Ctx): void {
  const change = ctx.g.newRules
  if (!change) return
  delete ctx.g.newRules
  for (const r of LATER_RULES) if (r.version > change.from && r.version <= change.to) r.takeOn(ctx)
}
