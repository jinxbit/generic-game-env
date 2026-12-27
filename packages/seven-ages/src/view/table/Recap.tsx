// "What happened" (Lior, 27 Dec 2026: "a button that starts on the end of my
// last turn and lets me see step by step the events"): what the others did
// since the viewer's last turn, one thing at a time. Each step shows who did
// what in words, and the map as it stood right after it, with the areas that
// changed outlined, the marches as arrows and the battles marked.
//
// It opens on the board as the viewer left it, with a list of all that came
// after. Every sub-step (a march, a build, a battle) has a number, the same on
// the map where it happened (Lior, 27 Dec 2026). Next goes from one board to
// the next, so sub-steps sent as one move show together; a tap on the list goes
// straight there. Back goes on past the end of the viewer's turn, step by step
// to the beginning of the game, and "A turn earlier" starts a turn further
// back. The steps are the Log tab's entries
// (./recap.ts), the boards come from the platform (PlatformSlots.stateAfter).
//
// Not the History map (./WorldHistory.tsx), which plays the whole game's
// borders as a film, nor the platform's review, a line per move sent. Like
// the History map it only turns the map back: a plan in the Orders waits.

import type { PlatformSlots } from '@game-platform/sdk/ui'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { AreaId, GameData } from '../../types.ts'
import { unitColour, type PlannedArrow } from '../Board.tsx'
import { empireBand } from '../empireButton.ts'
import { PastIcon, PlayerIcon, ThumbDownIcon } from '../icons.tsx'
import { useLatest } from '../useStable.ts'
import { BadMove, type Report } from './BadMove.tsx'
import { defaultMode, type Table } from './context.ts'
import { entryHeading } from './GameLog.tsx'
import { capital, gameLogOnce, signed, type LogEntry } from './gameLog.ts'
import { marchArrows, newsFor, numberOf, recapSteps, sinceTurnOf, yoursIn, type RecapStep } from './recap.ts'
import { changedAreas } from './worldHistory.ts'
import { byComputer, Why } from './Why.tsx'
import { pastTable } from './WorldHistory.tsx'

/** Boards kept while stepping, so going back is instant. */
const BOARDS = 60

interface Shown {
  game: GameData
  changed: AreaId[]
  arrows: PlannedArrow[]
  /** The step it shows; before `start` on the opening page. */
  at: number
  /** Changes with each step shown: the map then glides there. */
  n: number
}

export interface Recap {
  /** False where the platform can't show the past, or nothing has happened yet. */
  available: boolean
  /** Sub-steps since the viewer's last action. */
  news: number
  on: boolean
  steps: RecapStep[]
  /** The first step of this recap; `at` is one less on its opening page. */
  start: number
  at: number
  /** It starts where the viewer's last turn ended. */
  sinceTurn: boolean
  /** The table as it was after the step shown; null while off or until the first board is there. */
  past: Table | null
  shown: Shown | null
  loading: boolean
  failed: boolean
  open: () => void
  /** Open on one entry of the log; false when it has no step. */
  openAt: (entry: LogEntry) => boolean
  close: () => void
  go: (at: number) => void
  /** The step before, going on past the opening page into the turn before; null at the beginning of the game. */
  back: (() => void) | null
  /** Begin a turn further back; null at the beginning of the game. */
  earlier: (() => void) | null
  retry: () => void
  area: AreaId | null
  setArea: (a: AreaId | null) => void
}

