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
// to the beginning of the game. The row with the turn jumps to any other turn
// (Lior, 28 Dec 2026), which is then listed, numbered and stepped through by
// itself; Next at its end goes on to the turn after. The steps are the Log tab's entries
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
import { PastIcon, PlayerIcon, StarIcon, ThumbDownIcon } from '../icons.tsx'
import { useLatest } from '../useStable.ts'
import { BadMove, type Report } from './BadMove.tsx'
import { meantBy } from './bestMove.ts'
import { BestMove } from './BestMove.tsx'
import type { Table } from './context.ts'
import { entryHeading } from './GameLog.tsx'
import type { ConflictRound } from '../../types.ts'
import { LastRound } from '../CombatLog.tsx'
import { capital, gameLogOnce, signed, type LogEntry } from './gameLog.ts'
import { marchArrows, newsFor, numberOf, recapSteps, sinceTurnOf, touchedBy, turnAround, turnsOf, yoursIn, type RecapStep, type Touched } from './recap.ts'
import { changedAreas } from './worldHistory.ts'
import { byComputer, Why } from './Why.tsx'
import { pastTable, type History } from './WorldHistory.tsx'

/** Boards kept while stepping, so going back is instant. */
const BOARDS = 60

interface Shown {
  game: GameData
  changed: AreaId[]
  arrows: PlannedArrow[]
  /** What the step did to the viewer. */
  touched: Touched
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
  /** One past its last step: the end of the turn when it shows one turn. */
  end: number
  at: number
  /** It starts where the viewer's last turn ended and goes on to now; else it shows one turn. */
  sinceTurn: boolean
  /** It shows one step by itself, as the computer players move (./Live.tsx). */
  live: boolean
  /** The table as it was after the step shown; null while off or until the first board is there. */
  past: Table | null
  shown: Shown | null
  loading: boolean
  failed: boolean
  open: () => void
  /** Open on one entry of the log; false when it has no step. */
  openAt: (entry: LogEntry) => boolean
  /** Show one step by itself (./Live.tsx). */
  follow: (at: number) => void
  close: () => void
  go: (at: number) => void
  /** The step before, going on past the opening page into the turn before; null at the beginning of the game. */
  back: (() => void) | null
  /** The step after, or the opening page of the turn after; null at the end. */
  next: (() => void) | null
  /** The turn of the step shown, and every turn there is. */
  turn: number
  turns: number[]
  /** To the opening page of a turn. */
  toTurn: (turn: number) => void
  retry: () => void
  area: AreaId | null
  setArea: (a: AreaId | null) => void
}

