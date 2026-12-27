// The History map mode (Lior, 23 Dec 2026: "observe the history of the
// world"): the political map as it was at any moment of the game, with a
// timeline under the map to play, drag or step through it. The moments
// come from ./worldHistory.ts; this is the hook that reads and plays them
// (useWorldHistory, held by MapTable so a phone's area sheet shows the past
// too), the table as it was then (pastTable, for the map and the area cards)
// and the timeline.
//
// Over the slider is one of three charts, which share its line of time: the
// land each empire held; the glory each has gained in all (./GloryGraph.tsx;
// Lior, 23 Dec 2026); or the glory each earned in each turn (./GloryByTurn.tsx; Lior, the same day).
//
// A moment that happened out of view, or far from its middle (Lior, 24 Dec
// 2026), is shown in two beats: the map glides
// there, rests a moment (../grid/whenStill.ts), and only then changes (Lior,
// 23 Dec 2026). That is for playing and stepping; the slider jumps at once.
//
// The Empire history panel (./EmpireHistory.tsx) draws from the same reading
// (`watch`), so the past is also read while that panel is open.
//
// Different from the platform's history review, which steps through the log
// move by move and turns the whole screen back: here only the map goes back,
// the Orders and the other panels stay in the present.

import type { PlatformSlots } from '@game-platform/sdk/ui'
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { AreaId } from '../../types.ts'
import { unitColour, type Reach } from '../Board.tsx'
import { PlayerIcon } from '../icons.tsx'
import { useLatest } from '../useStable.ts'
import { GloryByTurn } from './GloryByTurn.tsx'
import { GloryGraph } from './GloryGraph.tsx'
import { makeQueries, type Table } from './context.ts'
import { changesText, eventLine, glorySecret, worldHistory, yearsOf, type WorldMoment } from './worldHistory.ts'
import { Painted } from '../counterStripes.tsx'

/** How long each moment stays while playing, in ms, by speed. */
const SPEEDS = [
  { label: '1×', ms: 1100 },
  { label: '2×', ms: 550 },
  { label: '4×', ms: 275 },
]
/** The charts over the slider. */
const CHARTS = [
  { id: 'land', label: 'Land', title: 'The land each empire held' },
  { id: 'glory', label: 'Glory', title: 'All the glory each empire has gained' },
  { id: 'turns', label: 'Per turn', title: 'The glory each empire earned in each turn' },
] as const
/** How many of a moment's events the timeline tells before "and n more". */
const TOLD = 3

export interface History {
  /** The table as it was at the moment shown, or null outside History mode and until it has been read. */
  past: Table | null
  moments: WorldMoment[]
  years: (string | null)[]
  /** The moment shown; the last is now. */
  at: number
  go: (at: number) => void
  /** One moment on (1) or back (-1), gliding to it first if it is out of view or far from its middle. */
  step: (by: number) => void
  /** The map's way to glide to an area, filled by the map drawn. */
  reach: RefObject<Reach | null>
  playing: boolean
  toggle: () => void
  speed: number
  setSpeed: (i: number) => void
  /** The timeline minimised to its play controls. */
  small: boolean
  setSmall: (small: boolean) => void
  /** How far the reading is, 0 to 1. */
  progress: number
  failed: boolean
  retry: () => void
  /** The area tapped on the past map: apart from the table's own selection, which the Orders act on. */
  area: AreaId | null
  setArea: (a: AreaId | null) => void
  /** Keep the past read while a panel shows figures from it; returns how to stop. */
  watch: () => () => void
}

/** The table at a past moment: the game as it was then, and nothing being planned or asked. */
export function pastTable(t: Table, m: Pick<WorldMoment, 'game'>): Table {
  const state = { ...t.state, game: m.game }
  const q = makeQueries(state, t.players)
  return { ...t, state, g: m.game, view: m.game, ctx: q.ctx, viewCtx: q.ctx, areaName: q.areaName, empireName: q.empireName, past: true, myTurn: false, moving: null, building: null, civilising: null, buildPlan: null, placing: null, eventPick: null }
}

/** Changes whenever the past has something new for a panel: a chronicle event, money moved, a turn, an Undo. */
function newsKey(t: Table): string {
  const undos = t.state.actionHistory.filter((x) => x.action.type === 'UNDO_ACTION' || x.action.type === 'REDO_ACTION').length
  return [t.g.turn, undos, t.g.chronicle.at(-1)?.seq, ...Object.values(t.g.empires).map((e) => `${e.id}:${e.money}`)].join('|')
}

