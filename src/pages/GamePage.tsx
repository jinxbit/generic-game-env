import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ChatPanel } from '../components/ChatPanel'
import { RulesUpdatePanel } from '../components/RulesUpdatePanel'
import { ErrorBanner } from '../components/ErrorBanner'
import { GameLogPanel } from '../components/GameLogPanel'
import { copyText } from '@game-platform/sdk/copyText'
import { applyAction, availableRules, isFrameworkAction, type ChronicleChatLine, findGameDefinition, redactGameLog, replayActions, currentActorId, applyRedoAction, applyUndoAction, buildGameLogFromViewerEntries, isUndoLockedByReveal, movesRulesChange, RULES_CHANGE_OWNER_ONLY, resolveHistory, undoStepsTo, type BuiltGameLog, type GameEvent, moveReviewStops, nextStop, previousStop, sinceLastTurnStop, turnReviewStops, type ViewerLogEntry, type Action, type GameState as EngineGameState } from '@game-platform/sdk'
import type { MoveReport, PlatformSlots, Replay, ReplayStart } from '@game-platform/sdk/ui'
import { useGameUi } from '../games/ui'
import { useAuth } from '../hooks/useAuth'
import { useGameLog } from '../hooks/useGameLog'
import { useChronicleBatches } from '../hooks/useChronicleBatches'
import { useComputerPlayer } from '../hooks/useComputerPlayer'
import { useIsAdmin } from '../hooks/useIsAdmin'
import { useReplay } from '../hooks/useReplay'
import { useRefetchOnVisible } from '../hooks/useRefetchOnVisible'
import { useWarmGameFunctions } from '../hooks/useWarmGameFunctions'
import { isLateMove, LATE_MOVE_ERROR, type MovePosition } from '../lib/movePosition'
import { createMovesAhead, type MovesAhead } from '../lib/movesAhead'
import { useTrafficStats } from '../hooks/useTrafficStats'
import { CHAT_PAGE_SIZE, formatUnreadBadge, getChatDisplayNames, isChatEnabled, listChatMessages, listOlderChatMessages } from '../lib/chatApi'
import type { GameRow, PlayerRow } from '../lib/dbTypes'
import { saveMoveReport } from '../lib/moveReports'
import { effortOf, lastPersonToMove, undoPastComputers, whoseMove } from '../lib/computerPlayers'
import { buildDeltaReplayContextFromState } from '../lib/deltaReplayContext'
import { simpleError, toAppError, type AppError } from '../lib/errors'
import { buildGenesisState } from '../lib/gameGenesis'
import { cryptoRandomSource } from '../lib/randomSource'
import { isViewLogState, viewLogReviewState, type ViewLogHistory } from '../lib/viewLogClient'
import { ignoredRulesVersion, ignoreRulesVersion } from '../lib/ignoredRules'
import { replayedPast, viewLogPast } from '../lib/pastStates'
import {
  applyActionEnforced,
  cancelGame,
  createGameAsset,
  deleteGame,
  deriveBaseFromView,
  duplicateGameAsHotseat,
  getGameByRoomCode,
  getGameState,
  getGameStateRedacted,
  getViewLogHistory,
  listMyGames,
  listPlayers,
  redoActionEnforced,
  setGameVisibility,
  setHotseatPassGate,
  subscribeToGame,
  askChronicleAI,
  chronicleConnectorLink,
  uploadChronicleImage,
  subscribeToGameState,
  subscribeToPlayers,
  undoActionEnforced,
  writeGameState,
  type DeltaReplayContext,
  type GameEnforcementResult,
  type GameStateSnapshot,
} from '../lib/gameApi'
import { loadCachedGameState, saveCachedGameState } from '../lib/gameStateCache'
import { encodeGameStateExport } from '../lib/gameStateExport'
import { gamePath, isCanceled as isMyGameCanceled, isFinished as isMyGameFinished, isMyTurn as isMyGameTurn, latestUpdatedAt as latestMyGameUpdatedAt, type MyGameEntry } from '../lib/myGamesView'
import { setPendingRedirect } from '../lib/pendingRedirect'

/**
 * Two players' writes racing the game_state row's optimistic-concurrency
 * `version` check is the COMMON case in a simultaneous phase, not a rare
 * edge case — both players moving within milliseconds of each other. The
 * loser isn't in any real conflict (their move is still valid against the
 * fresher state), so the client-trusted path retries transparently against
 * the latest state. Capped so a genuinely stuck case still surfaces an error.
 */
const MAX_WRITE_RETRIES = 3

const NO_COMPUTER_PLAYERS: string[] = []

/** What came of a move, an undo or a redo; `conflict`: refused only because the game had gone on meanwhile. */
type SendResult = { ok: true; state: EngineGameState } | { ok: false; error: string; conflict?: boolean }

const LATE_MOVE: SendResult = { ok: false, error: LATE_MOVE_ERROR, conflict: true }

/** The message for a refusal. None for a computer player's move (one with a `position`) that came too late: it is simply thought of again. */
function refusalToShow(result: SendResult, position?: MovePosition): AppError | null {
  return result.ok || (position && result.conflict) ? null : simpleError(result.error)
}

/** The log of a game that can't be told: one array, so memos over it hold. */
const NO_EVENTS: GameEvent[] = []

/**
 * Whether this game hides information from its viewer: both
 * ruleEnforcementEnabled and hiddenInformationEnabled on. Decides the view
 * push, the undo-lock judgement and the room summary; which endpoint reads
 * the state is usesEdgeReads below.
 */
function usesRedactedReads(game: GameRow): boolean {
  return game.settings.ruleEnforcementEnabled && game.settings.hiddenInformationEnabled
}

/**
 * Whether this game's state reads go through the get-game-state Edge Function
 * (getGameStateRedacted) instead of the raw game_state row: every
 * rule-enforced game. Not for the secrecy — a hotseat or no-hidden-information
 * game gets the whole, unmasked view there (get-game-state/index.ts) — but for
 * the cursor: the device names how much of the log it already holds and gets
 * back only what's new, where the raw row is the whole compressed state every
 * time (about half a MB mid-game for 7 Ages). That matters most in hotseat,
 * whose one shared device reloads on every return to the tab
 * (useRefetchOnVisible) and every cold open. A client-trusted game keeps the
 * raw row: its writes need the true state, read straight from the table.
 */
function usesEdgeReads(game: GameRow): boolean {
  return game.settings.ruleEnforcementEnabled
}

/**
 * `prev` when `next` holds the same data, else `next` — so a refetch that
 * brings nothing new keeps every memo and child keyed on the old identity.
 */
function keepIfUnchanged<T>(prev: T, next: T): T {
  return JSON.stringify(prev) === JSON.stringify(next) ? prev : next
}

/**
 * Picks getGameState vs getGameStateRedacted per usesEdgeReads above.
 * `previous`, when given, is the state to splice an incremental response onto
 * — ignored for a raw-row read.
 */
function fetchGameState(game: GameRow, previous?: EngineGameState | null, replay?: DeltaReplayContext | null): Promise<GameStateSnapshot | null> {
  return usesEdgeReads(game) ? getGameStateRedacted(game.id, previous, replay ?? undefined) : getGameState(game.id)
}

/**
 * The in-game screen: the platform shell (header, menu, undo/redo, history
 * review, hotseat hand-off, admin mode, chat, log, room lifecycle) around the
 * game's own view (its package's `view` entry, via src/games/ui.ts). Everything game-specific is in the
 * game slot; this file only knows the generic GameState envelope.
 */
export function GamePage() {
  const { roomCode } = useParams<{ roomCode: string }>()
  // One mount per room. "Next game" and "Duplicate as hot seat" go straight
  // from one room to another, and the router would keep this component and
  // with it the last room's state: its board under the new room's name until
  // the new one loaded, its state saved as the new room's cached one, and its
  // moves still being sent applied to the new board.
  return <GameRoom key={roomCode} roomCode={roomCode} />
}

