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
// Two passes (chronicleAnnals.ts; Lior, 8 Dec 2026): when a round ends, the
// view asks for that round's annals only; when annals it asked for arrive, it
// asks for the chapter told from them (chronicleAI.ts storyRequest, one turn
// per chapter) and for the next round's annals while finished rounds are
// untold. A story chapter that arrives asks for the next while told annals
// wait. "Write all missing annals" (writeAllAnnals) chains the annals on
// through the turn in play. The one-pass chapter (requestChapter) is still
// there for a game whose annals can't be written.
//
// Sources by default (chronicleSources.ts; Lior, 9 Dec 2026: "Empire stories
// are created by default. People and locations can be drilled into."): when
// annals the view asked for arrive, it reinforces the empires whose
// meta-annal has a window due (one turn late), one empire at a time: the
// critique, then the sources in the background; when sources it asked for
// arrive, the next due empire. People and places are reinforced only when
// someone drills into them (EmpireAnnalsView.tsx). Off with the automatic
// chronicle, or with the table's "Reinforce empires' annals" setting.

import type { ChronicleAIRequest, ChronicleAIResponse, ChronicleChatLine } from '@game-platform/sdk'
import { useEffect, useRef } from 'react'
import { annalsBacklog, annalsEnd, storyAnnals } from '../../chronicleAnnals.ts'
import { annalsRequest, autoChronicleOn, autoSourcesOn, chapterRequest, chronicleAI, critiqueRequest, sourcesRequest, storyRequest } from '../../chronicleAI.ts'
import { nextPass, sourcesDue } from '../../chronicleSources.ts'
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

/** Ask the server for the next chapter told from the annals. Null when the chapters have caught up with them. */
export async function requestStory(state: GameState, askClaude: AskClaude): Promise<ChronicleAIResponse | null> {
  const request = storyRequest(state)
  if (!request) return null
  storyAsked.set(state.gameId, Math.max(storyAsked.get(state.gameId) ?? 0, (request.context as { through: number }).through))
  return askClaude(request)
}

/** Per game, the passes already asked for (`<empire> <throughTurn> <layer>`), so the chain asks each once. */
const sourcesAsked = new Map<string, Set<string>>()

/**
 * Reinforce one subject's annals now: the critique (answered at once), then
 * the sources answering it (kept in the background as a move). Null when
 * nothing is due or the critique can't be read.
 */
export async function reinforce(state: GameState, askClaude: AskClaude, subject: string): Promise<ChronicleAIResponse | null> {
  const pass = nextPass(state, subject)
  if (!pass) return null
  const asked = sourcesAsked.get(state.gameId) ?? new Set<string>()
  sourcesAsked.set(state.gameId, asked)
  asked.add(`${subject} ${pass.throughTurn} ${pass.layer}`)
  const req = critiqueRequest(state, subject)
  if (!req) return null
  const critique = await askClaude(req)
  if (!critique.ok) return critique
  const next = sourcesRequest(state, subject, critique.text)
  return next ? askClaude(next) : null
}

/** The next empire whose annals are due a first pass and weren't asked for yet, or null. */
function nextDueEmpire(state: GameState): string | null {
  const asked = sourcesAsked.get(state.gameId)
  return sourcesDue(state).find((e) => {
    const pass = nextPass(state, e)
    return pass && pass.layer === 1 && !asked?.has(`${e} ${pass.throughTurn} ${pass.layer}`)
  }) ?? null
}

/** Per game, the last event a chapter from the annals was asked through, so a button and the automatic chain don't ask twice. */
const storyAsked = new Map<string, number>()

/** Games whose view was asked to write every missing annal: each arriving round asks for the next, the turn in play too. */
const writingAll = new Set<string>()

/** Write all missing annals: ask for the next round now, and keep asking as each arrives until the annals are up to date. */
export async function writeAllAnnals(state: GameState, askClaude: AskClaude): Promise<ChronicleAIResponse | null> {
  writingAll.add(state.gameId)
  const r = await requestAnnals(state, askClaude)
  if (!r || !r.ok) writingAll.delete(state.gameId)
  return r
}

/** Games whose view was asked to write every missing chapter: each chapter that arrives asks for the next while annals wait to be told. */
const writingAllChapters = new Set<string>()