export function useRecap(t: Table, platform: PlatformSlots | undefined): Recap {
  const told = platform?.logEvents
  const steps = useMemo(() => (told ? recapSteps(gameLogOnce(told.events, told.state)) : []), [told])
  const since = useMemo(() => sinceTurnOf(steps, t.me), [steps, t.me])
  const news = useMemo(() => newsFor(steps, t.me), [steps, t.me])
  const [where, setWhere] = useState<{ start: number; at: number; sinceTurn: boolean } | null>(null)
  const [shown, setShown] = useState<Shown | null>(null)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const [tries, setTries] = useState(0)
  const [area, setArea] = useState<AreaId | null>(null)
  const boards = useRef(new Map<number, GameData>())
  const canLoad = Boolean(platform?.stateAfter)
  const load = useLatest(async (index: number): Promise<GameData | null> => {
    const held = boards.current.get(index)
    if (held) return held
    const state = await platform?.stateAfter?.(index)
    if (!state) return null
    // Nobody acts in the past (./worldHistory.ts slim): land then goes by its holder.
    const game: GameData = { ...(state.game as GameData), step: { kind: 'gameOver' } }
    boards.current.set(index, game)
    if (boards.current.size > BOARDS) boards.current.delete(boards.current.keys().next().value!)
    return game
  })

  // An Undo can take the steps shown away: back to the last one left.
  const start = where ? Math.min(where.start, Math.max(0, steps.length - 1)) : 0
  const at = where ? Math.max(start - 1, Math.min(where.at, steps.length - 1)) : 0
  const on = where !== null && steps.length > 0
  const step = on && at >= start ? steps[at] : null
  const from = on ? (step ?? steps[start]).beat.from - 1 : null
  const to = step ? step.beat.to : from
  const history = useLatest(() => told?.state.actionHistory ?? [])
  useEffect(() => {
    if (from === null || to === null) return
    let gone = false
    setFailed(false)
    setLoading(true)
    const read = async () => {
      const before = await load(from)
      const after = to === from ? before : await load(to)
      if (gone) return
      setLoading(false)
      if (!before || !after) return setFailed(true)
      setShown((x) => ({
        game: after,
        changed: step ? [...new Set([...step.beat.areas, ...changedAreas(before, after)])] : [],
        arrows: step && step.entry.kind !== 'end' ? marchArrows(history(), step.beat, before) : [],
        at,
        n: (x?.n ?? 0) + 1,
      }))
      // The next one, so Next shows it at once.
      const next = steps[at + 1]
      if (next) void load(next.beat.to).catch(() => null)
    }
    read().catch(() => {
      if (gone) return
      setLoading(false)
      setFailed(true)
    })
    return () => {
      gone = true
    }
    // `at` as well as the positions: a move that ends the turn is two steps at one position, its own and the Harvest.
    // Not `steps`: it is a new list after every move.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to, at, tries])

  const close = () => {
    setWhere(null)
    setShown(null)
    setArea(null)
    boards.current.clear()
  }
  // The other way to look back takes over the map.
  const mode = t.mode
  const closeLatest = useLatest(close)
  useEffect(() => {
    if (mode === 'history') closeLatest()
  }, [mode, closeLatest])
  const show = (next: { start: number; at: number; sinceTurn: boolean }) => {
    if (t.mode === 'history') t.setMode(defaultMode(t.g.map.id))
    setArea(null)
    setWhere(next)
  }
  const before = sinceTurnOf(steps, t.me, start)
  const pastGame = on ? shown?.game : undefined
  return {
    available: canLoad && steps.length > 0,
    news,
    on,
    steps,
    start,
    at,
    sinceTurn: Boolean(where?.sinceTurn && t.me),
    past: pastGame ? pastTable(t, { game: pastGame }) : null,
    shown: on ? shown : null,
    loading,
    failed,
    open: () => show({ start: since, at: since - 1, sinceTurn: true }),
    openAt: (entry) => {
      const i = steps.findIndex((s) => s.entry.from === entry.from && s.entry.kind === entry.kind)
      if (i < 0 || !canLoad) return false
      show({ start: i, at: i, sinceTurn: false })
      return true
    },
    close,
    go: (i) => where && setWhere({ ...where, start, at: i }),
    back: at >= start ? () => where && setWhere({ ...where, start, at: at - 1 }) : start > 0 ? () => show({ start: before, at: start - 1, sinceTurn: true }) : null,
    earlier: start > 0 ? () => show({ start: before, at: before - 1, sinceTurn: true }) : null,
    retry: () => setTries((n) => n + 1),
    area,
    setArea,
  }
}

/** Opens it: at the bottom left of the map, in reach of the left thumb, with how many events the viewer hasn't seen. */
export function RecapButton({ recap }: { recap: Recap }) {
  if (!recap.available || recap.on) return null
  const { news } = recap
  return (
    <button type="button" onClick={recap.open} title="Step through what happened since your last turn" className={`pointer-events-auto flex h-11 items-center gap-1.5 rounded-full border px-3 text-sm shadow-xl ${news ? 'border-amber-500 bg-amber-950 font-semibold text-amber-100 hover:bg-amber-900' : 'border-neutral-600 bg-neutral-900/90 text-neutral-200 hover:bg-neutral-800'}`}>
      <PastIcon className="h-4 w-4" />
      What happened
      {news > 0 && <span aria-label={`${news} new`} className="rounded-full bg-amber-300 px-1.5 text-xs font-semibold text-neutral-950">{news}</span>}
    </button>
  )
}

/** "3 of 12", or "3–5 of 12" for a step of several. */
function counted({ steps, start }: Recap, at: number): string {
  const first = numberOf(steps, start, at)
  const last = first + steps[at].beat.bits.length - 1
  return `${first === last ? first : `${first}–${last}`} of ${numberOf(steps, start, steps.length) - 1}`
}

function band(t: Table, entry: LogEntry): CSSProperties {
  const set = entry.empireId ? (t.g.empires[entry.empireId] ?? t.g.fallen.find((e) => e.id === entry.empireId))?.counterSet : undefined
  return set ? empireBand(unitColour(set), 6) : { borderLeft: '6px solid transparent' }
}

const NAV = 'flex h-11 items-center justify-center gap-1.5 rounded-lg border text-sm disabled:opacity-40'

/** The panel under the map: a fixed height, so Next stays under the thumb from step to step. */
export function RecapPanel({ t, recap, platform, compact = false, hidden = false }: { t: Table; recap: Recap; platform?: PlatformSlots; compact?: boolean; hidden?: boolean }) {
  const { steps, start, at } = recap
  const [details, setDetails] = useState(false)
  // Stays on from step to step, for going through a computer player's turn by its reasons.
  const [why, setWhy] = useState(false)
  // By step: its report ("Bad move") as written so far, and the one whose box is open.
  const [reports, setReports] = useState<Record<string, Report>>({})
  const [reporting, setReporting] = useState<string | null>(null)
  const body = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (body.current) body.current.scrollTop = 0
  }, [at, start])
  if (!recap.on) return null
  const step = at >= start ? steps[at] : null
  const last = at >= steps.length - 1
  const theirs = step !== null && step.entry.kind !== 'end' && byComputer(platform, step.beat.from, step.beat.to)
  // With its time too: after an Undo another move can stand at the same place in the log.
  const key = step ? `${step.beat.from}:${platform?.logEvents?.state.actionHistory[step.beat.from]?.timestamp ?? ''}` : ''
  const badMove = theirs && platform?.reportMove && reporting === key && (
    <BadMove key={key} platform={platform} from={step.beat.from} to={step.beat.to} report={reports[key] ?? { text: '', saved: false }} onChange={(report) => setReports((x) => ({ ...x, [key]: report }))} onClose={() => setReporting(null)} />
  )
  return (
    <section aria-label="Since your turn" hidden={hidden} className="shrink-0 border-t border-neutral-700 bg-neutral-950 text-sm text-neutral-200">
      <div ref={body} className={`overflow-y-auto overscroll-contain p-2 ${compact ? 'h-[26dvh]' : 'h-44'}`}>
        {step ? <StepStory t={t} recap={recap} platform={platform} step={step} details={details} why={why && theirs} badMove={badMove || null} count={compact ? counted(recap, at) : null} /> : <Opening t={t} recap={recap} />}
      </div>
      {recap.failed && (
        <p role="alert" className="flex items-center gap-2 px-2 pb-1 text-xs text-amber-300">
          The map at this point could not be read.
          <button type="button" className="rounded border border-neutral-600 px-2 py-1 text-neutral-200" onClick={recap.retry}>
            Try again
          </button>
        </p>
      )}
      <div className="flex items-center gap-2 border-t border-neutral-800 px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]">
        <button type="button" aria-label="Back" className={`${NAV} w-11 border-neutral-600 text-neutral-200 hover:bg-neutral-800`} disabled={!recap.back} onClick={() => recap.back?.()}>
          <PlayerIcon kind="back" className="h-4 w-4" />
        </button>
        <button type="button" className={`${NAV} w-24 border-amber-500 bg-amber-700 font-semibold text-white hover:bg-amber-600`} onClick={() => (last ? recap.close() : recap.go(at + 1))}>
          {last ? 'Done' : 'Next'}
          {!last && <PlayerIcon kind="next" className="h-4 w-4" />}
        </button>
        {step ? (
          <button type="button" aria-pressed={details} className={`${NAV} px-3 ${details ? 'border-amber-700 text-amber-200' : 'border-neutral-700 text-neutral-300'}`} onClick={() => setDetails(!details)}>
            Details
          </button>
        ) : (
          recap.earlier && (
            <button type="button" className={`${NAV} border-neutral-700 px-3 text-neutral-300`} onClick={recap.earlier}>
              A turn earlier
            </button>
          )
        )}
        {theirs && (
          <button type="button" aria-pressed={why} title="Why the computer player did this" className={`${NAV} px-3 ${why ? 'border-amber-700 text-amber-200' : 'border-neutral-700 text-neutral-300'}`} onClick={() => setWhy(!why)}>
            Why
          </button>
        )}
        {theirs && platform?.reportMove && (
          <button type="button" aria-pressed={reporting === key} aria-label="Bad move" title="Say that this was a bad move" className={`${NAV} ${compact ? 'w-11' : 'px-3'} ${reporting === key ? 'border-amber-700 text-amber-200' : 'border-neutral-700 text-neutral-300'}`} onClick={() => setReporting(reporting === key ? null : key)}>
            <ThumbDownIcon className="h-4 w-4" />
            {!compact && 'Bad move'}
          </button>
        )}
        {(!compact || !step) && <span role="status" className="ml-auto text-xs whitespace-nowrap text-neutral-500">{recap.loading && !recap.shown ? 'Reading…' : step ? counted(recap, at) : ''}</span>}
        <button type="button" aria-label="Back to now" title="Back to now" className={`${compact && step ? 'ml-auto ' : ''}h-11 px-2 text-neutral-400 hover:text-neutral-100`} onClick={recap.close}>
          ✕
        </button>
      </div>
    </section>
  )
}

