// The chronicle after every full round (Lior, 9 Dec 2026: "Start with
// dropping the chapters": the annals and their sources are the chronicle).
// When a round ends, the view of the player whose move ended it asks the
// server's chronicler (PlatformSlots.askClaude, chronicleAI.ts) for that
// round's annals; when annals it asked for arrive, it asks for the next round
// while finished rounds are untold (a view closed when its move ended the
// round asks nothing; the next request finds two rounds untold and asks for
// the first only). "Write all missing annals" (writeAllAnnals) chains the
// annals on through the turn in play. Chapters are no longer asked for.

// Sources by default (chronicleSources.ts; Lior, 9 Dec 2026: "Empire stories
// are created by default. People and locations can be drilled into."): when
// annals the view asked for arrive, it reinforces the empires whose
// meta-annal has a window due (one turn late), one empire at a time: the
// critique, then the sources in the background; when sources it asked for
// arrive, the next due empire. People and places are reinforced only when
// someone drills into them (EmpireAnnalsView.tsx). Off with the automatic
// chronicle, or with the table's "Reinforce empires' annals" setting.

// All of this is off for now (Lior, 11 Dec 2026): chronicleAI.ts's
// AUTOMATIC_NARRATIVE switch turns autoChronicleOn, and with it every
// trigger here, off. Only "Write all missing annals" still chains, since a
// player clicked it.

import type { ChronicleAIRequest, ChronicleAIResponse, ChronicleChatLine } from '@game-platform/sdk'
import { useEffect, useRef } from 'react'
import { annalsBacklog, annalsEnd } from '../../chronicleAnnals.ts'
import { annalsRequest, autoChronicleOn, autoSourcesOn, chronicleAI, critiqueRequest, sourcesRequest } from '../../chronicleAI.ts'
import { nextPass, sourcesDue } from '../../chronicleSources.ts'
import type { GameState } from '../../rules.ts'
import type { PlayerId } from '../../types.ts'
import { cachedFeed } from '../chronicleFeedCache.ts'

export type AskClaude = (request: ChronicleAIRequest) => Promise<ChronicleAIResponse>

/** Ask the server for the next round's annals now. Null when they are up to date. */
export async function requestAnnals(state: GameState, askClaude: AskClaude): Promise<ChronicleAIResponse | null> {
  const request = annalsRequest(state, { feed: cachedFeed(state) })
  return request ? askClaude(request) : null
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

/** Games whose view was asked to write every missing annal (with when the last round was asked): each arriving round asks for the next, the turn in play too. */
const writingAll = new Map<string, number>()

/**
 * How long a round of annals may take before the page stops waiting for it.
 * A request that fails in the background (Claude's reply can't be kept, or
 * the server stops it) sends nothing back, so without this the page would
 * wait forever. The server stops a run after 150 seconds (Supabase's wall
 * clock limit, seen in its logs on 9 Dec 2026), so four minutes is plenty.
 */
export const ANNALS_WAIT_MS = 4 * 60_000

/** Write all missing annals: ask for the next round now, and keep asking as each arrives until the annals are up to date. */
export async function writeAllAnnals(state: GameState, askClaude: AskClaude): Promise<ChronicleAIResponse | null> {
  writingAll.set(state.gameId, Date.now())
  const r = await requestAnnals(state, askClaude)
  if (!r || !r.ok) writingAll.delete(state.gameId)
  return r
}

/** Is this view writing all missing annals for the game? */
export function isWritingAllAnnals(gameId: string): boolean {
  const at = writingAll.get(gameId)
  if (at === undefined) return false
  if (Date.now() - at < ANNALS_WAIT_MS) return true
  writingAll.delete(gameId)
  return false
}

/** Is the last entry in the log a `type` stored for `me` (one I asked Claude for)? */
function lastWasMine(state: GameState, me: PlayerId, type: 'CHRONICLE_ANNALS' | 'CHRONICLE_SOURCES'): boolean {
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
    const later = (f: () => Promise<unknown>, what: string) => setTimeout(() => void f().catch((error) => console.warn(`Could not ask for ${what}:`, error)), 50)
    // A round just ended with my move (the chronicle writes itself), or annals I asked for just arrived
    // (with more rounds untold, the automatic chronicle asks for the next; "Write all missing annals" always does).
    const roundEnded = !!chronicleAI.chapterDue?.(before, state) && lastMoveWasMine(state, me)
    const annalsArrived = lastWasMine(state, me, 'CHRONICLE_ANNALS') && (state.game.annalsThroughEvent ?? 0) > (before.game.annalsThroughEvent ?? 0)
    const wantAll = isWritingAllAnnals(state.gameId)
    if (roundEnded || (annalsArrived && ((autoChronicleOn(state) && annalsBacklog(state)) || wantAll))) {
      const upTo = annalsEnd(state) ?? 0
      if (upTo && upTo > askedAnnals.current) {
        askedAnnals.current = upTo
        if (wantAll) writingAll.set(state.gameId, Date.now())
        later(() => requestAnnals(state, ask), 'the annals')
      } else if (!upTo) writingAll.delete(state.gameId)
    } else if (annalsArrived && wantAll && annalsEnd(state) === null) writingAll.delete(state.gameId)
    // Sources by default: when annals I asked for arrive, or sources I asked for arrive, the next empire due.
    const sourcesArrived = lastWasMine(state, me, 'CHRONICLE_SOURCES') && state.actionHistory.length > before.actionHistory.length
    if ((annalsArrived || sourcesArrived) && autoSourcesOn(state)) {
      const empire = nextDueEmpire(state)
      if (empire) later(() => reinforce(state, ask, empire), `sources for ${empire}`)
    }
  }, [state, me])
}
