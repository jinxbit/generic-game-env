// Watching a training game (`/watch.html?round=r1&game=5`): the real 7 Ages
// screen, played back move by move from the moves the game kept. It is the
// package's own GameView with everything the site gives it (the log, "What
// happened", the History map, why the computer players did what they did), as
// it stood after the move shown (Lior, 27 Dec 2026: "I would be happy to watch
// the lab games with the full ux"). It looks on as the player who acts next,
// like a shared screen, so their hand and orders are there too; nothing here
// plays on or changes anything.
import './watch.css'
import { applyLoggedAction, buildGameLogFrom, findGameDefinition, registerGame, type GameEvent, type LoggedAction } from '@game-platform/sdk'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { newGame } from '@game-platform/seven-ages/testing'
import * as rules from '@game-platform/seven-ages/rules'
import { NEW_ROOM_OPTIONS, type GameState } from '@game-platform/seven-ages/rules'
import { GameView as Board, thinkWith } from '@game-platform/seven-ages/view'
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

/** The game after each of its moves; the moves are the ones made then, with the numbers drawn then. */
interface Frame {
  state: GameState
  /** Who made the move, and what the game told of it. */
  by: string | null
  told: string[]
}

async function ungzip(b64: string): Promise<LoggedAction[]> {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
  return JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text()) as LoggedAction[]
}

const genesisOf = (d: WatchData): GameState =>
  newGame({ players: d.players, seed: d.seed, rulesVersion: d.rulesVersion, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, endAfterTurn: d.turns } })

const ICONS = {
  back: 'M16 5 6 12l10 7z',
  next: 'M8 5l10 7-10 7z',
  pause: 'M8 5v14M16 5v14',
  turnBack: 'M5 5v14M19 5 9 12l10 7z',
  turnNext: 'M19 5v14M5 5l10 7-10 7z',
}

function Button({ icon, label, onClick, disabled, main }: { icon: keyof typeof ICONS; label: string; onClick: () => void; disabled?: boolean; main?: boolean }) {
  return (
    <button type="button" title={label} aria-label={label} disabled={disabled} onClick={onClick} className={`flex h-11 w-11 shrink-0 items-center justify-center rounded disabled:opacity-35 ${main ? 'bg-amber-700 text-white hover:bg-amber-600' : 'bg-neutral-800 text-neutral-200 hover:bg-neutral-700'}`}>
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" aria-hidden><path d={ICONS[icon]} /></svg>
    </button>
  )
}

const say = (text: string): ReactNode => <p className="m-auto max-w-md p-6 text-center text-neutral-300">{text}</p>

