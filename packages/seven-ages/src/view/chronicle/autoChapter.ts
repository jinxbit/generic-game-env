// The chapter after every full round (chronicleAI.ts): the view of the player
// whose move ended the round builds the chapter brief from the narrative feed
// it keeps (chronicleFeedCache.ts) and hands it to the server's chronicler
// (PlatformSlots.askClaude), which writes it in the background. Only that
// player's view asks, so one round gives one request; the server refuses a
// second chapter over the same events anyway. A view that is closed when its
// move ends the round asks nothing; the next request then finds two rounds
// untold and asks for the first only (chronicleAI.ts chapterEnd), and when that
// chapter arrives the view that asked for it asks for the next, one chapter
// per round until the finished rounds are told.
//
// The annals (chronicleAnnals.ts), the chronicle's first pass, follow the
// same rules on their own track: asked for with the chapter when a round
// ends, one round per request, and chained by the view whose annals arrived.
// "Write all missing annals" (requestAllAnnals) asks for the next round and
// marks the game, so the chain also runs through the turn still in play, one
// round per request until the annals are up to date: a single request for
// every turn would outrun an Edge Function's time limit and the reply's size.
// "Write all missing chapters" (requestAllChapters) does the same for the
// chapters.

import type { ChronicleAIRequest, ChronicleAIResponse, ChronicleChatLine } from '@game-platform/sdk'
import { useEffect, useRef } from 'react'
import { annalsBacklog, annalsEnd } from '../../chronicleAnnals.ts'
import { annalsRequest, chapterBacklog, chapterEnd, chapterRequest, chronicleAI } from '../../chronicleAI.ts'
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

/** Ask the server for the next round's annals now. Null when they are up to date. */
export async function requestAnnals(state: GameState, askClaude: AskClaude): Promise<ChronicleAIResponse | null> {
  const request = annalsRequest(state, { feed: cachedFeed(state) })
  return request ? askClaude(request) : null
}

/** Games whose view is writing every missing round of annals, one request at a time (requestAllAnnals). */
const writingAll = new Set<string>()

/** Is this game's view writing all its missing annals? */
export function writingAllAnnals(state: GameState): boolean {
  return writingAll.has(state.gameId) && annalsEnd(state) !== null
}

/** Write every missing round of annals: ask for the next now; useAutoChapter asks for each next one as the last arrives. */
export async function requestAllAnnals(state: GameState, askClaude: AskClaude): Promise<ChronicleAIResponse | null> {
  writingAll.add(state.gameId)
  const r = await requestAnnals(state, askClaude).catch((error: unknown) => ({ ok: false as const, error: (error as Error).message }))
  if (!r || !r.ok) writingAll.delete(state.gameId)
  return r
}

/** Games whose view is writing every missing chapter, one round per request (requestAllChapters). */
const writingAllChapters = new Set<string>()

/** Is this game's view writing all its missing chapters? */
export function writingAllChaptersOf(state: GameState): boolean {
  return writingAllChapters.has(state.gameId) && chapterEnd(state) !== null
}

/** Write every missing chapter: ask for the next now; useAutoChapter asks for each next one as the last arrives. */
export async function requestAllChapters(state: GameState, askClaude: AskClaude, loadChat: (() => Promise<ChronicleChatLine[]>) | null): Promise<ChronicleAIResponse | null> {
  writingAllChapters.add(state.gameId)
  const r = await requestChapter(state, askClaude, loadChat).catch((error: unknown) => ({ ok: false as const, error: (error as Error).message }))
  if (!r || !r.ok) writingAllChapters.delete(state.gameId)
  return r
}

/** Is the last entry in the log a `type` stored for `me` (one I asked Claude for)? */
function lastWasMine(state: GameState, me: PlayerId, type: 'CHRONICLE' | 'CHRONICLE_ANNALS'): boolean {
  const last = state.actionHistory[state.actionHistory.length - 1]?.action as { type?: string; playerId?: string } | undefined
  return !!last && last.type === type && last.playerId === me
}

/** Did `me` make the last move in the log? (Undo and redo don't count: they never end a round.) */
function lastMoveWasMine(state: GameState, me: PlayerId): boolean {
  const last = state.actionHistory[state.actionHistory.length - 1]?.action as { type?: string; playerId?: string } | undefined
  return !!last && last.playerId === me && last.type !== 'UNDO_ACTION' && last.type !== 'REDO_ACTION'
}

export function useAutoChapter(state: GameState, me: PlayerId | null, askClaude: AskClaude | null, loadChat: (() => Promise<ChronicleChatLine[]>) | null): void {
  const previous = useRef<GameState | null>(null)
  const asked = useRef<number>(-1)
  const askedAnnals = useRef<number>(-1)
  // The platform hands new functions every render: keep the latest without re-running the effect for them.
  const tools = useRef({ askClaude, loadChat })
  tools.current = { askClaude, loadChat }
  useEffect(() => {
    const before = previous.current
    previous.current = state
    const ask = tools.current.askClaude
    if (!before || !ask || !me || before.gameId !== state.gameId) return
    // A round just ended with my move; or a chapter I asked for just arrived and finished rounds are still untold (one chapter per round).
    const roundEnded = !!chronicleAI.chapterDue?.(before, state) && lastMoveWasMine(state, me)
    const allMode = writingAll.has(state.gameId)
    if (allMode && annalsEnd(state) === null) writingAll.delete(state.gameId)
    const annalsChained = lastWasMine(state, me, 'CHRONICLE_ANNALS') && (state.game.annalsThroughEvent ?? 0) > (before.game.annalsThroughEvent ?? 0) && (annalsBacklog(state) || (allMode && annalsEnd(state) !== null))
    if (roundEnded || annalsChained) {
      const upTo = annalsEnd(state) ?? 0
      if (upTo && upTo > askedAnnals.current) {
        askedAnnals.current = upTo
        setTimeout(() => {
          void requestAnnals(state, ask).catch((error) => console.warn('Could not ask for the annals:', error))
        }, 50)
      }
    }
    const allChapters = writingAllChapters.has(state.gameId)
    if (allChapters && chapterEnd(state) === null) writingAllChapters.delete(state.gameId)
    const chained = lastWasMine(state, me, 'CHRONICLE') && state.game.chronicleEntries.length > before.game.chronicleEntries.length && (chapterBacklog(state) || (allChapters && chapterEnd(state) !== null))
    if (!roundEnded && !chained) return
    const through = chapterEnd(state) ?? 0
    if (!through || through <= asked.current) return
    asked.current = through
    // After this render: the brief can take a moment on a long game the feed hasn't followed yet.
    setTimeout(() => {
      void requestChapter(state, ask, tools.current.loadChat).catch((error) => console.warn('Could not ask for a chapter:', error))
    }, 50)
  }, [state, me])
}
