// What a Start empire would do for you, shown when you hover the Start face
// while placing action markers: the empire cards in your hand that can start
// right now, with the age each would start in, and the ones that can't, with
// why. The verdict is the engine's own (`startAge`, the same check that turns
// a hand card green), so it never disagrees with the Start empire step. A
// tooltip at the cursor, like the Production card (./ProductionTip.tsx;
// Shift keeps it shut).

import { Fragment, useState, type ReactNode } from 'react'
import { cardById } from '../../data/cards/index.ts'
import { startAge } from '../../engine/start.ts'
import { Tooltip } from '../tooltip.tsx'
import { cardHover } from './CardTip.tsx'
import type { Table } from './context.ts'

export type StartCheck = { id: number; name: string } & ({ age: number } | { problem: string })

/** Each empire card in your hand, with whether it can start now (and in which age) or why not. */
export function startChecks(t: Table): StartCheck[] {
  const hand = t.me ? (t.g.players[t.me]?.hand ?? []) : []
  const out: StartCheck[] = []
  for (const id of hand) {
    if (!id) continue
    const card = cardById(id)
    let verdict: { age: number } | { problem: string }
    try {
      const a = startAge(t.ctx, card)
      verdict = 'age' in a ? { age: a.age } : { problem: a.problem }
    } catch (err) {
      verdict = { problem: err instanceof Error ? err.message : 'Cannot start now.' }
    }
    out.push({ id, name: card.empire.name, ...verdict })
  }
  return out
}

function StartCard({ t, checks }: { t: Table; checks: StartCheck[] }) {
  const can = checks.filter((c) => 'age' in c)
  const cannot = checks.filter((c) => 'problem' in c)
  return (
    <div className="flex w-72 flex-col gap-1 rounded-lg border border-neutral-700 bg-neutral-950/95 p-2 text-xs text-neutral-200 shadow-xl" role="tooltip" aria-label="Empires that can start">
      <strong className="text-sm text-neutral-50">Start empire</strong>
      {can.length === 0 ? (
        <div className="text-rose-300">{checks.length ? 'No empire card in your hand can start now.' : 'You hold no empire cards.'}</div>
      ) : (
        <ul className="flex flex-col gap-0.5">
          {can.map((c) => (
            <li key={c.id} className="flex justify-between gap-2" {...cardHover(t, c.id)}>
              <span className="text-emerald-300">{c.name}</span>
              <span className="text-neutral-400">age {(c as { age: number }).age}</span>
            </li>
          ))}
        </ul>
      )}
      {cannot.length > 0 && (
        <div className="mt-0.5 border-t border-neutral-800 pt-0.5 text-[11px] text-neutral-500">
          Can’t start now: {cannot.map((c, i) => <Fragment key={c.id}>{i > 0 && ', '}<span {...cardHover(t, c.id)}>{c.name}</span></Fragment>)}
        </div>
      )}
    </div>
  )
}

/** Wraps the Start face with the list of empires that can start, at the cursor. */
export function StartHover({ t, checks, children }: { t: Table; checks: StartCheck[]; children: ReactNode }) {
  const [at, setAt] = useState<{ x: number; y: number; anchor: Element } | null>(null)
  return (
    <span className="contents" onMouseMove={(e) => setAt({ x: e.clientX, y: e.clientY, anchor: e.currentTarget })} onMouseLeave={() => setAt(null)} onMouseDown={() => setAt(null)}>
      {children}
      {at && (
        <Tooltip x={at.x} y={at.y} anchor={at.anchor} onGone={() => setAt(null)}>
          <StartCard t={t} checks={checks} />
        </Tooltip>
      )}
    </span>
  )
}
