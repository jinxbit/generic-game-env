// The Log tab: what happened in the game, one entry per empire's action under
// its turn, the latest first (./gameLog.ts makes it). A tap opens an entry's
// whole story (battle rounds, what each artefact brought) and two buttons:
// look at the board as it stood right after it, and undo from it on (Lior, 26
// Dec 2026: "I want to be able to undo using the log"). The first opens
// "What happened" (./Recap.tsx) on that entry, to step on from there. They sit at the left,
// for the thumb.
//
// "All moves" is the platform's own log, a line per move sent: any single
// move can be looked back at from there, and undone to from the review.

import { undoStepsTo } from '@game-platform/sdk'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { useMemo, useState, type CSSProperties } from 'react'
import { ACTION_LABEL } from '../../engine/turn.ts'
import type { EmpireId } from '../../types.ts'
import { unitColour } from '../Board.tsx'
import { empireBand } from '../empireButton.ts'
import type { Table } from './context.ts'
import type { Recap } from './Recap.tsx'
import { gameLogOnce, signed, summary, type LogEntry } from './gameLog.ts'

/** Turns shown at first, and added by each press of the button under them: a long game has hundreds of entries. */
const TURNS = 3
const MORE = 5

const BUTTON = 'rounded border border-neutral-700 px-2 py-0.5 text-xs text-neutral-200 hover:bg-neutral-800 disabled:opacity-40 pointer-coarse:py-1.5'

export function GameLog({ t, platform, recap }: { t: Table; platform: PlatformSlots; recap?: Recap }) {
  const [all, setAll] = useState(false)
  const tab = (on: boolean, label: string, title: string) => (
    <button type="button" data-key-role="info" aria-pressed={all === on} title={title} onClick={() => setAll(on)} className={`px-2 py-0.5 text-xs pointer-coarse:py-1.5 ${all === on ? 'bg-neutral-700 text-white' : 'text-neutral-400 hover:bg-neutral-800'}`}>
      {label}
    </button>
  )
  return (
    // A click outside the review's banner ends the review; one in here moves it on.
    <div className="flex h-full min-h-0 flex-col gap-2" onClick={(e) => platform.reviewBanner && e.stopPropagation()}>
      <div role="group" aria-label="Log" className="flex shrink-0 self-start overflow-hidden rounded border border-neutral-700">
        {tab(false, 'What happened', 'One entry per action')}
        {tab(true, 'All moves', 'Every move sent, taken-back ones too')}
      </div>
      <div className="min-h-0 flex-1 overflow-auto">{all ? platform.log : <Entries t={t} platform={platform} recap={recap} />}</div>
    </div>
  )
}

function Entries({ t, platform, recap }: { t: Table; platform: PlatformSlots; recap?: Recap }) {
  const told = platform.logEvents
  // The whole game is replayed for it, which takes a long one some seconds the first time.
  if (!told) return <p className="text-xs text-neutral-500">Reading the game… {Math.floor((platform.logReading ?? 0) * 100)}%</p>
  // Of a log cut short, neither the last entry shown nor the count of moves after it is the game's: nothing to undo from.
  return <Told t={t} told={told} platform={told.ok ? platform : { ...platform, undoFrom: null }} recap={recap} />
}

function Told({ t, told, platform, recap }: { t: Table; told: NonNullable<PlatformSlots['logEvents']>; platform: PlatformSlots; recap?: Recap }) {
  const { events, state } = told
  const entries = useMemo(() => gameLogOnce(events, state), [events, state])
  const [turns, setTurns] = useState(TURNS)
  const [open, setOpen] = useState<number | null>(null)
  const every = [...new Set(entries.map((e) => e.turn))].sort((a, b) => b - a)
  if (!every.length) return <p className="text-xs text-neutral-500">Nothing has happened yet.</p>
  return (
    <div className="flex flex-col gap-3 text-neutral-200">
      {!told.ok && <p className="text-xs text-amber-400">The log ends early: a later move can’t be replayed. The game itself is not affected.</p>}
      {every.slice(0, turns).map((turn) => (
        <section key={turn} aria-label={turn < 1 ? 'Set-up' : `Turn ${turn}`}>
          <h3 className="sticky top-0 z-10 bg-neutral-950 pb-1 text-xs font-semibold text-neutral-300">{turn < 1 ? 'Set-up' : `Turn ${turn}`}</h3>
          <ul className="flex flex-col gap-1">
            {entries
              .filter((e) => e.turn === turn)
              .reverse()
              .map((e) => {
                // Two entries can begin with the same move: the one that ended the turn.
                const key = e.from * 2 + (e.kind === 'end' ? 1 : 0)
                return <Entry key={key} t={t} e={e} platform={platform} recap={recap} open={open === key} toggle={() => setOpen(open === key ? null : key)} />
              })}
          </ul>
        </section>
      ))}
      {every.length > turns && (
        <button type="button" data-key-role="info" className={`${BUTTON} self-start`} onClick={() => setTurns(turns + MORE)}>
          Earlier turns
        </button>
      )}
    </div>
  )
}