function GameRoom({ roomCode }: { roomCode: string | undefined }) {
  const { session, loading: authLoading } = useAuth()
  const isAdmin = useIsAdmin(session?.user ?? null)
  const trafficStats = useTrafficStats()
  const navigate = useNavigate()

  useEffect(() => {
    if (authLoading || session || !roomCode) return
    setPendingRedirect(`/game/${roomCode}`)
    navigate('/', { replace: true })
  }, [authLoading, session, roomCode, navigate])

  const [game, setGame] = useState<GameRow | null>(null)
  const gameUi = useGameUi(game?.game_type ?? null)
  const [roomNotFound, setRoomNotFound] = useState(false)
  const [loadError, setLoadError] = useState<AppError | null>(null)
  /** The first read of the game's state brought nothing back: shown with a "Try again" while there is still no state (retryLoad). */
  const [stateLoadFailed, setStateLoadFailed] = useState(false)
  const [players, setPlayers] = useState<PlayerRow[]>([])
  const [gameState, setGameState] = useState<EngineGameState | null>(null)
  const [version, setVersion] = useState<number | null>(null)
  /**
   * The newest `version` actually applied to `gameState`, independent of
   * React state (which only updates after a render) — guards
   * applyGameStateSnapshot below against two in-flight fetches resolving out
   * of order. Also handed to subscribeToGameState as `getAppliedVersion`, so
   * the realtime echo of this client's own write skips its refetch.
   */
  const latestVersionRef = useRef<number | null>(null)
  /**
   * The *base* behind the rendered view: the state replayed up to this
   * viewer's safe actionHistory prefix, before any in-flight overlay
   * (@game-platform/sdk's inFlightOverlay.ts). This — never the view — seeds the next delta
   * request and gets cached, because the view has the overlay's effects baked
   * in and would double-apply them once those actions became visible.
   */
  const latestBaseRef = useRef<EngineGameState | null>(null)
  /**
   * Everything getGameStateRedacted needs to rebuild a state from actions
   * instead of being handed one — assigned during render below once
   * `genesis` exists. A ref because the effects that read it are declared
   * above it.
   */
  const deltaContextRef = useRef<DeltaReplayContext | null>(null)

  /**
   * Applies a freshly fetched state/version pair, discarding it if it's no
   * newer than what's already showing — realtime refetches, tab-focus
   * refetches and this client's own writes can resolve out of order. Every
   * call site that sets `gameState`/`version` should go through this.
   */
  function applyGameStateSnapshot(snapshot: GameStateSnapshot) {
    if (latestVersionRef.current !== null && snapshot.version <= latestVersionRef.current) return
    latestVersionRef.current = snapshot.version
    latestBaseRef.current = snapshot.base ?? null
    confirmedStateRef.current = snapshot.state
    setVersion(snapshot.version)
    // While moves shown ahead of the server are still on their way, they stay
    // on screen; the server's state replaces them once the last is confirmed
    // (submitShownAhead).
    if (!movesAheadRef.current?.pending) showState(snapshot.state)
  }

  /** The state the server last confirmed, and the state on screen — ahead of it while moves shown at once are on their way (submitShownAhead). */
  const confirmedStateRef = useRef<EngineGameState | null>(null)
  const shownStateRef = useRef<EngineGameState | null>(null)
  const [movesAheadCount, setMovesAheadCount] = useState(0)
  /** The last move sent without being shown ahead, while it is on its way (movesLanded). */
  const sendingRef = useRef<Promise<boolean> | null>(null)
  /** Sends the moves shown at once, in order (src/lib/movesAhead.ts). Built once; its handlers only touch refs and state setters. */
  const movesAheadRef = useRef<MovesAhead<{ gameId: string; action: Action; position?: MovePosition }> | null>(null)
  if (!movesAheadRef.current) {
    movesAheadRef.current = createMovesAhead<{ gameId: string; action: Action; position?: MovePosition }, { state: EngineGameState; base?: EngineGameState; version: number }>({
      send: async ({ gameId, action, position }) => {
        const result = await applyActionEnforced(gameId, action, latestBaseRef.current, deltaContextRef.current ?? undefined, position)
        // A computer player's move that came too late is simply thought of again: nothing for a person to know or do.
        return result.ok ? result : { ...result, quiet: Boolean(position && result.conflict) }
      },
      confirmed: (result) => applyGameStateSnapshot({ state: result.state, base: result.base, version: result.version }),
      refused: (error, quiet) => !quiet && setActionError(typeof error === 'string' ? simpleError(error) : toAppError(error, 'Failed to send the move')),
      settled: () => {
        if (confirmedStateRef.current) showState(confirmedStateRef.current)
      },
      pendingChanged: setMovesAheadCount,
    })
  }
  function showState(state: EngineGameState) {
    shownStateRef.current = state
    setGameState(state)
  }

  /**
   * Persists every accepted snapshot's base to IndexedDB (gameStateCache.ts),
   * so a later cold open can ask for a delta instead of a full state.
   * Derives the base from the view when the response didn't carry one (the
   * normal case on a cold open, before `players` has loaded). Fire-and-forget.
   */
  useEffect(() => {
    if (!game || !session || !gameState || version === null) return
    let base = latestBaseRef.current
    if (!base) {
      const replay = deltaContextRef.current
      // `gameState` is a move shown ahead of the server: not this version's base.
      if (!replay || movesAheadRef.current?.pending) return
      base = deriveBaseFromView(gameState, replay) ?? null
      latestBaseRef.current = base
    }
    if (!base) return
    void saveCachedGameState(game.id, session.user.id, version, base)
    // Keyed on the ids, not the objects: `game` gets a new identity on every
    // unrelated `games` row change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game?.id, session?.user?.id, gameState, version, players.length])

  const [actionError, setActionError] = useState<AppError | null>(null)
  /** True while a move is in flight — shown as a "Sending…" badge and passed to the game view. */
  const [submitting, setSubmitting] = useState(false)
  const [showStateJson, setShowStateJson] = useState(false)
  /** Site-admin-only summary of `game.settings`. */
  const [showRoomConfig, setShowRoomConfig] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const [chatOpen, setChatOpen] = useState(false)
  const [chatUnreadCount, setChatUnreadCount] = useState(0)
  /** Mirrors the `chat_enabled` kill switch so the header's toggle button hides too. */
  const [chatEnabled, setChatEnabled] = useState(false)
  useEffect(() => {
    let cancelled = false
    isChatEnabled()
      .then((value) => {
        if (!cancelled) setChatEnabled(value)
      })
      .catch(() => {
        if (!cancelled) setChatEnabled(false)
      })
    return () => {
      cancelled = true
    }
  }, [])
  const reviewBannerRef = useRef<HTMLDivElement>(null)
  const [copiedStateJson, setCopiedStateJson] = useState(false)
  const [copiedStateExport, setCopiedStateExport] = useState(false)
  const [stateExportError, setStateExportError] = useState<AppError | null>(null)
  const [undoing, setUndoing] = useState(false)
  const [redoing, setRedoing] = useState(false)
  /**
   * Room admin mode: lets the room owner or a site admin act on behalf of
   * whichever player the game is waiting on (e.g. to unstick an AFK player),
   * and is what the server-side override for discarding another player's
   * undone action is gated on. A persisted, logged, shared
   * `GameState.adminModeActive` toggled by SET_ADMIN_MODE — not a page-local
   * toggle — so every client agrees and the log records when it was on.
   */
  const adminModeActive = gameState?.adminModeActive ?? false
  /** Undo/redo availability — a pure read of the shared, logged history (@game-platform/sdk's historyFold.ts). */
  const historyPointer = useMemo(() => (gameState ? resolveHistory(gameState.actionHistory) : { effective: [], canUndo: false, canRedo: false }), [gameState])
  /**
   * History review: step through past points in the game without touching
   * the live `game_state` row. `null` means "showing the live game";
   * otherwise an index into `gameState.actionHistory` (0 = genesis, N = the
   * state right after the Nth logged entry), replayed purely client-side.
   *
   * The one review mode for every game (@game-platform/sdk's reviewStops.ts):
   * it steps a turn at a time — the game's own turns
   * (GameDefinition.reviewStops), or rounds — or a move at a time, and hands
   * the game's view each step (GameViewProps.review) so the game can explain
   * what happened in it.
   */
  const [reviewIndex, setReviewIndex] = useState<number | null>(null)
  const [reviewGranularity, setReviewGranularity] = useState<'turn' | 'move'>('turn')
  /** The room whose "Change rules version" (room menu) is open. */
  const [choosingRulesIn, setChoosingRulesIn] = useState<string | null>(null)
  /** The rules update ignored just now, for this room (kept across visits by ignoredRules.ts). */
  const [ignoredRules, setIgnoredRules] = useState<{ gameId: string; version: number } | null>(null)
  const logPanelRef = useRef<HTMLDivElement>(null)
  /**
   * Hotseat pass-and-play: which seated player the shared device is currently
   * "handed to" — distinct from auth identity, since every hotseat seat
   * shares the host's user_id (gameApi.ts's addLocalPlayer). Null until
   * confirmed via the pass-the-device gate below.
   */
  const [hotseatActivePlayerId, setHotseatActivePlayerId] = useState<string | null>(null)
  const [lifecycleBusy, setLifecycleBusy] = useState(false)
  const [lifecycleError, setLifecycleError] = useState<AppError | null>(null)
  const [duplicating, setDuplicating] = useState(false)
  const [duplicateError, setDuplicateError] = useState<AppError | null>(null)
  /** Other games the signed-in user is seated in — drives the "Next game" button. Refreshed on load and tab focus. */
  const [otherMyGames, setOtherMyGames] = useState<MyGameEntry[]>([])

  useEffect(() => {
    if (!menuOpen) return
    function handlePointerDown(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false)
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [menuOpen])

  /** Bumped by "Try again" after the room itself couldn't be read, to read it once more. */
  const [roomLoadAttempt, setRoomLoadAttempt] = useState(0)
  useEffect(() => {
    if (!roomCode) return
    let cancelled = false
    void (async () => {
      try {
        const foundGame = await getGameByRoomCode(roomCode)
        if (cancelled) return
        if (!foundGame) {
          setRoomNotFound(true)
          return
        }
        setGame(foundGame)
        const foundPlayers = await listPlayers(foundGame.id)
        if (!cancelled) setPlayers(foundPlayers)
      } catch (err) {
        if (!cancelled) setLoadError(toAppError(err, 'Failed to load room'))
      }
    })()
    return () => {
      cancelled = true
    }
  }, [roomCode, roomLoadAttempt])

  useEffect(() => {
    if (!session) return
    let cancelled = false
    listMyGames(session.user.id, game?.id)
      .then((entries) => {
        if (!cancelled) setOtherMyGames(entries)
      })
      .catch(() => {
        // Best-effort: the "Next game" button just stays disabled if this fails.
      })
    return () => {
      cancelled = true
    }
  }, [session, game?.id])

  useRefetchOnVisible(() => {
    if (!session) return
    listMyGames(session.user.id, game?.id)
      .then((fresh) => setOtherMyGames((prev) => keepIfUnchanged(prev, fresh)))
      .catch(() => {})
  })

  // Realtime subscriptions miss anything that changed while the tab was
  // backgrounded and its socket dropped — refetch this room on focus. The
  // refetched row and roster are nearly always what we already hold, so they
  // only replace it when something changed (keepIfUnchanged): a new `game`
  // or `players` identity rebuilds genesis, the whole narration log and the
  // game's view, which on a phone is a visible "reload" on every return
  // from another app.
  // Best-effort, like the subscriptions it backs up: a phone often wakes up
  // before its connection does, and the next change or return fetches again.
  useRefetchOnVisible(() => {
    if (!roomCode || !game) return
    getGameByRoomCode(roomCode)
      .then((fresh) => {
        if (fresh) setGame((prev) => keepIfUnchanged(prev, fresh))
      })
      .catch(() => {})
    fetchGameState(game, latestBaseRef.current, deltaContextRef.current)
      .then((snapshot) => {
        if (snapshot) applyGameStateSnapshot(snapshot)
      })
      .catch(() => {})
    listPlayers(game.id)
      .then((fresh) => setPlayers((prev) => keepIfUnchanged(prev, fresh)))
      .catch(() => {})
  })

  useEffect(() => {
    if (!game) return
    const gameId = game.id
    const edgeReads = usesEdgeReads(game)
    // The view push only carries a hidden-information viewer's view-log patch;
    // nothing is pushed to anyone else, so only they join its channel.
    const pushUserId = usesRedactedReads(game) ? session?.user?.id ?? null : null
    let cancelled = false
    // A version number is only comparable within the same game's row.
    latestVersionRef.current = null
    latestBaseRef.current = null

    void (async () => {
      // A state this user materialised in a previous session, read back from
      // IndexedDB so this very first fetch can ask for a delta. The replay
      // context is rebuilt from the cached state itself, since `players` (and
      // with it `genesis`) hasn't loaded yet. A stale cache just costs one
      // hash mismatch and a full fetch.
      const userId = session?.user?.id
      const cached = userId ? await loadCachedGameState(gameId, userId) : null
      const replay = deltaContextRef.current ?? (cached ? buildDeltaReplayContextFromState(game, cached) : null)
      const snapshot = await fetchGameState(game, cached, replay).catch(() => null)
      if (cancelled) return
      if (snapshot) applyGameStateSnapshot(snapshot)
      else setStateLoadFailed(true)
    })()

    const unsubscribeGameState = subscribeToGameState(gameId, applyGameStateSnapshot, edgeReads, () => latestVersionRef.current, () => latestBaseRef.current, () => deltaContextRef.current, pushUserId)
    const unsubscribePlayers = subscribeToPlayers(gameId, () => {
      listPlayers(gameId)
        .then((fresh) => setPlayers((prev) => keepIfUnchanged(prev, fresh)))
        .catch(() => {})
    })
    // Merge onto the last known row: Realtime omits an unchanged TOASTed
    // column (a large `settings`) from an UPDATE's payload.
    const unsubscribeGame = subscribeToGame(gameId, (updated) => setGame((prev) => (prev ? { ...prev, ...updated } : updated)))

    return () => {
      cancelled = true
      unsubscribeGameState()
      unsubscribePlayers()
      unsubscribeGame()
    }
    // Keyed on the room id only: subscribeToGame calls setGame on every row
    // change, and re-running this would tear down every channel for nothing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game?.id])

  /** "Try again" after the first load failed: reads the room, its players and its state once more. */
  async function retryLoad() {
    if (!game || !roomCode) return
    setStateLoadFailed(false)
    try {
      const [freshGame, freshPlayers, snapshot] = await Promise.all([getGameByRoomCode(roomCode), listPlayers(game.id), fetchGameState(game)])
      if (freshGame) setGame((prev) => keepIfUnchanged(prev, freshGame))
      setPlayers((prev) => keepIfUnchanged(prev, freshPlayers))
      if (snapshot) applyGameStateSnapshot(snapshot)
      else setStateLoadFailed(true)
    } catch {
      setStateLoadFailed(true)
    }
  }

  /** Reads the whole state from the server and shows what it holds, unless moves are on their way (useComputerPlayer). */
  async function refreshState() {
    if (!game) return
    const snapshot = await fetchGameState(game)
    if (snapshot) applyGameStateSnapshot(snapshot)
    const confirmed = confirmedStateRef.current
    if (confirmed && confirmed !== shownStateRef.current && !movesAheadRef.current?.pending) showState(confirmed)
  }

  const isCreator = game?.created_by === session?.user.id
  // A finished game still reads `game.status === 'active'` (see dbTypes.ts's
  // GameRow comment), so the engine status rules out canceling a finished game.
  const canCancel = isCreator && game?.status === 'active' && gameState?.status !== 'completed'
  // Admins bypass both the ownership and status restrictions — the RLS
  // policy is the real guard.
  const canDelete = (isCreator && game?.status === 'canceled') || isAdmin
  const canEditVisibility = isCreator && game?.status !== 'canceled'
  const isHotseat = game?.play_mode === 'hotseat'
  /**
   * Who may switch on admin mode: the room owner or a site admin. Hotseat is
   * excluded — it already lets one device act as whoever's turn it is.
   */
  const canAdminOverride = (isCreator || isAdmin) && !isHotseat

  /** Who may move the game to newer rules (CHANGE_RULES): the room owner or a site admin, hotseat included. */
  const canChangeRules = isCreator || isAdmin

  // When set, `me` in hotseat just follows whoever must act next, and the
  // pass-the-device gate never shows.
  const skipHotseatGate = game?.settings.skipHotseatPassGate ?? false
  const computerPlayers = (isHotseat && game?.settings.computerPlayers) || NO_COMPUTER_PLAYERS
  const toMove = useMemo(() => (gameState ? whoseMove(gameState, computerPlayers) : null), [gameState, computerPlayers])
  /** Whichever seated player must act next (@game-platform/sdk's turnOrder.ts): a person before a computer player, which plays by itself meanwhile (whoseMove). */
  const pendingActorId = gameState ? (toMove?.person ?? currentActorId(gameState)) : null
  /** The computer player whose move is awaited, if only computer players' are. Nobody is handed the device for it, and the screen stays with the person who had it. */
  const computerActorId = pendingActorId !== null && computerPlayers.includes(pendingActorId) ? pendingActorId : null
  const needsHotseatGate = isHotseat && !skipHotseatGate && pendingActorId !== null && !computerActorId && pendingActorId !== hotseatActivePlayerId
  const hotseatSeatId =
    computerActorId && gameState && (skipHotseatGate || !hotseatActivePlayerId)
      ? lastPersonToMove(gameState.actionHistory, players.map((p) => p.id), computerPlayers)
      : skipHotseatGate
        ? pendingActorId
        : hotseatActivePlayerId

  /**
   * `me` is "which seated player does this browser act on behalf of" — every
   * submitted action's `playerId` derives from it. Hotseat makes it follow
   * whoever must act next (the first seat once nobody must); admin mode does the same for the room owner or a
   * site admin in live/async, falling back to their own seat once nobody is
   * pending.
   */
  const me = isHotseat
    ? (players.find((p) => p.id === hotseatSeatId) ??
      // Nobody to act (a finished game, or an imported one opened between turns): still a player at this
      // table, so things any seat may do (a game's chronicle, its AI) stay open. Every seat is this account's.
      (pendingActorId === null ? players.find((p) => p.user_id === session?.user.id) : undefined))
    : adminModeActive && canAdminOverride && pendingActorId
      ? (players.find((p) => p.id === pendingActorId) ?? players.find((p) => p.user_id === session?.user.id))
      : players.find((p) => p.user_id === session?.user.id)
  /** The signed-in user's own seat, regardless of admin mode — who SET_ADMIN_MODE is narrated as. */
  const ownSeat = players.find((p) => p.user_id === session?.user.id)
  // A rule-enforced game's next move goes to apply-action: have a worker
  // started for it while this browser may act (functionWarmup.ts).
  const mayActNow = Boolean(game?.settings.ruleEnforcementEnabled) && gameState?.status === 'active' && (isHotseat ? gameState.pendingPlayerIds.length > 0 : !!ownSeat && gameState.pendingPlayerIds.includes(ownSeat.id))
  useWarmGameFunctions(mayActNow, version)
  /** A turn played again on the side (PlatformSlots.startReplay), while the game itself waits. */
  const replaying = useReplay()
  const [playingOn, setPlayingOn] = useState(false)
  // The owner's page plays for the computer players (src/lib/computerPlayers.ts).
  useComputerPlayer({
    state: gameState,
    playerId: isCreator ? (toMove?.computer ?? null) : null,
    alongside: gameState?.pendingPlayerIds.filter((id) => computerPlayers.includes(id)),
    playing: reviewIndex === null && !replaying.run && !submitting && !undoing && !redoing && game?.status !== 'canceled',
    submit: submitAction,
    redo: handleRedo,
    refresh: refreshState,
    fail: (message) => setActionError(simpleError(message)),
  })
  /** An Undo has somewhere to go: with computer players, a move a person made (handleUndo). */
  const canUndoHere = historyPointer.canUndo && (!computerPlayers.length || (gameState !== null && undoPastComputers(gameState.actionHistory, computerPlayers) !== null))
  // Chronicle requests sent as batches are collected while the game is open (useChronicleBatches).
  const chronicleBatches = useChronicleBatches(game?.id ?? null, !!ownSeat && !!game && !!findGameDefinition(game.game_type, gameState?.rulesVersion ?? game.settings.rulesVersion)?.chronicleAI)
  const canConcede = !!me && gameState?.status === 'active' && !gameState.players.find((p) => p.id === me.id)?.eliminated

  /**
   * Deterministically rebuilt from the game's row + seated players
   * (buildGenesisState), plus the random numbers setup drew, which every
   * copy of the state carries (`setupRandom`) — genesis itself isn't stored.
   * Memoized on the fields genesis reads, not `players`' or the state's
   * identity, which change on every refetch.
   */
  const playersSignature = useMemo(() => JSON.stringify(players.map((p) => ({ id: p.id, name: p.display_name, color: p.color }))), [players])
  const setupRandomSignature = JSON.stringify(gameState?.setupRandom ?? [])
  const genesis = useMemo(() => {
    if (!game || players.length === 0) return null
    try {
      return buildGenesisState(game, players, JSON.parse(setupRandomSignature) as number[])
    } catch {
      return null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, players.length, playersSignature, setupRandomSignature])

  /**
   * Whether this game's lockRevealedInformationEnabled refuses a bare Undo
   * right now, for someone without the admin-mode override
   * (isUndoLockedByReveal), so the button doesn't offer an undo that will be
   * refused. Not judged on a redacted view: that log stops at the first
   * entry still secret from this viewer, so its last entry needn't be the
   * one Undo would revert — there the undo-action Edge Function, which has
   * the whole log, makes the call and says why. For a client-trusted game
   * this is the only check (handleUndo repeats it on the freshest state).
   */
  const undoLockedByReveal = useMemo(() => {
    if (!game || !genesis || !gameState || isHotseat) return false
    if (usesRedactedReads(game) && !isAdmin) return false
    try {
      return isUndoLockedByReveal(genesis, gameState)
    } catch {
      return false
    }
  }, [game, genesis, gameState, isHotseat, isAdmin])
  const undoBlockedByReveal = undoLockedByReveal && !(adminModeActive && canAdminOverride)

  /** Taking a rules change back, or bringing it again, is up to whoever may make one. */
  const rulesChangeLocked = useMemo(
    () => (gameState && !canChangeRules ? { undo: movesRulesChange(gameState.actionHistory, 'undo'), redo: movesRulesChange(gameState.actionHistory, 'redo') } : { undo: false, redo: false }),
    [gameState, canChangeRules],
  )

  // Assigned during render so the very next fetch already sees it.
  deltaContextRef.current = genesis ? { genesis } : null

  const isReviewingHistory = reviewIndex !== null
  const reviewMaxIndex = gameState?.actionHistory.length ?? 0

  /**
   * Whether `gameState` came from the view log (a redacted viewer of a
   * hidden-information game, viewLogClient.ts): its log is complete but
   * can't be replayed — secret entries are placeholders — so the log and
   * history review read what the server recorded instead.
   */
  const viewLog = isViewLogState(gameState)
  /** Whether this page holds the whole game rather than one player's view of it: only then can it be copied into a hot seat room. */
  const seesWholeGame = !!game && !viewLog && (!usesRedactedReads(game) || isAdmin)
  /**
   * Whether a move can be shown before the server confirms it
   * (submitShownAhead): only where this page holds the whole game — hotseat,
   * or a game without hidden information. A hidden-information view holds
   * placeholders the rules could read as if they were real.
   */
  const showsMovesAhead = !!gameState && !viewLog && (isHotseat || !gameState.hiddenInformationEnabled)
  /**
   * History review for a view-log game: this viewer's view of genesis and
   * every entry's patch, fetched when review opens (reads never need it) and
   * again whenever the log has grown past what was fetched.
   */
  const [viewLogHistory, setViewLogHistory] = useState<ViewLogHistory | null>(null)
  /** That fetch brought nothing back: said where the board would be, with a "Try again" (which clears this, and so fetches again). */
  const [reviewLoadFailed, setReviewLoadFailed] = useState(false)
  useEffect(() => {
    if (!viewLog || reviewIndex === null || !game || !gameState || reviewLoadFailed) return
    if (viewLogHistory && viewLogHistory.entries.length >= gameState.actionHistory.length) return
    let cancelled = false
    getViewLogHistory(game.id)
      .catch(() => null)
      .then((history) => {
        if (cancelled) return
        if (history) setViewLogHistory(history)
        else setReviewLoadFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [viewLog, reviewIndex, game, gameState, viewLogHistory, reviewLoadFailed])

  /** The state after the first `index` log entries — replayed, or for a view-log game patched forward from this viewer's genesis view. */
  const reviewStateAt = useCallback(
    (index: number): EngineGameState | null => {
      if (!gameState) return null
      if (viewLog) return viewLogHistory && viewLogHistory.entries.length >= index ? viewLogReviewState(viewLogHistory, gameState, index) : null
      if (!genesis) return null
      try {
        return replayActions(genesis, gameState.actionHistory.slice(0, index))
      } catch {
        return null
      }
    },
    [genesis, gameState, viewLog, viewLogHistory],
  )

  /** A view-log game's patches as far as the game has come: those held, else fetched. */
  const loadViewLogHistory = async () => {
    if (!game || !gameState) return null
    if (viewLogHistory && viewLogHistory.entries.length >= gameState.actionHistory.length) return viewLogHistory
    const held = await getViewLogHistory(game.id).catch(() => null)
    if (held) setViewLogHistory(held)
    return held
  }

  /** The game's whole past, for a full-window game's own view of it (PlatformSlots.pastStates): the log replayed, or for a view-log game this viewer's patches, fetched like review's. */
  const loadPastStates = async () => {
    if (!game || !gameState) return null
    if (!viewLog) return genesis && replayedPast(genesis, gameState.actionHistory)
    const held = await loadViewLogHistory()
    return held && viewLogPast(held)
  }

  /** Where review can stop: every move, or the game's turns (@game-platform/sdk's reviewStops.ts). */
  const reviewStops = useMemo(() => {
    const entries = gameState?.actionHistory ?? []
    if (reviewGranularity === 'move') return moveReviewStops(entries)
    return turnReviewStops(game ? findGameDefinition(game.game_type, gameState?.rulesVersion ?? game.settings.rulesVersion) : null, entries)
  }, [gameState, game, reviewGranularity])
  /** Where the reviewed step begins — the stop before `reviewIndex`. */
  const reviewStepStart = reviewIndex === null ? null : previousStop(reviewStops, reviewIndex)

  /** The state to render — live, or the reviewed point. */
  const reviewState = useMemo(() => (reviewIndex === null ? null : reviewStateAt(reviewIndex)), [reviewIndex, reviewStateAt])
  /** The state at the start of the reviewed step, for the game to explain the step against. */
  const reviewBefore = useMemo(() => (reviewStepStart === null ? null : reviewStateAt(reviewStepStart)), [reviewStepStart, reviewStateAt])
  const displayState = isReviewingHistory ? reviewState : gameState

  /**
   * The narration log (@game-platform/sdk's gameLog.ts), masked for this
   * viewer (redactGameLog) — always the whole live log, even while reviewing:
   * the log panel marks the reviewed step and what hasn't happened yet at that
   * point, and its lines jump the review to their move.
   */
  const { log: builtLog, reading: logReading, stateAfter: logStateAfter } = useGameLog(game?.id ?? null, genesis, viewLog ? null : gameState)
  const gameLog = useMemo((): BuiltGameLog | null => {
    // A view-log game's entries carry their narration, already worded for
    // this viewer by the server.
    if (viewLog && gameState) return { events: buildGameLogFromViewerEntries(gameState.actionHistory as unknown as ViewerLogEntry[]), state: gameState, ok: true }
    return builtLog && gameState ? { ...builtLog, events: redactGameLog(builtLog.events, gameState, me?.id ?? null) } : null
  }, [builtLog, gameState, me?.id, viewLog])
  /** The state right after a log entry, for a full-window game's own steps through the past (PlatformSlots.stateAfter). */
  const stateAfterEntry = async (index: number): Promise<EngineGameState | null> => {
    if (!viewLog) return logStateAfter(index)
    const held = await loadViewLogHistory()
    return held && gameState && held.entries.length > index ? viewLogReviewState(held, gameState, index + 1) : null
  }
  /** Keeps a computer player's move the viewer calls bad (PlatformSlots.reportMove). */
  const reportMove = async (report: MoveReport): Promise<{ ok: true } | { ok: false; error: string }> => {
    if (!game || !gameState || !ownSeat?.user_id) return { ok: false, error: 'Only a player in this game can report a move.' }
    const before = await stateAfterEntry(report.from - 1)
    if (!before) return { ok: false, error: 'The position before this move could not be read.' }
    return saveMoveReport(game.id, ownSeat.user_id, report, before, gameState)
  }
  const startReplay = async (start: ReplayStart): Promise<{ ok: true } | { ok: false; error: string }> => {
    const before = await stateAfterEntry(start.from - 1)
    if (!before) return { ok: false, error: 'The position could not be read.' }
    replaying.begin(start, before)
    return { ok: true }
  }
  /** Goes on with the game from a turn played again on the side (Replay.playOn). */
  const playOnFromReplay = async () => {
    const run = replaying.run
    if (!run) return
    setPlayingOn(true)
    try {
      await movesLanded()
      const history = () => (shownStateRef.current ?? gameState)?.actionHistory ?? []
      if (undoStepsTo(history(), run.start.from) > 0) {
        await handleUndo({ from: run.start.from, historyLength: history().length })
        // Refused: handleUndo has said why, and the turn stays to be saved or tried again.
        if (undoStepsTo(history(), run.start.from) > 0) return
      }
      for (const { action, random } of run.moves) {
        if (action.playerId !== run.start.playerId || !(await submitAction(action)) || random?.length) break
      }
      replaying.end()
    } finally {
      setPlayingOn(false)
    }
  }
  const replay: Replay | null = replaying.run && {
    playerId: replaying.run.start.playerId,
    moves: replaying.run.moves,
    done: replaying.run.done,
    answering: replaying.run.answering,
    error: replaying.run.error ?? actionError?.message ?? null,
    undo: replaying.run.moves.some((x) => x.action.playerId === replaying.run?.start.playerId) ? replaying.undo : null,
    save: async (comment) => {
      const run = replaying.run
      if (!run || !game || !gameState || !ownSeat?.user_id) return { ok: false, error: 'Only a player in this game can save a move.' }
      return saveMoveReport(game.id, ownSeat.user_id, { from: run.start.from, to: run.start.from - 1, comment, notes: run.start.notes }, run.before, gameState, run.moves)
    },
    takesBack: gameState ? undoStepsTo(gameState.actionHistory, replaying.run.start.from) : 0,
    playOn: playingOn ? null : () => void playOnFromReplay(),
    leave: replaying.end,
  }
  const visibleGameLog = gameLog?.events ?? NO_EVENTS

  /** The most recently updated other game that's waiting on one of this user's seats. */
  const nextGameNeedingInput = useMemo(() => {
    const candidates = otherMyGames.filter((entry) => entry.game.id !== game?.id && !isMyGameFinished(entry) && !isMyGameCanceled(entry) && isMyGameTurn(entry))
    candidates.sort(
      (a, b) => new Date(latestMyGameUpdatedAt(b.game, b.gameStateUpdatedAt)).getTime() - new Date(latestMyGameUpdatedAt(a.game, a.gameStateUpdatedAt)).getTime(),
    )
    return candidates[0] ?? null
  }, [otherMyGames, game?.id])

  /** Header roster in current turn order, falling back to seat order. */
  const headerPlayers = displayState ? displayState.turnOrder.map((id) => players.find((p) => p.id === id)).filter((p): p is PlayerRow => p !== undefined) : players
  const eliminatedPlayers = displayState ? players.filter((p) => !displayState.turnOrder.includes(p.id)) : []

  /** Preconditions shared by every write path below. */
  function writeGuardError(): string | null {
    if (!game || !gameState || version === null) return 'Game not loaded yet'
    if (isReviewingHistory) return 'Exit history review before making changes.'
    if (game.status === 'canceled') return 'This room has been canceled.'
    return null
  }

  /**
   * Runs one of the rule-enforced Edge Function calls and applies its result.
   * The Edge Function did its own compare-and-swap, so there's no retry loop
   * here — a 409 surfaces as an ordinary error.
   */
  async function runEnforced(call: () => Promise<GameEnforcementResult>): Promise<SendResult> {
    const guardError = writeGuardError()
    if (guardError) return { ok: false, error: guardError }
    const result = await call()
    if (!result.ok) return result
    // `base` too — dropping it would send the next request back to a full fetch.
    applyGameStateSnapshot({ state: result.state, base: result.base, version: result.version })
    return { ok: true, state: result.state }
  }

  /**
   * Client-trusted path: writes whatever `computeNext` derives from the
   * current state, retrying against freshly refetched state (up to
   * MAX_WRITE_RETRIES) if the write loses the optimistic-concurrency race.
   * Yields one macrotask first so the "Sending…" badge paints before any
   * expensive rules evaluation blocks the thread.
   */
  async function writeWithRetry(computeNext: (state: EngineGameState) => SendResult): Promise<SendResult> {
    const guardError = writeGuardError()
    if (guardError) return { ok: false, error: guardError }
    if (!game || !gameState || version === null) return { ok: false, error: 'Game not loaded yet' } // narrows for TS
    // The newest held, not this render's: a move of a computer player may have landed since (handleUndo waits for it).
    let state = shownStateRef.current ?? gameState
    let ver = latestVersionRef.current ?? version
    for (let attempt = 0; attempt < MAX_WRITE_RETRIES; attempt++) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0))
      const result = computeNext(state)
      if (!result.ok) return result

      const wrote = await writeGameState(game.id, result.state, ver)
      if (wrote) {
        applyGameStateSnapshot({ state: result.state, version: ver + 1 })
        return result
      }

      const fresh = await getGameState(game.id)
      if (!fresh) return { ok: false, error: 'Game state disappeared unexpectedly.' }
      state = fresh.state
      ver = fresh.version
      applyGameStateSnapshot(fresh)
    }
    return { ok: false, error: "Couldn't sync with the other players' moves — please try again." }
  }

  /**
   * Submits one action. A rule-enforced game posts the raw Action to
   * apply-action, which re-derives the result server-side; every other game
   * runs applyAction() locally and writes the result directly. Answers whether
   * it was accepted. A computer player's move comes with the `position` it was
   * worked out for, and is refused, without a message, once the game has gone
   * on from there (src/lib/movePosition.ts).
   */
  async function submitAction(action: Action, position?: MovePosition): Promise<boolean> {
    // One already being sent isn't on screen yet, so a move shown now would be shown without it, and a computer player would make it
    // again: this one waits for the answer.
    while (sendingRef.current) await sendingRef.current
    if (isLateMove((shownStateRef.current ?? gameState)?.actionHistory ?? [], position)) return false
    if (game?.settings.ruleEnforcementEnabled && showsMovesAhead && !writeGuardError()) {
      const shown = shownStateRef.current ?? gameState
      // No random source: a move that draws one (dice, a shuffle) can't be
      // known before the server rolls it, and is sent the ordinary way.
      const ahead = shown && !isFrameworkAction(action) ? applyAction(shown, action) : null
      if (ahead?.ok) return submitShownAhead(action, ahead.state, position)
    }
    const sending = sendInTurn(action, position)
    sendingRef.current = sending
    try {
      return await sending
    } finally {
      sendingRef.current = null
    }
  }

  /** Every move on its way has been answered. Undo and Redo wait for it: a computer player's may be, though the person hasn't moved (whoseMove). */
  async function movesLanded() {
    while (movesAheadRef.current?.pending || sendingRef.current) {
      await movesAheadRef.current?.idle()
      await sendingRef.current
    }
  }

  /** A move that can't be shown ahead: waits for moves already on their way, so it is sent against the state they lead to. */
  async function sendInTurn(action: Action, position?: MovePosition): Promise<boolean> {
    if (!game) return false
    await movesAheadRef.current?.idle()
    setSubmitting(true)
    try {
      const result = game?.settings.ruleEnforcementEnabled
        ? await runEnforced(() => applyActionEnforced(game.id, action, latestBaseRef.current, deltaContextRef.current ?? undefined, position))
        : await writeWithRetry((state) => (isLateMove(state.actionHistory, position) ? LATE_MOVE : applyAction(state, action, { random: cryptoRandomSource })))
      setActionError(refusalToShow(result, position))
      return result.ok
    } catch (err) {
      setActionError(toAppError(err, 'Failed to send the move'))
      return false
    } finally {
      setSubmitting(false)
    }
  }

  /**
   * Shows a move at once and sends it in the background, as 18xx.games does:
   * the page already ran the same rules the server will (`next`), so the
   * player can carry on while the server checks it. src/lib/movesAhead.ts
   * sends them one after another; the server's answer replaces what was shown
   * once the last is confirmed, and a refusal drops the moves after it and
   * goes back to the last state the server confirmed, with its reason.
   *
   * Only where this page sees the whole game (showsMovesAhead): a hidden-
   * information view could make the rules read a placeholder and show the
   * wrong result.
   */
  async function submitShownAhead(action: Action, next: EngineGameState, position?: MovePosition): Promise<boolean> {
    if (!game || !movesAheadRef.current) return false
    setActionError(null)
    showState(next)
    return movesAheadRef.current.submit({ gameId: game.id, action, position })
  }

  /** Toggles room admin mode. `playerId` is narration-only: the signed-in owner/admin's own seat, not admin mode's `me`. */
  async function handleToggleAdminMode() {
    await submitAction({ type: 'SET_ADMIN_MODE', playerId: ownSeat?.id ?? null, enabled: !adminModeActive })
  }

  /** Moves the game to newer rules, as an entry of its log. `playerId` is narration-only, as for admin mode. */
  async function handleChangeRules(rulesVersion: number) {
    setChoosingRulesIn(null)
    await submitAction({ type: 'CHANGE_RULES', playerId: (isHotseat ? me : ownSeat)?.id ?? null, rulesVersion })
  }

  /** A seated, not-yet-eliminated player gives up — at any point once the game is active. */
  async function handleConcede() {
    if (!me) return
    if (!window.confirm('Concede this game? You will be out of the game — this cannot be undone by yourself.')) return
    await submitAction({ type: 'CONCEDE', playerId: me.id })
  }

  /**
   * Undo: any player, at any time — even after the game has ended — rolls
   * the game back one logged entry. Deliberately not gated on `me` (which is
   * null in some hotseat/post-game states); `me` only narrates who undid.
   * Undo is a logged UNDO_ACTION replayed from genesis (@game-platform/sdk's undoRedo.ts),
   * so every client sees the same result and it survives a reload. The
   * exceptions are a rules change, which is the owner's or an admin's to take
   * back (movesRulesChange), and lockRevealedInformationEnabled
   * (undoLockedByReveal above): the server refuses an enforced game's undo itself, and a client-trusted
   * game's is refused here, against the freshest state writeWithRetry has.
   */
  async function handleUndo(chosen?: { from: number; historyLength: number }) {
    if (!game) return
    // At once, so that no computer player starts another move.
    setUndoing(true)
    try {
      await movesLanded()
      // With computer players at the table, back to the last person's own move (undoPastComputers), counted once theirs are in.
      const latest = shownStateRef.current ?? gameState
      const to = chosen ?? (latest && computerPlayers.length ? undoPastComputers(latest.actionHistory, computerPlayers) : undefined)
      if (to === null) return
      if (game.settings.ruleEnforcementEnabled) {
        const result = await runEnforced(() => undoActionEnforced(game.id, latestBaseRef.current, deltaContextRef.current ?? undefined, to))
        setActionError(result.ok ? null : simpleError(result.error))
        return
      }
      const override = adminModeActive && canAdminOverride
      const result = await writeWithRetry((state) => {
        if (to && to.historyLength !== state.actionHistory.length) return { ok: false, error: 'The game has moved on since. Look at the log again.' }
        const steps = to ? undoStepsTo(state.actionHistory, to.from) : 1
        if (to && steps === 0) return { ok: false, error: 'Nothing left to undo.' }
        if (!canChangeRules && movesRulesChange(state.actionHistory, 'undo', steps)) return { ok: false, error: RULES_CHANGE_OWNER_ONLY }
        const genesisForState = buildGenesisState(game, players, state.setupRandom)
        // Replayed once and handed to the lock check, which would otherwise replay it again.
        const undone = applyUndoAction(genesisForState, state, me?.id ?? null, undefined, steps)
        if (undone.ok && !isHotseat && !override && isUndoLockedByReveal(genesisForState, state, undone.state, steps)) {
          return { ok: false, error: 'That move revealed information to the players, so undoing it takes the room owner or an admin, with room admin mode on.' }
        }
        return undone
      })
      setActionError(result.ok ? null : simpleError(result.error))
    } catch (err) {
      // replayActions throws "Replay failed at action ..." if an earlier
      // action no longer replays under the current rules (e.g. a rules change
      // shipped mid-game). That message is for a developer, not a player.
      if (err instanceof Error && err.message.startsWith('Replay failed')) {
        console.error('Undo: history no longer replays cleanly', err)
        setActionError(simpleError("Can't undo: this game's history no longer replays under the current rules."))
      } else {
        setActionError(toAppError(err, 'Failed to undo'))
      }
    } finally {
      setUndoing(false)
    }
  }

  /**
   * Undo from the log (Lior, 26 Dec 2026: "I want to be able to undo using the
   * log"): takes back every move from raw log entry `from` on, as one Undo.
   * Asked first, because it takes back other players' moves too.
   */
  function handleUndoFrom(from: number) {
    if (!gameState) return
    const history = gameState.actionHistory
    const steps = undoStepsTo(history, from)
    if (steps === 0) return
    const what = steps === 1 ? 'the last move' : `the last ${steps} moves`
    if (!window.confirm(`Undo ${what}? The game goes back to that point for everyone. Redo brings the moves back one at a time, until somebody plays on.`)) return
    setReviewIndex(null)
    void handleUndo({ from, historyLength: history.length })
  }

  /** Redo: appends a REDO_ACTION, re-checked fresh against the current state (see handleUndo). `position`: when a computer player redoes its own move, as for submitAction. */
  async function handleRedo(position?: MovePosition): Promise<boolean> {
    if (!game) return false
    setRedoing(true)
    try {
      await movesLanded()
      if (game.settings.ruleEnforcementEnabled) {
        const result = await runEnforced(() => redoActionEnforced(game.id, latestBaseRef.current, deltaContextRef.current ?? undefined, position))
        setActionError(refusalToShow(result, position))
        return result.ok
      }
      const result = await writeWithRetry((state) =>
        isLateMove(state.actionHistory, position) ? LATE_MOVE : !canChangeRules && movesRulesChange(state.actionHistory, 'redo') ? { ok: false, error: RULES_CHANGE_OWNER_ONLY } : applyRedoAction(buildGenesisState(game, players, state.setupRandom), state, me?.id ?? null),
      )
      setActionError(refusalToShow(result, position))
      return result.ok
    } catch (err) {
      setActionError(toAppError(err, 'Failed to redo'))
      return false
    } finally {
      setRedoing(false)
    }
  }

  async function handleCopyStateJson() {
    if (!gameState) return
    setStateExportError(null)
    try {
      await copyText(JSON.stringify(gameState, null, 2))
      setCopiedStateJson(true)
      setTimeout(() => setCopiedStateJson(false), 1500)
    } catch (err) {
      setStateExportError(toAppError(err, 'Failed to copy the state JSON'))
    }
  }

  /** Copies a compact, self-describing game export (gameStateExport.ts) — handy for bug reports and test fixtures. */
  async function handleCopyStateExport() {
    if (!gameState) return
    setStateExportError(null)
    try {
      await copyText(await encodeGameStateExport(gameState))
      setCopiedStateExport(true)
      setTimeout(() => setCopiedStateExport(false), 1500)
    } catch (err) {
      setStateExportError(toAppError(err, 'Failed to copy game state export'))
    }
  }

  /**
   * Saves what this game can offer as a reusable asset of `kind` — its map,
   * say (GameDefinition.assetKinds' `extract`) — to the signed-in user's
   * library, private until an admin publishes it.
   */
  async function handleSaveAsset(kind: string, label: string) {
    if (!game || !gameState || !session) return
    const data = findGameDefinition(game.game_type, gameState?.rulesVersion ?? game.settings.rulesVersion)?.assetKinds?.[kind]?.extract?.(gameState)
    if (data === null || data === undefined) return
    const name = window.prompt(`Name this ${label.toLowerCase()}`, `${game.name} ${label.toLowerCase()}`)
    if (name === null) return
    setStateExportError(null)
    try {
      await createGameAsset({ gameType: game.game_type, kind, name: name.slice(0, 80), data, userId: session.user.id })
      window.alert(`Saved. Find it under "Manage saved ${label.toLowerCase()}s" when you create a room.`)
    } catch (err) {
      setStateExportError(toAppError(err, `Failed to save the ${label.toLowerCase()}`))
    }
  }

  /** Snapshots this game's current state into a brand-new hotseat room this account owns. The source room is untouched. */
  async function handleDuplicateAsHotseat() {
    if (!game || !gameState || !session) return
    setDuplicating(true)
    setDuplicateError(null)
    try {
      const newGame = await duplicateGameAsHotseat({ sourceGame: game, sourcePlayers: players, sourceState: gameState, hostUserId: session.user.id })
      navigate(`/game/${newGame.room_code}`)
    } catch (err) {
      setDuplicateError(toAppError(err, 'Failed to duplicate game'))
    } finally {
      setDuplicating(false)
    }
  }

  async function handleCancelRoom() {
    if (!game) return
    if (!window.confirm('Cancel this room? Play will be disabled for everyone — this cannot be undone.')) return
    setLifecycleBusy(true)
    setLifecycleError(null)
    try {
      await cancelGame(game.id)
      // Shown at once, not when Realtime echoes this change back: it may not.
      setGame((prev) => (prev ? { ...prev, status: 'canceled' } : prev))
    } catch (err) {
      setLifecycleError(toAppError(err, 'Failed to cancel room'))
    } finally {
      setLifecycleBusy(false)
    }
  }

  async function handleToggleVisibility() {
    if (!game) return
    const visibility = game.visibility === 'public' ? 'private' : 'public'
    setLifecycleBusy(true)
    setLifecycleError(null)
    try {
      await setGameVisibility(game.id, visibility)
      setGame((prev) => (prev ? { ...prev, visibility } : prev))
    } catch (err) {
      setLifecycleError(toAppError(err, 'Failed to update visibility'))
    } finally {
      setLifecycleBusy(false)
    }
  }

  /** Turns the hotseat "pass the device" prompt on or off for this room (owner only, any time). */
  async function handleToggleHotseatPassGate() {
    if (!game) return
    const turningOn = game.settings.skipHotseatPassGate ?? false
    setLifecycleBusy(true)
    setLifecycleError(null)
    try {
      const updated = await setHotseatPassGate(game, !turningOn)
      // Whoever is acting right now keeps going; the prompt starts at the next hand-off.
      if (turningOn) setHotseatActivePlayerId(pendingActorId)
      setGame((prev) => (prev ? { ...prev, ...updated } : updated))
    } catch (err) {
      setLifecycleError(toAppError(err, 'Failed to change the pass-the-device setting'))
    } finally {
      setLifecycleBusy(false)
    }
  }

  async function handleDeleteRoom() {
    if (!game) return
    setLifecycleBusy(true)
    setLifecycleError(null)
    try {
      await deleteGame(game.id)
      navigate('/')
    } catch (err) {
      setLifecycleError(toAppError(err, 'Failed to delete room'))
      setLifecycleBusy(false)
    }
  }

  if (authLoading || !session) return <div className="p-8 text-neutral-400">Loading…</div>
  if (loadError) {
    return (
      <div className="p-8">
        <ErrorBanner message={loadError.message} details={loadError.details} />
        <button
          type="button"
          onClick={() => {
            setLoadError(null)
            setRoomLoadAttempt((n) => n + 1)
          }}
          className="mt-4 rounded-md border border-neutral-700 px-4 py-2 text-sm hover:border-neutral-500"
        >
          Try again
        </button>
      </div>
    )
  }
  if (roomNotFound) return <div className="p-8 text-neutral-400">Room {roomCode} not found.</div>
  if (!game) return <div className="p-8 text-neutral-400">Looking for room {roomCode}…</div>
  // Its board is still downloading (src/games/ui.ts).
  if (gameUi === undefined) return <div className="p-8 text-neutral-400">Loading…</div>

  const menuItemClass = 'px-3 py-2 text-left hover:bg-neutral-800 disabled:opacity-50'
  // The room's game, at the rules version it plays by now. Null when this
  // deployment doesn't host it — the room still loads, its view doesn't.
  const gameDefinition = findGameDefinition(game.game_type, gameState?.rulesVersion ?? game.settings.rulesVersion)
  // A page loaded before the site was updated, on a game that has moved to rules it doesn't have: no board it draws could be trusted.
  if (gameUi && gameState && !gameDefinition) {
    return (
      <div className="flex flex-wrap items-center gap-3 p-8 text-neutral-300">
        <span>This game plays by newer rules (version {gameState.rulesVersion}) than this page has. Reload it; if that doesn&apos;t help, the site has to be updated first.</span>
        <button type="button" onClick={() => window.location.reload()} className="rounded-md border border-neutral-700 px-4 py-2 text-sm hover:border-neutral-500">
          Reload
        </button>
      </div>
    )
  }
  const turnLabel = gameDefinition?.turnLabel ?? 'Turn'
  /** The newer rules the game could move to, for whoever may do that. */
  const newerRules = gameState && canChangeRules && game.status === 'active' ? availableRules(gameState) : []
  const newestRules = newerRules.at(-1)?.version ?? 0
  const rulesIgnored = Math.max(ignoredRulesVersion(game.id), ignoredRules?.gameId === game.id ? ignoredRules.version : 0)
  const choosingRules = choosingRulesIn === game.id
  const showRulesPanel = newerRules.length > 0 && !isReviewingHistory && (choosingRules || newestRules > rulesIgnored)
  const reviewPosition = reviewIndex === null ? 0 : Math.max(0, reviewStops.findIndex((stop) => stop >= reviewIndex))
  const sinceLastTurn = sinceLastTurnStop(reviewStops, gameState?.actionHistory ?? [], me?.id ?? null)
  const reviewStepEntries = reviewIndex !== null && reviewStepStart !== null ? (gameState?.actionHistory.slice(reviewStepStart, reviewIndex) ?? []) : []
  /** "Round 3 · Actions · Bob" — the step's round and phase, and who acted in it. */
  const reviewLabel = (() => {
    if (reviewIndex === null) return ''
    if (reviewIndex === 0) return 'Start of the game'
    const entryCount = gameState?.actionHistory.length ?? 0
    const nothingSince = me !== null && sinceLastTurn === entryCount && reviewIndex === entryCount
    const last = gameState?.actionHistory[reviewIndex - 1]
    const actors = [...new Set(reviewStepEntries.map((entry) => ('playerId' in entry.action ? entry.action.playerId : null)).filter((id): id is string => !!id))]
    const names = actors.map((id) => players.find((p) => p.id === id)?.display_name ?? 'Someone')
    const phase = reviewBefore?.phase ? gameDefinition?.describePhase(reviewBefore.phase) : null
    const label = [last ? `${turnLabel} ${last.turn}` : null, phase || null, names.length > 0 ? names.join(', ') : null].filter(Boolean).join(' · ')
    return nothingSince ? `${label} — nothing has happened since your last turn` : label
  })()

  function openReview() {
    setReviewLoadFailed(false)
    setReviewGranularity('turn')
    const stops = turnReviewStops(gameDefinition, gameState?.actionHistory ?? [])
    setReviewIndex(sinceLastTurnStop(stops, gameState?.actionHistory ?? [], me?.id ?? null))
  }

  function setGranularity(granularity: 'turn' | 'move') {
    setReviewGranularity(granularity)
    if (granularity === 'turn' && reviewIndex !== null) {
      // Snap onto the turn that contains the reviewed move.
      const stops = turnReviewStops(gameDefinition, gameState?.actionHistory ?? [])
      setReviewIndex(stops.find((stop) => stop >= reviewIndex) ?? reviewIndex)
    }
  }

  /**
   * The room's whole chat as chronicle lines, oldest first (PlatformSlots.chatLines):
   * every page of it, each sender by their seat's name, else their custom
   * display name, else 'Player' — the same fallbacks the chat panel uses.
   */
  const loadChatLines = async (): Promise<ChronicleChatLine[]> => {
    const rows = await listChatMessages(game.id)
    for (let page = rows; page.length === CHAT_PAGE_SIZE && rows.length > 0; ) {
      page = await listOlderChatMessages(game.id, rows[0].id)
      rows.unshift(...page)
    }
    const seated = new Map(players.map((p) => [p.user_id, p.display_name]))
    const names = await getChatDisplayNames(rows.map((r) => r.sender_id).filter((id) => !seated.has(id)))
    return rows.map((r) => ({ author: seated.get(r.sender_id) ?? names[r.sender_id] ?? 'Player', text: r.body, at: r.created_at }))
  }

  /** Chat, rendered open or closed; it stays mounted either way so it can count unread messages. */
  const renderChat = (open: boolean, fill = false) => <ChatPanel gameId={game.id} players={players} canPost={!!ownSeat} open={open} onUnreadCountChange={setChatUnreadCount} fill={fill} />
  const menuNode = (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setMenuOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        title="Menu"
        className="rounded-md border border-neutral-700 p-2 hover:border-neutral-500"
      >
        <svg viewBox="0 0 20 20" className="h-5 w-5 fill-current" aria-hidden="true">
          <rect x="2" y="4" width="16" height="2" rx="1" />
          <rect x="2" y="9" width="16" height="2" rx="1" />
          <rect x="2" y="14" width="16" height="2" rx="1" />
        </svg>
      </button>
      {menuOpen && (
        <div
          role="menu"
          className="absolute left-0 top-full z-50 mt-2 flex w-56 flex-col overflow-hidden rounded-md border border-neutral-700 bg-neutral-900 py-1 text-sm shadow-lg"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false)
              navigate('/')
            }}
            title="Return to the main menu — the game keeps going, and you can come back from the room code."
            className={menuItemClass}
          >
            Main menu
          </button>
          {canConcede && (
            <button
              type="button"
              role="menuitem"
              disabled={isReviewingHistory}
              onClick={() => {
                setMenuOpen(false)
                void handleConcede()
              }}
              title="Concede this game — you'll be out of the game and can no longer act."
              className={`${menuItemClass} text-red-400`}
            >
              Concede
            </button>
          )}
          <div role="separator" className="my-1 border-t border-neutral-800" />
          <button
            type="button"
            role="menuitem"
            disabled={!gameState}
            onClick={() => {
              setMenuOpen(false)
              void handleCopyStateExport()
            }}
            title="Copies a game state export (a small JSON file) to the clipboard — paste it into a bug report, or save it as a test fixture."
            className={menuItemClass}
          >
            Copy game export
          </button>
          {gameState &&
            session &&
            Object.entries(gameDefinition?.assetKinds ?? {}).map(([kind, assetKind]) =>
              assetKind.extract && assetKind.extract(gameState) !== null ? (
                <button
                  key={kind}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false)
                    void handleSaveAsset(kind, assetKind.label)
                  }}
                  title={`Save this game's ${assetKind.label.toLowerCase()} to your library, to start other games from.`}
                  className={menuItemClass}
                >
                  Save this {assetKind.label.toLowerCase()}
                </button>
              ) : null,
            )}
          <button
            type="button"
            role="menuitem"
            disabled={!gameState}
            onClick={() => {
              setMenuOpen(false)
              setShowStateJson((v) => !v)
            }}
            title="Inspect the raw game state JSON."
            className={menuItemClass}
          >
            {showStateJson ? 'Hide' : 'Show'} game state JSON
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={!gameState || duplicating || !seesWholeGame}
            onClick={() => {
              setMenuOpen(false)
              void handleDuplicateAsHotseat()
            }}
            title={
              seesWholeGame
                ? "Copy this game's current state into a brand-new hot seat room you own. This game keeps going untouched."
                : "This game hides information from you, so it can't be copied from here."
            }
            className={menuItemClass}
          >
            {duplicating ? 'Duplicating…' : 'Duplicate as hot seat'}
          </button>
          {canEditVisibility && (
            <button
              type="button"
              role="menuitem"
              disabled={lifecycleBusy}
              onClick={() => {
                setMenuOpen(false)
                void handleToggleVisibility()
              }}
              title="Toggle whether this room is listed on the Public rooms screen."
              className={menuItemClass}
            >
              Make {game.visibility === 'public' ? 'private' : 'public'}
            </button>
          )}
          {isHotseat && isCreator && game.status !== 'canceled' && (
            <button
              type="button"
              role="menuitem"
              aria-pressed={!skipHotseatGate}
              disabled={lifecycleBusy}
              onClick={() => {
                setMenuOpen(false)
                void handleToggleHotseatPassGate()
              }}
              title="Whether to show a &quot;pass the device&quot; screen before each player's turn."
              className={menuItemClass}
            >
              {skipHotseatGate ? 'Show' : 'Stop showing'} &quot;pass the device&quot;
            </button>
          )}
          {canChangeRules && gameState?.status === 'active' && (
            <button
              type="button"
              role="menuitem"
              disabled={newerRules.length === 0 || isReviewingHistory}
              onClick={() => {
                setMenuOpen(false)
                setChoosingRulesIn(game.id)
              }}
              title={newerRules.length === 0 ? `This game plays by rules version ${gameState.rulesVersion}; there is no newer one to move to.` : 'Move this game to newer rules. What has been played stays as it was.'}
              className={menuItemClass}
            >
              Change rules version (now {gameState.rulesVersion})
            </button>
          )}
          {canAdminOverride && (
            <button
              type="button"
              role="menuitem"
              aria-pressed={adminModeActive}
              onClick={() => {
                setMenuOpen(false)
                void handleToggleAdminMode()
              }}
              title="Admin mode: act on behalf of whichever player the game is waiting on, and allow discarding another player's undone action. Room owner and site admins only — logged while on."
              className={`${menuItemClass} ${adminModeActive ? 'text-amber-400' : ''}`}
            >
              {adminModeActive ? 'Admin mode: ON' : 'Admin mode'}
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              role="menuitem"
              aria-pressed={showRoomConfig}
              onClick={() => {
                setMenuOpen(false)
                setShowRoomConfig((v) => !v)
              }}
              title="Show this room's configuration. Site admins only."
              className={`${menuItemClass} ${showRoomConfig ? 'text-amber-400' : ''}`}
            >
              {showRoomConfig ? 'Hide' : 'Show'} room configuration
            </button>
          )}
          {isAdmin && (
            <div title="Cumulative network traffic to and from Supabase this session (excluding realtime)." className="px-3 py-2 text-left text-neutral-500">
              Session traffic: {trafficStats}
            </div>
          )}
          {(canCancel || canDelete) && <div role="separator" className="my-1 border-t border-neutral-800" />}
          {canCancel && (
            <button
              type="button"
              role="menuitem"
              disabled={lifecycleBusy}
              onClick={() => {
                setMenuOpen(false)
                void handleCancelRoom()
              }}
              title="Cancel this room — disables further play; it stays visible for reference until deleted."
              className={`${menuItemClass} text-red-400`}
            >
              Cancel room
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              role="menuitem"
              disabled={lifecycleBusy}
              onClick={() => {
                setMenuOpen(false)
                void handleDeleteRoom()
              }}
              title="Permanently delete this room."
              className={`${menuItemClass} text-red-400`}
            >
              Delete room
            </button>
          )}
        </div>
      )}
    </div>
  )
  const nextGameNode = (
    <button
      type="button"
      disabled={!nextGameNeedingInput}
      onClick={() => {
        if (nextGameNeedingInput) navigate(gamePath(nextGameNeedingInput))
      }}
      title={nextGameNeedingInput ? `${nextGameNeedingInput.game.name} is waiting on you — click to switch to it.` : 'No other game is waiting on you right now.'}
      className={`rounded-md border px-3 py-1 text-sm hover:border-neutral-500 disabled:opacity-50 ${
        nextGameNeedingInput ? 'border-amber-500 text-amber-400' : 'border-neutral-700'
      }`}
    >
      Next game
    </button>
  )
  const historyNode = (
    <div className="flex flex-wrap items-center gap-2">
      {computerActorId && !isReviewingHistory && game.status !== 'canceled' ? (
        <span className="text-xs text-neutral-500">{players.find((p) => p.id === computerActorId)?.display_name} is playing…</span>
      ) : (
        (submitting || movesAheadCount > 0) && <span className="text-xs text-neutral-500">Sending…</span>
      )}
      <button
        type="button"
        disabled={undoing || isReviewingHistory || !gameState || !canUndoHere || undoBlockedByReveal || rulesChangeLocked.undo}
        onClick={() => void handleUndo()}
        title={
          rulesChangeLocked.undo
            ? RULES_CHANGE_OWNER_ONLY
            : undoBlockedByReveal
            ? 'That move revealed information to the players, so only the room owner or an admin, with admin mode on, can undo it.'
            : 'Undo the last action — any player can do this, at any time, even after the game has ended.'
        }
        className="rounded-md border border-neutral-700 px-3 py-1 text-sm hover:border-neutral-500 disabled:opacity-50"
      >
        {undoing ? 'Undoing…' : 'Undo'}
      </button>
      <button
        type="button"
        disabled={redoing || isReviewingHistory || !historyPointer.canRedo || rulesChangeLocked.redo}
        onClick={() => void handleRedo()}
        title={rulesChangeLocked.redo ? RULES_CHANGE_OWNER_ONLY : 'Redo the last undone action.'}
        className="rounded-md border border-neutral-700 px-3 py-1 text-sm hover:border-neutral-500 disabled:opacity-50"
      >
        {redoing ? 'Redoing…' : 'Redo'}
      </button>
      {(!gameUi?.ownReview || isReviewingHistory) && <button
        type="button"
        disabled={!gameState || reviewMaxIndex === 0}
        onClick={() => (isReviewingHistory ? setReviewIndex(null) : openReview())}
        title="Step through the game's history, a turn or a move at a time, starting right after your own last turn. Unlike Undo, this never touches the live game."
        className={`rounded-md border px-3 py-1 text-sm hover:border-neutral-500 disabled:opacity-50 ${
          isReviewingHistory ? 'border-amber-500 text-amber-400' : 'border-neutral-700'
        }`}
      >
        {isReviewingHistory ? 'Exit review' : 'Review history'}
      </button>}
    </div>
  )
  /** Undo is there to press at all (the server still judges each move an undo from the log takes back). */
  // A redacted view without a view log ends at the first move still secret from this viewer, so neither its
  // length nor its count of moves is the game's: the undo-action Edge Function would refuse it.
  const undoFromLog = undoing || submitting || !gameState || !historyPointer.canUndo || !(viewLog || seesWholeGame) ? null : handleUndoFrom
  const reviewBannerNode = isReviewingHistory ? (
    <div ref={reviewBannerRef} className="flex flex-wrap items-center gap-3 rounded-md border border-amber-700/40 bg-amber-500/10 p-3 text-sm text-amber-200">
      <span className="font-medium">Reviewing history</span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={reviewIndex === sinceLastTurn}
          onClick={() => setReviewIndex(sinceLastTurn)}
          title="Jump to right after your own last move — what everyone else did since."
          className="rounded-md border border-amber-700/60 px-2 py-0.5 hover:border-amber-400 disabled:opacity-40"
        >
          Since your last turn
        </button>
        <button
          type="button"
          disabled={reviewIndex === null || previousStop(reviewStops, reviewIndex) === null}
          onClick={() => setReviewIndex((i) => (i === null ? i : (previousStop(reviewStops, i) ?? i)))}
          className="rounded-md border border-amber-700/60 px-2 py-0.5 hover:border-amber-400 disabled:opacity-40"
        >
          ← Prev
        </button>
        <input
          type="range"
          min={0}
          max={reviewStops.length - 1}
          value={reviewPosition}
          onChange={(e) => setReviewIndex(reviewStops[Number(e.target.value)] ?? 0)}
          aria-label={reviewGranularity === 'turn' ? 'Turn' : 'Move'}
          className="w-40"
        />
        <button
          type="button"
          disabled={reviewIndex === null || nextStop(reviewStops, reviewIndex) === null}
          onClick={() => setReviewIndex((i) => (i === null ? i : (nextStop(reviewStops, i) ?? i)))}
          className="rounded-md border border-amber-700/60 px-2 py-0.5 hover:border-amber-400 disabled:opacity-40"
        >
          Next →
        </button>
      </div>
      <span>
        {reviewLabel}
        {reviewIndex !== null && reviewIndex > 0 && (
          <span className="text-amber-300/70">
            {' '}
            ({reviewPosition} of {reviewStops.length - 1})
          </span>
        )}
      </span>
      <div role="group" aria-label="Step size" className="flex overflow-hidden rounded-md border border-amber-700/60 text-xs">
        {(['turn', 'move'] as const).map((granularity) => (
          <button
            key={granularity}
            type="button"
            aria-pressed={reviewGranularity === granularity}
            onClick={() => setGranularity(granularity)}
            title={granularity === 'turn' ? 'Step a whole turn at a time.' : 'Step one logged move at a time.'}
            className={`px-2 py-0.5 ${reviewGranularity === granularity ? 'bg-amber-500/20 text-amber-100' : 'hover:bg-amber-500/10'}`}
          >
            {granularity === 'turn' ? 'Turns' : 'Moves'}
          </button>
        ))}
      </div>
      {undoFromLog && gameState && reviewIndex !== null && undoStepsTo(gameState.actionHistory, reviewIndex) > 0 && (
        <button type="button" onClick={() => undoFromLog(reviewIndex)} title="Take the live game back to this point, for everyone." className="rounded-md border border-amber-700/60 px-2 py-0.5 hover:border-amber-400">
          Undo to here
        </button>
      )}
      <button type="button" onClick={() => setReviewIndex(null)} className="ml-auto rounded-md border border-amber-700/60 px-3 py-1 font-medium hover:border-amber-400">
        Back to live
      </button>
    </div>
  ) : null
  const openReviewAfter = (entryIndex: number) => {
    setReviewGranularity('move')
    setReviewIndex(entryIndex + 1)
  }
  const logNode = (fill: boolean) => (
    <div ref={logPanelRef} className={fill ? 'h-full min-h-0' : undefined}>
      <GameLogPanel
        fill={fill}
        events={visibleGameLog}
        reading={logReading}
        stopped={gameLog?.ok === false}
        players={players}
        review={isReviewingHistory && reviewIndex !== null ? { from: reviewStepStart ?? reviewIndex, to: reviewIndex } : undefined}
        onSelectEntry={
          gameState && gameState.actionHistory.length > 0
            ? openReviewAfter
            : undefined
        }
      />
    </div>
  )
  /** Everything the platform reports above the game: errors, notices, the room configuration, the state JSON, the winner. */
  const noticesNode = (
    <>
      {stateExportError && <ErrorBanner message={stateExportError.message} details={stateExportError.details} onDismiss={() => setStateExportError(null)} />}
      {copiedStateExport && !showStateJson && <div className="rounded-md bg-emerald-500/10 p-3 text-sm text-emerald-400">Game export copied to clipboard!</div>}
      {duplicateError && <ErrorBanner message={duplicateError.message} details={duplicateError.details} onDismiss={() => setDuplicateError(null)} />}
      {lifecycleError && <ErrorBanner message={lifecycleError.message} details={lifecycleError.details} onDismiss={() => setLifecycleError(null)} />}

      {game.status === 'canceled' && (
        <div className="rounded-md bg-neutral-800/60 p-3 text-sm text-neutral-300">
          This room was canceled{isCreator ? '' : ' by the host'}. Play is disabled — it stays here for reference until {isCreator ? 'you delete it.' : 'the host deletes it.'}
        </div>
      )}

      {showRoomConfig && isAdmin && (
        <div className="flex flex-col gap-2 rounded-md border border-neutral-800 bg-neutral-900 p-4 text-sm">
          <div className="font-medium text-neutral-200">Room configuration</div>
          <div className={game.settings.ruleEnforcementEnabled ? 'font-medium text-amber-400' : 'font-medium text-neutral-400'}>
            Backend rule enforcement: {game.settings.ruleEnforcementEnabled ? 'ON' : 'OFF'}
          </div>
          <div className={usesRedactedReads(game) ? 'font-medium text-amber-400' : 'font-medium text-neutral-400'}>Hidden information: {usesRedactedReads(game) ? 'ON' : 'OFF'}</div>
          <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-neutral-300">
            <dt className="text-neutral-500">Play mode</dt>
            <dd>{game.play_mode}</dd>
            <dt className="text-neutral-500">Visibility</dt>
            <dd>{game.visibility}</dd>
            <dt className="text-neutral-500">Players</dt>
            <dd>
              {game.min_players}–{game.max_players}
            </dd>
            <dt className="text-neutral-500">Game</dt>
            <dd>
              {gameDefinition?.title ?? game.game_type} (rules v{gameState?.rulesVersion ?? game.settings.rulesVersion ?? '?'}{gameState?.startRulesVersion ? `, started under v${gameState.startRulesVersion}` : ''})
            </dd>
            <dt className="text-neutral-500">Game options</dt>
            <dd>{gameDefinition ? gameDefinition.describeOptions(gameDefinition.normalizeOptions(game.settings.gameOptions)) : '—'}</dd>
            <dt className="text-neutral-500">Skip hotseat pass gate</dt>
            <dd>{game.settings.skipHotseatPassGate ? 'Yes' : 'No'}</dd>
            <dt className="text-neutral-500">Config version</dt>
            <dd>{game.config_version}</dd>
          </dl>
        </div>
      )}

      {showStateJson && gameState && (
        <div className="flex flex-col gap-2">
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => void handleCopyStateExport()} className="rounded-md border border-neutral-700 px-3 py-1 text-xs hover:border-neutral-500">
              {copiedStateExport ? 'Copied!' : 'Copy game export'}
            </button>
            <button type="button" onClick={() => void handleCopyStateJson()} className="rounded-md border border-neutral-700 px-3 py-1 text-xs hover:border-neutral-500">
              {copiedStateJson ? 'Copied!' : 'Copy JSON'}
            </button>
          </div>
          <pre className="max-h-96 overflow-auto rounded-md border border-neutral-800 bg-neutral-900 p-4 text-xs text-neutral-300">{JSON.stringify(gameState, null, 2)}</pre>
        </div>
      )}

      {showRulesPanel && gameState && (
        <RulesUpdatePanel
          key={choosingRules ? 'choose' : 'banner'}
          title={gameDefinition?.title ?? game.name}
          current={gameState.rulesVersion}
          available={newerRules}
          choosing={choosingRules}
          busy={submitting}
          onApply={(version) => void handleChangeRules(version)}
          onDismiss={() => {
            if (choosingRules) return setChoosingRulesIn(null)
            ignoreRulesVersion(game.id, newestRules)
            setIgnoredRules({ gameId: game.id, version: newestRules })
          }}
        />
      )}

      {actionError && <ErrorBanner message={actionError.message} details={actionError.details} onDismiss={() => setActionError(null)} />}

      {adminModeActive && canAdminOverride && !isReviewingHistory && pendingActorId && me?.id === pendingActorId && (
        <div className="rounded-md border border-amber-700 bg-amber-950/40 px-3 py-2 text-sm text-amber-300">
          Admin mode: acting as <span className="font-medium">{me.display_name}</span>.
        </div>
      )}

      {!gameState &&
        // A room still in the lobby has no state to load yet: that isn't a failure.
        (stateLoadFailed && game.status !== 'lobby' ? (
          <div className="flex flex-wrap items-center gap-3 rounded-md border border-red-900 bg-red-950/40 p-3 text-sm text-red-300">
            <span>The game couldn&apos;t be loaded. If it has just moved to newer rules, the server may need an update first.</span>
            <button type="button" onClick={() => void retryLoad()} className="rounded-md border border-red-800 px-3 py-1 hover:border-red-500">
              Try again
            </button>
          </div>
        ) : (
          <p className="text-neutral-400">Setting up the game…</p>
        ))}

      {displayState?.status === 'completed' && (
        <div className="rounded-md border border-yellow-800/60 bg-yellow-950/40 p-4 text-center">
          <p className="text-lg font-semibold text-yellow-400">
            {displayState.winnerPlayerIds.length === 0
              ? 'Game over'
              : `${displayState.winnerPlayerIds.map((id) => players.find((p) => p.id === id)?.display_name ?? 'Unknown').join(' & ')} ${displayState.winnerPlayerIds.length > 1 ? 'win' : 'wins'}!`}
          </p>
        </div>
      )}
    </>
  )
  const hasNotices = Boolean(stateExportError || copiedStateExport || duplicateError || lifecycleError || game.status === 'canceled' || (showRoomConfig && isAdmin) || (showStateJson && gameState) || actionError || showRulesPanel || (adminModeActive && canAdminOverride) || !gameState || displayState?.status === 'completed')
  /** The game's view (or the hotseat hand-off), with the platform's pieces when it lays itself out full-window. */
  const gameNode = (platform?: PlatformSlots) => (
    <>
      {needsHotseatGate && pendingActorId && !isReviewingHistory ? (
        <div className="flex flex-col items-center gap-4 rounded-md border border-neutral-800 p-12 text-center">
          <p className="text-sm text-neutral-400">Pass the device to</p>
          <p className="text-3xl font-semibold">{players.find((p) => p.id === pendingActorId)?.display_name ?? 'the next player'}</p>
          <button type="button" onClick={() => setHotseatActivePlayerId(pendingActorId)} className="rounded-md bg-indigo-600 px-6 py-2 font-medium text-white hover:bg-indigo-500">
            I&apos;m ready — continue
          </button>
        </div>
      ) : isReviewingHistory && !displayState ? (
        // The reviewed point isn't here yet (a view-log game fetches its
        // history), or can't be shown. A full-window game's own view draws the
        // review banner, so without this the screen would be black, with no way out.
        <div className="flex flex-col gap-3 p-3">
          {platform && reviewBannerNode}
          {viewLog && !reviewLoadFailed ? (
            <p className="text-sm text-neutral-400">Loading the history…</p>
          ) : (
            <div className="flex flex-wrap items-center gap-3 rounded-md border border-red-900 bg-red-950/40 p-3 text-sm text-red-300">
              <span>{viewLog ? "The history couldn't be loaded." : "This point of the game can't be shown."}</span>
              {viewLog && (
                <button
                  type="button"
                  onClick={(event) => {
                    // A click outside the banner leaves the review; this one stays in it.
                    event.stopPropagation()
                    setReviewLoadFailed(false)
                  }}
                  className="rounded-md border border-red-800 px-3 py-1 hover:border-red-500"
                >
                  Try again
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        displayState &&
        (gameUi ? (
          <gameUi.View
            state={displayState}
            players={players}
            myPlayerId={isReviewingHistory || game.status === 'canceled' ? null : (me?.id ?? null)}
            submitting={submitting}
            onAction={(action) => void submitAction(action)}
            platform={platform}
            review={
              isReviewingHistory && reviewBefore && reviewStepEntries.length > 0
                ? { before: reviewBefore, entries: reviewStepEntries, granularity: reviewGranularity }
                : undefined
            }
          />
        ) : (
          <p className="rounded-md border border-neutral-800 p-4 text-sm text-neutral-400">
            This room plays <span className="font-medium">{game.game_type}</span>, which this site doesn&apos;t host.
          </p>
        ))
      )}
    </>
  )
  /** Any click outside the review banner (or the log, whose lines jump to their move) exits history review. */
  const exitReviewOnOutsideClick = (event: ReactMouseEvent) => {
    if (!isReviewingHistory) return
    if (reviewBannerRef.current?.contains(event.target as Node)) return
    if (logPanelRef.current?.contains(event.target as Node)) return
    setReviewIndex(null)
  }

  // A full-window game lays out the whole screen itself and docks the platform's pieces (GameUi.layout).
  // Not before there is a state: the game's view is what shows the notices then, and it has nothing to draw yet, so "loading" and a failed load would be a black screen.
  if (gameUi?.layout === 'fullWindow' && gameState) {
    const slots: PlatformSlots = {
      title: game.name,
      menu: menuNode,
      nextGame: nextGameNode,
      history: historyNode,
      reviewBanner: reviewBannerNode,
      notices: hasNotices ? <div className="flex flex-col gap-2">{noticesNode}</div> : null,
      chat: chatEnabled ? (open) => renderChat(open, true) : null,
      computerPlayers,
      effortOf: computerPlayers.length ? (index) => effortOf(gameState, index) : undefined,
      reportMove: ownSeat && computerPlayers.length ? reportMove : null,
      // The computer player answers for the others, and only a page holding the whole game can run its rules.
      startReplay: isCreator && ownSeat && computerPlayers.length && !viewLog && game.status !== 'canceled' ? startReplay : null,
      chatUnread: chatUnreadCount,
      chatLines: chatEnabled ? loadChatLines : null,
      // Every game with a chronicle, enforced or not: an imported (client-trusted) hotseat game needs Claude for its chapters and wiki too. The chronicle-ai function stores what Claude writes as a move through the server's own compare-and-swap write, which both write paths read.
      askClaude: ownSeat && gameDefinition?.chronicleAI ? (request) => askChronicleAI(game.id, request, { onBatchSent: chronicleBatches.sent }) : null,
      uploadImage: ownSeat ? (image) => uploadChronicleImage(game.id, image) : null,
      // Like askClaude: imported (client-trusted) games too; the link is the player's own, for all their games.
      connectorLink: ownSeat && gameDefinition?.chronicleAI?.tools?.length ? () => chronicleConnectorLink() : null,
      actionError: actionError?.message ?? null,
      log: logNode(true),
      undo: undoing || isReviewingHistory || !gameState || !canUndoHere || undoBlockedByReveal ? null : () => void handleUndo(),
      logEvents: gameLog,
      logReading,
      reviewAt: gameState.actionHistory.length > 0 ? openReviewAfter : null,
      undoFrom: undoFromLog,
      pastStates: loadPastStates,
      stateAfter: stateAfterEntry,
    }
    // On the side there is no past to look at, nothing to ask Claude and no menu that would act on the game itself.
    const besides: PlatformSlots | null = replay && {
      title: game.name,
      menu: null,
      nextGame: null,
      history: null,
      reviewBanner: null,
      notices: null,
      chat: null,
      chatUnread: 0,
      log: null,
      computerPlayers,
      undo: replay.undo,
      actionError: replay.error,
      replay,
    }
    if (besides && replay && replaying.run)
      return (
        <div className="fixed inset-0 flex h-[100dvh] flex-col overflow-hidden bg-neutral-950 text-neutral-100">
          <gameUi.View key="replay" state={replaying.run.states[replaying.run.states.length - 1]} players={players} myPlayerId={replay.playerId} submitting={playingOn} onAction={replaying.play} platform={besides} />
        </div>
      )
    return (
      <div className="fixed inset-0 flex h-[100dvh] flex-col overflow-hidden bg-neutral-950 text-neutral-100" onClick={exitReviewOnOutsideClick}>
        {gameNode(slots)}
      </div>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-8" onClick={exitReviewOnOutsideClick}>
      <header className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex flex-wrap items-center gap-3">
          {menuNode}
          <h1 className="text-2xl font-semibold">{game.name}</h1>
          {nextGameNode}
        </div>

        <ul className="flex flex-wrap items-center gap-3 text-sm text-neutral-400">
          {chatEnabled && (
            <li>
              <button
                type="button"
                onClick={() => setChatOpen((v) => !v)}
                aria-expanded={chatOpen}
                title={chatOpen ? 'Hide chat' : 'Show chat'}
                className="relative rounded-md border border-neutral-700 p-2 hover:border-neutral-500"
              >
                <svg viewBox="0 0 20 20" className="h-5 w-5 fill-current" aria-hidden="true">
                  <path d="M3 4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h1.5v3.25a.75.75 0 0 0 1.28.53L9.31 14H17a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2H3Z" />
                </svg>
                {chatUnreadCount > 0 && (
                  <span
                    className="absolute -right-1 -top-1 rounded-full bg-sky-600 px-1.5 py-0.5 text-xs font-semibold leading-none text-white"
                    aria-label={`${chatUnreadCount} unread message${chatUnreadCount === 1 ? '' : 's'}`}
                  >
                    {formatUnreadBadge(chatUnreadCount)}
                  </span>
                )}
              </button>
            </li>
          )}
          {[...headerPlayers, ...eliminatedPlayers].map((p) => {
            const enginePlayer = displayState?.players.find((ep) => ep.id === p.id)
            // "Not pending" is always public (redaction never touches
            // pendingPlayerIds), so it's a safe "already moved" marker.
            const hasActed = displayState?.status === 'active' && enginePlayer && !enginePlayer.eliminated ? !displayState.pendingPlayerIds.includes(p.id) : false
            return (
              <li key={p.id} className={`flex items-center gap-1 ${enginePlayer?.eliminated ? 'opacity-40' : hasActed ? 'opacity-60' : ''}`}>
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} />
                {p.display_name}
                {hasActed && (
                  <span title="Already moved" className="text-emerald-400">
                    ✓
                  </span>
                )}
              </li>
            )
          })}
        </ul>

        {displayState && (
          <span className="text-sm text-neutral-400">
            {displayState.status === 'completed' ? 'Game over' : `${turnLabel} ${displayState.turn} · ${gameDefinition?.describePhase(displayState.phase) ?? 'In progress'}`}
          </span>
        )}

        {historyNode}
      </header>

      {renderChat(chatOpen)}

      {reviewBannerNode}

      {noticesNode}

      {gameNode()}

      {logNode(false)}
    </div>
  )
}
