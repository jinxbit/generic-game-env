// The computer players' moves as they happen (Lior, 30 Dec 2026: "pause and
// show on the screen what happened when things that affect the player happen.
// Also scroll around the map and show the computers action. Make a slight
// pause to show the things", in a panel like "What happened").
//
// The steps, boards and arrows are those of "What happened" (./Recap.tsx); this
// goes through them by itself. Computer players keep moving meanwhile, ahead of
// what is shown, so watching costs no thinking time. Each step counts down
// three seconds; a click anywhere stops the count, and the step then stays until
// the viewer goes on ("If clicking, cancel the countdown and allow looking longer
// at what happened"). One that did something to the viewer (./recap.ts
// touchedBy) doesn't count down at all and waits for them. What the viewer has to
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
import { foughtBy, isSeen, seenUpTo, shownLive, type SeenTo } from './recap.ts'
import { NAV, StepStory, type Recap } from './Recap.tsx'

const KEY = 'seven-ages:watch-computers'
/** How long a step counts down before the next one, in seconds. */
const COUNT = 3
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
  /** It stays until the viewer goes on: it did something to them, or they stopped the countdown. */
  held: boolean
  /** Names the countdown that is running, if one is. */
  counting: string | null
  /** The viewer clicked: this step stays until they go on. */
  stay: () => void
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
  // The step the viewer stopped the countdown of, by its place in the log.
  const [stopped, setStopped] = useState<number | null>(null)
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

  const step = recap.live ? steps[recap.at] : undefined
  const stays = step !== undefined && step.beat.from === stopped
  const latest = useLatest(() => ({ recap, t, steps, queue }))
  useEffect(() => {
    const { recap, t, steps, queue } = latest()
    if (!on) {
      if (recap.live) recap.close()
      setSeen(null)
      setSkipping(false)
      setStopped(null)
      return
    }
    const last = steps[steps.length - 1]
    if (!seen) return setSeen(seenUpTo(last))
    // All of it can be stepped through there; a battle of the viewer's still has its result window after it.
    if (byHand) {
      const battle = queue.findIndex((x) => x.battle !== null)
      if (queue.length && battle !== 0) setSeen(seenUpTo(battle < 0 ? last : steps[queue[battle].i - 1]))
      return
    }
    if (waits || stays) return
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
        if (settled) setSkipping(false)
      }
    }
  }, [on, seen, queue, byHand, waits, stays, skipping, settled, latest])

  const waiting = Boolean(!stays && step && seen && isSeen(step, seen))
  const loaded = recap.shown?.at === recap.at
  // A trade the viewer has just settled at the trade table is no news to them.
  const settledIt = Boolean(step && t.me && state?.actionHistory.slice(step.beat.from, step.beat.to + 1).some((x) => x.action.playerId === t.me && (x.action.type as string) === 'TRADE_SETTLE'))
  const hit = Boolean(loaded && recap.shown && (recap.shown.touched.empires.length || recap.shown.touched.self) && !settledIt)
  const held = !waiting && (stays || hit)
  const next = () => {
    if (!step) return
    setStopped(null)
    setSeen(seenUpTo(step))
  }
  const go = useLatest(next)
  const ready = step !== undefined && !waiting && !held && (loaded || recap.failed)
  const counting = ready ? `${recap.at}:${recap.shown?.n}` : null
  useEffect(() => {
    if (!counting) return
    const timer = setTimeout(() => go(), COUNT * 1000)
    return () => clearTimeout(timer)
  }, [counting, go])

  return {
    setting,
    covers: recap.live || starting,
    waiting,
    held,
    counting,
    stay: () => step && setStopped(step.beat.from),
    more: queue.filter((x) => x.i !== recap.at).length,
    next,
    skip: () => {
      setSkipping(true)
      setStopped(null)
      recap.close()
    },
  }
}

/** How each half of the ring turns out of its own side: the left one first, then the right one. */
const TURNS = {
  left: [{ transform: 'rotate(0deg)' }, { transform: 'rotate(-180deg)' }, { transform: 'rotate(-180deg)' }],
  right: [{ transform: 'rotate(0deg)' }, { transform: 'rotate(0deg)' }, { transform: 'rotate(-180deg)' }],
}

/**
 * Half of the countdown's ring, seen only on its own side. It is turned rather
 * than redrawn, since the browser does that apart from the page's own work: the
 * ring keeps running evenly while a step's board is drawn or the map scrolls.
 */
