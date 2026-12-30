// The computer players' moves as they happen (Lior, 30 Dec 2026: "pause and
// show on the screen what happened when things that affect the player happen.
// Also scroll around the map and show the computers action. Make a slight
// pause to show the things", in a panel like "What happened").
//
// The steps, boards and arrows are those of "What happened" (./Recap.tsx); this
// goes through them by itself. Computer players keep moving meanwhile, ahead of
// what is shown, so watching costs no thinking time. Each step stays up long
// enough to be read (./recap.ts watchTime); one that did something to the
// viewer (./recap.ts touchedBy) stays until they go on. What the viewer has to
// decide comes up once everything before it was shown. A battle they fought in
// is told by its own result window (./CombatBoard.tsx) when its turn comes, and
// is a step after that only for what else came of it (a capital fallen).
//
// Skip goes on to the viewer's next decision. The whole thing can be turned off
// here, and on again on the opening page of "What happened".

import type { PlatformSlots } from '@game-platform/sdk/ui'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { GameData, PlayerId } from '../../types.ts'
import { PlayerIcon } from '../icons.tsx'
import { useKeyHints } from '../keyHints.tsx'
import { useLatest } from '../useStable.ts'
import type { Table } from './context.ts'
import { foughtBy, isSeen, seenUpTo, shownLive, watchTime, type SeenTo } from './recap.ts'
import { NAV, StepStory, type Recap } from './Recap.tsx'

const KEY = 'seven-ages:watch-computers'
const stored = () => {
  try {
    return localStorage.getItem(KEY) !== '0'
  } catch {
    return true
  }
}

export interface WatchSetting {
  /** Whether this table has computer players whose moves could be shown. */
  possible: boolean
  /** Whether they are shown now. */
  on: boolean
  set: (on: boolean) => void
}

/** Whether the computer players' moves are shown as they happen; remembered in this browser. */
export function useWatchSetting(platform: PlatformSlots | undefined, me: PlayerId | null): WatchSetting {
  const [wanted, setWanted] = useState(stored)
  const possible = Boolean(me && platform?.computerPlayers?.length && platform.logEvents && platform.stateAfter && !platform.replay)
  return {
    possible,
    on: possible && wanted,
    set: (on) => {
      setWanted(on)
      try {
        localStorage.setItem(KEY, on ? '1' : '0')
      } catch {
        // Not remembered, then.
      }
    },
  }
}

export interface Live {
  setting: WatchSetting
  /** A step is over the map, or about to be: what is asked of the viewer waits. */
  covers: boolean
  /** The step shown has had its time, and the next isn't there yet. */
  waiting: boolean
  /** It stays until the viewer goes on: it did something to them, or they paused. */
  held: boolean
  paused: boolean
  setPaused: (on: boolean) => void
  /** How many steps are still to be shown after this one. */
  more: number
  next: () => void
  skip: () => void
}

export function useLive(t: Table, platform: PlatformSlots | undefined, recap: Recap, looking: boolean, setting: WatchSetting): Live {
  const { steps } = recap
  const { on } = setting
  const { computers } = t
  const state = platform?.logEvents?.state
  // From when the page was opened: what came before is in "What happened".
  const [seen, setSeen] = useState<SeenTo | null>(null)
  // The last battle whose result window has been up, by its step's place in the log.
  const [fought, setFought] = useState(-1)
  const [skipping, setSkipping] = useState(false)
  const [paused, setPaused] = useState(false)
  // A person is to decide, or nobody is any more: nothing is added to the last step for now.
  const settled = !state || state.status !== 'active' || state.pendingPlayerIds.some((p) => !computers.includes(p))
  // The last action is over as well when the next marker is about to be flipped.
  const over = settled || (state?.game as GameData | undefined)?.step.kind === 'flip'
  const queue = useMemo(() => {
    if (!on || !seen) return []
    return steps.flatMap((step, i): { i: number; battle: number | null }[] => {
      if (isSeen(step, seen) || !(i < steps.length - 1 || step.beat.fights.length || over)) return []
      const battle = foughtBy(step, t.g, t.me)
      if (battle !== null && step.beat.from > fought) return [{ i, battle }]
      return shownLive(step, computers) && (battle === null || step.beat.bits.some((b) => !b.battle)) ? [{ i, battle: null }] : []
    })
  }, [on, seen, fought, steps, over, t.g, t.me, computers])
  const first = queue[0]
  // "What happened" opened by hand, the History map, or a battle's result to read: this waits.
  const byHand = recap.on && !recap.live
  const waits = byHand || looking || (!recap.live && t.battleResult !== null)
  const starting = on && !waits && !skipping && first !== undefined && first.battle === null

  const latest = useLatest(() => ({ recap, t, steps, queue }))
  useEffect(() => {
    const { recap, t, steps, queue } = latest()
    if (!on) {
      if (recap.live) recap.close()
      setSeen(null)
      setSkipping(false)
      setPaused(false)
      return
    }
    const last = steps[steps.length - 1]
    if (!seen) return setSeen(seenUpTo(last))
    // All of it can be stepped through there.
    if (byHand) return queue.length ? setSeen(seenUpTo(last)) : undefined
    if (waits) return
    const to = skipping ? queue.find((x) => x.battle !== null) : queue[0]
    if (to && to.battle !== null) {
      recap.close()
      setFought(steps[to.i].beat.from)
      t.setBattleResult(to.battle)
    } else if (to) {
      if (!recap.live || recap.at !== to.i) recap.follow(to.i)
    } else {
      if (skipping && queue.length) setSeen(seenUpTo(last))
      if (settled || skipping) {
        if (recap.live) recap.close()
        if (settled) {
          setSkipping(false)
          setPaused(false)
        }
      }
    }
  }, [on, seen, queue, byHand, waits, skipping, settled, latest])

  const step = recap.live ? steps[recap.at] : undefined
  const waiting = Boolean(step && seen && isSeen(step, seen))
  const loaded = recap.shown?.at === recap.at
  // A trade the viewer has just settled at the trade table is no news to them.
  const settledIt = Boolean(step && t.me && state?.actionHistory.slice(step.beat.from, step.beat.to + 1).some((x) => x.action.playerId === t.me && (x.action.type as string) === 'TRADE_SETTLE'))
  const hit = Boolean(loaded && recap.shown && (recap.shown.touched.empires.length || recap.shown.touched.self) && !settledIt)
  const held = !waiting && (paused || hit)
  const next = () => step && setSeen(seenUpTo(step))
  const go = useLatest(next)
  const ready = step !== undefined && !waiting && !held && (loaded || recap.failed)
  const shownNow = recap.shown?.n
  const time = step ? watchTime(step) : 0
  useEffect(() => {
    if (!ready) return
    const timer = setTimeout(() => go(), time)
    return () => clearTimeout(timer)
  }, [ready, shownNow, time, go])

  return {
    setting,
    covers: recap.live || starting,
    waiting,
    held,
    paused,
    setPaused,
    more: queue.filter((x) => x.i !== recap.at).length,
    next,
    skip: () => {
      setSkipping(true)
      recap.close()
    },
  }
}

