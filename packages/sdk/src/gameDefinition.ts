import type { GameActionBase, LoggedAction } from './actions.ts'
import type { RulesUpdates } from './changeRules.ts'
import type { Random } from './random.ts'
import type { ReviewEntry } from './reviewStops.ts'
import type { ActionResult, GameState, LobbyState } from './types.ts'

/**
 * Narration for one dispatched game action — see GameDefinition.describeAction.
 * `{player}` in either string is replaced with the acting player's name by
 * the UI (gameLog.ts's PLAYER_PLACEHOLDER).
 */
export interface ActionDescription {
  message: string
  /**
   * Shown instead of `message` to a viewer the entry is still secret from
   * (GameDefinition.isActionSecret). Omit for an action that's never secret.
   */
  redactedMessage?: string
  /**
   * Further lines the same step produced, logged after `message` — for a
   * game whose one action cascades into things worth their own line (an
   * achievement claimed, a player eliminated, a new round). Each names its
   * own player (`{player}` becomes that player's name), and is shown as is to
   * every viewer, so it must not reveal anything secret.
   */
  extraLines?: { playerId: string | null; message: string }[]
  /**
   * What the game's own view needs to know of the step beside its words, to
   * draw a log of its own (GameEvent.data). Kept on the entry for a
   * hidden-information game and shown to every viewer, secret entry or not:
   * keep it small, plain JSON, and free of secrets.
   */
  data?: unknown
}

/**
 * A kind of reusable asset a game can start from — a saved map, a starting
 * layout. The platform stores, lists and copies assets (the `game_assets`
 * table, supabase/migrations/0003_game_assets.sql) without ever reading the
 * payload; these hooks are the game's whole say in what one is. A room's
 * chosen asset is copied into the room and reaches `setup` as
 * `lobby.assets[kind]`, already through `normalize`.
 *
 * Pure and server-safe, like everything else here: `normalize` and
 * `playerRange` run in the start-game Edge Function too.
 */
export interface AssetKind<TData = unknown, TState = GameState> {
  /** Singular display name, e.g. "Map". */
  label: string
  /** One line for pickers and the asset library, e.g. what an asset of this kind replaces in setup. */
  description?: string
  /** The payload as the game expects it, or null if it isn't a valid one — from a stored row, so it must accept anything. */
  normalize(raw: unknown): TData | null
  /** Which player counts a game may start from this payload with (inclusive). Stored on the asset so pickers filter by it. */
  playerRange(data: TData): { min: number; max: number }
  /** A payload taken from a game in progress or finished ("save this map"), or null if this state has none worth saving. */
  extract?(state: TState): TData | null
}

/**
 * The contract between the framework (this package) and a game package.
 * The framework owns everything every game shares — the action log,
 * undo/redo, concede, admin mode, forced-move folding, redaction plumbing —
 * and calls these hooks for everything game-specific. A game package exports
 * one of these from its `rules` entry point; the app registers it
 * (registerGame, ./registry.ts).
 *
 * Everything here must be pure, deterministic and free of React, Supabase
 * and I/O: the same definition runs in the browser and in the Supabase Edge
 * Functions, and the whole game is replayed from genesis on every undo,
 * every server-side submission and in every client. Randomness comes only
 * from the `random` argument `setup`, `applyAction` and `onPlayerEliminated`
 * receive — never `Math.random()`. Every number drawn from it is recorded and
 * fed back on replay (./random.ts).
 */
export interface GameDefinition<TData = unknown, TOptions = unknown, TAction extends GameActionBase = GameActionBase> {
  /** Stable id, stored on every room (`games.game_type`) and game state. Never change it once games exist. */
  id: string
  /**
   * Bump when a rules change would make an existing game's history replay
   * differently (or not at all). Moves always replay under the version they
   * were made with, so keep the old definition registered until no game uses
   * it. A change that can't affect existing histories (new UI strings, a fix
   * to an unreachable branch) needn't bump it.
   */
  rulesVersion: number
  /**
   * How a running game moves to these rules from older ones, when the room
   * asks for it (CHANGE_RULES, ./changeRules.ts). A game with more than one
   * registered version should have it; without it, running games stay on the
   * rules they have.
   */
  rulesUpdates?: RulesUpdates<GameState<TData, TOptions>>
  /** Display name — listing cards, lobby, notifications. */
  title: string
  /** What `GameState.turn` counts, for labels like "Round 3". */
  turnLabel: string
  minPlayers: number
  maxPlayers: number

  /** Options for a game whose settings omit them. */
  defaultOptions: TOptions
  /**
   * What the create-room form starts from, when it differs from
   * `defaultOptions`. A game whose recommended options change sets this
   * instead of changing `defaultOptions`: genesis falls back to
   * `defaultOptions` for a room that stored none, so changing those would
   * change an older room's game on replay.
   */
  newRoomOptions?: TOptions
  /** Fills in and clamps possibly-missing/out-of-range options from a stored settings row. Must accept anything. */
  normalizeOptions(raw: unknown): TOptions
  /** One-line summary of a game's options for listing cards and the lobby. */
  describeOptions(options: TOptions): string

