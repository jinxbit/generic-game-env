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
// One empire, or several together, can be followed (Lior, 28 Dec 2026), from its Empire history panel:
// playing and stepping then go through their own moments alone (./empireHistory.ts
// `stopsOf`), the texts and the outlines on the map keep to what concerned them,
// and the line of time is marked where they are. The slider still goes anywhere.
// Meanwhile every map mode shows the past, so they can be followed on Contents or the
// religion map too (Lior, the same day: "if I move to content view, I can't move through
// the turns"); only "Stop following" brings the present back. Without anyone followed,
// another mode does.
//
// Different from the platform's history review, which steps through the log
// move by move and turns the whole screen back: here only the map goes back,
// the Orders and the other panels stay in the present.

import type { PlatformSlots } from '@game-platform/sdk/ui'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import type { AreaId, EmpireId } from '../../types.ts'
import { unitColour, type Reach } from '../Board.tsx'
import { PlayerIcon } from '../icons.tsx'
import { useLatest } from '../useStable.ts'
import { EmpireBattle } from './EmpireBattle.tsx'
import { EmpireHarvest } from './EmpireHarvest.tsx'
import { GloryByTurn } from './GloryByTurn.tsx'
import { GloryGraph } from './GloryGraph.tsx'
import { defaultMode, makeQueries, type MapMode, type Table } from './context.ts'
import { stopsOf, stopText, type Stop } from './empireHistory.ts'
import { changesText, eventLine, glorySecret, worldHistory, yearsOf, type WorldMoment } from './worldHistory.ts'
import { Painted, swatch } from '../counterStripes.tsx'

/** How long each moment stays while playing, in ms, by speed. */
const SPEEDS = [
  { label: '1×', ms: 1100 },
  { label: '2×', ms: 550 },
  { label: '4×', ms: 275 },
]
/** One empire's moments stay this much longer: there are fewer, and each has more to read. */
const FOLLOW_SLOWER = 2.5
/** The charts over the slider. */
const CHARTS = [
  { id: 'land', label: 'Land', title: 'The land each empire held' },
  { id: 'glory', label: 'Glory', title: 'All the glory each empire has gained' },
  { id: 'turns', label: 'Per turn', title: 'The glory each empire earned in each turn' },
] as const
/** How many of a moment's events the timeline tells before "and n more". */
const TOLD = 3

/** The empires whose moments are gone through. */
export interface Following {
  ids: EmpireId[]
  stops: Stop[]
  /** The one shown, or null when the slider stands between two. */
  stop: Stop | null
}

