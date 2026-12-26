// Watching an effect test (../effects) on the play-test page: the bar under
// the board that plays the case step by step, and the case's details beside
// it. The case is played by the same `runCase` the automatic tests use, so
// what you see is what they check.

import { useEffect, useState, type ReactNode } from 'react'
import { AREAS, type LoadedArea } from '../effects/areas.ts'
import type { CaseRun, EffectCase } from '../effects/kit.ts'
import type { Case } from './playtestCases.ts'

export interface Watched {
  area: LoadedArea
  case: EffectCase
}

const sectionOf = (w: Watched) => w.area.doc.effects.find((e) => w.case.covers.includes(e.id))?.section ?? ''

/** Every effect test as a case of the page, area by area in the order of its list. */
export const WATCH_CASES: Case[] = AREAS.flatMap((area) =>
  area.cases.map((c) => {
    const watch = { area, case: c }
    return { id: c.id, section: `${area.title} · ${sectionOf(watch)}`, title: c.title, tag: 'W' as const, watch, steps: [], expected: [] }
  }),
)

/**
 * What someone who watched the case saw: its words, moves and checks and
 * everything the game told. A passed case is marked "changed" when this
 * differs, so only a change that shows in the case asks for it to be watched again.
 */
export function story(c: EffectCase, run: CaseRun): string {
  return [c.title, ...run.frames.flatMap((f) => [f.say, f.refusal ?? '', ...f.results.map((r) => `${r.ok} ${r.text} ${r.got ?? ''}`)]), ...(run.frames.at(-1)?.state.game.chronicle.map((x) => x.text) ?? [])].join('\n')
}

const ICONS = {
  start: 'M5 5v14M19 5 9 12l10 7z',
  back: 'M16 5 6 12l10 7z',
  next: 'M8 5l10 7-10 7z',
  pause: 'M8 5v14M16 5v14',
  end: 'M19 5v14M5 5l10 7-10 7z',
}

function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      <path d={ICONS[name]} />
    </svg>
  )
}

function Button({ onClick, disabled, label, main, children }: { onClick: () => void; disabled?: boolean; label: string; main?: boolean; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} title={label} aria-label={label} className={`flex h-9 min-w-9 items-center justify-center gap-1 rounded px-2 text-xs font-semibold disabled:opacity-35 ${main ? 'bg-amber-700 text-white hover:bg-amber-600' : 'bg-neutral-800 text-neutral-200 hover:bg-neutral-700'}`}>
      {children}
    </button>
  )
}

const MS_PER_FRAME = 2200

function Checks({ run, at }: { run: CaseRun; at: number }) {
  const f = run.frames[at]
  return (
    <ul className="text-xs leading-snug">
      {f.refusal && <li className="text-sky-200">The rules say: “{f.refusal}”</li>}
      {f.results.map((r, i) => (
        <li key={i} className={r.ok ? 'text-emerald-200' : 'text-rose-300'}>
          {r.ok ? '✓' : '✗'} {r.text}
          {r.got !== undefined && ` (it is ${r.got})`}
        </li>
      ))}
    </ul>
  )
}