/**
 * Write all missing chapters: a chapter from the annals for each turn they
 * tell that no chapter has (one per round), writing the missing annals first
 * when the annals are behind the game; each arrival asks for the next.
 */
export async function writeAllChapters(state: GameState, askClaude: AskClaude): Promise<ChronicleAIResponse | null> {
  writingAllChapters.add(state.gameId)
  const annalsBehind = annalsEnd(state) !== null
  if (annalsBehind) writingAll.add(state.gameId)
  const story = storyAnnals(state, { oneTurn: true }).entries.length ? await requestStory(state, askClaude) : null
  const annals = annalsBehind ? await requestAnnals(state, askClaude) : null
  const r = story ?? annals
  if (!r || !r.ok) {
    writingAllChapters.delete(state.gameId)
    writingAll.delete(state.gameId)
  }
  return r
}

/** Is this view writing all missing chapters for the game? */
export function isWritingAllChapters(gameId: string): boolean {
  return writingAllChapters.has(gameId)
}

/** Is this view writing all missing annals for the game? */
export function isWritingAllAnnals(gameId: string): boolean {
  return writingAll.has(gameId)
}

/** Is the last entry in the log a `type` stored for `me` (one I asked Claude for)? */
function lastWasMine(state: GameState, me: PlayerId, type: 'CHRONICLE' | 'CHRONICLE_ANNALS' | 'CHRONICLE_SOURCES'): boolean {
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
  const askedAnnals = useRef<number>(-1)
  // The platform hands new functions every render: keep the latest without re-running the effect for them.
  const tools = useRef({ askClaude, loadChat })
  tools.current = { askClaude, loadChat }
  useEffect(() => {
    const before = previous.current
    previous.current = state
    const ask = tools.current.askClaude
    if (!before || !ask || !me || before.gameId !== state.gameId) return
    // Chapters cleared: they may be asked for again.
    if (state.game.chronicleEntries.length < before.game.chronicleEntries.length) storyAsked.delete(state.gameId)
    const later = (f: () => Promise<unknown>, what: string) => setTimeout(() => void f().catch((error) => console.warn(`Could not ask for ${what}:`, error)), 50)
    // A round just ended with my move (the chronicle writes itself), or annals I asked for just arrived.
    const roundEnded = !!chronicleAI.chapterDue?.(before, state) && lastMoveWasMine(state, me)
    const annalsArrived = lastWasMine(state, me, 'CHRONICLE_ANNALS') && (state.game.annalsThroughEvent ?? 0) > (before.game.annalsThroughEvent ?? 0)
    const wantAll = writingAll.has(state.gameId)
    if (roundEnded || (annalsArrived && (annalsBacklog(state) || wantAll))) {
      const upTo = annalsEnd(state) ?? 0
      if (upTo && upTo > askedAnnals.current) {
        askedAnnals.current = upTo
        later(() => requestAnnals(state, ask), 'the annals')
      } else if (!upTo) writingAll.delete(state.gameId)
    } else if (annalsArrived && wantAll && annalsEnd(state) === null) writingAll.delete(state.gameId)
    // Sources by default: when annals I asked for arrive, or sources I asked for arrive, the next empire due.
    const sourcesArrived = lastWasMine(state, me, 'CHRONICLE_SOURCES') && state.actionHistory.length > before.actionHistory.length
    if ((annalsArrived || sourcesArrived) && autoSourcesOn(state)) {
      const empire = nextDueEmpire(state)
      if (empire) later(() => reinforce(state, ask, empire), `sources for ${empire}`)
    }
    // The chapter follows the annals: when annals arrive, or a story chapter I asked for arrives and told annals still wait.
    const chapterArrived = lastWasMine(state, me, 'CHRONICLE') && state.game.chronicleEntries.length > before.game.chronicleEntries.length
    const wantChapters = writingAllChapters.has(state.gameId)
    if (!(autoChronicleOn(state) || wantChapters) || !(annalsArrived || chapterArrived)) return
    const story = storyAnnals(state, { oneTurn: true })
    if (!story.entries.length) {
      if (wantChapters && annalsEnd(state) === null) writingAllChapters.delete(state.gameId)
      return
    }
    if (story.through <= (storyAsked.get(state.gameId) ?? 0)) return
    later(() => requestStory(state, ask), 'a chapter')
  }, [state, me])
}
