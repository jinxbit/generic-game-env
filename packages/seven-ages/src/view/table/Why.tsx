// Why a computer player did what a step of "What happened" shows (Lior, 27 Dec
// 2026: "clarity to the AI thinking process during a game"): first in words,
// what it expected and what weighed most; then what it compared and what each
// option was worth to it, in glory. An action begins with why it was the one
// chosen for its empire, from when the markers were placed; an option passed
// over there opens on what it would have changed (Lior, 28 Dec 2026: "I want to
// be able to see why an empire chose the action it chose", and why another
// was not discarded).
//
// What only it may know stays out while the game is on, unless the table
// switched that on (./thinking.ts useOpenCards): cards still in its hand, and
// the actions it chose until the turn they are for is over.

import type { PlatformSlots } from '@game-platform/sdk/ui'
import { useState } from 'react'
import { GOALS } from '../../ai/goals/index.ts'
import type { Change, Choice, Option } from '../../ai/player.ts'
import { ACTION_LABEL } from '../../engine/turn.ts'
import type { PlayerId } from '../../types.ts'
import type { Table } from './context.ts'
import type { LogEntry } from './gameLog.ts'
import { markersBefore, useOpenCards, useThoughts, type TheirThought } from './thinking.ts'

/** What each part of a position's worth is called, and how a rise and a fall in it read. */
const PARTS: Record<string, [name: string, more: string, less: string]> = {
  glory: ['Glory in hand', 'glory at once', 'glory lost at once'],
  harvests: ['Glory at the coming Harvests', 'more glory at the coming Harvests', 'less glory at the coming Harvests'],
  reach: ['Free areas in reach', 'having units beside free areas that its card scores', 'having fewer units beside free areas that its card scores'],
  approach: ['Nearer to scoring', 'getting nearer to places on its card', 'falling back from places on its card'],
  rivals: ['What rivals earn', 'less glory for its rivals', 'more glory for its rivals'],
  land: ['Land', 'more land', 'less land'],
  cities: ['Cities', 'bigger cities', 'smaller cities'],
  income: ['Income', 'more income', 'less income'],
  units: ['Units', 'a stronger army', 'a weaker army'],
  progress: ['Progress', 'more progress', 'less progress'],
  leaders: ['Leaders', 'more leaders', 'fewer leaders'],
  elites: ['Elite markers', 'better troops', 'fewer elite markers'],
  artefacts: ['Artefacts', 'more artefacts', 'fewer artefacts'],
  disorder: ['Disorder', 'less disorder', 'more disorder'],
  capital: ['Capital', 'a safer capital', 'a capital at risk'],
  money: ['Money', 'more money', 'the money it costs'],
  room: ['Room for another empire', 'room for another empire', 'no room for another empire'],
  cards: ['Cards in hand', 'more cards', 'fewer cards'],
  outlived: ['An empire that has had its day', 'giving up an empire that earns nothing', 'keeping an empire that earns nothing'],
  security: ['Threats', 'fewer threats', 'more threats'],
  opportunities: ['Opportunities', 'better chances to take land', 'chances used up'],
  runaway: ['Runaway empire', 'holds a runaway empire back', 'leaves a runaway empire to it'],
}
const named = (part: string) => PARTS[part] ?? [GOALS.find((x) => x.id === part)?.name ?? part, part, `less ${part}`]

const tenths = (n: number) => Math.round(10 * n) / 10
const signed = (n: number) => (tenths(n) === 0 ? '0' : tenths(n) > 0 ? `+${tenths(n)}` : `−${-tenths(n)}`)
const list = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0])

/** What it expected, in a sentence. */
function sentence({ options, because, secret }: Choice): string {
  const worth = options.filter((o) => o.chosen).reduce((n, o) => n + o.worth, 0)
  const [first, second] = options.filter((o) => !o.chosen)
  // Only the choice of markers goes past a better option: there is one of each to go round.
  const shared = secret && first && first.worth - worth >= 0.1 ? ' Its markers go round all its empires, so this one didn’t get the action worth most to it.' : ''
  if (worth < 0.05 && !shared) return first && first.worth >= 0.05 ? 'It took what was left to it.' : 'It saw nothing to gain here.'
  const total = because.reduce((n, c) => n + Math.max(0, c.glory), 0)
  const gains = because.filter((c) => c.glory > 0 && c.glory >= total / 5).slice(0, 3)
  const costs = because.filter((c) => c.glory <= -total / 5).slice(0, 2)
  const words = (cs: Change[], up: boolean) => list(cs.map((c) => named(c.part)[up ? 1 : 2]))
  const why = gains.length ? `, for ${words(gains, true)}${costs.length ? `, against ${words(costs, false)}` : ''}` : ''
  const close = first && options.filter((o) => o.chosen).length === 1 && worth - first.worth < 0.1 * worth && worth >= first.worth
  return `It expected ${signed(worth)} glory${why}.${shared}${close ? ` It was a close choice${second && worth - second.worth < 0.1 * worth ? ' between several' : ''}.` : ''}`
}