/** A sub-step's number, as on the map (./recap.ts eventNumbers). */
function EventNumber({ n }: { n: number }) {
  return <span className="inline-block min-w-5 shrink-0 rounded-full bg-amber-300 px-1.5 text-center text-xs leading-5 font-bold text-neutral-950">{n}</span>
}

/** The opening page: the board before it all, and every action that followed with its sub-steps, numbered as on the map. */
function Opening({ t, recap }: { t: Table; recap: Recap }) {
  const { steps, start } = recap
  const entries: { entry: LogEntry; first: number }[] = []
  for (let i = start; i < steps.length; i++) if (entries[entries.length - 1]?.entry !== steps[i].entry) entries.push({ entry: steps[i].entry, first: i })
  return (
    <>
      <h3 className="font-semibold text-amber-200">{start === 0 ? 'The beginning of the game' : recap.sinceTurn ? 'The end of your turn' : `Turn ${steps[start].entry.turn}`}</h3>
      <p className="mb-1.5 text-xs text-neutral-400">The map shows the board as it was then. This followed:</p>
      <ol className="flex flex-col gap-1">
        {entries.map(({ entry, first }, k) => {
          const { who, what } = entryHeading(t, entry)
          const own = steps.slice(first, entries[k + 1]?.first)
          let n = numberOf(steps, start, first)
          return (
            <li key={first} style={band(t, entry)} className="rounded border border-neutral-800 py-0.5">
              <p className="flex items-baseline gap-1.5 px-2 pt-0.5">
                <span className="font-semibold">{who}</span>
                {what && <span className="text-xs text-neutral-400">{what}</span>}
              </p>
              {own.flatMap(({ beat }, j) =>
                beat.bits.map((bit) => (
                  <button key={n} type="button" onClick={() => recap.go(first + j)} className="flex w-full items-start gap-1.5 px-2 py-1 text-left text-neutral-300 hover:bg-neutral-800">
                    <EventNumber n={n++} />
                    <span className="min-w-0">{capital(bit.text)}.</span>
                  </button>
                )),
              )}
            </li>
          )
        })}
      </ol>
    </>
  )
}

