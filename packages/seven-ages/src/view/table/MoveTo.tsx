// The Manoeuvre "To an area": pick where to go first, then who goes there.
//
// 1. Targets: every area some movable unit of the empire can reach
//    (../movePlanner.ts reachers — the engine's move() for each kind of unit
//    in each area), grouped: a conflict (another empire stands there),
//    elsewhere, your areas last; in map order in each (left-most, then
//    top-most), then most reachers (../destinationOrder.ts). The target is the plan's
//    (useMovePlan `target`): tapping an area the empire doesn't hold on the
//    map picks it, as a button here does.
// 2. Who can reach it: one row per start area — its path (cheapest only),
//    its kinds of unit ("Spear ×3 · 2 mp", a click for one more), a
//    "redirect" tag on units already planned elsewhere (those last, and a
//    start area whose units are all planned already after the rest), and its
//    leaders. Units that get there only with one of those leaders (in the
//    Strategist's movement, a Strategist: 06.074) say so, and picking them
//    picks the leader too.
//    "Add all units" picks every unit that can get there (with the leaders
//    some need; units planned elsewhere only if nothing else can come), "Clear
//    all" unpicks every unit and leader.
// 3. Send: one move per start area (each area's units are a stack), checked
//    together against the rules first (movesTo): a row that can't go, or a
//    plan the rules refuse, is shown in red and nothing is sent. Arriving
//    where another empire stands is only warned about — it is a conflict.
//
// The plan, its arrows and Submit are shared with "From an area" (Orders.tsx
// MoveFlow); a send just replaces the plan.
//
// "From an area" uses the same steps once its start area is picked (`from`):
// the targets are only where units of that area can go, the units only that
// area's that can reach the chosen target, and a send goes back to the
// targets for the rest.

import { useMemo, useState } from 'react'
import { UNIT_TYPE } from '../../engine/query.ts'
import type { AreaId, LeaderId, UnitId } from '../../types.ts'
import { orderDestinations } from '../destinationOrder.ts'
import { movesLeft, movesTo, reachers, type Pick, type Reacher } from '../movePlanner.ts'
import { areaHover } from './areaHover.ts'
import type { Table } from './context.ts'
import { LoadButtons } from './LoadButtons.tsx'
import { LeaderTags } from '../LeaderTags.tsx'

const chip = (on: boolean) => `rounded border px-2 py-1 text-xs ${on ? 'border-amber-400 bg-amber-900/60 text-amber-100' : 'border-neutral-700 text-neutral-200 hover:bg-neutral-800'} disabled:cursor-not-allowed disabled:opacity-35`