function HalfRing({ side }: { side: 'left' | 'right' }) {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    // Not there in the tests' DOM.
    const turning = ref.current?.animate?.(TURNS[side], { duration: COUNT * 1000, fill: 'forwards' })
    return () => turning?.cancel()
  }, [side])
  return (
    <span aria-hidden className={`absolute inset-y-0 w-4 overflow-hidden ${side === 'left' ? 'left-0' : 'right-0'}`}>
      <span ref={ref} className={`absolute top-0 h-8 w-8 will-change-transform ${side === 'left' ? 'left-0' : 'right-0'}`}>
        <svg viewBox="0 0 32 32" className="h-8 w-8 fill-none stroke-amber-500" strokeWidth={2.5}>
          <path d={side === 'left' ? 'M16 30A14 14 0 0 1 16 2' : 'M16 2A14 14 0 0 1 16 30'} />
        </svg>
      </span>
    </span>
  )
}

/** The seconds left before the next step, in a ring that empties evenly. */
function Countdown() {
  const [left, setLeft] = useState(COUNT)
  useEffect(() => {
    if (left <= 1) return
    const timer = setTimeout(() => setLeft(left - 1), 1000)
    return () => clearTimeout(timer)
  }, [left])
  return (
    <span className="relative grid h-8 w-8 place-items-center font-semibold tabular-nums">
      <svg aria-hidden viewBox="0 0 32 32" className="absolute inset-0 fill-none stroke-neutral-700" strokeWidth={2.5}>
        <circle cx={16} cy={16} r={14} />
      </svg>
      <HalfRing side="left" />
      <HalfRing side="right" />
      {left}
    </span>
  )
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
  // A click anywhere, on the map as well, keeps the step: only the buttons that go on don't.
  const { held } = live
  const stay = useLatest(live.stay)
  const listens = step !== undefined && !hidden && !held
  useEffect(() => {
    if (!listens) return
    const click = (e: Event) => {
      if (!(e.target instanceof Element && e.target.closest('[data-live-leaves]'))) stay()
    }
    window.addEventListener('pointerdown', click, true)
    window.addEventListener('wheel', click, { capture: true, passive: true })
    return () => {
      window.removeEventListener('pointerdown', click, true)
      window.removeEventListener('wheel', click, true)
    }
  }, [listens, stay])
  if (!step) return null
  // Whoever is awaited, while there is nothing more to show.
  const playing = t.state.pendingPlayerIds.filter((p) => t.computers.includes(p)).map(t.name)
  return (
    <section ref={ref} aria-label="What the computers do" hidden={hidden} className={`shrink-0 border-t bg-neutral-950 text-sm text-neutral-200 ${held ? 'border-amber-500' : 'border-neutral-700'}`}>
      <div ref={body} aria-live="polite" className={`overflow-y-auto overscroll-contain p-2 ${compact ? 'h-[24dvh]' : 'h-44'}`}>
        <StepStory t={t} recap={recap} step={step} />
      </div>
      <div className="flex items-center gap-2 border-t border-neutral-800 px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]">
        <button type="button" data-key-submit data-live-leaves disabled={live.waiting} className={`${NAV} w-24 border-amber-500 bg-amber-700 font-semibold text-white hover:bg-amber-600`} onClick={live.next}>
          {held ? 'Go on' : 'Next'}
          <PlayerIcon kind="next" className="h-4 w-4" />
        </button>
        {live.counting && (
          <button type="button" aria-label="Stay on this step" title="Stay on this step (or click anywhere)" className="grid h-11 w-11 shrink-0 place-items-center text-neutral-200" onClick={live.stay}>
            <Countdown key={live.counting} />
          </button>
        )}
        <button type="button" data-live-leaves title="Go on to your next decision" className={`${NAV} px-3 border-neutral-700 text-neutral-300`} onClick={live.skip}>
          Skip
        </button>
        <span role="status" className="min-w-0 truncate text-xs text-neutral-500">
          {live.more ? `${live.more} more` : live.waiting && playing.length ? `${playing[0]} is playing…` : ''}
        </span>
        <button type="button" data-key-role="none" data-live-leaves title="Don't show the computers' moves as they happen; What happened turns it on again" className="ml-auto h-11 shrink-0 px-2 text-xs text-neutral-400 hover:text-neutral-100" onClick={() => live.setting.set(false)}>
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
