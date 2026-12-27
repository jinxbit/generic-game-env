import { isFrameworkAction, type Action, type LoggedAction } from './actions.ts'
import { applyLoggedAction } from './applyAction.ts'
import { describeRulesChange } from './changeRules.ts'
import { definitionFor } from './registry.ts'
import { resolveHistory } from './historyFold.ts'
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
 * Returns the final replayed `state` too. `ok` is false if an entry still in
 * effect failed to reapply; the log stops there rather than throwing mid-render.
 */
export function buildGameLogFrom(genesis: GameState, actionHistory: LoggedAction[]): { state: GameState; events: GameEvent[]; ok: boolean } {
  return createGameLogBuilder(genesis).build(actionHistory)
}

/** How many of the latest entries' states a GameLogBuilder keeps, to resume from and to land undo/redo on. */
const KEPT_LATEST = 16
/** Besides those, the state after every this-many entries, for an undo or redo that lands further back. */
const KEPT_EVERY = 20
/** How many of these it keeps, the latest ones. */
const KEPT_SPARSE = 16
/** How many of these GameLogBuilder.save takes along. */
const SAVED_SPARSE = 4
/** How many states `stateAfter` keeps of a stretch it had to replay, KEPT_EVERY entries apart, so stepping on from there is quick. */
const KEPT_VISITED = 16

interface LogSnapshot {
  /** The state after this entry. */
  state: GameState
  /** How many events the log had after this entry, and the next event id. */
  eventCount: number
  nextId: number
}

export interface BuiltGameLog {
  state: GameState
  events: GameEvent[]
  /** False when a move still in effect couldn't be replayed: the log stops before it. */
  ok: boolean
}

/** What GameLogBuilder.save hands out: plain data, to be stored and given to `restore` later. */
export interface SavedGameLog {
  /** How many entries it covers, and the last of them as JSON, to tell that a history begins with them. */
  count: number
  lastEntry: string
  events: GameEvent[]
  /** States without their actionHistory (the history itself has it), by the raw entry index they stand after. */
  snapshots: (LogSnapshot & { index: number })[]
}

/**
 * Builds the narration log like buildGameLogFrom, but keeps its work between
 * calls: a page rebuilds the log after every move, and on a long game
 * (~1,000 entries) replaying everything from genesis each time froze it for
 * seconds. It resumes from the longest prefix it shares with the
 * history it last built (entries compared by identity, else by content: a
 * full read from the server brings the same entries as new objects), as long as it still
 * holds a state from that prefix.
 *
 * An undo or redo lands on the state after the last gameplay entry it leaves
 * in effect, plus any SET_ADMIN_MODE entries after it — exactly what
 * replayActions would compute — reached from the nearest kept state.
 *
 * An entry that can't be replayed ends the log, unless a later undo took it
 * back: then it is told without details and skipped. Such an entry may have
 * been legal only in the room as it was (Lior's game, 26 Dec 2026: an extra
 * empire marker, undone 5 seconds later, refused since the room's limit was
 * lowered; the log ended there, 3,000 entries short).
 */
export interface GameLogBuilder {
  build(actionHistory: LoggedAction[]): BuiltGameLog
  /**
   * The same a move at a time, for a page that mustn't freeze while a long
   * game is read for the first time: yields the number of entries read so far.
   * May be dropped at any point; the next build or walk goes on from there.
   */
  walk(actionHistory: LoggedAction[]): Generator<number, BuiltGameLog>
  /**
   * The state right after entry `index` of the history last built (-1: the
   * genesis), reached from the nearest kept state; a move at a time, like
   * `walk`. Null when that entry hasn't been read or can't be reached.
   */
  stateAfter(index: number): Generator<number, GameState | null>
  /** The work so far, to `restore` in another builder of the same genesis. Null before anything was built. */
  save(): SavedGameLog | null
  /** Takes over saved work if `actionHistory` begins with the entries it covers; false if it doesn't. */
  restore(saved: SavedGameLog, actionHistory: LoggedAction[]): boolean
}

function sameEntry(a: LoggedAction, b: LoggedAction): boolean {
  return a === b || (a.timestamp === b.timestamp && JSON.stringify(a) === JSON.stringify(b))
}

