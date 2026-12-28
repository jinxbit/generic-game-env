// One battle of an empire followed through its history (./WorldHistory.tsx
// FollowText), written out under its line (Lior, 28 Dec 2026: "It would be nice
// if the battle details you mentioned were clearly shown here"): what each side
// came with, what fell and what was left, the event cards played and what each
// did, and every round's totals. "Losses 4 and 1" alone doesn't say why the
// winner lost four.
//
// The armies come from the walk through the past (./worldHistory.ts `armies`),
// the rest from the battle's chronicle event. The result window (./CombatBoard.tsx)
// has the rounds in full.

import { unitWords } from '../../engine/context.ts'
import type { ChronicleEvent, ConflictRound, EmpireId } from '../../types.ts'
import { battleCardLines } from '../battleCards.ts'
import { unitColour } from '../Board.tsx'
import { swatch } from '../counterStripes.tsx'
import type { Table } from './context.ts'
import { count } from './empireHistory.ts'
import type { Armies, Army } from './worldHistory.ts'

const SIDES = ['active', 'defender'] as const

interface BattleData {
  rounds?: ConflictRound[]
  sides?: { active: string; defender: string }
  losses?: { active: number; defender: number }
}

/** What ended this battle and no followed empire tells of itself: a retreat, a nuke. */
function ending(chronicle: ChronicleEvent[], event: ChronicleEvent, ids: EmpireId[]): string[] {
  const out: string[] = []
  for (let i = chronicle.findIndex((e) => e.seq === event.seq) - 1; i >= 0; i--) {
    const e = chronicle[i]
    if (!['retreat', 'nuke', 'leaderLost', 'eliteLost', 'event'].includes(e.kind)) break
    // Scorched Earth tells of a retreat even where nobody was left to make it.
    const { to, pursued, stranded } = (e.data ?? {}) as { to?: Record<string, number>; pursued?: number; stranded?: number }
    if (e.kind === 'retreat' && to && !Object.keys(to).length && !pursued && !stranded) continue
    if ((e.kind === 'retreat' || e.kind === 'nuke') && e.areas?.[0] === event.areas?.[0] && !e.empires?.some((x) => ids.includes(x))) out.unshift(e.text)
  }
  return out
}

/** `army`: missing for a battle from before the units were recorded. `ids`: every empire followed. */
export function EmpireBattle({ t, event, army, ids }: { t: Table; event: ChronicleEvent; army: Armies[number] | undefined; ids: EmpireId[] }) {
  const d = (event.data ?? {}) as BattleData
  const names = d.sides ?? { active: 'Attacker', defender: 'Defender' }
  const rounds = d.rounds ?? []
  const cards = battleCardLines(event, t.g.chronicle)
  const setOf = (id: EmpireId | undefined) => (id ? ((t.g.empires[id] ?? t.g.fallen.find((e) => e.id === id))?.counterSet ?? '') : 'kingdom')
  const words = (types: Army['lived']) => {
    const known = types.filter((x) => x !== null)
    return known.length === types.length ? unitWords(t.ctx, known, true) : count(types.length, 'unit')
  }
  const side = (k: (typeof SIDES)[number], i: number) => {
    const a = army?.[k]
    const lost = d.losses?.[k] ?? 0
    // Units that joined later (Reinforcements!) are in the losses, not in the army that began it.
    const more = a ? lost - a.fell.length : 0
    const lostText = !lost ? 'lost nothing' : `lost ${a && a.fell.length ? `${words(a.fell)}${more > 0 ? ` and ${more} more that joined later` : ''}` : count(lost, 'unit')}`
    return (
      <li key={k} className="border-t border-neutral-800 py-0.5 first:border-t-0">
        <p>
          <span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm align-baseline ring-1 ring-black/40" style={{ background: swatch(unitColour(setOf(event.empires?.[i]))) }} />
          <strong className="text-neutral-100">{names[k]}</strong> {k === 'active' ? 'attacked' : 'defended'}
          {a && ` with ${words([...a.lived, ...a.fell])}`}
        </p>
        <p className="pl-3.5">
          <span className={lost ? 'text-rose-300' : 'text-neutral-400'}>{lostText}</span>
          {a && <span className="text-neutral-400">, {a.lived.length ? `${words(a.lived)} left` : 'none left'}</span>}
        </p>
      </li>
    )
  }
  return (
    <div role="group" aria-label={`Battle of ${event.areas?.[0] ? t.areaName(event.areas[0]) : '?'} in detail`} className="my-1 border-l-2 border-rose-800 pl-2 text-neutral-300">
      <ul>{SIDES.map(side)}</ul>
      {ending(t.g.chronicle, event, ids).map((text) => <p key={text}>{text}</p>)}
      {cards.length > 0 && (
        <ul aria-label="Cards played" className="mt-0.5">
          {cards.map((c, i) => (
            <li key={i} className="border-t border-neutral-800 py-0.5">
              <strong className="text-amber-200">{c.name}</strong>
              <span className="text-neutral-400">
                {c.player && `, played by ${t.name(c.player)}`}
                {c.on && ` on ${c.on}`}
                {c.when && rounds.length > 0 && `, ${c.when}`}
              </span>
              {c.lines.map((l, k) => <p key={k} className="pl-3.5">{l}</p>)}
            </li>
          ))}
        </ul>
      )}
      {rounds.length > 0 ? (
        <>
          <ol aria-label="Rounds" className="mt-0.5 border-t border-neutral-800 pt-0.5">
            {rounds.map((r) => (
              <li key={r.round} className="tabular-nums">
                <span className="text-neutral-500">Round {r.round}: </span>
                {r.active.total} to {r.defender.total}, {r.loser === 'both' || r.loser === 'none' ? 'a draw' : `${r.loser === 'active' ? names.defender : names.active} won`}
              </li>
            ))}
          </ol>
          <button type="button" data-key-role="info" className="mt-0.5 rounded border border-neutral-700 px-1.5 text-neutral-300 hover:bg-neutral-800" onClick={() => t.setBattleResult(event.seq)}>
            Rounds in full
          </button>
        </>
      ) : (
        <p className="border-t border-neutral-800 pt-0.5 text-neutral-400">No round was fought.</p>
      )}
    </div>
  )
}