/** Who an entry is about and what they did, for its first line. */
export function entryHeading(t: Table, e: LogEntry): { who: string; what: string | null; player: string | null } {
  const player = e.player ? t.name(e.player) : null
  const what = e.action ? ACTION_LABEL[e.action] : null
  if (e.kind === 'setup') return { who: 'Before the first turn', what: null, player }
  if (e.kind === 'choose') return { who: 'Actions chosen', what: null, player }
  if (e.kind === 'end') return { who: e.harvest || e.details.some((d) => d.startsWith('Harvest')) ? 'Harvest' : 'End of the turn', what: null, player }
  return e.empireId ? { who: t.empireName(e.empireId), what, player } : { who: player ?? 'Someone', what, player: null }
}

function Entry({ t, e, platform, recap, open, toggle }: { t: Table; e: LogEntry; platform: PlatformSlots; recap?: Recap; open: boolean; toggle: () => void }) {
  const { who, what, player } = entryHeading(t, e)
  const text = summary(e)
  const empire = (id: EmpireId) => t.g.empires[id] ?? t.g.fallen.find((x) => x.id === id)
  const set = e.empireId ? empire(e.empireId)?.counterSet : undefined
  const band: CSSProperties = set ? empireBand(unitColour(set), 6) : { borderLeft: '6px solid transparent' }
  // An action that came to nothing (no moves, a card passed) is still an action taken: one quiet line.
  const quiet = !text && !e.harvest && !e.glory.length
  return (
    <li className="rounded border border-neutral-800 bg-neutral-900/60" style={band}>
      <button type="button" data-key-role="info" aria-expanded={open} onClick={toggle} className="block w-full px-2 py-1 text-left hover:bg-neutral-800/50">
        <span className="flex items-baseline gap-1.5">
          <span className={`min-w-0 truncate text-sm font-semibold ${quiet ? 'text-neutral-400' : 'text-neutral-100'}`}>{who}</span>
          {what && <span className="shrink-0 text-xs text-neutral-400">{what}</span>}
          {quiet && e.kind === 'action' && <span className="shrink-0 text-xs text-neutral-500">nothing done</span>}
          {player && <span className="ml-auto shrink-0 text-xs text-neutral-500">{player}</span>}
        </span>
        {text && <span className="block text-xs text-neutral-300">{text}</span>}
        {e.glory.map((g) => (
          <span key={g.empireId ?? g.player} className="mr-2 text-xs text-amber-300">
            {g.empireId === e.empireId ? '' : `${g.empireId ? t.empireName(g.empireId) : g.player ? t.name(g.player) : ''} `}
            {signed(g.n)} glory
          </span>
        ))}
        {e.harvest && <span className="block text-xs text-amber-300">{e.harvest.length ? e.harvest.map((h) => `${t.name(h.player)} ${signed(h.n)}`).join(', ') : 'No glory scored'}</span>}
      </button>
      {open && <Story t={t} e={e} platform={platform} recap={recap} />}
    </li>
  )
}

function Story({ t, e, platform, recap }: { t: Table; e: LogEntry; platform: PlatformSlots; recap?: Recap }) {
  const { reviewAt, undoFrom, logEvents } = platform
  const steps = undoStepsTo(logEvents!.state.actionHistory, e.from)
  // The turn's end came with somebody's last move, which an undo takes back with it.
  const shared = e.kind === 'end'
  return (
    <div className="flex flex-col gap-1.5 border-t border-neutral-800 px-2 py-1.5">
      {e.details.length > 0 && (
        <ul className="flex flex-col gap-0.5 text-xs text-neutral-300">
          {e.details.map((d, i) => (
            <li key={i}>{d}</li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-1.5">
        {undoFrom && steps > 0 && (
          <button type="button" data-key-role="info" className={BUTTON} title={shared ? 'Takes back the move that ended the turn too' : 'Takes the game back to just before this, for everyone'} onClick={() => undoFrom(e.from)}>
            Undo {shared ? 'the end of the turn' : 'this'}
            {steps > 1 ? ` and all after (${steps} moves)` : ''}
          </button>
        )}
        {reviewAt && (
          <button type="button" data-key-role="info" className={BUTTON} title="See the board as it stood right after this" onClick={() => recap?.openAt(e) || reviewAt(e.to)}>
            Look at the board then
          </button>
        )}
        {e.areas.length > 0 && (
          <button type="button" data-key-role="info" className={BUTTON} onClick={() => t.showAreas(e.areas)}>
            Show where
          </button>
        )}
      </div>
    </div>
  )
}