export function useWorldHistory(t: Table, platform: PlatformSlots | undefined): History {
  const on = t.mode === 'history'
  const reader = useRef<ReturnType<typeof worldHistory> | null>(null)
  const [moments, setMoments] = useState<WorldMoment[]>([])
  const [progress, setProgress] = useState(0)
  const [failed, setFailed] = useState(false)
  const [tries, setTries] = useState(0)
  // null: now, and staying there as moves come in.
  const [index, setIndex] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(0)
  const [small, setSmall] = useState(false)
  const [area, setArea] = useState<AreaId | null>(null)
  const load = useLatest(() => platform?.pastStates?.() ?? Promise.resolve(null))
  const log = t.state.actionHistory
  const [watchers, setWatchers] = useState(0)
  const watch = useCallback(() => {
    setWatchers((n) => n + 1)
    return () => setWatchers((n) => n - 1)
  }, [])
  // What a new reading waits for: every move on the History map; for a panel alone only a move with something
  // to tell, since a reading may fetch the past again.
  const due = on ? log : watchers ? newsKey(t) : null
  useEffect(() => {
    if (due === null) return
    let gone = false
    setFailed(false)
    const read = async () => {
      const past = await load()
      if (gone) return
      if (!past) return setFailed(true)
      reader.current ??= worldHistory()
      const read = await reader.current.read(past, (x) => !gone && setProgress(x), () => gone)
      if (read && !gone) setMoments(read)
    }
    read().catch(() => {
      reader.current = null
      if (!gone) setFailed(true)
    })
    return () => {
      gone = true
    }
  }, [due, tries, load])
  const reach = useRef<Reach | null>(null)
  // The moment the map is gliding to, not shown yet.
  const coming = useRef<{ at: number; cancel: () => void } | null>(null)
  const callOff = () => {
    coming.current?.cancel()
    coming.current = null
  }
  useEffect(() => {
    if (on) return
    callOff()
    setPlaying(false)
    setArea(null)
  }, [on])
  const end = Math.max(0, moments.length - 1)
  const at = Math.min(index ?? end, end)
  const go = (i: number) => setIndex(i >= end ? null : Math.max(0, i))
  /** Show moment `i`, after gliding to where it happened if that is out of view or far from its middle (with an area selected the map stays on it). */
  const show = (i: number) => {
    callOff()
    const where = area ? undefined : (moments[i]?.changed[0] ?? moments[i]?.battles[0])
    const cancel = where && reach.current?.(where, () => {
      coming.current = null
      go(i)
    })
    if (cancel) coming.current = { at: i, cancel }
    else go(i)
  }
  const showLatest = useLatest(show)
  // One moment at a time, each timed from when it was drawn, so a slow map never falls behind.
  useEffect(() => {
    if (!playing) return
    if (at >= end) return setPlaying(false)
    const id = setTimeout(() => showLatest(at + 1), SPEEDS[speed].ms)
    return () => clearTimeout(id)
  }, [playing, at, end, speed, showLatest])
  const annals = t.g.annals
  const years = useMemo(() => yearsOf(moments, annals ?? []), [moments, annals])
  const shown = on ? moments[at] : undefined
  // Rebuilt with the table (its players, its setters); the heavy part, the map, reads only `game`, which stays the same object.
  const past = shown ? pastTable(t, shown) : null
  return {
    past,
    moments,
    years,
    at,
    go: (i) => {
      callOff()
      setPlaying(false)
      go(i)
    },
    step: (by) => {
      setPlaying(false)
      show(Math.min(end, Math.max(0, (coming.current?.at ?? at) + by)))
    },
    reach,
    playing,
    toggle: () => {
      callOff()
      if (!playing && at >= end) setIndex(0)
      setPlaying(!playing)
    },
    speed,
    setSpeed,
    small,
    setSmall,
    progress,
    failed,
    retry: () => setTries((n) => n + 1),
    area,
    setArea,
    watch,
  }
}

/** Every empire's land over the moments, stacked in the order they rose: `path` in a box `moments - 1` wide and 100 high. */
function realmBands(moments: WorldMoment[]): { key: string; colour: string; path: string }[] {
  const order: { key: string; id: string; set: string }[] = []
  for (const m of moments) {
    for (const id of Object.keys(m.held)) {
      const set = m.game.empires[id]?.counterSet
      if (set && !order.some((x) => x.id === id && x.set === set)) order.push({ key: `${id}|${set}`, id, set })
    }
  }
  const most = Math.max(1, ...moments.map((m) => Object.values(m.held).reduce((a, b) => a + b, 0)))
  const floor = moments.map(() => 0)
  return order.map(({ key, id, set }) => {
    const base = [...floor]
    moments.forEach((m, i) => {
      if (m.game.empires[id]?.counterSet === set) floor[i] += ((m.held[id] ?? 0) / most) * 100
    })
    const y = (v: number) => (100 - v).toFixed(2)
    const top = floor.map((v, i) => `${i},${y(v)}`)
    const bottom = base.map((v, i) => `${i},${y(v)}`).reverse()
    return { key, colour: unitColour(set), path: `M${top.join('L')}L${bottom.join('L')}Z` }
  })
}