export interface History {
  /** The map is looking at the past: in History mode, and in every mode while empires are followed. */
  on: boolean
  /** The platform can hand over the past. */
  available: boolean
  /** The table as it was at the moment shown, or null while the map is in the present (`on`) and until the past has been read. */
  past: Table | null
  moments: WorldMoment[]
  years: (string | null)[]
  /** The moment shown; the last is now. */
  at: number
  go: (at: number) => void
  /** Where playing begins and ends: the first and last moment, or the followed empire's. */
  first: number
  last: number
  following: Following | null
  /** Take the map back and go through these empires' moments, from the first in `turn` or later (null: the very first); none stops it. */
  follow: (ids: EmpireId[], turn?: number | null) => void
  /** Back to the present, for something else that takes the map over. */
  leave: () => void
  /** To the moment a chronicle event is part of. */
  seek: (seq: number) => void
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
export function pastTable(t: Table, m: Pick<WorldMoment, 'game'> & { seq?: number }): Table {
  const state = { ...t.state, game: m.game }
  const q = makeQueries(state, t.players)
  const told = () => (m.seq === undefined ? m.game.chronicle : t.g.chronicle.filter((e) => e.seq <= m.seq!))
  return { ...t, told, state, g: m.game, view: m.game, ctx: q.ctx, viewCtx: q.ctx, areaName: q.areaName, empireName: q.empireName, past: true, myTurn: false, moving: null, building: null, civilising: null, buildPlan: null, placing: null, eventPick: null, lit: null }
}

/** Changes whenever the past has something new for a panel: a chronicle event, money moved, a turn, an Undo. */
function newsKey(t: Table): string {
  const undos = t.state.actionHistory.filter((x) => x.action.type === 'UNDO_ACTION' || x.action.type === 'REDO_ACTION').length
  return [t.g.turn, undos, t.g.chronicle.at(-1)?.seq, ...Object.values(t.g.empires).map((e) => `${e.id}:${e.money}`)].join('|')
}

export function useWorldHistory(t: Table, platform: PlatformSlots | undefined): History {
  // `begin`: the turn to start at, until the past has been read that far. `back`: the mode it was started from.
  const [followed, setFollowed] = useState<{ ids: EmpireId[]; begin: number | null | undefined; back: MapMode } | null>(null)
  const on = t.mode === 'history' || followed !== null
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
  const who = followed?.ids ?? null
  const chronicle = t.g.chronicle
  const secret = t.g.gloryBank !== null && !t.g.ended
  const stops = useMemo(() => (who ? stopsOf(moments, chronicle, who, secret) : null), [moments, chronicle, who, secret])
  const first = stops?.[0]?.at ?? (stops ? at : 0)
  const last = stops ? (stops.at(-1)?.at ?? at) : end
  /** The moment `by` on from `i`, or `i` itself where there is none. */
  const beside = (i: number, by: number) => (stops ? ((by > 0 ? stops.find((s) => s.at > i) : stops.findLast((s) => s.at < i))?.at ?? i) : Math.min(end, Math.max(0, i + by)))
  const go = (i: number) => setIndex(i >= end ? null : Math.max(0, i))
  // The first moment of an empire just followed, once the past is there: at once, and the map to where it was.
  useEffect(() => {
    if (!stops || !moments.length || followed?.begin === undefined) return
    const { begin } = followed
    const s = (begin === null ? stops[0] : stops.find((x) => x.turn >= begin)) ?? stops.at(-1)
    setFollowed({ ...followed, begin: undefined })
    if (!s) return
    callOff()
    go(s.at)
    // A moment with no place of its own (a Harvest): to the land they held.
    const { areas } = moments[s.at].game
    const where = s.areas.length ? s.areas : Object.keys(areas).filter((a) => followed.ids.some((id) => areas[a].heldBy === id))
    if (where.length) t.showAreas(where)
  }, [stops, followed]) // eslint-disable-line react-hooks/exhaustive-deps
  /** Show moment `i`, after gliding to where it happened if that is out of view or far from its middle (with an area selected the map stays on it). */
  const show = (i: number) => {
    callOff()
    const where = area ? undefined : (stops ? stops.find((s) => s.at === i)?.areas[0] : (moments[i]?.changed[0] ?? moments[i]?.battles[0]))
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
    if (at >= last) return setPlaying(false)
    const id = setTimeout(() => showLatest(beside(at, 1)), SPEEDS[speed].ms * (stops ? FOLLOW_SLOWER : 1))
    return () => clearTimeout(id)
  }, [playing, at, last, speed, stops, showLatest]) // eslint-disable-line react-hooks/exhaustive-deps
  const annals = t.g.annals
  const years = useMemo(() => yearsOf(moments, annals ?? []), [moments, annals])
  const shown = on ? moments[at] : undefined
  // Rebuilt with the table (its players, its setters); the heavy part, the map, reads only `game`, which stays the same object.
  const past = shown ? pastTable(t, shown) : null
  return {
    on,
    available: Boolean(platform?.pastStates),
    first,
    last,
    following: stops && who ? { ids: who, stops, stop: stops.find((s) => s.at === at) ?? null } : null,
    follow: (ids, turn = null) => {
      setPlaying(false)
      if (!ids.length) {
        callOff()
        setFollowed(null)
        // A mode picked meanwhile stays.
        if (followed && t.mode === 'history') t.setMode(followed.back)
        return
      }
      setArea(null)
      setFollowed({ ids, begin: turn, back: followed?.back ?? t.mode })
      if (!followed) t.setMode('history')
    },
    leave: () => {
      setFollowed(null)
      if (t.mode === 'history') t.setMode(defaultMode(t.g.map.id))
    },
    seek: (seq) => {
      setPlaying(false)
      const i = moments.findIndex((m) => m.seq >= seq)
      if (i >= 0) show(i)
    },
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
      show(beside(coming.current?.at ?? at, by))
    },
    reach,
    playing,
    toggle: () => {
      callOff()
      if (!playing && at >= last) go(first)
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

const BUTTON = 'flex h-7 w-7 items-center justify-center rounded border border-neutral-700 text-neutral-200 hover:bg-neutral-800 disabled:opacity-40'

/** To the first moment, one back, play, one on, to the last: of the world, or of the empire followed. */
export function PlayButtons({ h }: { h: History }) {
  const { at, first, last, following } = h
  const none = first === last
  return (
    <>
      <button type="button" className={BUTTON} disabled={at <= first} onClick={() => h.go(first)} aria-label="To the beginning" title="To the beginning">
        <PlayerIcon kind="first" className="h-3.5 w-3.5" />
      </button>
      <button type="button" className={BUTTON} disabled={at <= first} onClick={() => h.step(-1)} aria-label="One moment back" title="One moment back">
        <PlayerIcon kind="back" className="h-3.5 w-3.5" />
      </button>
      <button type="button" className={`${BUTTON} w-10! border-amber-500! bg-amber-700 text-white`} disabled={none} onClick={h.toggle} aria-label={h.playing ? 'Pause' : 'Play'} title={h.playing ? 'Pause' : at >= last ? 'Play from the beginning' : 'Play'}>
        <PlayerIcon kind={h.playing ? 'pause' : 'play'} className="h-3.5 w-3.5" />
      </button>
      <button type="button" className={BUTTON} disabled={at >= last} onClick={() => h.step(1)} aria-label="One moment on" title="One moment on">
        <PlayerIcon kind="next" className="h-3.5 w-3.5" />
      </button>
      <button type="button" className={BUTTON} disabled={at >= last} onClick={() => h.go(last)} aria-label={following ? 'To the last moment' : 'To now'} title={following ? 'To the last moment' : 'To now'}>
        <PlayerIcon kind="last" className="h-3.5 w-3.5" />
      </button>
    </>
  )
}

const whenOf = (m: WorldMoment, turn = m.turn) => (turn > 0 ? `Turn ${turn} · Age ${m.age}` : 'Before the first turn')

/** An empire as the game knows it now, fallen ones too. */
const empireNow = (moments: WorldMoment[], id: EmpireId) => {
  const { empires, fallen } = moments[moments.length - 1].game
  return empires[id] ?? fallen.find((x) => x.id === id)
}

/** Whose line it is, where several empires are followed: their colours, and the name when it is one's alone (a line about more names them itself). */
export function Whose({ ids, nameOf, setOf }: { ids: EmpireId[]; nameOf: (id: EmpireId) => string; setOf: (id: EmpireId) => string | undefined }) {
  return (
    <>
      {ids.map((id) => (
        <span key={id} title={nameOf(id)} className="mr-1 inline-block h-2.5 w-2.5 rounded-sm align-baseline ring-1 ring-black/40" style={{ background: swatch(unitColour(setOf(id) ?? '')) }} />
      ))}
      {ids.length === 1 && <strong>{nameOf(ids[0])}: </strong>}
    </>
  )
}

/** When the followed empires' moment was and what happened to them there, a battle with its armies and cards (./EmpireBattle.tsx) and a Harvest with every category (./EmpireHarvest.tsx), for its panel (./EmpireHistory.tsx). */
export function FollowText({ h, t }: { h: History; t: Table }) {
  const { following, moments, at, years } = h
  if (!following) return null
  const { stop, stops, ids } = following
  const name = t.empireName
  return (
    <div>
      <p className="flex items-baseline gap-2">
        <strong className="text-amber-200">{years[at] ?? whenOf(moments[at], stop?.turn)}</strong>
        {years[at] && <span className="min-w-0 truncate text-neutral-400">{whenOf(moments[at], stop?.turn)}</span>}
        {stop && (
          <span className="ml-auto shrink-0 text-neutral-500">
            {stops.indexOf(stop) + 1} of {stops.length}
          </span>
        )}
      </p>
      <ul className="leading-snug">
        {stop ? stopText(moments, stop, name).map((x, i) => (
          <li key={i}>
            {ids.length > 1 && <Whose ids={x.ids} nameOf={name} setOf={(id) => empireNow(moments, id)?.counterSet} />}
            {x.text}
            {x.e?.kind === 'battle' && <EmpireBattle t={t} event={x.e} army={moments[at].armies[x.e.seq]} ids={ids} />}
            {x.e?.kind === 'harvest' && x.ids.map((id) => <EmpireHarvest key={id} t={t} past={h.past} event={x.e!} id={id} ids={ids} />)}
          </li>
        )) : <li className="text-neutral-500">Nothing of {ids.length > 1 ? 'theirs' : 'its own'} at this moment.</li>}
      </ul>
    </div>
  )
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
  const { following } = h
  const stop = following?.stop ?? null
  const when = whenOf(m, stop?.turn)
  const nameOf = (id: EmpireId) => m.game.empires[id]?.name ?? m.game.fallen.find((x) => x.id === id)?.name ?? empireNow(moments, id)?.name ?? id
  const several = following !== null && following.ids.length > 1
  const told: ReactNode[] = following && stop ? stopText(moments, stop, nameOf).map((x) => (
    <>
      {several && <Whose ids={x.ids} nameOf={nameOf} setOf={(id) => empireNow(moments, id)?.counterSet} />}
      {x.text}
    </>
  )) : m.events.length || at === 0 ? m.events.map((e) => eventLine(e, nameOf, glorySecret(moments))) : changesText(moments[at - 1].game, m)
  const pct = (i: number) => (end ? (i / end) * 100 : 0)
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
      {following && (
        <svg data-stops viewBox={`0 0 ${Math.max(1, end)} 1`} preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-0 h-1.5 w-full overflow-visible" aria-hidden>
          <path d={following.stops.map((s) => `M${s.at},0V1`).join('')} stroke="#fbbf24" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        </svg>
      )}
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
      {following && (
        <div className="mb-1 flex items-center gap-2">
          <span className="min-w-0 truncate">
            Following <strong className="text-amber-200">{following.ids.map(nameOf).join(' · ')}</strong>
            {stop && <span className="text-neutral-500"> · {following.stops.indexOf(stop) + 1} of {following.stops.length}</span>}
          </span>
          <button type="button" className="shrink-0 rounded border border-neutral-700 px-2 py-0.5 text-neutral-300 hover:bg-neutral-800" onClick={() => h.follow([])}>
            Stop following
          </button>
        </div>
      )}
      {!h.small && (
        <>
          <div className="flex items-baseline gap-2">
            <strong className="shrink-0 text-sm whitespace-nowrap text-amber-200">{year ?? when}</strong>
            {year && <span className="min-w-0 truncate text-neutral-400">{when}</span>}
            {now && <span className="shrink-0 rounded bg-neutral-800 px-1.5 text-neutral-300">Now</span>}
            {/* A phone has no room for the count beside a dated moment and the charts' names. */}
            <span className="ml-auto shrink-0 text-neutral-500">{compact || following ? null : `${at + 1} of ${moments.length}`}</span>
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
                    {(paint) => <path d={b.path} fill={paint} opacity={following && !following.ids.some((id) => b.key.startsWith(`${id}|`)) ? 0.3 : undefined} stroke="#0b1220" strokeWidth={0.75} vectorEffect="non-scaling-stroke" />}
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
        <PlayButtons h={h} />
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
        <button type="button" className={`${BUTTON} ml-1`} onClick={() => h.setSmall(!h.small)} aria-expanded={!h.small} aria-label={h.small ? 'Show the whole history panel' : 'Minimise to the play controls'} title={h.small ? 'Show the whole history panel' : 'Minimise to the play controls'}>
          {h.small ? '▴' : '▾'}
        </button>
      </div>
    </section>
  )
}