function Options({ options, open }: { options: Option[]; open: boolean }) {
  const most = Math.max(0.05, ...options.map((o) => o.worth))
  // Several cards it may not name read alike: once is enough.
  const [asked, setAsked] = useState<string | null>(null)
  const shown = options.map((o) => ({ ...o, text: open ? o.text : (o.openly ?? o.text) }))
  return (
    <ol aria-label="What it compared" className="grid grid-cols-[1fr_3.5rem_3rem] items-center gap-x-2 gap-y-0.5">
      {shown
        .filter((o, i) => shown.findIndex((x) => x.text === o.text) === i)
        .map((o) => (
          <li key={o.text} className="contents">
            <span className={o.chosen ? 'font-semibold text-neutral-50' : 'text-neutral-400'}>
              {o.because ? (
                <button type="button" aria-expanded={asked === o.text} title="What it would have changed" onClick={() => setAsked(asked === o.text ? null : o.text)} className="text-left underline decoration-dotted underline-offset-2 hover:text-neutral-200 pointer-coarse:py-1">
                  {o.text}
                </button>
              ) : (
                o.text
              )}
              {o.chosen && <span className="ml-1 rounded bg-emerald-950 px-1 text-xs font-normal text-emerald-300">chosen</span>}
            </span>
            <span aria-hidden className="h-1.5 rounded bg-neutral-800">
              <span className={`block h-1.5 rounded ${o.chosen ? 'bg-emerald-500' : 'bg-neutral-500'}`} style={{ width: `${Math.max(0, Math.min(100, (100 * o.worth) / most))}%` }} />
            </span>
            <span className={`text-right tabular-nums ${o.chosen ? 'text-neutral-50' : 'text-neutral-400'}`}>{signed(o.worth)}</span>
            {o.because && asked === o.text && (
              <div className="col-span-3 pl-2">
                <Changes label={`What ${o.text} would have changed`} changes={o.because} />
              </div>
            )}
          </li>
        ))}
    </ol>
  )
}

function Changes({ label, changes }: { label: string; changes: Change[] }) {
  return (
    <dl aria-label={label} className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-neutral-400">
      {changes.slice(0, 6).map((c) => (
        <div key={c.part} className="flex gap-1">
          <dt>{named(c.part)[0]}</dt>
          <dd className={`tabular-nums ${c.glory > 0 ? 'text-emerald-300' : 'text-rose-300'}`}>{signed(c.glory)}</dd>
        </div>
      ))}
    </dl>
  )
}

function ChoiceStory({ t, choice, open }: { t: Table; choice: Choice; open: boolean }) {
  const who = choice.empireId ? t.empireName(choice.empireId).replace(/^The /, '') : null
  const chosen = choice.options.filter((o) => o.chosen).map((o) => (open ? o.text : (o.openly ?? o.text)))
  const does = chosen.length > 3 ? `${chosen.slice(0, 2).join(', ')} and ${chosen.length - 2} more` : list(chosen)
  return (
    <li className="flex flex-col gap-1">
      <p>
        {does && (
          <span className="font-semibold text-neutral-100">
            {choice.secret && who ? `${who}: ` : ''}
            {does}.{' '}
          </span>
        )}
        {sentence(choice)}
      </p>
      {choice.because.length > 0 && <Changes label="What weighed most" changes={choice.because} />}
      <h5 className="text-xs text-neutral-500">{choice.about}, in glory{choice.options.some((o) => o.because) ? '. Tap an underlined one to see what it would have changed' : ''}</h5>
      <Options options={choice.options} open={open} />
    </li>
  )
}

