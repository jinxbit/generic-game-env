import type { ChangeRulesAction, LoggedAction } from './actions.ts'
import { redoableTail, undoTargets } from './historyFold.ts'
import { definitionFor, findGameDefinition, listRulesVersions } from './registry.ts'
import type { Random } from './random.ts'
import type { ActionResult, GameState } from './types.ts'

/**
 * Newer rules for a game under way.
 *
 * A game replays under the rules it was played with, so a rules change never
 * touches a running game by itself. CHANGE_RULES (./actions.ts) lets one move
 * on anyway: it is an entry of the log like any other, so the moves before it
 * replay under the old rules, the ones after it under the new, and undoing it
 * gives the old rules back. Genesis is untouched: the room's row keeps the
 * version it started with (`startRulesVersion` on the state).
 *
 * What the new rules mean for a position already on the table is the game's
 * to say (GameDefinition.rulesUpdates); a game that doesn't say can't change.
 */

/** A game's side of CHANGE_RULES — GameDefinition.rulesUpdates. */
export interface RulesUpdates<S = GameState> {
  /** The oldest rules version a running game can move on from. */
  from: number
  /** By version: what it changed for a game that moves to it, one plain sentence for the players. Every version after `from`. */
  notes: Record<number, string>
  /**
   * Brings `state` (its `rulesVersion` already the new one) over from
   * `fromVersion`. Only needed by a game that keeps on its state which rules
   * apply. Pure, and as frozen as any other rule: logged changes replay
   * through it. Never mutates its input. The change counts from this very
   * entry, whatever is half done on the table, so it must leave a position
   * that can be played on; `random` is for a rule that has to draw to do so.
   */
  adopt?(state: S, fromVersion: number, random: Random): S
}

/** One version a game could move to. */
export interface AvailableRules {
  version: number
  /** What it changed, on top of the version before. */
  note: string
}

/** The rules version the game's genesis was built with — what a room copied from `state` must be created under to replay its log. */
export function startingRulesVersion(state: Pick<GameState, 'rulesVersion' | 'startRulesVersion'>): number {
  return state.startRulesVersion ?? state.rulesVersion
}

/** The newer rules this game can move to, oldest first; none once it is over. */
export function availableRules(state: GameState): AvailableRules[] {
  if (state.status !== 'active') return []
  return listRulesVersions(state.gameType)
    .filter((d) => d.rulesVersion > state.rulesVersion && d.rulesUpdates && state.rulesVersion >= d.rulesUpdates.from)
    .map((d) => ({ version: d.rulesVersion, note: d.rulesUpdates!.notes[d.rulesVersion] ?? '' }))
}

/** CHANGE_RULES. Only to newer rules: undo is the way back. */
export function applyChangeRules(state: GameState, action: ChangeRulesAction, random: Random): ActionResult {
  if (state.status !== 'active') return { ok: false, error: `Game is not active (status: ${state.status})` }
  const to = action.rulesVersion
  if (!Number.isInteger(to) || to <= state.rulesVersion) return { ok: false, error: `This game already plays by rules version ${state.rulesVersion}; it can only move to newer rules.` }
  const target = findGameDefinition(state.gameType, to)
  if (!target) return { ok: false, error: `Rules version ${to} isn't registered in this deployment.` }
  const updates = target.rulesUpdates
  if (!updates || state.rulesVersion < updates.from) return { ok: false, error: `A game under way can't move from rules version ${state.rulesVersion} to ${to}.` }
  const next: GameState = { ...state, rulesVersion: to, startRulesVersion: startingRulesVersion(state) }
  return { ok: true, state: updates.adopt ? updates.adopt(next, state.rulesVersion, random) : next }
}

/**
 * Whether an Undo (or a Redo) right now would take back (or bring back) a
 * rules change. Which rules a room plays by is its owner's or an admin's
 * decision, so unlike any other undo this one is only theirs too: checked by
 * the undo-action/redo-action Edge Functions and by GamePage.tsx. `steps`:
 * how many moves the Undo takes back.
 */
export function movesRulesChange(history: LoggedAction[], way: 'undo' | 'redo', steps = 1): boolean {
  const entries = way === 'undo' ? undoTargets(history, steps) : redoableTail(history).slice(0, 1)
  return entries.some((entry) => entry.action.type === 'CHANGE_RULES')
}

/** Why someone else's is refused. */
export const RULES_CHANGE_OWNER_ONLY = 'That was a change of the rules version, so only the room owner or an admin can undo or redo it.'

/** The log's lines for a change from `before` to `after`: the change, then what each version brought. */
export function describeRulesChange(before: GameState, after: GameState): string[] {
  const updates = definitionFor(after).rulesUpdates
  return [
    `to rules version ${after.rulesVersion} (was ${before.rulesVersion}).`,
    ...listRulesVersions(after.gameType)
      .filter((d) => d.rulesVersion > before.rulesVersion && d.rulesVersion <= after.rulesVersion)
      .flatMap((d) => (updates?.notes[d.rulesVersion] ? [`Rules version ${d.rulesVersion}: ${updates.notes[d.rulesVersion]}`] : [])),
  ]
}