export function createGameLogBuilder(genesis: GameState): GameLogBuilder {
  /** The history last built, of which the first `read` entries have been told. */
  let built: LoggedAction[] = []
  let read = 0
  let events: GameEvent[] = []
  let last: BuiltGameLog | null = null
  /** By raw entry index; insertion order is index order. */
  const kept = new Map<number, LogSnapshot>()
  /** States `stateAfter` came by, by raw entry index. */
  const visited = new Map<number, GameState>()

  function keep(index: number, snapshot: LogSnapshot) {
    kept.set(index, snapshot)
    for (const key of kept.keys()) {
      if (key > index - KEPT_LATEST) break
      if (key % KEPT_EVERY !== 0 || key <= index - KEPT_EVERY * KEPT_SPARSE) kept.delete(key)
    }
  }

  function visit(index: number, state: GameState) {
    visited.delete(index)
    visited.set(index, state)
    if (visited.size > KEPT_VISITED) visited.delete(visited.keys().next().value!)
  }

  /** The state after entry `index`, which an UNDO_ACTION/REDO_ACTION there lands on, or the move left in effect that can't be replayed. `passed` hears of each state on the way. */
  function* landing(actionHistory: LoggedAction[], index: number, passed?: (index: number, state: GameState) => void): Generator<number, { state: GameState } | { stuck: LoggedAction }> {
    const prefix = actionHistory.slice(0, index + 1)
    const { effective } = resolveHistory(prefix)
    const rawIndex = new Map(prefix.map((entry, i) => [entry, i]))
    let k = effective.length - 1
    // Never from a SET_ADMIN_MODE entry: it stays in effect when the moves before it are undone, so its state may still hold them.
    const held = (entry: LoggedAction) => kept.get(rawIndex.get(entry)!)?.state ?? visited.get(rawIndex.get(entry)!)
    while (k >= 0 && (effective[k].action.type === 'SET_ADMIN_MODE' || !held(effective[k]))) k--
    let state = k >= 0 ? held(effective[k])! : genesis
    for (const entry of effective.slice(k + 1)) {
      const result = applyLoggedAction(state, entry)
      if (!result.ok) return { stuck: entry }
      state = result.state
      passed?.(rawIndex.get(entry)!, state)
      yield index
    }
    return { state }
  }

  function* walk(actionHistory: LoggedAction[]): Generator<number, BuiltGameLog> {
    let common = 0
    while (common < read && common < actionHistory.length && sameEntry(built[common], actionHistory[common])) common++
    if (last?.ok && common === read && common === actionHistory.length) return last

    // Resume after the latest kept entry within the shared prefix.
    let resumeAt = -1
    for (const index of kept.keys()) if (index < common && index > resumeAt) resumeAt = index
    for (const index of [...kept.keys()]) if (index > resumeAt) kept.delete(index)
    for (const index of [...visited.keys()]) if (index >= common) visited.delete(index)
    const snapshot = resumeAt >= 0 ? kept.get(resumeAt)! : null
    let state = snapshot ? snapshot.state : genesis
    let id = snapshot ? snapshot.nextId : 1
    events = events.slice(0, snapshot ? snapshot.eventCount : 0)
    built = actionHistory
    read = resumeAt + 1
    last = null

    let inEffect: Set<LoggedAction> | null = null
    /** Whether a move that can't be replayed is one a later undo took back. */
    const takenBack = (entry: LoggedAction) => !(inEffect ??= new Set(resolveHistory(actionHistory).effective)).has(entry)
    // After a skipped move the states aren't the game's until the undo that takes it back: not to be kept.
    let astray = false

    for (let index = resumeAt + 1; index < actionHistory.length; index++) {
      const logged = actionHistory[index]
      const before = state
      let after: GameState
      let drafts: DraftEvent[]
      if (logged.action.type === 'UNDO_ACTION' || logged.action.type === 'REDO_ACTION') {
        const landed = yield* landing(actionHistory, index)
        // Stuck on a skipped move a Redo brought again: fine as long as it was taken back once more.
        if ('stuck' in landed && !takenBack(landed.stuck)) return (last = { state, events: events.slice(), ok: false })
        astray = 'stuck' in landed
        after = 'stuck' in landed ? before : landed.state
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
        if (result.ok) {
          after = result.state
          drafts = result.steps.flatMap((step) => describeStep(step.action, step.before, step.after))
        } else if (takenBack(logged)) {
          astray = true
          after = before
          const playerId = 'playerId' in logged.action ? logged.action.playerId : null
          drafts = [{ playerId, message: `${playerId ? PLAYER_PLACEHOLDER : 'Someone'} made a move that was taken back.` }]
        } else {
          return (last = { state, events: events.slice(), ok: false })
        }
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
      if (!astray) keep(index, { state, eventCount: events.length, nextId: id })
      read = index + 1
      yield read
    }

    // A fresh array each build: callers memoise on it, and the next build
    // may truncate and extend the working one.
    return (last = { state, events: events.slice(), ok: true })
  }

  return {
    walk,
    build(actionHistory) {
      const steps = walk(actionHistory)
      let step = steps.next()
      while (!step.done) step = steps.next()
      return step.value
    },
    *stateAfter(index) {
      if (index < 0) return genesis
      if (index >= read) return null
      const history = built
      let steps = 0
      const landed = yield* landing(history, index, (at, state) => {
        // A history that has since taken another course has no use for these.
        if (++steps % KEPT_EVERY === 0 && built[at] === history[at]) visit(at, state)
      })
      return 'stuck' in landed ? null : { ...landed.state, actionHistory: history.slice(0, index + 1) }
    },
    save() {
      const tip = [...kept.keys()].at(-1)
      if (tip === undefined) return null
      const sparse = [...kept.keys()].filter((index) => index % KEPT_EVERY === 0 && index !== tip).slice(-SAVED_SPARSE)
      return {
        count: tip + 1,
        lastEntry: JSON.stringify(built[tip]),
        events: events.slice(0, kept.get(tip)!.eventCount),
        snapshots: [...sparse, tip].map((index) => ({ ...kept.get(index)!, index, state: { ...kept.get(index)!.state, actionHistory: [] } })),
      }
    },
    restore(saved, actionHistory) {
      if (saved.count < 1 || saved.count > actionHistory.length || JSON.stringify(actionHistory[saved.count - 1]) !== saved.lastEntry) return false
      built = actionHistory
      read = saved.count
      events = saved.events.slice()
      last = null
      kept.clear()
      visited.clear()
      for (const { index, ...snapshot } of saved.snapshots) kept.set(index, { ...snapshot, state: { ...snapshot.state, actionHistory: actionHistory.slice(0, index + 1) } })
      return true
    },
  }
}

/** Same as buildGameLogFrom, for a caller that only wants the log itself. */
export function buildGameLog(genesis: GameState, actionHistory: LoggedAction[]): GameEvent[] {
  return buildGameLogFrom(genesis, actionHistory).events
}
