import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useDisplayName } from '../hooks/useDisplayName'
import { useIsAdmin } from '../hooks/useIsAdmin'
import { useRefetchOnVisible } from '../hooks/useRefetchOnVisible'
import { ChatPanel } from '../components/ChatPanel'
import { ErrorBanner } from '../components/ErrorBanner'
import { RoomAssetPicker } from '../components/RoomAssetPicker'
import { findGameDefinition } from '@game-platform/sdk'
import { copyText } from '@game-platform/sdk/copyText'
import { hasComputerPlayer } from '../games/computerPlayers'
import { useGameUi } from '../games/ui'
import { isComputerPlayer, nextComputerName } from '../lib/computerPlayers'
import { gameTitleFor } from '../lib/gameCardView'
import { formatUnreadBadge, isChatEnabled } from '../lib/chatApi'
import { setPendingRedirect } from '../lib/pendingRedirect'
import {
  addLocalPlayer,
  deleteGame,
  getGameByRoomCode,
  joinGame,
  listPlayers,
  markReady,
  MAX_PLAYERS,
  removePlayer,
  setGameVisibility,
  startGameFromLobby,
  subscribeToGame,
  subscribeToPlayers,
  updateGameSettings,
} from '../lib/gameApi'
import { allPlayersReady, canStartGame, isPlayerReady } from '../lib/roomReadiness'
import { simpleError, toAppError, type AppError } from '../lib/errors'
import { nextLocalPlayerName } from '../lib/localPlayerNames'
import { describeRoomAssets, roomAssetModes, type RoomAssets } from '../lib/roomAssets'
import type { GameRow, GameSettings, PlayerRow } from '../lib/dbTypes'