/** The player: buttons on the left, what happens now on the right. `at` is the frame on the board, null while someone plays on by hand. */
export function EffectBar({ run, at, onGo }: { run: CaseRun; at: number | null; onGo: (at: number) => void }) {
  const [playing, setPlaying] = useState(false)
  const last = run.frames.length - 1
  useEffect(() => {
    if (!playing) return
    if (at === null || at >= last) return setPlaying(false)
    const t = setTimeout(() => onGo(at + 1), MS_PER_FRAME)
    return () => clearTimeout(t)
  }, [playing, at, last, onGo])
  if (at === null) {
    return (
      <div data-effect-bar className="flex shrink-0 items-center gap-3 border-t border-neutral-700 bg-neutral-900 p-2">
        <Button main label="Back to the case" onClick={() => onGo(0)}>
          Back to the case
        </Button>
        <p className="text-xs text-neutral-300">You are playing on by hand from here. The case waits where it began.</p>
      </div>
    )
  }
  const f = run.frames[at]
  const go = (n: number) => {
    setPlaying(false)
    onGo(n)
  }
  return (
    <div data-effect-bar className="flex max-h-[40%] shrink-0 items-start gap-3 overflow-y-auto border-t border-neutral-700 bg-neutral-900 p-2">
      <div className="flex shrink-0 flex-col gap-1">
        <div className="flex gap-1">
          <Button label="One step on (Alt+↓)" main disabled={at === last} onClick={() => go(at + 1)}>
            <Icon name="next" />
            Step
          </Button>
          <Button label="One step back (Alt+↑)" disabled={at === 0} onClick={() => go(at - 1)}>
            <Icon name="back" />
          </Button>
        </div>
        <div className="flex gap-1">
          <Button label={playing ? 'Pause' : 'Play it through'} onClick={() => (playing ? setPlaying(false) : (at === last && onGo(0), setPlaying(true)))}>
            {playing ? <Icon name="pause" /> : 'Play'}
          </Button>
          <Button label="Back to the start" disabled={at === 0} onClick={() => go(0)}>
            <Icon name="start" />
          </Button>
          <Button label="To the end" disabled={at === last} onClick={() => go(last)}>
            <Icon name="end" />
          </Button>
        </div>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm leading-snug text-neutral-100">
          <span className="mr-2 font-mono text-xs text-neutral-500">
            {at}/{last}
          </span>
          {f.say}
        </p>
        <Checks run={run} at={at} />
      </div>
    </div>
  )
}

/** What the case is about and its whole script; a click on a step goes there. */
export function EffectDetails({ watch, run, at, onGo }: { watch: Watched; run: CaseRun; at: number | null; onGo: (at: number) => void }) {
  const effects = watch.area.doc.effects.filter((e) => watch.case.covers.includes(e.id))
  const checks = run.frames.flatMap((f) => f.results)
  const now = at === null ? null : run.frames[at].step
  // The last frame of each script step is the one with its checks.
  const ends = new Map(run.frames.map((f, i) => [f.step, i]))
  return (
    <>
      <h3 className="mt-3 text-xs font-semibold text-neutral-400 uppercase">What it shows</h3>
      <ul className="text-[13px] leading-snug">
        {effects.map((e) => (
          <li key={e.id} className="mt-1">
            <span className="font-mono text-xs text-neutral-500">{e.id}</span> {e.text}
          </li>
        ))}
      </ul>
      <p className={`mt-2 rounded px-2 py-1 text-xs ${run.ok ? 'bg-emerald-950 text-emerald-200' : 'bg-rose-950 text-rose-200'}`}>{run.ok ? `Played by the rules just now: all ${checks.length} checks hold.` : `Something is wrong: ${run.problems.join(' · ')}`}</p>
      <h3 className="mt-3 text-xs font-semibold text-neutral-400 uppercase">Step by step</h3>
      <ol className="text-[13px] leading-snug">
        {[{ say: run.frames[0].say }, ...watch.case.script].map((s, i) => {
          const frame = ends.get(i - 1)
          return (
            <li key={i}>
              <button type="button" disabled={frame === undefined} onClick={() => onGo(frame!)} className={`w-full rounded px-1.5 py-1 text-left hover:bg-neutral-800 disabled:opacity-40 ${now === i - 1 ? 'bg-neutral-800 text-amber-200' : ''}`}>
                <span className="mr-1 font-mono text-xs text-neutral-500">{i}</span>
                {s.say}
                {frame !== undefined && run.frames[frame].results.some((r) => !r.ok) && <span className="ml-1 text-rose-300">✗</span>}
              </button>
            </li>
          )
        })}
      </ol>
      <p className="mt-2 text-[11px] text-neutral-500">
        Any move you make on the board takes over from the case. The list of effects: packages/seven-ages/effects/{watch.area.id}/EFFECTS.md
      </p>
    </>
  )
}
