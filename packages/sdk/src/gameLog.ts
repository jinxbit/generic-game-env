import { isFrameworkAction, type Action, type LoggedAction } from './actions.ts'
import { applyLoggedAction } from './applyAction.ts'
import { describeRulesChange } from './changeRules.ts'
import { definitionFor } from './registry.ts'
import { resolveHistory } from './historyFold.ts'
import { replayActions } from './replay.ts'
import type { GameEvent, GameState } from './types.ts'

/**
 * Placeholder substituted into a log `message` wherever `playerId`'s display
 * name belongs — narration is built without the player-name lookup (that's
 * DB-row data outside the engine), and the UI swaps the name back in.
 */
export const PLAYER_PLACEHOLDER = '{player}'

/**
 * One narration line before it's placed in the log. Also what a
 * hidden-information game's log entries store (`LoggedAction.lines`,
 * ./viewLog.ts): written by the server at write time, when it holds the
 * before/after states, so a client can show the whole log without replaying.
 */
export interface LogLine {
  playerId: string | null
  message: string
  redactedMessage?: string
  /** ActionDescription.data. */
  data?: unknown
}
type DraftEvent = LogLine

function describeStep(action: Action, before: GameState, after: GameState): DraftEvent[] {
  if (!isFrameworkAction(action)) {
    const description = definitionFor(before).describeAction(action, before, after)
    return [
      { playerId: action.playerId, message: description.message, redactedMessage: description.redactedMessage, ...(description.data !== undefined ? { data: description.data } : {}) },
      ...(description.extraLines ?? []).map((line) => ({ playerId: line.playerId, message: line.message })),
    ]
  }
  switch (action.type) {
    case 'CONCEDE':
      return [{ playerId: action.playerId, message: `${PLAYER_PLACEHOLDER} conceded.` }]
    case 'UNDO_ACTION':
      if (action.steps && action.steps > 1) return [{ playerId: action.playerId, message: action.playerId ? `${PLAYER_PLACEHOLDER} undid the last ${action.steps} actions.` : `The last ${action.steps} actions were undone.` }]
      return [{ playerId: action.playerId, message: action.playerId ? `${PLAYER_PLACEHOLDER} undid the last action.` : 'The last action was undone.' }]
    case 'REDO_ACTION':
      return [{ playerId: action.playerId, message: action.playerId ? `${PLAYER_PLACEHOLDER} redid an action.` : 'An action was redone.' }]
    case 'CHANGE_RULES': {
      const [change, ...notes] = describeRulesChange(before, after)
      return [{ playerId: action.playerId, message: action.playerId ? `${PLAYER_PLACEHOLDER} moved the game ${change}` : `The game moved ${change}` }, ...notes.map((message) => ({ playerId: null, message }))]
    }
    case 'SET_ADMIN_MODE': {
      const onOff = action.enabled ? 'on' : 'off'
      return [{ playerId: action.playerId, message: action.playerId ? `${PLAYER_PLACEHOLDER} turned admin mode ${onOff}.` : `Admin mode turned ${onOff}.` }]
    }
  }
}

/** Lines the framework adds on its own when a step ends the game. */
function describeOutcome(before: GameState, after: GameState): DraftEvent[] {
  if (before.status === 'completed' || after.status !== 'completed') return []
  const names = after.winnerPlayerIds.map((id) => after.players.find((p) => p.id === id)?.displayName ?? id)
  return [{ playerId: null, message: names.length ? `Game over — ${names.join(' & ')} ${names.length > 1 ? 'win' : 'wins'}.` : 'Game over.' }]
}

/**
 * The narration lines for one log entry, given the states around it — the
 * same lines buildGameLogFrom derives by replay. `steps` (applyActionWithSteps)
 * narrates each forced follow-up folded into the entry; without them only the
 * submitted action is narrated (right for undo/redo, which aren't a step).
 */
export function narrateEntry(entry: LoggedAction, before: GameState, after: GameState, steps?: { action: Action; before: GameState; after: GameState }[]): LogLine[] {
  const lines = steps ? steps.flatMap((step) => describeStep(step.action, step.before, step.after)) : describeStep(entry.action, before, after)
  return [...lines, ...describeOutcome(before, after)]
}

/**
 * Rebuilds the game's narration log purely from `actionHistory` — nothing
 * about it is stored on GameState. Replays each raw entry from `genesis`,
 * deriving display lines from each step's before/after pair (including
 * forced follow-ups folded into the entry, via applyActionWithSteps).
 * UNDO_ACTION/REDO_ACTION entries aren't a forward step: narrating one needs
 * the state the fold lands on (see GameLogBuilder for how that avoids a
 * full replay).
 *
 * A HIDDEN_ACTION placeholder (a secret move that was later undone, kept in a
 * redacted client's log) is narrated without its details and not replayed.
 *
 * Returns the final replayed `state` too. `ok` is false if an entry failed to
 * reapply; the log stops there rather than throwing mid-render.
 */
export function buildGameLogFrom(genesis: GameState, actionHistory: LoggedAction[]): { state: GameState; events: GameEvent[]; ok: boolean } {
  return createGameLogBuilder(genesis).build(actionHistory)
}

/** How many of the latest entries' states a GameLogBuilder keeps, to resume from and to land undo/redo on. */
const KEPT_LOG_STATES = 32

interface LogSnapshot {
  /** The state after this entry. */
  state: GameState
  /** How many events the log had after this entry, and the next event id. */
  eventCount: number
  nextId: number
}