/** `count`: where the step stands, on a phone, whose row of buttons has no room for it. */
function StepStory({ t, recap, platform, step, details, why, badMove, count }: { t: Table; recap: Recap; platform?: PlatformSlots; step: RecapStep; details: boolean; why: boolean; badMove: ReactNode; count: string | null }) {
  const { entry, beat, part } = step
  const { who, what, player } = entryHeading(t, entry)
  const yours = yoursIn(step, t.g, t.me)
  // Glory and the Harvest come with an entry's last beat.
  const closing = part === entry.beats.length - 1
  const first = numberOf(recap.steps, recap.start, recap.at)
  // The first of a beat told by the platform's line alone is its number's.
  const more = beat.parts.length ? (details ? beat.details : []) : beat.details.slice(1)
  return (
    <div style={band(t, entry)} className="pl-2">
      <h3 className="flex flex-wrap items-baseline gap-x-1.5">
        <span className="text-base font-semibold text-neutral-50">{who}</span>
        {what && <span className="text-neutral-300">{what}</span>}
        <span className="ml-auto text-xs text-neutral-500">
          {player ? `${player} · ` : ''}
          {entry.turn > 0 ? `Turn ${entry.turn}` : 'Set-up'}
          {count && <> · <span role="status">{count}</span></>}
        </span>
      </h3>
      {yours.length > 0 && <p className="my-0.5 inline-block rounded bg-rose-900 px-1.5 py-0.5 text-xs font-semibold text-rose-100">Your {yours.map((id) => t.empireName(id).replace(/^The /, '')).join(' and ')}</p>}
      {badMove}
      {why && <Why key={beat.from} t={t} platform={platform} from={beat.from} to={beat.to} turn={entry.turn} />}
      <ol className="mt-1 flex flex-col gap-1">
        {beat.bits.map((bit, i) => (
          <li key={i} className="flex items-start gap-1.5">
            <EventNumber n={first + i} />
            <span className="min-w-0">{capital(bit.text)}.</span>
          </li>
        ))}
      </ol>
      {more.length > 0 && (
        <ul aria-label="Details" className="mt-1.5 flex flex-col gap-1 border-t border-neutral-800 pt-1.5 text-neutral-400">
          {more.map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </ul>
      )}
      {closing && entry.glory.length > 0 && (
        <p className="mt-1 text-amber-300">{entry.glory.map((g) => `${g.empireId ? t.empireName(g.empireId) : g.player ? t.name(g.player) : ''} ${signed(g.n)} glory`).join(', ')}</p>
      )}
      {closing && entry.harvest && <p className="mt-1 text-amber-300">{entry.harvest.length ? `Glory: ${entry.harvest.map((h) => `${t.name(h.player)} ${signed(h.n)}`).join(', ')}` : 'No glory scored'}</p>}
      {recap.loading && <p className="mt-1 text-xs text-neutral-500">Reading the map…</p>}
    </div>
  )
}
