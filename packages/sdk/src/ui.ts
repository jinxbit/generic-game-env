import type { ComponentType, ReactNode } from 'react'
import type { GameActionBase, LoggedAction } from './actions.ts'
import type { GameEvent, GameState } from './types.ts'
import type { ChronicleAIRequest, ChronicleAIResponse, ChronicleChatLine } from './gameDefinition.ts'

/**
 * A seated player as the platform hands them to a game's view — the display
 * bits of the app's `players` row.
 */
export interface SeatInfo {
  id: string
  display_name: string
  color: string
}

/** What the platform's in-game screen hands a game's view. */
export interface GameViewProps<TData = unknown, TOptions = unknown, TAction extends GameActionBase = GameActionBase> {
  /** The state to render: live, or a past point while the viewer is reviewing history. */
  state: GameState<TData, TOptions>
  /** Seated players, for display names and colours. */
  players: SeatInfo[]
  /**
   * Which seat this browser acts for, or null to render read-only (a
   * spectator, someone reviewing history, or waiting on the hotseat hand-off).
   * In hotseat and admin mode this follows whoever must act next, not the
   * signed-in account.
   */
  myPlayerId: string | null
  /** True while a submitted action is in flight — disable inputs. */
  submitting: boolean
  /**
   * Submit one game action. The platform routes it to the right write path and shows any rejection.
   * The platform's own host (GamePage) returns a promise that settles once the write is done
   * (accepted or not), so a view can send one action after another; typed `void` so any host and
   * test double fits, and a view must cope when nothing comes back.
   */
  onAction: (action: TAction) => void
  /**
   * Set while the viewer is reviewing history: `state` is then the state at
   * the end of the reviewed step, and this is what the step did — so the
   * view can explain it (highlight what moved, show what changed) rather
   * than just show where it ended. The platform owns the stepping itself
   * (./reviewStops.ts); a view that ignores this still works.
   */
  review?: ReviewStep<TData, TOptions>
  /**
   * Only for a game whose GameUi asks for `layout: 'fullWindow'`: the
   * platform's own pieces of the in-game screen, for the game to dock where
   * it likes (a top bar, a side panel's tabs). The platform still owns them —
   * their state, their actions, history review — the game only places them.
   * Absent in the default page layout, where the platform draws them itself.
   */
  platform?: PlatformSlots
}

/** What a computer player's move took to think of: how much was done, by what the game's player counts, and the seconds it took on so many cores. */
export interface MoveEffort {
  counts: Record<string, number>
  cores: number
  seconds: number
}

/**
 * The platform's pieces of the in-game screen, handed to a full-window game
 * (GameUi.layout). Each is ready to render; a null one is switched off here
 * (no chat in this room, no review in progress, nothing to report).
 */
