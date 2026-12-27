// The Goals panel (Lior, 27 Dec 2026: "I want to see how goals were assessed
// and prioritized"): what each computer player makes of its goals
// (../../ai/goals), its empires in the order it puts them, with the verdict,
// the glory at stake and the reasons. Only in a room with a computer player.
//
// It is worked out here from the position shown, by the same code the computer
// player decides with, so nothing is kept in the game: while the platform's
// history review shows an earlier move, it is what the computer player thought then.

import { useMemo, useState } from 'react'
import { GOALS, rankedGoals, type RankedFinding } from '../../ai/goals/index.ts'
import type { PlayerId } from '../../types.ts'
import { empireButton } from '../empireButton.ts'
import type { Table } from './context.ts'
import { empireHover } from './EmpireTip.tsx'

const TONE = { alarm: 'border-rose-700 bg-rose-950 text-rose-200', calm: 'border-emerald-800 bg-emerald-950 text-emerald-200' } as const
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
        <span className="ml-auto text-neutral-400 tabular-nums" title="Glory it expects to lose, weighed by how likely that is: the order of this list, and how much the goal counts in its moves">
          {glory(f.stake)} glory at stake
        </span>
      </div>
      <div className="ml-5.5 h-1 rounded bg-neutral-800" aria-hidden>
        <div className={`h-1 rounded ${f.answer.tone === 'alarm' ? 'bg-rose-500' : 'bg-emerald-600'}`} style={{ width: `${most ? (100 * f.stake) / most : 0}%` }} />
      </div>
      <ul className="ml-5.5 flex flex-col gap-1">
        {f.reasons.map((r) => (
          <li key={`${r.rival}|${r.areas[0]}`}>
            <button type="button" data-key-role="info" className="text-left text-neutral-200 hover:underline" title="Show it on the map" onClick={() => t.showAreas(r.areas)}>
              {r.text}
            </button>
            <dl className="mt-0.5 grid grid-cols-[auto_2.5rem_1fr] items-baseline gap-x-2 text-neutral-400">
              {r.parts.map((p) => (
                <div key={p.label} className="contents">
                  <dt className="text-neutral-300">{p.label}</dt>
                  <dd className="text-right font-semibold text-neutral-100 tabular-nums">{Math.round(100 * p.value)}%</dd>
                  <dd>{p.sum}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
        {!f.reasons.length && <li className="text-neutral-500">No rival in reach.</li>}
      </ul>
    </li>
  )
}

export function GoalsPanel({ t, computers }: { t: Table; computers: PlayerId[] }) {
  const [picked, setPicked] = useState<PlayerId | null>(null)
  const seat = picked && computers.includes(picked) ? picked : computers[0]
  const found = useMemo(() => (seat && !t.g.ended ? rankedGoals(t.state, seat) : []), [t.state, t.g.ended, seat])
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