export function useRecap(t: Table, platform: PlatformSlots | undefined, world: History): Recap {
  const told = platform?.logEvents
  const steps = useMemo(() => (told ? recapSteps(gameLogOnce(told.events, told.state)) : []), [told])
  const since = useMemo(() => sinceTurnOf(steps, t.me), [steps, t.me])
  const news = useMemo(() => newsFor(steps, t.me), [steps, t.me])
  const [where, setWhere] = useState<{ start: number; at: number; sinceTurn: boolean; live?: boolean } | null>(null)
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
  const clamped = where ? Math.min(where.start, Math.max(0, steps.length - 1)) : 0
  const [turnStart, turnEnd] = useMemo(() => turnAround(steps, clamped), [steps, clamped])
  const start = where && !where.sinceTurn ? turnStart : clamped
  const end = where?.live ? start + 1 : where && !where.sinceTurn ? turnEnd : steps.length
  const at = where ? Math.max(start - 1, Math.min(where.at, end - 1)) : 0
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
        arrows: step && step.entry.kind !== 'end' ? marchArrows(history(), step.beat, before, after) : [],
        touched: step ? touchedBy(step, before, after, t.me) : { empires: [], self: false },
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
  const looking = world.on
  const closeLatest = useLatest(close)
  useEffect(() => {
    if (looking) closeLatest()
  }, [looking, closeLatest])
  const show = (next: { start: number; at: number; sinceTurn: boolean; live?: boolean }) => {
    if (world.on) world.leave()
    setArea(null)
    setWhere(next)
  }
  const turns = useMemo(() => turnsOf(steps), [steps])
  const onTurn = (i: number, at: number) => show({ start: i, at, sinceTurn: false })
  const further = () => (where?.sinceTurn ? show({ start: sinceTurnOf(steps, t.me, start), at: start - 1, sinceTurn: true }) : onTurn(turnAround(steps, start - 1)[0], start - 1))
  const pastGame = on ? shown?.game : undefined
  return {
    available: canLoad && steps.length > 0,
    news,
    on,
    steps,
    start,
    end,
    at,
    sinceTurn: Boolean(where?.sinceTurn),
    live: on && Boolean(where?.live),
    past: pastGame ? pastTable(t, { game: pastGame }) : null,
    shown: on ? shown : null,
    loading,
    failed,
    open: () => show({ start: since, at: since - 1, sinceTurn: t.me !== null }),
    openAt: (entry) => {
      const i = steps.findIndex((s) => s.entry.from === entry.from && s.entry.kind === entry.kind)
      if (i < 0 || !canLoad) return false
      onTurn(turnAround(steps, i)[0], i)
      return true
    },
    follow: (i) => show({ start: i, at: i, sinceTurn: true, live: true }),
    close,
    go: (i) => where && setWhere({ ...where, start, at: i }),
    back: at >= start ? () => where && setWhere({ ...where, start, at: at - 1 }) : start > 0 ? further : null,
    next: at < end - 1 ? () => where && setWhere({ ...where, start, at: at + 1 }) : end < steps.length ? () => onTurn(end, end - 1) : null,
    turn: (step ?? steps[start])?.entry.turn ?? 0,
    turns,
    toTurn: (turn) => {
      const i = steps.findIndex((s) => s.entry.turn === turn)
      if (i >= 0) onTurn(i, i - 1)
    },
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
function counted({ steps, start, end }: Recap, at: number): string {
  const first = numberOf(steps, start, at)
  const last = first + steps[at].beat.bits.length - 1
  return `${first === last ? first : `${first}–${last}`} of ${numberOf(steps, start, end) - 1}`
}

export function band(t: Table, entry: LogEntry): CSSProperties {
  const set = entry.empireId ? (t.g.empires[entry.empireId] ?? t.g.fallen.find((e) => e.id === entry.empireId))?.counterSet : undefined
  return set ? empireBand(unitColour(set), 6) : { borderLeft: '6px solid transparent' }
}

export const NAV = 'flex h-11 items-center justify-center gap-1.5 rounded-lg border text-sm disabled:opacity-40'

/** The panel under the map: a fixed height, so Next stays under the thumb from step to step. */
export function RecapPanel({ t, recap, platform, compact = false, hidden = false, options }: { t: Table; recap: Recap; platform?: PlatformSlots; compact?: boolean; hidden?: boolean; /** Under its opening page's list: the switch for showing computer players' moves as they happen. */ options?: ReactNode }) {
  const { steps, start, at, next } = recap
  const [details, setDetails] = useState(false)
  // Stays on from step to step, for going through a computer player's turn by its reasons.
  const [why, setWhy] = useState(false)
  // By step: its report ("Bad move") as written so far, and the one whose box is open.
  const [reports, setReports] = useState<Record<string, Report>>({})
  const [reporting, setReporting] = useState<string | null>(null)
  // The step whose "Best move" is open; one of the two at a time.
  const [starred, setStarred] = useState<string | null>(null)
  const body = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (body.current) body.current.scrollTop = 0
  }, [at, start])
  if (!recap.on || recap.live) return null
  const step = at >= start ? steps[at] : null
  const theirs = step !== null && step.entry.kind !== 'end' && byComputer(platform, movesOf(step).from, movesOf(step).to)
  // With its time too: after an Undo another move can stand at the same place in the log.
  const key = step ? `${step.beat.from}:${platform?.logEvents?.state.actionHistory[step.beat.from]?.timestamp ?? ''}` : ''
  const badMove = theirs && platform?.reportMove && reporting === key && (
    <BadMove key={key} platform={platform} {...movesOf(step)} report={reports[key] ?? { text: '', saved: false }} onChange={(report) => setReports((x) => ({ ...x, [key]: report }))} onClose={() => setReporting(null)} />
  )
  const meant = step && (platform?.reportMove || platform?.startReplay) ? meantBy(step) : null
  const bestMove = meant && platform && starred === key && <BestMove key={key} t={t} platform={platform} meant={meant} onClose={() => setStarred(null)} />
  return (
    <section aria-label="Since your turn" hidden={hidden} className="shrink-0 border-t border-neutral-700 bg-neutral-950 text-sm text-neutral-200">
      <div ref={body} className={`overflow-y-auto overscroll-contain p-2 ${compact ? 'h-[24dvh]' : 'h-44'}`}>
        {step ? <StepStory t={t} recap={recap} platform={platform} step={step} details={details} why={why && theirs} marking={bestMove || badMove || null} /> : <Opening t={t} recap={recap} options={options} />}
      </div>
      {recap.failed && (
        <p role="alert" className="flex items-center gap-2 px-2 pb-1 text-xs text-amber-300">
          The map at this point could not be read.
          <button type="button" className="rounded border border-neutral-600 px-2 py-1 text-neutral-200" onClick={recap.retry}>
            Try again
          </button>
        </p>
      )}
      <TurnRow recap={recap} count={recap.loading && !recap.shown ? 'Reading…' : step ? counted(recap, at) : ''}>
        {meant && (
          <button type="button" aria-pressed={starred === key} aria-label="Best move" title="Say what the best move was here" className={`flex h-9 items-center justify-center gap-1.5 rounded-lg border text-sm ${compact ? 'w-11' : 'px-3'} ${starred === key ? 'border-amber-700 text-amber-200' : 'border-neutral-700 text-neutral-300'}`} onClick={() => setStarred(starred === key ? null : key)}>
            <StarIcon className="h-4 w-4" />
            {!compact && 'Best move'}
          </button>
        )}
      </TurnRow>
      <div className="flex items-center gap-2 px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]">
        <button type="button" aria-label="Back" className={`${NAV} w-11 border-neutral-600 text-neutral-200 hover:bg-neutral-800`} disabled={!recap.back} onClick={() => recap.back?.()}>
          <PlayerIcon kind="back" className="h-4 w-4" />
        </button>
        <button type="button" className={`${NAV} w-24 border-amber-500 bg-amber-700 font-semibold text-white hover:bg-amber-600`} onClick={next ?? recap.close}>
          {next ? 'Next' : 'Done'}
          {next && <PlayerIcon kind="next" className="h-4 w-4" />}
        </button>
        {step && (
          <button type="button" aria-pressed={details} className={`${NAV} px-3 ${details ? 'border-amber-700 text-amber-200' : 'border-neutral-700 text-neutral-300'}`} onClick={() => setDetails(!details)}>
            Details
          </button>
        )}
        {theirs && (
          <button type="button" aria-pressed={why} title="Why the computer player did this" className={`${NAV} px-3 ${why ? 'border-amber-700 text-amber-200' : 'border-neutral-700 text-neutral-300'}`} onClick={() => setWhy(!why)}>
            Why
          </button>
        )}
        {theirs && platform?.reportMove && (
          <button type="button" aria-pressed={reporting === key} aria-label="Bad move" title="Say that this was a bad move" className={`${NAV} ${compact ? 'w-11' : 'px-3'} ${reporting === key ? 'border-amber-700 text-amber-200' : 'border-neutral-700 text-neutral-300'}`} onClick={() => (setStarred(null), setReporting(reporting === key ? null : key))}>
            <ThumbDownIcon className="h-4 w-4" />
            {!compact && 'Bad move'}
          </button>
        )}
        <button type="button" aria-label="Back to now" title="Back to now" className="ml-auto h-11 px-2 text-neutral-400 hover:text-neutral-100" onClick={recap.close}>
          ✕
        </button>
      </div>
    </section>
  )
}