/** The first moment of each turn, thinned out to at most `most`. */
function turnMarks(moments: WorldMoment[], most: number): { at: number; turn: number }[] {
  const all = moments.flatMap((m, i) => (i > 0 && m.turn !== moments[i - 1].turn ? [{ at: i, turn: m.turn }] : []))
  const every = Math.ceil(all.length / most)
  return all.filter((_, i) => i % every === 0)
}

/**
 * The timeline, a panel of its own under the map and as wide as it (Lior, 23
 * Dec 2026: "take all the wide space, like a normal panel"): when it is, what
 * happened, a chart of land or glory through time, and the buttons to play it.
 * The map shrinks above it. It minimises to the play controls and the date
 * (Lior, 23 Dec 2026). `hidden`: out of sight, keeping its chart (a phone's tabs
 * take its place, MobileTable).
 */
export function HistoryTimeline({ h, compact = false, hidden = false }: { h: History; compact?: boolean; hidden?: boolean }) {
  const { moments, at } = h
  const [chart, setChart] = useState<(typeof CHARTS)[number]['id']>('land')
  const bands = useMemo(() => realmBands(moments), [moments])
  const marks = useMemo(() => turnMarks(moments, compact ? 6 : 14), [moments, compact])
  const frame = 'shrink-0 border-t border-neutral-700 bg-neutral-950 p-2 text-xs text-neutral-200'
  if (h.failed || !moments.length) {
    return (
      <section aria-label="World history" hidden={hidden} className={frame}>
        {h.failed ? (
          <>
            The history could not be read.{' '}
            <button type="button" className="rounded border border-neutral-600 px-2 py-0.5 hover:bg-neutral-800" onClick={h.retry}>
              Try again
            </button>
          </>
        ) : (
          <>Reading the history of the world… {Math.round(h.progress * 100)}%</>
        )}
      </section>
    )
  }
  const m = moments[at]
  const end = moments.length - 1
  const now = at === end
  const year = h.years[at]
  const when = m.turn > 0 ? `Turn ${m.turn} · Age ${m.age}` : 'Before the first turn'
  const told = m.events.length || at === 0 ? m.events.map((e) => eventLine(e, (id) => m.game.empires[id]?.name ?? m.game.fallen.find((x) => x.id === id)?.name ?? id, glorySecret(moments))) : changesText(moments[at - 1].game, m)
  const pct = (i: number) => (end ? (i / end) * 100 : 0)
  const button = 'flex h-7 w-7 items-center justify-center rounded border border-neutral-700 text-neutral-200 hover:bg-neutral-800 disabled:opacity-40'
  const turns = (
    <div className="relative h-3.5 text-[10px] text-neutral-500" aria-hidden>
      {marks.map((x) => (
        <span key={x.at} className="absolute -translate-x-1/2" style={{ left: `${pct(x.at)}%` }}>
          {x.turn}
        </span>
      ))}
    </div>
  )
  const slider = (
    <>
      <div className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_3px_#000]" style={{ left: `${pct(at)}%` }} />
      <input
        type="range"
        min={0}
        max={end}
        value={at}
        onChange={(e) => h.go(Number(e.target.value))}
        aria-label="Moment in history"
        aria-valuetext={year ? `${year}, ${when}` : when}
        title={chart === 'land' ? 'Land held by each empire through time. Drag to travel.' : undefined}
        className="absolute inset-0 m-0 h-full w-full cursor-ew-resize touch-none opacity-0"
      />
    </>
  )
  return (
    <section aria-label="World history" hidden={hidden} className={frame}>
      {!h.small && (
        <>
          <div className="flex items-baseline gap-2">
            <strong className="shrink-0 text-sm whitespace-nowrap text-amber-200">{year ?? when}</strong>
            {year && <span className="min-w-0 truncate text-neutral-400">{when}</span>}
            {now && <span className="shrink-0 rounded bg-neutral-800 px-1.5 text-neutral-300">Now</span>}
            {/* A phone has no room for the count beside a dated moment and the charts' names. */}
            <span className="ml-auto shrink-0 text-neutral-500">{compact ? null : `${at + 1} of ${moments.length}`}</span>
            <div className="flex shrink-0 overflow-hidden rounded border border-neutral-700" role="group" aria-label="Chart">
              {CHARTS.map((c) => (
                <button key={c.id} type="button" aria-pressed={chart === c.id} onClick={() => setChart(c.id)} title={c.title} className={`px-2 py-0.5 whitespace-nowrap ${chart === c.id ? 'bg-amber-600 text-white' : 'text-neutral-300 hover:bg-neutral-800'}`}>
                  {c.label}
                </button>
              ))}
            </div>
          </div>
          {/* A fixed height, so the timeline stays put under the pointer while it plays. */}
          <ul className={`mt-1 overflow-y-auto leading-snug text-neutral-300 ${compact ? (chart === 'land' ? 'h-12' : 'h-8') : 'h-13'}`}>
            {told.slice(0, TOLD).map((text, i) => (
              <li key={i}>{text}</li>
            ))}
            {told.length > TOLD && <li className="text-neutral-500">and {told.length - TOLD} more</li>}
            {at === 0 && <li className="text-neutral-500">The world before the first empires. Press play to watch it unfold.</li>}
          </ul>
          {chart === 'glory' ? (
            <GloryGraph moments={moments} at={at} compact={compact} axis={turns}>
              {slider}
            </GloryGraph>
          ) : chart === 'turns' ? (
            <GloryByTurn moments={moments} at={at} compact={compact} axis={turns}>
              {slider}
            </GloryByTurn>
          ) : (
            <div className="relative mt-1 h-10 rounded bg-neutral-900 focus-within:ring-2 focus-within:ring-amber-400">
              <svg viewBox={`0 0 ${Math.max(1, end)} 100`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
                {bands.map((b) => (
                  <Painted key={b.key} colour={b.colour} step={Math.max(1, end) / 80} strong upright>
                    {(paint) => <path d={b.path} fill={paint} stroke="#0b1220" strokeWidth={0.75} vectorEffect="non-scaling-stroke" />}
                  </Painted>
                ))}
              </svg>
              {slider}
            </div>
          )}
          {chart === 'land' && turns}
        </>
      )}
      <div className={`flex items-center gap-1 ${h.small ? '' : 'mt-1'}`}>
        <button type="button" className={button} disabled={at === 0} onClick={() => h.go(0)} aria-label="To the beginning" title="To the beginning">
          <PlayerIcon kind="first" className="h-3.5 w-3.5" />
        </button>
        <button type="button" className={button} disabled={at === 0} onClick={() => h.step(-1)} aria-label="One moment back" title="One moment back">
          <PlayerIcon kind="back" className="h-3.5 w-3.5" />
        </button>
        <button type="button" className={`${button} w-10! border-amber-500! bg-amber-700 text-white`} disabled={end === 0} onClick={h.toggle} aria-label={h.playing ? 'Pause' : 'Play'} title={h.playing ? 'Pause' : now ? 'Play from the beginning' : 'Play'}>
          <PlayerIcon kind={h.playing ? 'pause' : 'play'} className="h-3.5 w-3.5" />
        </button>
        <button type="button" className={button} disabled={now} onClick={() => h.step(1)} aria-label="One moment on" title="One moment on">
          <PlayerIcon kind="next" className="h-3.5 w-3.5" />
        </button>
        <button type="button" className={button} disabled={now} onClick={() => h.go(end)} aria-label="To now" title="To now">
          <PlayerIcon kind="last" className="h-3.5 w-3.5" />
        </button>
        <span className="mr-auto min-w-0 truncate pl-1 font-semibold text-amber-200">{h.small && (year ?? when)}</span>
        {/* Minimised on a phone, the date has the speeds' place. */}
        {!(h.small && compact) && (
          <div className="flex overflow-hidden rounded border border-neutral-700" role="group" aria-label="Speed">
            {SPEEDS.map((s, i) => (
              <button key={s.label} type="button" aria-pressed={h.speed === i} onClick={() => h.setSpeed(i)} className={`px-2 py-1 ${h.speed === i ? 'bg-amber-600 text-white' : 'text-neutral-300 hover:bg-neutral-800'}`}>
                {s.label}
              </button>
            ))}
          </div>
        )}
        <button type="button" className={`${button} ml-1`} onClick={() => h.setSmall(!h.small)} aria-expanded={!h.small} aria-label={h.small ? 'Show the whole history panel' : 'Minimise to the play controls'} title={h.small ? 'Show the whole history panel' : 'Minimise to the play controls'}>
          {h.small ? '▴' : '▾'}
        </button>
      </div>
    </section>
  )
}
