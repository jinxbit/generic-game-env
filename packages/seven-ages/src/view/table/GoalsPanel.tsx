// The Goals panel (Lior, 27 Dec 2026: "I want to see how goals were assessed
// and prioritized"): what each computer player makes of its goals
// (../../ai/goals), its empires in the order it puts them, with the verdict,
// the glory at stake and the reasons. Only in a room with a computer player.
//
// It is worked out here from the position shown, by the same code the computer
// player decides with, so nothing is kept in the game: while the platform's
// history review shows an earlier move, it is what the computer player thought then.

import { useMemo, useState } from 'react'
import { GOALS, livesOf, rankedGoals, type Life, type RankedFinding } from '../../ai/goals/index.ts'
import { cardById } from '../../data/cards/index.ts'
import type { MarkerFace, PlayerId } from '../../types.ts'
import { empireButton } from '../empireButton.ts'
import type { Table } from './context.ts'
import { empireHover } from './EmpireTip.tsx'
import { useOpenCards } from './thinking.ts'

const TONE = { alarm: 'border-rose-700 bg-rose-950 text-rose-200', chance: 'border-amber-600 bg-amber-950 text-amber-200', calm: 'border-emerald-800 bg-emerald-950 text-emerald-200' } as const
const BAR = { alarm: 'bg-rose-500', chance: 'bg-amber-500', calm: 'bg-emerald-600' } as const
const COURSE = {
  rising: { label: 'Rising', look: TONE.chance, means: 'What it could win would lift its rank by glory income.' },
  holding: { label: 'Holding', look: TONE.calm, means: 'It is likely to keep a good rank by glory income until the game ends.' },
  behind: { label: 'Behind', look: TONE.alarm, means: 'It ranks in the lowest third by glory income, but not so far behind that it couldn’t come back.' },
  slipping: { label: 'Slipping', look: TONE.alarm, means: 'The threats against it would bring it down to the lowest third by glory income.' },
  finished: { label: 'Fading', look: 'border-neutral-600 bg-neutral-800 text-neutral-300', means: 'It ranks in the lowest third by glory income, and neither what is in its reach nor the turns left would lift it again.' },
  doneFor: { label: 'Done for', look: TONE.alarm, means: 'It can win nothing any more: see Future.' },
} as const
const nth = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`
const glory = (n: number) => (n > 0 && n < 0.1 ? 'under 0.1' : String(Math.round(10 * n) / 10))

function Row({ t, f, rank, most }: { t: Table; f: RankedFinding; rank: number; most: number }) {
  const e = t.g.empires[f.empireId]
  if (!e) return null
  const look = empireButton(e.counterSet)
  return (
    <li className="flex flex-col gap-1 rounded border border-neutral-800 bg-neutral-900/60 p-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="w-4 text-right text-neutral-500 tabular-nums">{rank}</span>
        <button type="button" data-key-role="info" style={look.style} className={`${look.className} px-1.5 py-0.5 font-semibold`} onClick={() => t.showAreas(Object.keys(t.g.areas).filter((a) => t.g.areas[a].heldBy === e.id))} {...empireHover(t, e.id)}>
          {e.name}
        </button>
        <span className="text-neutral-400">{f.goal.name}</span>
        <span className={`rounded border px-1.5 font-semibold ${TONE[f.answer.tone]}`} title={f.answer.means}>
          {f.answer.label}
        </span>
        <span className="ml-auto text-neutral-400 tabular-nums" title="Glory over the empire’s life, weighed by how likely it is: the order of this list, and how much the goal counts in its moves">
          {glory(f.stake)} {f.goal.stake}
        </span>
      </div>
      <div className="ml-5.5 h-1 rounded bg-neutral-800" aria-hidden>
        <div className={`h-1 rounded ${BAR[f.answer.tone]}`} style={{ width: `${most ? (100 * f.stake) / most : 0}%` }} />
      </div>
      <ul className="ml-5.5 flex flex-col gap-1">
        {f.reasons.map((r) => (
          <li key={`${r.rival}|${r.areas[0]}`}>
            <button type="button" data-key-role="info" className="text-left text-neutral-200 hover:underline" title="Show it on the map" onClick={() => t.showAreas(r.areas)}>
              {r.text}
            </button>
            <dl className="mt-0.5 grid grid-cols-[auto_3rem_1fr] items-baseline gap-x-2 text-neutral-400">
              {r.parts.map((p) => (
                <div key={p.label} className="contents">
                  <dt className="text-neutral-300">{p.label}</dt>
                  <dd className="text-right font-semibold text-neutral-100 tabular-nums">{p.shown ?? `${Math.round(100 * p.value)}%`}</dd>
                  <dd>{p.sum}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
        {!f.reasons.length && <li className="text-neutral-500">Nothing in reach.</li>}
      </ul>
    </li>
  )
}

/** An empire's life: its rank by glory income, where that is heading, and how long it is likely to last. */
function LifeRow({ t, id, life }: { t: Table; id: string; life: Life }) {
  const e = t.g.empires[id]
  if (!e) return null
  const look = empireButton(e.counterSet)
  const { label, look: tag, means } = COURSE[life.doneFor ? 'doneFor' : life.course]
  return (
    <li className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
      <button type="button" data-key-role="info" style={look.style} className={`${look.className} px-1.5 py-0.5 font-semibold`} onClick={() => t.showAreas(Object.keys(t.g.areas).filter((a) => t.g.areas[a].heldBy === e.id))} {...empireHover(t, e.id)}>
        {e.name}
      </button>
      <span className={`rounded border px-1.5 font-semibold ${tag}`} title={means}>
        {label}
      </span>
      <span className="text-neutral-400">
        {nth(life.rank)} of {life.empires} with {glory(life.rate)} glory a Harvest{life.soon !== life.rank && `, heading for ${nth(life.soon)}`}; {life.doneFor ? 'nothing left to win' : life.course === 'finished' ? 'no way back up' : `about ${life.harvests} more Harvest${life.harvests === 1 ? '' : 's'}`}
      </span>
    </li>
  )
}

const FACES: Record<MarkerFace, string> = { start: 'Start an empire', production: 'Production', trade: 'Trade and progress', manoeuvre: 'Manoeuvre', destiny: 'Destiny', civilise: 'Civilise', discard: 'Discard the empire', wild: 'Wild' }

/** Its cards and the actions it has yet to take, for a table that asked for them (./thinking.ts). */
function CardsAndPlans({ t, seat }: { t: Table; seat: PlayerId }) {
  const coming = t.g.markers.filter((m) => m.owner === seat && !m.flipped)
  const hand = (t.g.players[seat]?.hand ?? []).filter(Boolean)
  return (
    <dl aria-label="Its cards and coming plans" className="flex flex-col gap-1 rounded border border-neutral-800 bg-neutral-900/60 p-1.5 text-neutral-300">
      <div>
        <dt className="font-semibold text-neutral-200">Actions still to come this turn</dt>
        {coming.map((m) => (
          <dd key={m.id}>
            {m.empireId ? `${t.empireName(m.empireId).replace(/^The /, '')}: ` : ''}
            {FACES[m.face]}
            {m.plan && ` as ${FACES[m.plan]}`}
          </dd>
        ))}
        {!coming.length && <dd className="text-neutral-500">None chosen.</dd>}
      </div>
      <div>
        <dt className="font-semibold text-neutral-200">Cards in hand</dt>
        {hand.map((id) => {
          const card = cardById(id)
          return (
            <dd key={id}>
              {card.empire.name} <span className="text-neutral-500">({card.value}), event {card.event.name}</span>
            </dd>
          )
        })}
        {!hand.length && <dd className="text-neutral-500">None.</dd>}
      </div>
    </dl>
  )
}

export function GoalsPanel({ t, computers }: { t: Table; computers: PlayerId[] }) {
  const [picked, setPicked] = useState<PlayerId | null>(null)
  const seat = picked && computers.includes(picked) ? picked : computers[0]
  const found = useMemo(() => (seat && !t.g.ended ? rankedGoals(t.state, seat) : []), [t.state, t.g.ended, seat])
  const lives = useMemo(() => (seat && !t.g.ended ? livesOf(t.state, seat) : []), [t.state, t.g.ended, seat])
  const [open, setOpen] = useOpenCards()
  if (!seat) return <p className="text-xs text-neutral-500">No computer player in this game.</p>
  const most = Math.max(0, ...found.map((f) => f.stake))
  return (
    <section aria-label="Goals" className="flex flex-col gap-2 text-xs">
      {computers.length > 1 ? (
        <div className="flex flex-wrap gap-1">
          {computers.map((id) => (
            <button key={id} type="button" data-key-role="info" aria-pressed={id === seat} onClick={() => setPicked(id)} className={`rounded border px-2 py-0.5 ${id === seat ? 'border-amber-500 bg-amber-950 text-amber-200' : 'border-neutral-700 text-neutral-300 hover:bg-neutral-800'}`}>
              {t.name(id)}
            </button>
          ))}
        </div>
      ) : (
        <h3 className="font-semibold text-neutral-200">{t.name(seat)}</h3>
      )}
      <label className="flex min-h-8 cursor-pointer items-center gap-2 text-neutral-300">
        <input type="checkbox" checked={open} onChange={() => setOpen(!open)} />
        Show the computer’s cards and coming plans
      </label>
      {open && <CardsAndPlans t={t} seat={seat} />}
      {lives.length > 0 && (
        <ul className="flex flex-col gap-1" aria-label="Its empires, by how long they will earn glory">
          {lives.map(([id, life]) => (
            <LifeRow key={id} t={t} id={id} life={life} />
          ))}
        </ul>
      )}
      {found.length ? (
        <ol className="flex flex-col gap-1.5" aria-label="Goals, the first the most pressing">
          {found.map((f, i) => (
            <Row key={`${f.goal.id}|${f.empireId}`} t={t} f={f} rank={i + 1} most={most} />
          ))}
        </ol>
      ) : (
        <p className="text-neutral-500">{t.g.ended ? 'The game is over.' : 'It has no empires yet.'}</p>
      )}
      <details className="text-neutral-400">
        <summary className="cursor-pointer text-neutral-300">What the goals ask</summary>
        <dl className="mt-1 flex flex-col gap-1">
          <div>
            <dt className="font-semibold text-neutral-200">Life: How long will this empire go on earning glory?</dt>
            {Object.values(COURSE).map((c) => (
              <dd key={c.label}>
                {c.label}: {c.means}
              </dd>
            ))}
          </div>
          {GOALS.map((goal) => (
            <div key={goal.id}>
              <dt className="font-semibold text-neutral-200">
                {goal.name}: {goal.question}
              </dt>
              {goal.verdicts.map((v) => (
                <dd key={v.id}>
                  {v.label}: {v.means}
                </dd>
              ))}
            </div>
          ))}
        </dl>
      </details>
    </section>
  )
}