export interface PlatformSlots {
  /** The room's name. */
  title: string
  /** The menu button and its dropdown (main menu, concede, export, admin mode, room lifecycle). */
  menu: ReactNode
  /** The "Next game" button: another room waiting on this user. */
  nextGame: ReactNode
  /** Undo, Redo and Review history, plus the "Sending…" badge — a compact row of buttons. */
  history: ReactNode
  /** The history-review stepper while the viewer is reviewing history, else null. Clicks elsewhere end the review. */
  reviewBanner: ReactNode | null
  /** Errors, admin-mode and canceled-room notices, the winner banner, the state JSON — else null. */
  notices: ReactNode | null
  /**
   * The room's chat, or null when chat is off. Keep it mounted whether or not
   * it is on screen and pass whether it is (`open`): it counts unread
   * messages while closed (`chatUnread`) and marks them read once open. It
   * fills its container.
   */
  chat: ((open: boolean) => ReactNode) | null
  /**
   * The seats (player ids) computer players have in this room, for a game that
   * shows how its computer player thinks. Absent or empty: none.
   */
  computerPlayers?: string[]
  /** What it took a computer player to think of the move at this place in the log; null where this page didn't think of it, such as before a reload. */
  effortOf?: (index: number) => MoveEffort | null
  /**
   * Keep a move a person has something to say about (a computer player's bad
   * one, or the best there was), with the position it was made in and their
   * comment, for whoever improves the computer player. It changes nothing in the game. Null when the viewer isn't
   * seated; absent from older platforms.
   */
  reportMove?: ((report: MoveReport) => Promise<{ ok: true } | { ok: false; error: string }>) | null
  /**
   * Play a seat's turn again on the side, from an earlier (or the present)
   * position: the view is then drawn on that copy with `replay` set, for that
   * seat, and nothing reaches the game until `replay.playOn`. Null where this
   * page doesn't hold the whole game or no computer player can answer for the
   * others; absent from older platforms.
   */
  startReplay?: ((start: ReplayStart) => Promise<{ ok: true } | { ok: false; error: string }>) | null
  /** The turn being played again on the side, while one is. */
  replay?: Replay | null
  /** Unread chat messages while the chat is closed. */
  chatUnread: number
  /**
   * The room's whole chat as lines, oldest first, for a game's own chronicle
   * export (the `chat` GameDefinition.chronicle takes). Loaded when called —
   * the chat panel pages its messages itself, so the platform holds none to
   * hand over. Null when chat is off; absent from older platforms. A game
   * without a chronicle ignores it.
   */
  chatLines?: (() => Promise<ChronicleChatLine[]>) | null
  /**
   * Send a request to Claude about the chronicle (the `chronicle-ai` Edge
   * Function, for a game with a GameDefinition.chronicleAI): the view builds
   * `system` and `prompt`; the server answers with Claude's text and keeps
   * what the game says to keep. `background`: answer at once and do the work
   * afterwards (a chapter, which then arrives as a move does). Null when the
   * viewer isn't seated (an imported, client-trusted game has it too); absent
   * from older platforms.
   */
  askClaude?: ((request: ChronicleAIRequest) => Promise<ChronicleAIResponse>) | null
  /**
   * The player's private connector link for their own Claude (the
   * `chronicle-mcp` Edge Function): read-only tools from `chronicleAI.tools`
   * over every game they play or host. Null under the same conditions as
   * `askClaude`.
   */
  connectorLink?: (() => Promise<{ ok: true; url: string } | { ok: false; error: string }>) | null
  /**
   * Store a picture for the game (the `chronicle-images` bucket, migration
   * 0005) and give back its public URL, for the game to keep by a move. Null
   * when the viewer isn't seated or the platform has no storage.
   */
  uploadImage?: ((image: Blob) => Promise<{ ok: true; url: string } | { ok: false; error: string }>) | null
  /**
   * The message of the last refused action, as the platform shows it in
   * `notices` (null when there is none) — for a view that wants to show it
   * next to the control that sent the action, too. Optional.
   */
  actionError?: string | null
  /** The narration log (newest first; its lines open history review). It fills its container. */
  log: ReactNode
  /**
   * Undo the last action, the same as the history row's Undo button — for a
   * game's own "Undo last" control. Null when undo isn't available now.
   */
  undo?: (() => void) | null
  /**
   * The same narration as `log`, for a game that draws a log of its own: every
   * line still tied to its entry (`entryIndex`), taken-back ones included, with
   * what the game attached to it (`data`), and the state the lines lead to:
   * the live game's, also while history is being reviewed. `ok` is false when
   * a move couldn't be replayed: the log ends there, short of the game. Null
   * while it can't be told, or is still being read (`logReading`).
   */
  logEvents?: { events: GameEvent[]; state: GameState; ok: boolean } | null
  /** How far a long game's log has been read, 0 to 1, while there is none to show yet. */
  logReading?: number | null
  /**
   * The state right after a log entry (-1: before the first), for a view of
   * its own that steps through part of the past (7 Ages' "What happened").
   * Quick near the end of a long game, where `pastStates` would walk all of
   * it. A hidden-information viewer gets their own view of it. Resolves to
   * null when it can't be had; the slot is absent from older platforms.
   */
  stateAfter?: ((entryIndex: number) => Promise<GameState | null>) | null
  /** Open history review at the point right after a log entry. */
  reviewAt?: ((entryIndex: number) => void) | null
  /**
   * Undo everything from a log entry on, that entry included, as one Undo. The
   * platform asks the player first. Null when undo isn't available now.
   */
  undoFrom?: ((entryIndex: number) => void) | null
  /**
   * The game's whole past, one move at a time, for a view of its own over it
   * (7 Ages' History map). Loaded when called: a hidden-information viewer's
   * past is fetched, and it is only ever their own view of it. Null when it
   * couldn't be loaded; the slot is absent from older platforms.
   */
  pastStates?: (() => Promise<PastStates | null>) | null
}

/** Where a turn is played again from (PlatformSlots.startReplay). */
export interface ReplayStart {
  /** The log entry it starts just before; the length of the log for the game as it stands. */
  from: number
  /** The seat to play; the computer player answers for the others. */
  playerId: string
  /** Whether the seat's part is over, given the position it began from, the one now and the moves between. */
  done: (before: GameState, now: GameState, moves: LoggedAction[]) => boolean
  /** What the game wants kept with the moves once saved, as MoveReport.notes. */
  notes?: unknown
}