export function LobbyPage() {
  const { roomCode } = useParams<{ roomCode: string }>()
  const { session, loading: authLoading } = useAuth()
  const { displayName, loading: displayNameLoading } = useDisplayName(session?.user ?? null)
  const isAdmin = useIsAdmin(session?.user ?? null)
  const navigate = useNavigate()

  const [game, setGame] = useState<GameRow | null>(null)
  const gameUi = useGameUi(game?.game_type ?? null)
  const [roomNotFound, setRoomNotFound] = useState(false)
  const [players, setPlayers] = useState<PlayerRow[]>([])
  /** `players` for the Realtime callback below, which outlives a render. */
  const playersRef = useRef(players)
  playersRef.current = players
  const [error, setError] = useState<AppError | null>(null)
  const [busy, setBusy] = useState(false)
  // null = untouched: the field shows the next suggested name (src/lib/localPlayerNames.ts), still editable.
  const [typedPlayerName, setNewPlayerName] = useState<string | null>(null)
  const [linkCopied, setLinkCopied] = useState(false)

  // Same in-game chat (CHAT_PLAN.md), the same gameId, shown a screen
  // earlier — a room's chat starts the moment the room exists
  // rather than only once the game leaves the lobby, and keeps its history
  // once GamePage takes over after Start Game. Mirrors GamePage.tsx's own
  // chatOpen/chatUnreadCount/chatEnabled trio and header toggle button
  // exactly, so the badge/kill-switch behavior is identical on both screens.
  const [chatOpen, setChatOpen] = useState(false)
  const [chatUnreadCount, setChatUnreadCount] = useState(0)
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

  const [configOpen, setConfigOpen] = useState(false)
  const [draftSettings, setDraftSettings] = useState<GameSettings | null>(null)
  const [draftAssets, setDraftAssets] = useState<RoomAssets>({})
  const [draftMinPlayersInput, setDraftMinPlayersInput] = useState('2')
  const [draftMaxPlayersInput, setDraftMaxPlayersInput] = useState('4')

  /** `quiet`: a failure shows nothing — for a refresh nobody asked for, over a page that already works. */
  const load = useCallback(async (quiet = false) => {
    if (!roomCode) return
    try {
      const foundGame = await getGameByRoomCode(roomCode)
      setRoomNotFound(!foundGame)
      // A game that's already active (or, per GameRow's status comment,
      // completed) has nothing left for this screen to do — redirect
      // instead of rendering a lobby whose Start/config controls are all
      // gated on status === 'lobby'. This covers every way a client can
      // land on /lobby/:roomCode *after* the game started (reload, the
      // shared room link, join-by-code, re-entering after leaving), not
      // just the live transition subscribeToGame's callback below reacts
      // to — that callback only fires for a client that's already
      // subscribed when the status changes.
      if (foundGame && (foundGame.status === 'active' || foundGame.status === 'completed')) {
        navigate(`/game/${foundGame.room_code}`)
        return
      }
      setGame(foundGame)
      if (foundGame) {
        setPlayers(await listPlayers(foundGame.id))
      }
    } catch (err) {
      if (!quiet) setError(toAppError(err, 'Failed to load room'))
    }
  }, [roomCode, navigate])

  useEffect(() => {
    void load()
  }, [load])

  // A phone that slept in the lobby has missed whatever Realtime sent
  // meanwhile (it replays nothing): the seats, and the start of the game.
  useRefetchOnVisible(() => {
    if (session) void load(game !== null)
  })

  const gameId = game?.id ?? null

  useEffect(() => {
    if (!gameId) return
    // Quiet: nobody asked for these refreshes, and the lobby on screen still works without them.
    // A seat given up also means the host may have deleted the room, which load() then says.
    const unsubPlayers = subscribeToPlayers(
      gameId,
      () => void load(true),
      (playerId) => playersRef.current.some((p) => p.id === playerId),
    )
    // Merge onto the last known row rather than replacing it outright: an
    // UPDATE that never touches `settings` (e.g. this Start Game transition
    // itself) can omit it from Realtime's payload entirely once it's stored
    // out-of-line (TOASTed), leaving `game.settings` `undefined` for this
    // render. `status`/`room_code` themselves are never TOASTed, so reading
    // them straight off `updated` below stays correct either way.
    const unsubGame = subscribeToGame(gameId, (updated) => {
      setGame((prev) => (prev ? { ...prev, ...updated } : updated))
      if (updated.status === 'active') navigate(`/game/${updated.room_code}`)
    })
    // Re-fetch once the subscriptions are live in case the game already
    // transitioned to 'active' in the gap between the initial load() and
    // subscribe() taking effect (e.g. the host started the game right as
    // this client was loading the room) — load() redirects on its own for
    // that case, but without this the gap would otherwise go unnoticed
    // until something else changes and the subscribeToGame callback fires.
    void load(true)
    return () => {
      unsubPlayers()
      unsubGame()
    }
    // Deliberately keyed on gameId (not the whole `game` object): `game` is
    // replaced by both subscribeToPlayers' onChange (via load()) and this
    // effect's own subscribeToGame callback, so depending on it would tear
    // down and recreate these realtime channels on almost every update —
    // and Supabase Realtime doesn't replay events published in the gap
    // between unsubscribing and the new channel's SUBSCRIBED ack, so the
    // 'active' transition could be silently dropped for a non-host client.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId, load, navigate])

  useEffect(() => {
    if (authLoading || session || !roomCode) return
    setPendingRedirect(`/lobby/${roomCode}`)
    navigate('/', { replace: true })
  }, [authLoading, session, roomCode, navigate])

  if (authLoading || !session) return <div className="p-8 text-neutral-400">Loading…</div>
  if (!game) {
    if (error) {
      return (
        <div className="p-8">
          <ErrorBanner message={error.message} details={error.details} onDismiss={() => setError(null)} />
        </div>
      )
    }
    if (roomNotFound) return <div className="p-8 text-neutral-400">Room {roomCode} not found.</div>
    return <div className="p-8 text-neutral-400">Looking for room {roomCode}…</div>
  }

  const user = session.user
  // The room's game, at the rules version pinned when it was created. Null
  // when this deployment doesn't host that game (e.g. it was removed from
  // src/games/registry.ts): the room can still be viewed and deleted, just
  // not configured or started.
  const gameDefinition = findGameDefinition(game.game_type, game.settings.rulesVersion)
  /** Seats the game allows, capped by how many distinct player colours there are. */
  const maxSeats = Math.min(gameDefinition?.maxPlayers ?? MAX_PLAYERS, MAX_PLAYERS)
  const minSeats = gameDefinition?.minPlayers ?? 1
  const me = players.find((p) => p.user_id === user.id) ?? null
  const isSeated = me !== null
  const isCreator = game.created_by === user.id
  const isHotseat = game.play_mode === 'hotseat'
  const canStart = isCreator && gameDefinition !== null && canStartGame(game, players)
  const canAddPlayer = isHotseat && isCreator && game.status === 'lobby' && players.length < game.max_players
  const newPlayerName = typedPlayerName ?? nextLocalPlayerName(players.map((p) => p.display_name))
  // Owner-only lifecycle actions (RLS is the real guard; these just decide
  // what to render). Admins bypass both the ownership and status
  // restrictions — the matching RLS policy is the real guard here too.
  const canDelete = (isCreator && (game.status === 'lobby' || game.status === 'canceled')) || isAdmin
  // Configuration editing: Owner-only, and only pre-start — the
  // config-versioning trigger rejects it once the room isn't lobby.
  const canEditConfig = isCreator && game.status === 'lobby' && gameDefinition !== null
  // Non-host seated players can unjoin while the room hasn't started; the
  // host leaves by deleting the room instead (see canDelete below), since
  // removing their own row would orphan it.
  const canLeave = isSeated && !isCreator && game.status === 'lobby'
  // Visibility: Owner-only, any time short of canceled —
  // unlike settings/min-max players this isn't gameplay configuration, so
  // it's not locked once the room leaves the lobby (see setGameVisibility).
  const canEditVisibility = isCreator && game.status !== 'canceled'
  const meNeedsReady = isSeated && !isCreator && game.status === 'lobby' && me !== null && !isPlayerReady(game, me)

  function openConfigEditor() {
    if (!game) return
    setDraftSettings(game.settings)
    setDraftAssets(game.assets ?? {})
    setDraftMinPlayersInput(String(game.min_players))
    setDraftMaxPlayersInput(String(game.max_players))
    setConfigOpen(true)
  }

  function closeConfigEditor() {
    setConfigOpen(false)
    setDraftSettings(null)
  }

  async function handleJoin() {
    if (!game) return
    setError(null)
    setBusy(true)
    try {
      await joinGame({
        game,
        userId: user.id,
        displayName,
        avatarUrl: (user.user_metadata?.avatar_url as string | undefined) ?? null,
      })
      await load()
    } catch (err) {
      setError(toAppError(err, 'Failed to join'))
    } finally {
      setBusy(false)
    }
  }

  /** Hotseat: the host seats another local player under their own account — see gameApi.ts's addLocalPlayer for why this needs no separate sign-in. */
  async function handleAddLocalPlayer() {
    if (!game) return
    const displayName = newPlayerName.trim()
    if (displayName.length === 0) return
    setError(null)
    setBusy(true)
    try {
      await addLocalPlayer({ game, hostUserId: user.id, displayName })
      setNewPlayerName(null)
      await load()
    } catch (err) {
      setError(toAppError(err, 'Failed to add player'))
    } finally {
      setBusy(false)
    }
  }

  /** Which seats computer players have is a setting of the room, so it is saved as one, the rest unchanged. */
  async function saveComputerPlayers(computerPlayers: string[]) {
    if (!game) return
    await updateGameSettings(game.id, { settings: { ...game.settings, computerPlayers }, minPlayers: game.min_players, maxPlayers: game.max_players })
  }

  /** Hotseat: seats a computer player, an ordinary local seat whose moves the page makes (src/lib/computerPlayers.ts). */
  async function handleAddComputerPlayer() {
    if (!game) return
    setError(null)
    setBusy(true)
    try {
      const seat = await addLocalPlayer({ game, hostUserId: user.id, displayName: nextComputerName(players.map((p) => p.display_name)) })
      try {
        await saveComputerPlayers([...(game.settings.computerPlayers ?? []), seat.id])
      } catch (err) {
        // Without the setting the seat would be a person's.
        await removePlayer(seat.id)
        throw err
      }
    } catch (err) {
      setError(toAppError(err, 'Failed to add the computer player'))
    } finally {
      await load().catch(() => undefined)
      setBusy(false)
    }
  }

  async function handleRemovePlayer(playerId: string) {
    if (!game) return
    setError(null)
    setBusy(true)
    try {
      await removePlayer(playerId)
      if (isComputerPlayer(game.settings, playerId)) await saveComputerPlayers((game.settings.computerPlayers ?? []).filter((id) => id !== playerId))
      await load()
    } catch (err) {
      setError(toAppError(err, 'Failed to remove player'))
    } finally {
      setBusy(false)
    }
  }

  /** A non-host player unjoins a room they're seated in, before it starts (RLS lets anyone delete their own player row, same as handleRemovePlayer). Unlike removing someone else, leaving takes you back to the home page — there's nothing left to look at here. */
  async function handleLeave() {
    if (!game || !me) return
    setError(null)
    setBusy(true)
    try {
      await removePlayer(me.id)
      navigate('/')
    } catch (err) {
      setError(toAppError(err, 'Failed to leave game'))
      setBusy(false)
    }
  }

  async function handleStart() {
    if (!game) return
    setBusy(true)
    try {
      // startGameFromLobby re-fetches the seated roster itself rather than
      // trusting this component's `players` state (only as fresh as the last
      // Realtime event this tab received) — see its own doc comment in
      // gameApi.ts.
      await startGameFromLobby(game)
      // Don't make this client depend on its own subscribeToGame Realtime
      // callback (above) to notice the status flip it just caused — this
      // client already knows the write landed, so navigate immediately
      // instead of waiting on an echo of its own change that could be
      // missed or delayed.
      navigate(`/game/${game.room_code}`)
    } catch (err) {
      setError(toAppError(err, 'Failed to start game'))
    } finally {
      setBusy(false)
    }
  }

  async function handleCopyRoomLink() {
    if (!game) return
    const link = `${window.location.origin}/lobby/${game.room_code}`
    try {
      await copyText(link)
      setLinkCopied(true)
      setTimeout(() => setLinkCopied(false), 1500)
    } catch {
      setError(simpleError(`Couldn’t copy the link. It is ${link}`))
    }
  }

  async function handleDelete() {
    if (!game) return
    setBusy(true)
    try {
      await deleteGame(game.id)
      navigate('/')
    } catch (err) {
      setError(toAppError(err, 'Failed to delete room'))
      setBusy(false)
    }
  }

  async function handleToggleVisibility() {
    if (!game) return
    setError(null)
    setBusy(true)
    try {
      await setGameVisibility(game.id, game.visibility === 'public' ? 'private' : 'public')
      await load()
    } catch (err) {
      setError(toAppError(err, 'Failed to update visibility'))
    } finally {
      setBusy(false)
    }
  }

  async function handleSaveConfig() {
    if (!game || !draftSettings) return
    setError(null)
    setBusy(true)
    try {
      await updateGameSettings(game.id, { settings: { ...draftSettings, ...(game.settings.computerPlayers ? { computerPlayers: game.settings.computerPlayers } : {}) }, minPlayers: draftMinPlayers, maxPlayers: draftMaxPlayers, assets: draftAssets })
      closeConfigEditor()
      await load()
    } catch (err) {
      setError(toAppError(err, 'Failed to update configuration'))
    } finally {
      setBusy(false)
    }
  }

  async function handleReady() {
    if (!game || !me) return
    setError(null)
    setBusy(true)
    try {
      await markReady(me.id, game.config_version)
      await load()
    } catch (err) {
      setError(toAppError(err, 'Failed to mark ready'))
    } finally {
      setBusy(false)
    }
  }

  const draftMinPlayers = Number(draftMinPlayersInput)
  const draftMaxPlayers = Number(draftMaxPlayersInput)
  const draftMinPlayersValid = /^\d+$/.test(draftMinPlayersInput.trim()) && draftMinPlayers >= minSeats
  const draftMaxPlayersValid = /^\d+$/.test(draftMaxPlayersInput.trim()) && draftMaxPlayers >= 1 && draftMaxPlayers <= maxSeats
  const draftConfigValid =
    draftSettings !== null &&
    draftMinPlayersValid &&
    draftMaxPlayersValid &&
    draftMaxPlayers >= draftMinPlayers &&
    draftMaxPlayers >= players.length
  const draftPlayerCountError = !draftMinPlayersValid
    ? `Min players must be a whole number of at least ${minSeats}.`
    : !draftMaxPlayersValid
      ? `Max players must be a whole number between 1 and ${maxSeats}.`
      : draftMaxPlayers < draftMinPlayers
        ? `Max players can't be lower than min players.`
        : draftMaxPlayers < players.length
          ? `Max players can't go below the ${players.length} already seated.`
          : null

  return (
    <div className="mx-auto flex max-w-lg flex-col gap-6 p-8">
      <header className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">{game.name}</h1>
            <p className="text-sm text-neutral-500">Room {game.room_code}</p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-2">
            <Link to="/" className="text-sm underline hover:text-neutral-200">
              Home
            </Link>
            <div className="flex items-center gap-2">
              {chatEnabled && (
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
              )}
              <button
                type="button"
                onClick={() => void handleCopyRoomLink()}
                className="rounded-md border border-neutral-700 px-3 py-2 text-sm font-medium text-neutral-300 hover:border-indigo-400 hover:text-indigo-300"
              >
                {linkCopied ? 'Link copied!' : 'Copy room link'}
              </button>
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <p className="text-neutral-400">
            {gameTitleFor(game)} · {game.play_mode} · {players.length}/{game.max_players} players
            {gameDefinition && <> · {gameDefinition.describeOptions(gameDefinition.normalizeOptions(game.settings.gameOptions))}</>}
            {gameDefinition && describeRoomAssets(gameDefinition, game.assets) && <> · {describeRoomAssets(gameDefinition, game.assets)}</>}
          </p>
          <p className="text-sm text-neutral-500">
            {game.visibility === 'public' ? 'Public — listed on the Public rooms screen' : 'Private — only reachable via this room’s link/code'}
            {canEditVisibility && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleToggleVisibility()}
                className="ml-2 text-indigo-400 hover:text-indigo-300 disabled:opacity-50"
              >
                Make {game.visibility === 'public' ? 'private' : 'public'}
              </button>
            )}
          </p>
          {canEditConfig && !configOpen && (
            <button
              type="button"
              onClick={openConfigEditor}
              className="self-start text-sm text-indigo-400 hover:text-indigo-300"
            >
              Edit configuration
            </button>
          )}
        </div>
      </header>

      <ChatPanel gameId={game.id} players={players} canPost={isSeated} open={chatOpen} onUnreadCountChange={setChatUnreadCount} />

      {error && <ErrorBanner message={error.message} details={error.details} onDismiss={() => setError(null)} />}

      {game.status === 'canceled' && (
        <div className="rounded-md bg-neutral-800/60 p-3 text-sm text-neutral-300">
          This room was canceled{isCreator ? '' : ' by the host'}. It stays here for reference until{' '}
          {isCreator ? 'you delete it.' : 'the host deletes it.'}
        </div>
      )}

      {configOpen && draftSettings && (
        <div className="flex flex-col gap-4 rounded-md border border-neutral-800 p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-medium text-neutral-200">Edit configuration</h2>
            <p className="text-xs text-neutral-500">Changing this will ask everyone to confirm Ready again.</p>
          </div>

          <div className="flex gap-4">
            <label className="flex flex-1 flex-col gap-1 text-sm text-neutral-400">
              Min players
              <input
                type="number"
                inputMode="numeric"
                value={draftMinPlayersInput}
                onChange={(e) => setDraftMinPlayersInput(e.target.value)}
                className={`rounded-md border bg-neutral-900 px-3 py-2 text-neutral-100 ${
                  draftMinPlayersValid ? 'border-neutral-700' : 'border-red-500'
                }`}
              />
            </label>
            <label className="flex flex-1 flex-col gap-1 text-sm text-neutral-400">
              Max players
              <input
                type="number"
                inputMode="numeric"
                value={draftMaxPlayersInput}
                onChange={(e) => setDraftMaxPlayersInput(e.target.value)}
                className={`rounded-md border bg-neutral-900 px-3 py-2 text-neutral-100 ${
                  draftMaxPlayersValid && draftMaxPlayers >= draftMinPlayers && draftMaxPlayers >= players.length
                    ? 'border-neutral-700'
                    : 'border-red-500'
                }`}
              />
            </label>
          </div>
          {draftPlayerCountError && <p className="text-sm text-red-400">{draftPlayerCountError}</p>}

          {gameDefinition && gameUi && (
            <div>
              <h3 className="mb-2 text-sm font-medium text-neutral-400">{gameDefinition.title} options</h3>
              <gameUi.OptionsEditor
                value={gameDefinition.normalizeOptions(draftSettings.gameOptions)}
                onChange={(gameOptions) => setDraftSettings({ ...draftSettings, gameOptions })}
                assets={roomAssetModes(draftAssets)}
              />
              <div className="mt-3">
                <RoomAssetPicker
                  definition={gameDefinition}
                  ui={gameUi}
                  value={draftAssets}
                  onChange={setDraftAssets}
                  minPlayers={draftMinPlayers}
                  maxPlayers={draftMaxPlayers}
                />
              </div>
            </div>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy || !draftConfigValid}
              onClick={() => void handleSaveConfig()}
              className="rounded-md bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              Save
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={closeConfigEditor}
              className="rounded-md border border-neutral-700 px-4 py-2 font-medium hover:border-neutral-500 disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <ul className="flex flex-col gap-2">
        {players.map((p) => (
          <li key={p.id} className="flex items-center gap-3 rounded-md border border-neutral-800 p-2">
            <span className="h-3 w-3 rounded-full" style={{ backgroundColor: p.color }} />
            {p.avatar_url && <img src={p.avatar_url} alt="" className="h-6 w-6 rounded-full" />}
            <span className="flex-1">{p.display_name}</span>
            {isComputerPlayer(game.settings, p.id) && <span className="text-xs text-neutral-500">Computer player</span>}
            {!isHotseat && p.user_id === game.created_by && <span className="text-xs text-neutral-500">(host)</span>}
            {!isHotseat && game.status === 'lobby' && p.user_id !== game.created_by && (
              <span className={`text-xs ${isPlayerReady(game, p) ? 'text-green-400' : 'text-amber-400'}`}>
                {isPlayerReady(game, p) ? 'Ready' : 'Not ready'}
              </span>
            )}
            {isHotseat && isCreator && game.status === 'lobby' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRemovePlayer(p.id)}
                title={`Remove ${p.display_name}`}
                className="text-xs text-neutral-500 hover:text-red-400 disabled:opacity-50"
              >
                Remove
              </button>
            )}
          </li>
        ))}
      </ul>

      {isHotseat && isCreator && game.status === 'lobby' && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void handleAddLocalPlayer()
          }}
          className="flex gap-2"
        >
          <input
            value={newPlayerName}
            onChange={(e) => setNewPlayerName(e.target.value)}
            placeholder="Local player name"
            disabled={busy || !canAddPlayer}
            className="flex-1 rounded-md border border-neutral-700 bg-neutral-900 px-3 py-2 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={busy || !canAddPlayer || newPlayerName.trim().length === 0}
            className="rounded-md border border-neutral-700 px-4 py-2 font-medium hover:border-neutral-500 disabled:opacity-50"
          >
            Add player
          </button>
        </form>
      )}

      {isHotseat && isCreator && game.status === 'lobby' && hasComputerPlayer(game.game_type) && (
        <button
          type="button"
          disabled={busy || !canAddPlayer}
          onClick={() => void handleAddComputerPlayer()}
          className="self-start rounded-md border border-neutral-700 px-4 py-2 font-medium hover:border-neutral-500 disabled:opacity-50"
        >
          Add computer player
        </button>
      )}

      {isHotseat && !isCreator && !isSeated && (
        <p className="text-sm text-neutral-500">
          This is a hotseat game, played from a single device — ask the host to add you as a local player from their
          screen.
        </p>
      )}

      {!isHotseat && !isSeated && game.status === 'lobby' && (
        <button
          disabled={busy || displayNameLoading}
          onClick={() => void handleJoin()}
          className="rounded-md bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          {displayNameLoading ? 'Loading…' : 'Join this game'}
        </button>
      )}

      {meNeedsReady && (
        <button
          disabled={busy}
          onClick={() => void handleReady()}
          className="rounded-md bg-green-600 px-4 py-2 font-medium text-white hover:bg-green-500 disabled:opacity-50"
        >
          Ready up (the host changed the configuration)
        </button>
      )}

      {isSeated && game.status === 'lobby' && (
        <button
          disabled={busy || !canStart}
          onClick={() => void handleStart()}
          className="rounded-md bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          {isCreator
            ? players.length < game.min_players
              ? `Start game (needs ${game.min_players}+ players)`
              : !allPlayersReady(game, players)
                ? 'Start game (waiting for all players to be ready)'
                : 'Start game'
            : 'Waiting for host to start…'}
        </button>
      )}

      {canLeave && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleLeave()}
          className="rounded-md border border-neutral-700 px-4 py-2 font-medium text-neutral-300 hover:border-red-400 hover:text-red-400 disabled:opacity-50"
        >
          Leave game
        </button>
      )}

      {canDelete && (
        <div className="flex gap-2 border-t border-neutral-800 pt-4">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleDelete()}
            title="Permanently delete this room."
            className="rounded-md border border-neutral-700 px-3 py-2 text-sm text-neutral-300 hover:border-red-400 hover:text-red-400 disabled:opacity-50"
          >
            Delete room
          </button>
        </div>
      )}
    </div>
  )
}
