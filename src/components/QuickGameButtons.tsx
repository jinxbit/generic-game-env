import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getGameDefinition } from '@game-platform/sdk'
import { QUICK_GAMES, type QuickGame } from '../games/quickGames'
import { toAppError, type AppError } from '../lib/errors'
import { createGame, startGameFromLobby } from '../lib/gameApi'
import { randomRoomName } from '../lib/randomRoomName'

/**
 * One button per game of src/games/quickGames.ts: a press creates the room,
 * seats the computer players, starts it and opens it. The room is an ordinary
 * hotseat room, set as the create-room form would set it, but private: there
 * is no seat left for anybody to join.
 */
export function QuickGameButtons({ userId, displayName, avatarUrl, disabled, onError }: {
  userId: string
  displayName: string
  avatarUrl: string | null
  /** While the seat's name is still loading. */
  disabled: boolean
  onError: (error: AppError | null) => void
}) {
  const navigate = useNavigate()
  const [starting, setStarting] = useState<QuickGame | null>(null)

  async function start(quick: QuickGame) {
    onError(null)
    setStarting(quick)
    try {
      const definition = getGameDefinition(quick.gameType)
      const seats = quick.computers + 1
      const { game } = await createGame({
        name: randomRoomName(),
        playMode: 'hotseat',
        userId,
        displayName,
        avatarUrl,
        gameType: quick.gameType,
        gameOptions: { ...((definition.newRoomOptions ?? definition.defaultOptions) as object), ...quick.options },
        skipHotseatPassGate: true,
        ruleEnforcementEnabled: true,
        minPlayers: seats,
        maxPlayers: seats,
        visibility: 'private',
        computerPlayers: quick.computers,
      })
      try {
        await startGameFromLobby(game)
      } catch {
        // The room is there with everyone seated: its lobby has the Start
        // button to try again, and passes on to the game if it did start.
        navigate(`/lobby/${game.room_code}`)
        return
      }
      navigate(`/game/${game.room_code}`)
    } catch (err) {
      onError(toAppError(err, 'Failed to start the game'))
      setStarting(null)
    }
  }

  return QUICK_GAMES.map((quick) => (
    <button
      key={quick.label}
      type="button"
      disabled={disabled || starting !== null}
      onClick={() => void start(quick)}
      className="flex flex-col items-center rounded-md border border-indigo-500 px-4 py-2 text-center hover:bg-indigo-950 disabled:opacity-50"
    >
      <span className="font-medium text-neutral-100">{starting === quick ? 'Starting…' : quick.label}</span>
      <span className="text-xs text-neutral-400">{quick.description}</span>
    </button>
  ))
}
