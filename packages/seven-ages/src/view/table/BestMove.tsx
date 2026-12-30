// "Best move" (Lior, 30 Dec 2026: "add a button to live games where I can mark
// the position and what I think the best move is"; "this marking can either be
// what was played, maybe by me, maybe by the computer, or I should be able to
// edit the move and so in a way to replay the turn from the beginning"). A
// star in "What happened" says it of an action, anybody's; one on the map plays
// the viewer's own turn again from its beginning. The platform keeps the
// position and the moves (PlatformSlots.reportMove, startReplay) for the tests
// of the computer player.
//
// A turn is played again on the same table, on a copy of the game
// (../GameView.tsx puts ReplayBar under it). Afterwards one goes on from there
// or back to the game as it was. A computer player's turn is played again with
// its cards open (Lior, 30 Dec 2026: "don't keep the cards hidden from me").

import type { PlatformSlots, Replay } from '@game-platform/sdk/ui'
import { useState } from 'react'
import { StarIcon } from '../icons.tsx'
import { meantNow, replayOf, type BestMoveNotes, type Meant } from './bestMove.ts'
import type { Table } from './context.ts'

const MAIN = 'h-9 rounded border border-amber-500 bg-amber-700 px-3 font-semibold text-white hover:bg-amber-600 disabled:opacity-40'
const OTHER = 'h-9 rounded border border-neutral-600 px-3 text-neutral-200 hover:bg-neutral-800 disabled:opacity-40'

const said = (e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : String(e) })

const replayTurn = (platform: PlatformSlots, meant: Meant) => platform.startReplay!(replayOf(meant, platform.logEvents?.state.actionHistory ?? [])).catch(said)

function Comment({ value, disabled, onChange }: { value: string; disabled: boolean; onChange: (text: string) => void }) {
  return (
    <textarea
      aria-label="Why is it the best move?"
      className="h-12 w-full resize-none rounded border border-neutral-700 bg-neutral-950 px-2 py-1 text-base text-neutral-100 placeholder:text-sm placeholder:text-neutral-500 focus:border-amber-600 focus:outline-none"
      placeholder="Why is it the best move? (optional)"
      value={value}
      maxLength={4000}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
    />
  )
}

/** Under a step of "What happened": what was played was best, or show what would have been. */
export function BestMove({ t, platform, meant, onClose }: { t: Table; platform: PlatformSlots; meant: Meant; onClose: () => void }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (saved)
    return (
      <p role="alert" className="my-1.5 border-b border-neutral-800 pb-1.5 text-emerald-300">
        Saved as the best move, with the position.
      </p>
    )
  const run = async (what: () => Promise<{ ok: true } | { ok: false; error: string }>, then: () => void) => {
    setBusy(true)
    setError(null)
    const done = await what().catch(said)
    setBusy(false)
    if (done.ok) then()
    else setError(done.error)
  }
  const notes: BestMoveNotes = { best: 'played', player: meant.player }
  return (
    <section aria-label="Best move" className="my-1.5 flex flex-col gap-1.5 border-b border-neutral-800 pb-1.5">
      <p>What was the best move for {t.name(meant.player)} here? It counts for {meant.from === meant.to ? 'the choice of actions' : 'the whole action'}.</p>
      <Comment value={text} disabled={busy} onChange={setText} />
      <div className="flex flex-wrap items-center gap-2">
        {platform.reportMove && (
          <button type="button" disabled={busy} className={MAIN} onClick={() => void run(() => platform.reportMove!({ from: meant.from, to: meant.to, comment: text.trim(), notes }), () => setSaved(true))}>
            What was played
          </button>
        )}
        {platform.startReplay && (
          <button type="button" disabled={busy} className={OTHER} onClick={() => void run(() => replayTurn(platform, meant), () => {})}>
            Play it again
          </button>
        )}
        <button type="button" disabled={busy} className="h-9 px-2 text-neutral-400 hover:text-neutral-100" onClick={onClose}>
          Cancel
        </button>
      </div>
      {error && <p role="alert" className="text-xs text-rose-300">That didn’t work: {error}</p>}
    </section>
  )
}

