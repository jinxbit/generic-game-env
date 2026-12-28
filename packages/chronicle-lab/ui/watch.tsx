// Watching a training game (`/watch.html?round=r1&game=5`): the real 7 Ages
// screen on the finished game, replayed from the moves it kept. It is the
// package's own GameView with everything the site gives it, and the game's own
// ways of looking back are how one watches it: "What happened" step by step
// with the reasons, the History map as a film, any entry of the Log (Lior,
// 27 Dec 2026: "I would be happy to watch the lab games with the full ux",
// "just use the history function"). It has no controls of its own; nothing
// here plays on or changes anything. `&empire=Mitanni&turn=4` opens it on that
// empire's history (../../seven-ages/src/view/table/historyLink.tsx).
import './keepPage.ts'
import './watch.css'
import { applyLoggedAction, buildGameLogFrom, findGameDefinition, registerGame, type GameEvent, type LoggedAction } from '@game-platform/sdk'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { newGame } from '@game-platform/seven-ages/testing'
import * as rules from '@game-platform/seven-ages/rules'
import { NEW_ROOM_OPTIONS, type GameState } from '@game-platform/seven-ages/rules'
import { GameView as Board, tellWith, thinkWith } from '@game-platform/seven-ages/view'
import { StrictMode, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { GameLogPanel } from '../../../src/components/GameLogPanel.tsx'
import type { PlayerRow } from '../../../src/lib/dbTypes.ts'
import { replayedPast } from '../../../src/lib/pastStates.ts'
import type { WatchData } from '../src/training/view.ts'

// A game kept from before a change of the rules is played back by the rules it was played with.
for (const [name, d] of Object.entries(rules)) if (/^gameDefinition(V\d+)?$/.test(name)) {
  const known = d as typeof rules.gameDefinition
  if (!findGameDefinition(known.id, known.rulesVersion)) registerGame(known)
}

const params = new URLSearchParams(location.search)
const [ROUND, GAME] = [params.get('round') ?? '', Number(params.get('game') ?? 0)]
const COLOURS = ['#dc2626', '#2563eb', '#16a34a', '#ca8a04', '#9333ea', '#0891b2', '#db2777']

async function ungzip(b64: string): Promise<LoggedAction[]> {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
  return JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text()) as LoggedAction[]
}

const genesisOf = (d: WatchData): GameState => {
  const state = newGame({ players: d.players, seed: d.seed, rulesVersion: d.rulesVersion, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, ...d.options, endAfterTurn: d.turns } })
  return d.names ? { ...state, players: state.players.map((p, i) => ({ ...p, displayName: d.names![i] ?? p.displayName })) } : state
}

/** Why somebody other than the AI made the move at a place in the log: a reason stands for all the moves made on it. */
const toldAt = (d: WatchData, index: number): string => {
  const from = Object.keys(d.reasons ?? {}).map(Number).filter((i) => i <= index)
  return from.length ? d.reasons![Math.max(...from)] : ''
}

/** How often a game still being played is asked for new moves. */
const EVERY_MS = 15_000

const say = (text: string): ReactNode => <p className="m-auto max-w-md p-6 text-center text-neutral-300">{text}</p>