/** The moves a step's reasons are about: a choice of actions is one move, and what the others answered after it is none of it. */
const movesOf = ({ beat }: RecapStep) => (beat.choice ? { from: beat.choice.at, to: beat.choice.at } : { from: beat.from, to: beat.to })

const turnName = (turn: number) => (turn < 1 ? 'Set-up' : `Turn ${turn}`)

/** Which turn it is, to jump to another, and where the step stands in what is shown. */
function TurnRow({ recap, count, children }: { recap: Recap; count: string; children?: ReactNode }) {
  const { turn, turns, toTurn } = recap
  const i = turns.indexOf(turn)
  const arrow = (to: number | undefined, label: string, kind: 'first' | 'last') => (
    <button type="button" aria-label={label} title={label} disabled={to === undefined} onClick={() => to !== undefined && toTurn(to)} className="flex h-9 w-11 items-center justify-center rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800 disabled:opacity-40">
      <PlayerIcon kind={kind} className="h-3.5 w-3.5" />
    </button>
  )
  return (
    <div role="group" aria-label="Turn" className="flex items-center gap-2 border-t border-neutral-800 px-2 pt-1.5">
      {arrow(turns[i - 1], 'The turn before', 'first')}
      <select aria-label="Go to turn" value={turn} onChange={(e) => toTurn(Number(e.target.value))} className="h-9 w-24 rounded-lg border border-neutral-700 bg-neutral-900 px-1.5 text-base text-neutral-100">
        {turns.map((x) => (
          <option key={x} value={x}>
            {turnName(x)}
          </option>
        ))}
      </select>
      {arrow(turns[i + 1], 'The turn after', 'last')}
      {children}
      <span role="status" className="ml-auto text-xs whitespace-nowrap text-neutral-500">
        {count}
      </span>
    </div>
  )
}