/** A turn being played again on the side (PlatformSlots.replay). */
export interface Replay {
  playerId: string
  /** The moves made so far, everybody's. */
  moves: LoggedAction[]
  done: boolean
  /** The player the computer player is thinking for right now. */
  answering: string | null
  /** Why the last move was refused, or the game couldn't go on from here. */
  error: string | null
  /** Take back the seat's last move here; null when it has made none. */
  undo: (() => void) | null
  /** Keep the moves made here with the position they started from, as reportMove does. */
  save: (comment: string) => Promise<{ ok: true } | { ok: false; error: string }>
  /** How many moves of the game itself `playOn` takes back first. */
  takesBack: number
  /**
   * Go on with the game from here: it goes back to where this began and the
   * seat's moves are made in it, up to the first that draws a card or rolls
   * (the game draws its own) or that another player answers; from there on it is played as ever.
   * Null while that is being done.
   */
  playOn: (() => void) | null
  /** Back to the game as it was. */
  leave: () => void
}

/** Moves a person says something about (PlatformSlots.reportMove). */
export interface MoveReport {
  /** The first and the last of their log entries; the position kept is the one before the first. */
  from: number
  to: number
  comment: string
  /** What the game wants kept with it, as JSON: 7 Ages gives what the computer player was thinking. */
  notes?: unknown
}

/**
 * The past as something to walk (PlatformSlots.pastStates): `start`, then each
 * step in turn onto the state before it. The view walks it, so a long game can
 * be read a little at a time without freezing the page.
 */
export interface PastStates {
  /** The state before the first move. */
  start: GameState
  steps: readonly PastStep[]
  /** The state after `step`, given the one before it. Throws when the log doesn't replay. */
  next: (before: GameState, step: PastStep) => GameState
}

export interface PastStep {
  entry: LoggedAction
  /** False for a move an Undo has taken back, and for the Undo itself: `next` still needs it, but it is not part of the game's history. */
  inEffect: boolean
}

/** One step of history review — see GameViewProps.review. */
export interface ReviewStep<TData = unknown, TOptions = unknown> {
  /** The state at the start of the step. */
  before: GameState<TData, TOptions>
  /**
   * The log entries the step covers (the tail of `state.actionHistory`), in
   * the viewer's form: a secret one is a HIDDEN_ACTION placeholder.
   */
  entries: LoggedAction[]
  /** 'turn': the step is one of the game's turns (GameDefinition.reviewStops). 'move': one log entry. */
  granularity: 'turn' | 'move'
}

/** The game's creation-time options form (create-game screen, lobby config editor). */
export interface GameOptionsEditorProps<TOptions = unknown> {
  value: TOptions
  onChange: (value: TOptions) => void
  disabled?: boolean
  /**
   * Which of the game's asset kinds (GameDefinition.assetKinds) the room is
   * set to start from — a specific asset ('chosen') or one picked at Start
   * ('random'). The platform renders the asset pickers itself; this is so the
   * editor can grey out whatever options an asset replaces.
   */
  assets?: Record<string, 'chosen' | 'random'>
}

/** Renders one asset's payload — a thumbnail in pickers and the asset library. */
export interface AssetPreviewProps<TData = unknown> {
  data: TData
}

/** Creates or edits one asset's payload (a map builder, say). */
export interface AssetEditorProps<TData = unknown> {
  /** The payload being edited, or null for a new one. */
  value: TData | null
  /** Called with the payload as it changes; the platform saves the latest valid one on request. */
  onChange: (value: TData) => void
  disabled?: boolean
}

/** The React half of an asset kind (GameDefinition.assetKinds). */
export interface AssetKindUi<TData = unknown> {
  Preview: ComponentType<AssetPreviewProps<TData>>
  /** Omit when assets of this kind only come from games (AssetKind.extract). */
  Editor?: ComponentType<AssetEditorProps<TData>>
}

/**
 * A game package's React half, exported from its `view` entry point — kept
 * separate from the rules so the Edge Functions never load React.
 */
export interface GameUi<TData = unknown, TOptions = unknown, TAction extends GameActionBase = GameActionBase> {
  /** Must match the rules' GameDefinition.id. */
  id: string
  /** One line for the create-game screen's game picker. */
  tagline: string
  View: ComponentType<GameViewProps<TData, TOptions, TAction>>
  /**
   * How the platform lays out the in-game screen. 'page' (the default): a
   * centred column — header, menu, undo/redo, review banner, chat, then the
   * game's view, then the log. 'fullWindow': the game's view fills the whole
   * window (no page scroll) and gets the platform's pieces as
   * `GameViewProps.platform` to dock itself — for games whose board wants
   * every pixel (a world map with docks around it).
   */
  layout?: 'page' | 'fullWindow'
  /**
   * The game has its own way to step through what happened, so the platform
   * leaves its "Review history" button out. The review itself stays: the
   * log's lines and PlatformSlots.reviewAt still open it.
   */
  ownReview?: boolean
  OptionsEditor: ComponentType<GameOptionsEditorProps<TOptions>>
  /** Views for the game's asset kinds, keyed like GameDefinition.assetKinds. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  assetKinds?: Record<string, AssetKindUi<any>>
}

/** A UI for any game — what the app's UI registry holds. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyGameUi = GameUi<any, any, any>