/**
 * Builds the narration log like buildGameLogFrom, but keeps its work between
 * calls: a page rebuilds the log after every move, and on a long game
 * (~1,000 entries) replaying everything from genesis each time froze it for
 * seconds. `build` resumes from the longest prefix it shares with the
 * history it last built (entries compared by identity, else by content: a
 * full read from the server brings the same entries as new objects), as long as it still
 * holds the state after that prefix (the latest KEPT_LOG_STATES entries).
 *
 * An undo or redo lands on the state after the last gameplay entry it leaves
 * in effect, plus any SET_ADMIN_MODE entries after it — exactly what
 * replayActions would compute — which is taken from the kept states when that
 * entry is recent, and only otherwise replayed from genesis.
 */
export interface GameLogBuilder {
  build(actionHistory: LoggedAction[]): { state: GameState; events: GameEvent[]; ok: boolean }
}

function sameEntry(a: LoggedAction, b: LoggedAction): boolean {
  return a === b || (a.timestamp === b.timestamp && JSON.stringify(a) === JSON.stringify(b))
}

export function createGameLogBuilder(genesis: GameState): GameLogBuilder {
  let built: LoggedAction[] = []
  let events: GameEvent[] = []
  let last: { state: GameState; ok: boolean } = { state: genesis, ok: true }
  /** By raw entry index; insertion order is index order. */
  const kept = new Map<number, LogSnapshot>()

  function keep(index: number, snapshot: LogSnapshot) {
    kept.set(index, snapshot)
    for (const key of kept.keys()) {
      if (kept.size <= KEPT_LOG_STATES) break
      kept.delete(key)
    }
  }

  /** The state an UNDO_ACTION/REDO_ACTION at `index` lands on, from a kept state; null when it isn't kept. */
  function foldedFromKept(actionHistory: LoggedAction[], index: number): GameState | null {
    const prefix = actionHistory.slice(0, index + 1)
    const { effective } = resolveHistory(prefix)
    let k = effective.length - 1
    while (k >= 0 && effective[k].action.type === 'SET_ADMIN_MODE') k--
    if (k < 0) return null
    const raw = prefix.lastIndexOf(effective[k])
    const from = kept.get(raw)
    if (!from) return null
    let state = from.state
    for (const entry of effective.slice(k + 1)) {
      const result = applyLoggedAction(state, entry)
      if (!result.ok) return null
      state = result.state
    }
    return state
  }

  return {
    build(actionHistory) {
      let common = 0
      while (common < built.length && common < actionHistory.length && sameEntry(built[common], actionHistory[common])) common++
      if (common === built.length && common === actionHistory.length && last.ok) return { state: last.state, events, ok: true }

      // Resume after the latest kept entry within the shared prefix.
      let resumeAt = -1
      for (const index of kept.keys()) if (index < common && index > resumeAt) resumeAt = index
      for (const index of [...kept.keys()]) if (index > resumeAt) kept.delete(index)
      const snapshot = resumeAt >= 0 ? kept.get(resumeAt)! : null
      let state = snapshot ? snapshot.state : genesis
      let id = snapshot ? snapshot.nextId : 1
      events = events.slice(0, snapshot ? snapshot.eventCount : 0)
      built = actionHistory.slice()

      for (let index = resumeAt + 1; index < actionHistory.length; index++) {
        const logged = actionHistory[index]
        const before = state
        let after: GameState
        let drafts: DraftEvent[]
        if (logged.action.type === 'UNDO_ACTION' || logged.action.type === 'REDO_ACTION') {
          after = foldedFromKept(actionHistory, index) ?? replayActions(genesis, actionHistory.slice(0, index + 1))
          drafts = describeStep(logged.action, before, after)
        } else if ((logged.action as { type: string }).type === 'HIDDEN_ACTION') {
          // A still-secret entry a redacted client keeps only because it was
          // undone later (unredactedPrefix, ./redaction.ts) — not a legal action,
          // and never in effect, so there's nothing to replay.
          const playerId = 'playerId' in logged.action ? logged.action.playerId : null
          after = before
          drafts = [{ playerId, message: playerId ? `${PLAYER_PLACEHOLDER} made a move.` : 'A move was made.' }]
        } else {
          const result = applyLoggedAction(before, logged)
          if (!result.ok) {
            built = actionHistory.slice(0, index)
            last = { state, ok: false }
            return { state, events, ok: false }
          }
          after = result.state
          drafts = result.steps.flatMap((step) => describeStep(step.action, step.before, step.after))
        }
        drafts.push(...describeOutcome(before, after))

        for (const draft of drafts) {
          events.push({
            id: `evt_${id++}`,
            turn: logged.turn,
            playerId: draft.playerId,
            message: draft.message,
            timestamp: logged.timestamp,
            entryIndex: index,
            ...(draft.redactedMessage !== undefined ? { redactedMessage: draft.redactedMessage } : {}),
            ...(logged.viaAdminMode ? { adminMode: true } : {}),
            ...(draft.data !== undefined ? { data: draft.data } : {}),
          })
        }
        state = { ...after, actionHistory: actionHistory.slice(0, index + 1) }
        keep(index, { state, eventCount: events.length, nextId: id })
      }

      // A fresh array each build: callers memoise on it, and the next build
      // may truncate and extend the working one.
      events = events.slice()
      last = { state, ok: true }
      return { state, events, ok: true }
    },
  }
}

/** Same as buildGameLogFrom, for a caller that only wants the log itself. */
export function buildGameLog(genesis: GameState, actionHistory: LoggedAction[]): GameEvent[] {
  return buildGameLogFrom(genesis, actionHistory).events
}