/** A sub-step's number, as on the map (./recap.ts eventNumbers). */
function EventNumber({ n }: { n: number }) {
  return <span className="inline-block min-w-5 shrink-0 rounded-full bg-amber-300 px-1.5 text-center text-xs leading-5 font-bold text-neutral-950">{n}</span>
}

/** The opening page: the board before it all, and every action that followed with its sub-steps, numbered as on the map. */
function Opening({ t, recap, options }: { t: Table; recap: Recap; options?: ReactNode }) {
  const { steps, start, end } = recap
  const entries: { entry: LogEntry; first: number }[] = []
  for (let i = start; i < end; i++) if (entries[entries.length - 1]?.entry !== steps[i].entry) entries.push({ entry: steps[i].entry, first: i })
  return (
    <>
      <h3 className="font-semibold text-amber-200">{recap.sinceTurn ? (start === 0 ? 'The beginning of the game' : 'The end of your turn') : turnName(recap.turn)}</h3>
      <p className="mb-1.5 text-xs text-neutral-400">The map shows the board as it was {recap.sinceTurn ? 'then' : 'before it'}. This followed:</p>
      {options}
      <ol className="flex flex-col gap-1">
        {entries.map(({ entry, first }, k) => {
          const { who, what } = entryHeading(t, entry)
          const own = steps.slice(first, entries[k + 1]?.first ?? end)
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

/** The last round of each battle of a step, with both cards and what was sent. */
function Fights({ t, step }: { t: Table; step: RecapStep }) {
  return step.beat.fights.map(({ seq }) => {
    const d = t.g.chronicle.find((e) => e.seq === seq)?.data as { rounds?: ConflictRound[]; sides?: { active: string; defender: string } } | undefined
    const last = d?.rounds?.at(-1)
    return last && <LastRound key={seq} round={last} names={d?.sides ?? { active: 'Attacker', defender: 'Defender' }} label={d!.rounds!.length > 1 ? `Last round (${last.round})` : 'The only round'} />
  })
}

export function StepStory({ t, recap, platform, step, details = false, why = false, marking }: { t: Table; recap: Recap; platform?: PlatformSlots; step: RecapStep; details?: boolean; why?: boolean; marking?: ReactNode }) {
  const { entry, beat, part } = step
  const { who, what, player } = beat.choice ? { who: t.name(beat.choice.player), what: 'Choice of actions', player: null } : entryHeading(t, entry)
  const touched = recap.shown?.at === recap.at ? recap.shown.touched : null
  const yours = touched?.empires ?? yoursIn(step, t.g, t.me)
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
          {player}
        </span>
      </h3>
      {yours.length > 0 && <p className="my-0.5 inline-block rounded bg-rose-900 px-1.5 py-0.5 text-xs font-semibold text-rose-100">Your {yours.map((id) => t.empireName(id).replace(/^The /, '')).join(' and ')}</p>}
      {yours.length === 0 && touched?.self && <p className="my-0.5 inline-block rounded bg-rose-900 px-1.5 py-0.5 text-xs font-semibold text-rose-100">Your hand or glory</p>}
      {marking}
      {why && <Why key={beat.from} t={t} platform={platform} {...movesOf(step)} turn={entry.turn} chosen={recap.steps[recap.at - 1]?.entry !== entry ? entry : null} />}
      <ol className="mt-1 flex flex-col gap-1">
        {beat.bits.map((bit, i) => (
          <li key={i} className="flex items-start gap-1.5">
            <EventNumber n={first + i} />
            <span className="min-w-0">{capital(bit.text)}.</span>
          </li>
        ))}
      </ol>
      {step.beat.fights.length > 0 && (
        <div className="mt-1.5 flex flex-col gap-1.5">
          <Fights t={t} step={step} />
        </div>
      )}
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