  /**
   * Builds the genesis state from the framework's lobby envelope (players
   * seated, `turnOrder` in seat order, `status: 'lobby'`, `options` already
   * normalized, no `game` yet). Must return it `status: 'active'` with
   * `game`, `turn`, `phase`, `activePlayerId` and `pendingPlayerIds` set for
   * the first move.
   *
   * Anything drawn from `random` here is recorded on the state
   * (`GameState.setupRandom`) so genesis can be rebuilt. A redacted viewer
   * never receives those numbers — they get genesis as a view — so setup may
   * deal secrets, as long as `redactGame` masks them.
   */
  setup(lobby: LobbyState<TOptions>, random: Random): GameState<TData, TOptions>

  /**
   * Applies one game action to an `active` game. Must reject (ok: false) an
   * illegal action — including one from a player who may not act right now —
   * and never mutate its input. The envelope's `pendingPlayerIds`,
   * `activePlayerId`, `turn`, `phase`, `status` and `winnerPlayerIds` are the
   * game's to keep up to date. Don't touch `actionHistory`: the framework
   * appends the log entry.
   *
   * `random` is shared by this call and every forced follow-up folded into
   * the same entry; what's drawn is recorded on that entry
   * (`LoggedAction.random`). If a draw decides something still secret from
   * some player, `isActionSecret` must say the entry is secret from them, or
   * the recorded numbers reveal it.
   */
  applyAction(state: GameState<TData, TOptions>, action: TAction, random: Random): ActionResult<GameState<TData, TOptions>>

  /**
   * Called after the framework has flagged `playerId` eliminated (CONCEDE) and
   * removed them from `turnOrder`/`pendingPlayerIds`. Advance whatever their
   * move was blocking. The framework ends the game itself when only one
   * player remains, before calling this.
   */
  onPlayerEliminated(state: GameState<TData, TOptions>, playerId: string, random: Random): GameState<TData, TOptions>

  /**
   * A move with only one legal option that nobody really needs to make, or
   * null. applyAction keeps dispatching these until none is left, folding
   * them into the triggering action's single log entry.
   */
  nextForcedAction(state: GameState<TData, TOptions>): TAction | null

  /**
   * The game-specific state as `viewerId` may see it (a player id, or null for
   * a non-player). Only called for games with hidden information enabled.
   * Mask whatever is still secret, keeping the same type.
   */
  redactGame(state: GameState<TData, TOptions>, viewerId: string | null): TData

  /**
   * Whether this log entry would reveal something still secret from
   * `viewerId` right now — through its action or its narration. While true,
   * the viewer gets a HIDDEN_ACTION placeholder and the `redactedMessage`
   * narration instead (./viewLog.ts). Must agree with `redactGame`: anything
   * masked there must also be masked here, or the log leaks it straight back
   * out.
   */
  isActionSecret(entry: LoggedAction, state: GameState<TData, TOptions>, viewerId: string | null): boolean

  /**
   * Narration for one game action, given the (true) state just before and
   * after it. For a hidden-information game the server calls this when it
   * writes the entry and stores both wordings (./viewLog.ts); `redactedMessage`
   * is what a viewer reads while the entry is secret from them.
   */
  describeAction(action: TAction, before: GameState<TData, TOptions>, after: GameState<TData, TOptions>): ActionDescription

  /** Short human-readable label for a phase (GameState.phase), e.g. "Picking". */
  describePhase(phase: string | null): string

  /**
   * Where each "turn" starts, for history review's turn-at-a-time stepping
   * (./reviewStops.ts): the log positions (0 = genesis, `entries.length` =
   * now) at which a new turn begins — say, each time the acting player or
   * the phase changes. Read only each entry's action type, player and round:
   * a redacted viewer's log has HIDDEN_ACTION placeholders in it. Omit for
   * one stop per round.
   */
  reviewStops?(entries: readonly ReviewEntry[]): number[]

  /**
   * The kinds of asset this game can start from, keyed by a kind id
   * (lowercase letters, digits, dashes — stored on every asset and room).
   * Omit for a game with none.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  assetKinds?: Record<string, AssetKind<any, GameState<TData, TOptions>>>

  /**
   * Set when the rules read `state.actionHistory` beyond its length (Rise &
   * Fall reads this round's purchases from it). A server that keeps large old
   * log entries elsewhere must then hand the rules every entry in full before
   * applying a move; for a game without it, a move only ever needs the
   * entries' types and player ids (undo/redo bookkeeping) and the log's length.
   * Omit for a game whose rules never look at the log.
   */
  rulesReadActionHistory?: boolean

  /**
   * Optional narrative export: a self-contained text (Markdown) telling the
   * story so far, for a writer — usually Claude — to continue a chronicle of
   * the game, called with the state the viewer sees (already redacted for
   * them) and the room's chat, oldest first. The platform has no button of
   * its own for it yet; a full-window game's view calls its export itself,
   * with the chat from PlatformSlots.chatLines (./ui.ts). Never part of the
   * rules: nothing it returns is read back. Omit for a game without a
   * chronicle.
   */
  chronicle?(state: GameState<TData, TOptions>, extras: { chat: ChronicleChatLine[] }): string