export function MoveTo({ t, p, from }: { t: Table; p: NonNullable<Table['moving']>; from?: AreaId }) {
  const me = t.me!
  const reach = useMemo(() => {
    const all = reachers(t.state, me, p.plan)
    if (!from) return all
    const out = new Map<AreaId, Reacher[]>()
    for (const [to, rs] of all) {
      const here = rs.filter((r) => r.start === from)
      if (here.length) out.set(to, here)
    }
    return out
  }, [t.state, me, p.plan, from])
  const g = p.preview
  const mover = t.g.step.kind === 'move' ? t.g.step.empireId : ''
  const target = p.target
  const [units, setUnits] = useState<UnitId[]>([])
  const [leaders, setLeaders] = useState<LeaderId[]>([])
  const conflictAt = (a: AreaId) => Object.values(g.units).some((u) => u.area === a && !u.aboard && u.empireId !== mover)
  const count = (a: AreaId) => reach.get(a)!.reduce((n, r) => n + r.unitIds.length, 0)
  // MoveFlow keys this on the target, so a new one starts with nothing chosen.
  const pickTarget = (a: AreaId | null) => p.setTarget(a)
  // The ship a land unit would go aboard ("by sea, carried by Galley"): one of the empire's ships in its area.
  const shipName = (a: AreaId) => {
    const ship = Object.values(t.g.units).find((u) => u.area === a && u.empireId === mover && UNIT_TYPE[u.type]?.cls === 'ship' && !u.landed)
    return ship ? (UNIT_TYPE[ship.type]?.name ?? 'a ship') : 'a ship'
  }

  if (!target || !reach.has(target)) {
    const all = orderDestinations([...reach.keys()], { ctx: t.ctx, preview: g, empireId: mover, name: t.areaName, tie: (a, b) => count(b) - count(a) })
    const sections: [string, AreaId[]][] = [
      ['Conflict ⚔', all.filter(conflictAt)],
      ['Elsewhere', all.filter((a) => !conflictAt(a) && g.areas[a]?.heldBy !== mover)],
      ['Your areas', all.filter((a) => !conflictAt(a) && g.areas[a]?.heldBy === mover)],
    ]
    return (
      <div className="mb-2 flex flex-col gap-1.5" role="group" aria-label={from ? `Move from ${t.areaName(from)} to` : 'Move to'}>
        {!all.length && <span className="text-xs text-neutral-500">{from ? 'Nothing here can move anywhere.' : 'Nothing left can move.'}</span>}
        {sections
          .filter(([, areas]) => areas.length)
          .map(([title, areas]) => (
            <div key={title}>
              <div className="mb-1 text-[11px] text-neutral-400">{title}</div>
              <div className="flex flex-wrap gap-1.5">
                {areas.map((a) => (
                  <button key={a} type="button" {...areaHover(t, a)} className={chip(false)} onClick={() => pickTarget(a)} aria-label={`Move to ${t.areaName(a)}: ${count(a)} unit${count(a) === 1 ? '' : 's'}${from ? ` from ${t.areaName(from)}` : ''} can reach it`}>
                    {t.areaName(a)} <span className="ml-0.5 rounded bg-neutral-800 px-1 text-[10px] tabular-nums text-neutral-300">{count(a)}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
      </div>
    )
  }

  // Who can reach the target, by start area.
  const rows = new Map<AreaId, typeof reach extends Map<AreaId, infer R> ? R : never>()
  // Units already planned to move come last: within a start area, and a start area with nothing else after the rest.
  for (const r of [...reach.get(target)!].sort((a, b) => Number(a.redirect) - Number(b.redirect))) rows.set(r.start, [...(rows.get(r.start) ?? []), r])
  const allPlanned = (start: AreaId) => rows.get(start)!.every((r) => r.redirect)
  for (const start of [...rows.keys()].filter(allPlanned)) {
    const rs = rows.get(start)!
    rows.delete(start)
    rows.set(start, rs)
  }
  const picks: Pick[] = [...rows.keys()].map((start) => ({
    start,
    unitIds: units.filter((id) => t.g.units[id]?.area === start),
    leaderIds: leaders.filter((id) => t.g.leaders[id]?.area === start),
  }))
  // Add all (Lior, 20 Dec 2026): every unit that can reach the target, with any leader it needs to get there.
  // Units already planned elsewhere only when nothing else can come, so it never quietly redirects a planned move.
  const fresh = [...rows.values()].flat().filter((r) => !r.redirect)
  const addRows = fresh.length ? fresh : [...rows.values()].flat()
  const addAll = { units: addRows.flatMap((r) => r.unitIds), leaders: [...new Set(addRows.flatMap((r) => r.leaderIds ?? []))] }
  const chosen = picks.filter((x) => x.unitIds.length)
  const result = chosen.length ? movesTo(t.state, me, p.plan, target, picks) : null
  const blocked = Boolean(result && (result.error || Object.keys(result.problems).length))
  const total = units.length
  const fromAreas = chosen.length
  return (
    <div className="mb-2 flex flex-col gap-2" role="group" aria-label={`Units that can reach ${t.areaName(target)}`}>
      <div className="flex items-center gap-2 text-xs">
        <span className="text-neutral-400">To</span>
        <strong {...areaHover(t, target)}>{t.areaName(target)}</strong>
        {conflictAt(target) && <span className="text-rose-300">⚔ another empire is there</span>}
        <button type="button" className="ml-auto text-sky-300 hover:underline" onClick={() => pickTarget(null)}>
          ← Other area
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Choose units">
        <button type="button" className={chip(false)} disabled={addAll.units.every((id) => units.includes(id))} onClick={() => (setUnits([...new Set([...units, ...addAll.units])]), setLeaders([...new Set([...leaders, ...addAll.leaders])]))}>
          Add all units
        </button>
        <button type="button" className={chip(false)} disabled={!units.length && !leaders.length} onClick={() => (setUnits([]), setLeaders([]))}>
          Clear all
        </button>
      </div>
      {[...rows].map(([start, rs]) => {
        const path = rs[0].path
        const here = Object.values(t.g.leaders).filter((l) => l.empireId === mover && l.area === start)
        const problem = result?.problems[start]
        return (
          <div key={start} className={`rounded border p-1.5 ${problem ? 'border-rose-700 bg-rose-950/30' : 'border-neutral-800'}`}>
            <div className="mb-1 text-[11px] text-neutral-400">
              <span {...areaHover(t, start)} className="font-semibold text-neutral-200">
                {t.areaName(start)}
              </span>{' '}
              · {path.length} area{path.length === 1 ? '' : 's'} away{path.length > 1 ? ` (via ${path.slice(0, -1).map(t.areaName).join(', ')})` : ''}
              {problem && <span className="ml-1 text-rose-300">— {problem}</span>}
            </div>
            <div className="mb-1">
              <LoadButtons t={t} area={start} picked={units} setPicked={setUnits} to={target} />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {rs.map((r) => {
                const u = t.g.units[r.unitIds[0]]
                const name = UNIT_TYPE[u.type]?.name ?? u.type
                const picked = r.unitIds.filter((id) => units.includes(id))
                const free = r.unitIds.filter((id) => !units.includes(id))
                const mp = movesLeft(u)
                return (
                  <button
                    key={r.unitIds[0]}
                    type="button"
                    className={chip(picked.length > 0)}
                    aria-pressed={picked.length > 0}
                    aria-label={`${name} from ${t.areaName(start)}: ${picked.length} of ${r.unitIds.length} chosen${r.redirect ? ', redirect' : ''}${r.byShip ? `, by sea, carried by ${shipName(start)}` : ''}${r.leaderIds ? `, with ${r.leaderIds.map((id) => t.g.leaders[id]?.name).join(', ')}` : ''}`}
                    onClick={() => {
                      setUnits(free.length ? [...units, free[0]] : units.filter((id) => !picked.includes(id)))
                      // They get there only with a leader of their area (the Strategist's movement, 06.074): it goes with them.
                      if (free.length && r.leaderIds) setLeaders([...leaders, ...r.leaderIds.filter((id) => !leaders.includes(id))])
                    }}
                  >
                    {name} <span className="opacity-70">{picked.length ? `${picked.length}/${r.unitIds.length}` : `×${r.unitIds.length}`}</span>
                    <span className="ml-1 text-[10px] text-sky-300">{mp === Infinity ? '∞' : mp} mp</span>
                    {r.redirect && <span className="ml-1 rounded bg-sky-900/60 px-1 text-[10px] text-sky-200">redirect</span>}
                    {r.byShip && <span className="ml-1 rounded bg-sky-900/60 px-1 text-[10px] text-sky-200">by sea, carried by {shipName(start)}</span>}
                    {r.leaderIds && (
                      <span className="ml-1 rounded bg-emerald-900/60 px-1 text-[10px] text-emerald-200">
                        with{' '}
                        {r.leaderIds.map((id, i) => (
                          <span key={id}>
                            {i > 0 ? ', ' : ''}
                            {t.g.leaders[id]?.name} <LeaderTags types={t.g.leaders[id]?.types ?? []} full />
                          </span>
                        ))}
                      </span>
                    )}
                  </button>
                )
              })}
              {here.map((l) => {
                const on = leaders.includes(l.id)
                return (
                  <button key={l.id} type="button" className={chip(on)} aria-pressed={on} onClick={() => setLeaders(on ? leaders.filter((x) => x !== l.id) : [...leaders, l.id])}>
                    ♛ {l.name} <LeaderTags types={l.types} full />
                  </button>
                )
              })}
            </div>
          </div>
        )
      })}
      {result?.error && <div className="text-xs text-rose-300">{result.error}</div>}
      {total > 0 && conflictAt(target) && !blocked && <div className="text-xs text-amber-300">They’ll arrive where another empire stands: a conflict.</div>}
      {total > 0 && fromAreas > 1 && !blocked && <div className="text-xs text-neutral-400">From {fromAreas} areas: one move each, ending as one stack.</div>}
      <div className="flex gap-2">
        <button
          type="button"
          className="rounded bg-sky-700 px-3 py-1 text-xs font-semibold text-white hover:bg-sky-600 disabled:cursor-not-allowed disabled:opacity-40"
          disabled={!total || blocked}
          onClick={() => {
            if (!result) return
            // From an area: back to where else its units can go; To an area: stay for the rest.
            p.replacePlan(result.plan, from ?? null, from ? null : target)
            setUnits([])
            setLeaders([])
          }}
        >
          Send {total || ''} to {t.areaName(target)}
        </button>
      </div>
    </div>
  )
}
