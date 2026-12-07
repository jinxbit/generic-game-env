// The chapter after every full round (chronicleAI.ts): the view of the player
// whose move ended the round builds the chapter brief from the narrative feed
// it keeps (chronicleFeedCache.ts) and hands it to the server's chronicler
// (PlatformSlots.askClaude), which writes it in the background. Only that
// player's view asks, so one round gives one request; the server refuses a
// second chapter over the same events anyway. A view that is closed when its
// move ends the round asks nothing: the next round's chapter then covers both.

import type { ChronicleAIRequest, ChronicleAIResponse, ChronicleChatLine } from '@game-platform/sdk'
import { useEffect, useRef } from 'react'
import { chapterRequest, chronicleAI } from '../../chronicleAI.ts'
import type { GameState } from '../../rules.ts'
import type { PlayerId } from '../../types.ts'
import { cachedFeed } from '../chronicleFeedCache.ts'

export type AskClaude = (request: ChronicleAIRequest) => Promise<ChronicleAIResponse>

/** Ask the server for the next chapter now. Null when nothing happened since the last one. */
export async function requestChapter(state: GameState, askClaude: AskClaude, loadChat: (() => Promise<ChronicleChatLine[]>) | null): Promise<ChronicleAIResponse | null> {
  const chat = loadChat ? await loadChat().catch(() => []) : []
  const request = chapterRequest(state, { chat, feed: cachedFeed(state) })
  return request ? askClaude(request) : null
}

/** Did `me` make the last move in the log? (Undo and redo don't count: they never end a round.) */
function lastMoveWasMine(state: GameState, me: PlayerId): boolean {
  const last = state.actionHistory[state.actionHistory.length - 1]?.action as { type?: string; playerId?: string } | undefined
  return !!last && last.playerId === me && last.type !== 'UNDO_ACTION' && last.type !== 'REDO_ACTION'
}

export function useAutoChapter(state: GameState, me: PlayerId | null, askClaude: AskClaude | null, loadChat: (() => Promise<ChronicleChatLine[]>) | null): void {
  const previous = useRef<GameState | null>(null)
  const asked = useRef<number>(-1)
  // The platform hands new functions every render: keep the latest without re-running the effect for them.
  const tools = useRef({ askClaude, loadChat })
  tools.current = { askClaude, loadChat }
  useEffect(() => {
    const before = previous.current
    previous.current = state
    const ask = tools.current.askClaude
    if (!before || !ask || !me || before.gameId !== state.gameId) return
    if (!chronicleAI.chapterDue?.(before, state) || !lastMoveWasMine(state, me)) return
    const through = state.game.chronicle[state.game.chronicle.length - 1]?.seq ?? 0
    if (through <= asked.current) return
    asked.current = through
    // After this render: the brief can take a moment on a long game the feed hasn't followed yet.
    setTimeout(() => {
      void requestChapter(state, ask, tools.current.loadChat).catch((error) => console.warn('Could not ask for a chapter:', error))
    }, 50)
  }, [state, me])
}