function Watch() {
  const [data, setData] = useState<WatchData | null>(null)
  const [frames, setFrames] = useState<Frame[]>([])
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [at, setAt] = useState(0)
  const [playing, setPlaying] = useState(false)
  /** The whole game's log; the board gets the part up to the move shown. */
  const [events, setEvents] = useState<GameEvent[] | null>(null)
  // On a phone the Orders would open over the map each time another player acts, so there it starts by looking on from outside.
  const [asActor, setAsActor] = useState(() => innerWidth >= 768)

  useEffect(() => {
    let stopped = false
    const load = async () => {
      const res = await fetch(`/api/training/${encodeURIComponent(ROUND)}/${GAME}`)
      const d = (await res.json()) as WatchData & { error?: string }
      if (!res.ok) throw new Error(d.error ?? res.statusText)
      const log = await ungzip(d.log)
      if (stopped) return
      setData(d)
      thinkWith((player) => d.numbers[Number(player.slice(1)) - 1] ?? {})
      let state = genesisOf(d)
      let list: Frame[] = [{ state, by: null, told: ['The game begins.'] }]
      setFrames(list)
      for (const [i, entry] of log.entries()) {
        const before = state.game.chronicle.length
        const result = applyLoggedAction(state, entry)
        if (!result.ok) throw new Error(`This game was played by other rules than the ones here: it can be watched up to move ${i}.`)
        state = result.state as GameState
        list = [...list, { state, by: entry.action.playerId ?? null, told: state.game.chronicle.slice(before).map((e) => e.text) }]
        // The first moves can be watched while the rest is worked out.
        if (i % 25 === 24) {
          setFrames(list)
          await new Promise((go) => setTimeout(go))
          if (stopped) return
        }
      }
      setFrames(list)
      setReady(true)
      await new Promise((go) => setTimeout(go, 50))
      if (!stopped) setEvents(buildGameLogFrom(list[0].state, log).events)
    }
    load().catch((e: Error) => { if (!stopped) { setError(e.message); setReady(true) } })
    return () => { stopped = true }
  }, [])

  const last = frames.length - 1
  const go = useCallback((n: number) => {
    // The board opens a battle's result when it is fought and leaves it to a player to close; here, moving on does.
    document.querySelector<HTMLButtonElement>('button[title="Close (Enter or Esc)"]')?.click()
    setAt(Math.max(0, Math.min(last, n)))
  }, [last])
  useEffect(() => {
    if (!playing) return
    if (at >= last) {
      if (ready) setPlaying(false)
      return
    }
    // Long enough to read what happened, and quickly past what tells nothing.
    const words = frames[at]?.told.join(' ').length ?? 0
    const timer = setTimeout(() => go(at + 1), words ? Math.min(6000, 1200 + 22 * words) : 250)
    return () => clearTimeout(timer)
  }, [playing, at, last, ready, frames, go])
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(at + 1)
      else if (e.key === 'ArrowLeft') go(at - 1)
      else return
      setPlaying(false)
      e.preventDefault()
      e.stopPropagation()
    }
    addEventListener('keydown', keys, true)
    return () => removeEventListener('keydown', keys, true)
  }, [at, go])

  const frame = frames[at]
  const names = useMemo(() => Object.fromEntries((frames[0]?.state.players ?? []).map((p, i) => [p.id, `${p.displayName}${data?.candidate.includes(i) ? ' (changed AI)' : ''}`])), [frames, data])
  const logEvents = useMemo(() => events && frame && { events: events.filter((e) => e.entryIndex < at), state: frame.state, ok: true }, [events, frame, at])
  const seats = useMemo(() => (frames[0]?.state.players ?? []).map((p, i) => ({ id: p.id, display_name: names[p.id], color: COLOURS[i] })), [frames, names])
  // Kept the same from move to move: the board loads the past through them.
  const all = useRef(frames)
  all.current = frames
  const stateAfter = useCallback(async (i: number) => all.current[i + 1]?.state ?? null, [])
  if (!frame || !data) return <div className="flex h-dvh bg-neutral-950">{say(error || 'Fetching the game…')}</div>

  const turn = frame.state.game.turn
  const stop = (n: number) => { setPlaying(false); go(n) }
  const turnStart = (t: number) => frames.findIndex((f) => f.state.game.turn >= t)
  const platform: PlatformSlots = {
    title: `Game ${data.n + 1}`,
    menu: (
      <>
        <a href={`/#/training/${encodeURIComponent(ROUND)}`} className="rounded bg-neutral-800 px-2 py-1 text-xs text-neutral-200">‹ Training</a>
        <button type="button" aria-pressed={asActor} title={asActor ? 'You see the hand and orders of whoever acts next. Press to look on from outside.' : 'You look on from outside. Press to see the hand and orders of whoever acts next.'} onClick={() => setAsActor(!asActor)} className={`rounded px-2 py-1 text-xs ${asActor ? 'bg-amber-800 text-amber-50' : 'bg-neutral-800 text-neutral-200'}`}>Hands</button>
      </>
    ),
    nextGame: null,
    history: null,
    reviewBanner: null,
    notices: error ? <span className="rounded bg-rose-900 px-2 py-1 text-xs text-rose-100">{error}</span> : null,
    chat: null,
    chatUnread: 0,
    log: <GameLogPanel events={logEvents?.events ?? []} players={seats as PlayerRow[]} reading={logEvents ? null : 0} onSelectEntry={(i) => stop(i + 1)} fill />,
    logEvents,
    logReading: logEvents ? null : ready ? 0.99 : 0,
    stateAfter,
    reviewAt: (i) => stop(i + 1),
    pastStates: async () => replayedPast(frames[0].state, frame.state.actionHistory),
    computerPlayers: frame.state.players.map((p) => p.id),
  }
  const actor = asActor && frame.state.status === 'active' ? frame.state.pendingPlayerIds[0] ?? null : null
  return (
    <div className="flex h-dvh flex-col bg-neutral-950 text-neutral-100">
      <main className="relative flex min-h-0 flex-1 flex-col">
        <Board state={frame.state} players={seats} myPlayerId={actor} submitting onAction={() => {}} platform={platform} />
      </main>
      <footer className="flex items-start gap-2 border-t border-neutral-800 bg-neutral-900 p-2">
        <div className="flex shrink-0 flex-col gap-1">
          <div className="flex gap-1">
            <Button icon={playing ? 'pause' : 'next'} label={playing ? 'Pause' : 'Play'} main onClick={() => { if (!playing && ready && at >= last) go(0); setPlaying(!playing) }} />
            <Button icon="turnBack" label="A turn back" disabled={at === 0} onClick={() => stop(turnStart(turn) < at ? turnStart(turn) : Math.max(0, turnStart(turn - 1)))} />
            <Button icon="back" label="A move back" disabled={at === 0} onClick={() => stop(at - 1)} />
            <Button icon="next" label="A move on" disabled={at >= last} onClick={() => stop(at + 1)} />
            <Button icon="turnNext" label="A turn on" disabled={at >= last} onClick={() => stop(turnStart(turn + 1) < 0 ? last : turnStart(turn + 1))} />
          </div>
          <input type="range" aria-label="Move" min={0} max={last} value={at} onChange={(e) => stop(Number(e.target.value))} className="w-full accent-amber-600" />
        </div>
        <div className="max-h-24 min-w-0 flex-1 overflow-y-auto text-xs leading-snug">
          <p className="text-neutral-400">Turn {turn} · move {at} of {last}{!ready && '…'}{frame.by && ` · ${names[frame.by]}`}</p>
          {frame.told.length ? frame.told.map((t, i) => <p key={i}>{t}</p>) : <p className="text-neutral-500">Nothing the others see.</p>}
        </div>
      </footer>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><Watch /></StrictMode>)