  /**
   * Optional: Claude working on the game's chronicle, through the platform's
   * `chronicle-ai` Edge Function and the deployment's API key. The view
   * builds each request itself (a chapter brief, a question, an article to
   * write) from the state and narrative it already holds, because building it
   * on the server would mean replaying the game there, past an Edge
   * Function's CPU limit. The server adds what that viewer's own view lacks
   * (`hiddenContext`), asks Claude, and keeps what `keep` says to keep as an
   * ordinary logged action. Never part of the rules. Omit for a game without one.
   */
  chronicleAI?: ChronicleAI<GameState<TData, TOptions>>
}

/** Claude and a game's chronicle (GameDefinition.chronicleAI). */
export interface ChronicleAI<S = GameState> {
  /** Whether the write from `before` to `after` calls for a new chapter: the view of the player who made it then asks for one. */
  chapterDue?(before: S, after: S): boolean
  /**
   * Text from the true state that `viewer`'s redacted view lacks and a prompt
   * should still have (say, other players' private notes), which the server
   * appends to that viewer's prompts. Cheap: no replay. '' for nothing.
   */
  hiddenContext?(state: S, viewer: string | null): string
  /**
   * What to keep of Claude's reply to a request of `kind`, built against
   * `state` (the latest): an action to submit for `playerId`, or null when the
   * answer is only shown, and the text to show. `fix`, on an error, is a
   * follow-up to send Claude once for a corrected reply. `fixed`: this reply
   * is that corrected one (a check that only asks for better can let it pass).
   */
  keep(kind: string, reply: string, state: S, context: unknown, playerId: string, fixed?: boolean): { ok: true; action: GameActionBase | null; text: string } | { ok: false; error: string; fix?: string }
  /**
   * Tools over the chronicle for the room's MCP connector (`chronicle-mcp`),
   * so a player can ask their own Claude about the story. Each reads the
   * stored state and returns text (Markdown). Cheap: no replay, since an
   * Edge Function has 2 s of CPU. A `write` tool may also return an action,
   * which the connector submits for the caller's own seat through the same
   * enforced path as any move (only on a player's personal link).
   */
  tools?: ChronicleTool<S>[]
  /** What the connector tells Claude about the game and its tools, once, when it connects. */
  connectorInstructions?: string
}

/** What a connector tool answers: text, and for a write tool an action to submit for the caller. */
export interface ChronicleToolResult {
  text: string
  /** Submitted for `caller.playerId` (a write tool only). */
  action?: GameActionBase
  /** The text reports a refusal or a failed check. */
  isError?: boolean
}

/** One tool of a room's MCP connector (ChronicleAI.tools). */
export interface ChronicleTool<S = GameState> {
  /** Lower case, digits and underscores. */
  name: string
  description: string
  /** JSON Schema of its arguments (an object). */
  inputSchema: Record<string, unknown>
  /** It changes the game (submits an action); off for links that can't act as a player. */
  write?: boolean
  /** It deletes something (marked so to the client). */
  destructive?: boolean
  /** `caller.playerId`: the caller's seat, or null when the link has none (write tools then refuse). */
  run(state: S, args: Record<string, unknown>, caller?: { playerId: string | null }): string | ChronicleToolResult
}

/** One chat message, as handed to GameDefinition.chronicle. */
export interface ChronicleChatLine {
  author: string
  text: string
  /** ISO timestamp. */
  at: string
}

/** The effort levels Claude takes (`output_config.effort`). */
export type ChronicleAIEffort = 'low' | 'medium' | 'high' | 'xhigh' | 'max'

/** A request to Claude about the chronicle (PlatformSlots.askClaude). */
export interface ChronicleAIRequest {
  /** What it is, for GameDefinition.chronicleAI.keep ('chapter', 'ask', ...). */
  kind: string
  system: string
  prompt: string
  /** Whatever `keep` needs to know about the state the prompt was built from. */
  context?: unknown
  effort?: ChronicleAIEffort
  maxTokens?: number
  /** The model, one the deployment allows (supabase/functions/_shared/claude.ts); left out, the deployment's default. */
  model?: string
  /** Answer at once and do the work in the background. */
  background?: boolean
  /**
   * Send it through the Message Batches API: half the price, the reply
   * minutes later (at most a day). A background request answers `pending`
   * at once and its result arrives as a move; the platform waits for any
   * other (polling the server), so the caller still gets the reply.
   */
  batch?: boolean
}

/** `pending`: a background request was accepted; what it writes arrives later as a move. `batch`: it went as a batch. */
export type ChronicleAIResponse = { ok: true; text: string; stored: boolean; note?: string; pending?: boolean; batch?: boolean } | { ok: false; error: string }

/** A definition of any game — what the registry holds. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyGameDefinition = GameDefinition<any, any, any>