function Watch() {
  const [data, setData] = useState<WatchData | null>(null)
  /** The game after each of its moves, from before the first; the moves are the ones made then, with the numbers drawn then. */
  const [frames, setFrames] = useState<GameState[]>([])
  const [read, setRead] = useState(0)
  const [error, setError] = useState('')
  /** The move looked at from the Log's "All moves"; null at the end of the game. */
  const [review, setReview] = useState<number | null>(null)
  const [events, setEvents] = useState<GameEvent[] | null>(null)

  useEffect(() => {
    let stopped = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let states: GameState[] = []
    const load = async () => {
      const res = await fetch(`/api/training/${encodeURIComponent(ROUND)}/${GAME}`)
      const d = (await res.json()) as WatchData & { error?: string }
      if (!res.ok) throw new Error(d.error ?? res.statusText)
      const log = await ungzip(d.log)
      if (stopped) return
      const first = !states.length
      setData(d)
      tellWith((player, index) => (d.outside?.includes(Number(player.slice(1)) - 1) ? toldAt(d, index) : undefined))
      thinkWith((player) => d.numbers[Number(player.slice(1)) - 1] ?? {})
      if (first) states = [genesisOf(d)]
      const had = states.length
      for (const [i, entry] of log.entries()) {
        if (i < had - 1) continue
        const result = applyLoggedAction(states[i], entry)
        if (!result.ok) {
          setError(`This game was played by other rules than the ones here: it can be watched up to move ${i}.`)
          d.finished = true
          break
        }
        states.push(result.state as GameState)
        if (first && i % 10 === 9) {
          setRead(i / log.length)
          await new Promise((go) => setTimeout(go))
          if (stopped) return
        }
      }
      const tell = () => buildGameLogFrom(states[0], log.slice(0, states.length - 1)).events
      if (first) {
        // The board first, its story a moment later: that takes a while in a long game.
        setFrames([...states])
        await new Promise((go) => setTimeout(go, 50))
        if (!stopped) setEvents(tell())
      } else if (states.length > had) {
        // Both at once: the old story on the new position doesn't fit.
        const events = tell()
        setFrames([...states])
        setEvents(events)
      }
      if (!d.finished) again()
    }
    // A game still being played: its new moves come in by themselves. A missed answer is asked for again.
    const again = () => { if (!stopped) timer = setTimeout(() => void load().catch(again), EVERY_MS) }
    load().catch((e: Error) => { if (!stopped) setError(e.message) })
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [])

  const last = frames.length - 1
  const at = review ?? last
  const state = frames[at]
  const names = useMemo(() => Object.fromEntries((frames[0]?.players ?? []).map((p, i) => [p.id, `${p.displayName}${data?.candidate.includes(i) ? ' (changed AI)' : ''}`])), [frames, data])
  const logEvents = useMemo(() => events && last >= 0 ? { events, state: frames[last], ok: true } : null, [events, frames, last])
  const seats = useMemo(() => (frames[0]?.players ?? []).map((p, i) => ({ id: p.id, display_name: names[p.id], color: COLOURS[i] })), [frames, names])
  // Kept the same from move to move: the board loads the past through them.
  const all = useRef(frames)
  all.current = frames
  const stateAfter = useCallback(async (i: number) => all.current[i + 1] ?? null, [])
  const past = useCallback(async () => replayedPast(all.current[0], all.current[all.current.length - 1].actionHistory), [])
  if (!state || !data) return <div className="flex h-dvh bg-neutral-950">{say(error || `Reading the game… ${Math.floor(read * 100)}%`)}</div>

  const go = (n: number) => setReview(Math.max(0, Math.min(last, n)))
  const step = 'rounded-md border border-amber-700/60 px-2 py-0.5 hover:border-amber-400 disabled:opacity-40 pointer-coarse:py-2'
  const platform: PlatformSlots = {
    title: data.names ? `${data.names.filter((_, i) => data.outside?.includes(i)).join(', ')} against the AI${data.finished ? '' : ', live'}` : `Game ${data.n + 1}`,
    menu: <a href={`/#/training/${encodeURIComponent(ROUND)}`} className="rounded bg-neutral-800 px-2 py-1 text-xs text-neutral-200">‹ Training</a>,
    nextGame: null,
    history: null,
    // As on the site, only while a single move is looked at from "All moves".
    reviewBanner: review === null ? null : (
      <div className="flex flex-wrap items-center gap-2 rounded-md border border-amber-700/40 bg-neutral-950/90 p-2 text-sm text-amber-200">
        <button type="button" disabled={at === 0} onClick={() => go(at - 1)} className={step}>← Prev</button>
        <button type="button" disabled={at >= last} onClick={() => go(at + 1)} className={step}>Next →</button>
        <span>Move {at} of {last}</span>
        <button type="button" onClick={() => setReview(null)} className={step}>Back to the end</button>
      </div>
    ),
    notices: error ? <span className="rounded bg-rose-900 px-2 py-1 text-xs text-rose-100">{error}</span> : null,
    chat: null,
    chatUnread: 0,
    log: <GameLogPanel events={logEvents?.events ?? []} players={seats as PlayerRow[]} reading={logEvents ? null : 0} review={review === null ? undefined : { from: Math.max(0, review - 1), to: review }} onSelectEntry={(i) => go(i + 1)} fill />,
    logEvents,
    logReading: logEvents ? null : 0,
    stateAfter,
    reviewAt: (i) => go(i + 1),
    pastStates: past,
    computerPlayers: seats.map((p) => p.id),
  }
  return (
    <div className="fixed inset-0 flex h-dvh flex-col overflow-hidden bg-neutral-950 text-neutral-100">
      <Board state={state} players={seats} myPlayerId={null} submitting onAction={() => {}} platform={platform} />
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><Watch /></StrictMode>)