function ThoughtStory({ t, thought, turn, open, name }: { t: Table; thought: TheirThought; turn: number; open: boolean; name: boolean }) {
  const kept = thought.choices.some((c) => c.secret) && !open && !t.g.ended && t.g.turn <= turn
  if (kept) return <p>{t.name(thought.player)} keeps its choice of actions to itself until the turn is over.</p>
  return (
    <div className="flex flex-col gap-1">
      {name && <h4 className="font-semibold text-neutral-200">{t.name(thought.player)}</h4>}
      {!thought.same && <p className="text-amber-300">The computer player has changed since: it would choose differently now. This is how it thinks today.</p>}
      <ul className="flex flex-col gap-1.5">
        {thought.choices.map((c, i) => (
          <ChoiceStory key={i} t={t} choice={c} open={open || Boolean(t.g.ended)} />
        ))}
      </ul>
      {thought.said.map((x) => <p key={x}>{x}</p>)}
    </div>
  )
}

/** Whether a computer player made any of the moves of log entries `from` to `to`. */
export const byComputer = (platform: PlatformSlots | undefined, from: number, to: number): boolean =>
  Boolean(platform?.stateAfter) && (platform?.logEvents?.state.actionHistory ?? []).slice(from, to + 1).some((x) => x.action.playerId && platform?.computerPlayers?.includes(x.action.playerId))

/** The choice of markers behind an action: its empire's, or the marker in front of the player, as for a new empire. None for an extra action (a Forum's), which no marker chose. */
function choiceFor(thought: TheirThought, { empireId, action }: LogEntry): Choice | undefined {
  const chosen = thought.choices.filter((c) => c.action === action)
  return chosen.find((c) => c.empireId === (empireId ?? undefined)) ?? chosen.find((c) => !c.empireId || !empireId)
}

/** Why `entry` was the action chosen when its player placed the markers. It lies open by now, so there is nothing to keep. */
function WhyChosen({ t, platform, computers, entry }: { t: Table; platform: PlatformSlots | undefined; computers: PlayerId[]; entry: LogEntry }) {
  const at = markersBefore(platform, entry)
  const { thoughts, failed } = useThoughts(platform, computers, at, at)
  const [open] = useOpenCards()
  if (failed) return null
  const [thought] = thoughts ?? []
  const choice = thought && choiceFor(thought, entry)
  // Someone who told their own reasons compared nothing.
  if (thoughts && !choice && (!thought?.said.length || thought.choices.length)) return null
  return (
    <section aria-label="Why this action" className="flex flex-col gap-1 border-b border-neutral-800 pb-2">
      <h4 className="font-semibold text-neutral-200">Why {ACTION_LABEL[entry.action!]}</h4>
      {!thoughts ? (
        <p className="text-neutral-500">Thinking it through again…</p>
      ) : choice ? (
        <>
          {!thought.same && <p className="text-amber-300">The computer player has changed since: it would choose differently now. This is how it thinks today.</p>}
          <ul>
            <ChoiceStory t={t} choice={choice} open={open || Boolean(t.g.ended)} />
          </ul>
        </>
      ) : (
        thought.said.map((x) => <p key={x}>{x}</p>)
      )}
    </section>
  )
}

/** Why the computer players made the moves of log entries `from` to `to`, and, for an action (`chosen`), why it was the one chosen. */
export function Why({ t, platform, from, to, turn, chosen = null }: { t: Table; platform: PlatformSlots | undefined; from: number; to: number; turn: number; chosen?: LogEntry | null }) {
  const computers = platform?.computerPlayers ?? NOBODY
  const { thoughts, failed } = useThoughts(platform, computers, from, to)
  const [open] = useOpenCards()
  const told = thoughts?.filter((x) => x.choices.length || x.said.length) ?? []
  const players = new Set(told.map((x) => x.player))
  return (
    <section aria-label="Why" className="my-1.5 flex flex-col gap-2 border-b border-neutral-800 pb-1.5 text-neutral-300">
      {chosen?.action && chosen.player && computers.includes(chosen.player) && markersBefore(platform, chosen) >= 0 && <WhyChosen t={t} platform={platform} computers={computers} entry={chosen} />}
      {failed ? <p className="text-neutral-500">Its reasons could not be worked out.</p> : !thoughts ? <p className="text-neutral-500">Thinking it through again…</p> : !told.length ? <p className="text-neutral-500">There was nothing to decide here.</p> : told.map((x) => <ThoughtStory key={x.index} t={t} thought={x} turn={turn} open={open} name={players.size > 1} />)}
    </section>
  )
}

const NOBODY: PlayerId[] = []