/** The step under the map, as high as "What happened" so the map doesn't jump; the main button is the first from the left. */
export function LivePanel({ t, recap, live, compact = false, hidden = false }: { t: Table; recap: Recap; live: Live; compact?: boolean; hidden?: boolean }) {
  const ref = useRef<HTMLElement>(null)
  const body = useRef<HTMLDivElement>(null)
  useKeyHints(ref, recap.live && !hidden, 1)
  const { at } = recap
  useEffect(() => {
    if (body.current) body.current.scrollTop = 0
  }, [at])
  const step = recap.live ? recap.steps[at] : undefined
  if (!step) return null
  // Whoever is awaited, while there is nothing more to show.
  const playing = t.state.pendingPlayerIds.filter((p) => t.computers.includes(p)).map(t.name)
  return (
    <section ref={ref} aria-label="What the computers do" hidden={hidden} className={`shrink-0 border-t bg-neutral-950 text-sm text-neutral-200 ${live.held && !live.paused ? 'border-amber-500' : 'border-neutral-700'}`}>
      <div ref={body} aria-live="polite" className={`overflow-y-auto overscroll-contain p-2 ${compact ? 'h-[24dvh]' : 'h-44'}`}>
        <StepStory t={t} recap={recap} step={step} />
      </div>
      <div className="flex items-center gap-2 border-t border-neutral-800 px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]">
        <button type="button" data-key-submit disabled={live.waiting} className={`${NAV} w-24 border-amber-500 bg-amber-700 font-semibold text-white hover:bg-amber-600`} onClick={live.next}>
          {live.held && !live.paused ? 'Go on' : 'Next'}
          <PlayerIcon kind="next" className="h-4 w-4" />
        </button>
        <button type="button" aria-label={live.paused ? 'Play' : 'Pause'} title={live.paused ? 'Go on by itself' : 'Stay on this step'} aria-pressed={live.paused} className={`${NAV} w-11 ${live.paused ? 'border-amber-700 text-amber-200' : 'border-neutral-600 text-neutral-200'}`} onClick={() => live.setPaused(!live.paused)}>
          <PlayerIcon kind={live.paused ? 'play' : 'pause'} className="h-4 w-4" />
        </button>
        <button type="button" title="Go on to your next decision" className={`${NAV} px-3 border-neutral-700 text-neutral-300`} onClick={live.skip}>
          Skip
        </button>
        <span role="status" className="min-w-0 truncate text-xs text-neutral-500">
          {live.more ? `${live.more} more` : live.waiting && playing.length ? `${playing[0]} is playing…` : ''}
        </span>
        <button type="button" data-key-role="none" title="Don't show the computers' moves as they happen; What happened turns it on again" className="ml-auto h-11 shrink-0 px-2 text-xs text-neutral-400 hover:text-neutral-100" onClick={() => live.setting.set(false)}>
          Turn off
        </button>
      </div>
    </section>
  )
}

/** The switch, on the opening page of "What happened". */
export function WatchSwitch({ setting }: { setting: WatchSetting }) {
  if (!setting.possible) return null
  return (
    <label className="mb-1.5 flex min-h-9 items-center gap-2 text-xs text-neutral-300">
      <input type="checkbox" className="h-4 w-4" checked={setting.on} onChange={(e) => setting.set(e.target.checked)} />
      Show the computers' moves as they happen
    </label>
  )
}