/** On the map beside "What happened", while the game waits for the viewer: their turn on the side. */
export function BestMoveButton({ t, platform, compact = false }: { t: Table; platform?: PlatformSlots; compact?: boolean }) {
  const [failed, setFailed] = useState(false)
  if (!platform?.startReplay || !t.me || !t.myTurn) return null
  return (
    <button
      type="button"
      aria-label="Best move"
      title={failed ? 'The position could not be read. Press to try again.' : 'Play this turn on the side, from its beginning, and save it as the best move'}
      onClick={() => void replayTurn(platform, meantNow(t.state, t.me!, platform)).then((r) => setFailed(!r.ok))}
      className={`pointer-events-auto flex h-11 items-center justify-center gap-1.5 rounded-full border bg-neutral-900/90 text-sm shadow-xl hover:bg-neutral-800 ${compact ? 'w-11' : 'px-3'} ${failed ? 'border-rose-500 text-rose-200' : 'border-neutral-600 text-neutral-200'}`}
    >
      <StarIcon className="h-4 w-4" />
      {!compact && 'Best move'}
    </button>
  )
}

/** Under the table while a turn is played again: save it, then go on from there or back to the game. */
export function ReplayBar({ replay, name }: { replay: Replay; name: (player: string) => string }) {
  const [text, setText] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // By the moves themselves: another one made, or taken back, is another best move.
  const [saved, setSaved] = useState<unknown>(null)
  const last = replay.moves[replay.moves.length - 1]
  const isSaved = saved !== null && saved === last
  const busy = saving || !replay.playOn
  const save = async () => {
    setSaving(true)
    setError(null)
    const done = await replay.save(text.trim()).catch(said)
    setSaving(false)
    if (done.ok) setSaved(last)
    else setError(done.error)
  }
  const status = !replay.playOn ? 'Making these moves in the game…' : isSaved ? 'Saved. Go on from this move, or back to the game as it was?' : replay.answering ? `The computer answers for ${name(replay.answering)}…` : replay.done ? 'That is the whole turn.' : 'Nothing here changes the game.'
  const trouble = error ?? replay.error
  return (
    <section aria-label="Best move" className="shrink-0 border-t-2 border-amber-600 bg-neutral-950 px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] text-sm text-neutral-200">
      <p className="mb-1 flex flex-wrap items-center gap-x-1.5">
        <StarIcon className="h-4 w-4 text-amber-300" />
        <span className="font-semibold text-amber-200">Best move for {name(replay.playerId)}</span>
        <span role="status" className="text-neutral-400">{status}</span>
      </p>
      {trouble && <p role="alert" className="mb-1 text-xs text-rose-300">{trouble}</p>}
      {replay.done && !isSaved && <div className="mb-1"><Comment value={text} disabled={busy} onChange={setText} /></div>}
      {isSaved && replay.takesBack > 0 && <p className="mb-1 text-xs text-neutral-400">Going on takes back {replay.takesBack === 1 ? 'the last move' : `the last ${replay.takesBack} moves`} of the game. Cards and dice are drawn anew.</p>}
      <div className="flex flex-wrap items-center gap-2">
        {isSaved ? (
          <button type="button" disabled={busy} className={MAIN} onClick={() => replay.playOn?.()}>
            Go on from this move
          </button>
        ) : (
          <button type="button" disabled={busy || !replay.undo || replay.answering !== null} className={MAIN} onClick={() => void save()}>
            {saving ? 'Saving…' : 'Save as best move'}
          </button>
        )}
        {!isSaved && (
          <button type="button" disabled={busy || !replay.undo} className={OTHER} onClick={() => replay.undo?.()}>
            Undo
          </button>
        )}
        <button type="button" disabled={busy} className={OTHER} onClick={replay.leave}>
          Back to the game
        </button>
      </div>
    </section>
  )
}
