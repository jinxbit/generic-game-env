// Planning a Manoeuvre, destination first (Lior, 23 Dec 2026): where to go,
// then the areas units go there from, then the units of each.
//
// 1. Destination: any area pressed on the map (../useMovePlan.ts `tapArea`),
//    outlined there in its own colour (../Board.tsx DESTINATION_COLOUR),
//    or a button here: every area some movable unit can reach
//    (../movePlanner.ts reachers, the engine's move() for each kind of unit in
//    each area), grouped: a conflict (another empire stands there), elsewhere,
//    your areas last (../destinationOrder.ts). Each button is filled with the
//    colour of whoever holds the area now, as on the map; plain where nobody
//    does (../empireButton.ts ownerButton). The bar on its left side is the
//    area's terrain, in the map's colours (blue for a sea). Hovered or held
//    down, its card opens (./areaHover.ts).
// 2. Origins: the areas with units that can get there, as buttons and outlined
//    on the map. Each one picked adds a box with its own units, and can be
//    taken out again with the units it sends. The boxes are on top, the areas
//    still to pick under them (Lior, 24 Dec 2026), and the area just picked
//    comes first (Lior, 25 Dec 2026), so on a phone its units are in view.
// 3. Units: a click on a kind sends one more of it, at once: the plan and its
//    arrow change with each click. A kind is shown as its icon and values, not
//    its name (./UnitChoice.tsx). Past the last that can go it is back to
//    none (sendOneMore). A unit that needs a ship or a leader of its area to
//    get there brings it, the ship shown as its icon. Units planned to go elsewhere have a button of their
//    own ("going elsewhere"), last; a click redirects one. What the rules
//    refuse is said in red, and the plan stays as it was.
//    "Add all units" sends everyone who can get there, "Clear all" none.
//
// Opening a destination again brings back every area units are moving there
// from, to change them. The planned moves and Submit are in the plan dock
// (./Orders.tsx MoveFlow).

import { useEffect, useRef } from 'react'
import { UNIT_TYPE } from '../../engine/query.ts'
import type { AreaId } from '../../types.ts'
import { DESTINATION_COLOUR } from '../Board.tsx'
import { orderDestinations } from '../destinationOrder.ts'
import { areaTypeColour } from '../Board.tsx'
import { terrainNow } from '../landNow.ts'
import { ownerButton } from '../empireButton.ts'
import { LeaderTags } from '../LeaderTags.tsx'
import { movesLeft, sendAll, sendOneMore, sentTo, setSent } from '../movePlanner.ts'
import { areaHover } from './areaHover.ts'
import type { Table } from './context.ts'
import { UnitChoice, unitChoiceTitle, UnitMark } from './UnitChoice.tsx'

const chip = (on: boolean) => `rounded border px-2 py-1 text-xs ${on ? 'border-amber-400 bg-amber-900/60 text-amber-100' : 'border-neutral-700 text-neutral-200 hover:bg-neutral-800'} disabled:cursor-not-allowed disabled:opacity-35`

export function MoveTo({ t, p }: { t: Table; p: NonNullable<Table['moving']> }) {
  const me = t.me!
  const g = p.preview
  const mover = p.empireId
  const { target } = p
  const conflictAt = (a: AreaId) => Object.values(g.units).some((u) => u.area === a && !u.aboard && u.empireId !== mover)
  // The box just added is on top, but the area may have been picked from the list under them: bring it into view
  // (its scroll margin keeps the ✕ clear of the phone panel's corner button).
  const newest = useRef<HTMLDivElement>(null)
  const had = useRef({ target, n: p.origins.length })
  const n = p.origins.length
  useEffect(() => {
    if (had.current.target === target && n > had.current.n) newest.current?.scrollIntoView?.({ block: 'nearest' }) // absent in jsdom
    had.current = { target, n }
  }, [target, n])

  if (!target) {
    const reach = p.reachable()
    const count = (a: AreaId) => reach.get(a)!.reduce((n, r) => n + r.unitIds.length, 0)
    const all = orderDestinations([...reach.keys()], { ctx: t.ctx, preview: g, empireId: mover, name: t.areaName, tie: (a, b) => count(b) - count(a) })
    const sections: [string, AreaId[]][] = [
      ['Conflict ⚔', all.filter(conflictAt)],
      ['Elsewhere', all.filter((a) => !conflictAt(a) && g.areas[a]?.heldBy !== mover)],
      ['Your areas', all.filter((a) => !conflictAt(a) && g.areas[a]?.heldBy === mover)],
    ]
    return (
      <div className="mb-2 flex flex-col gap-1.5" role="group" aria-label="Move to">
        {!all.length && <span className="text-xs text-neutral-500">Nothing left can move.</span>}
        {sections
          .filter(([, areas]) => areas.length)
          .map(([title, areas]) => (
            <div key={title}>
              <div className="mb-1 text-[11px] text-neutral-400">{title}</div>
              <div className="flex flex-wrap gap-1.5">
                {areas.map((a) => {
                  // As the map shows it: the current holder, not the one after the planned moves.
                  const look = ownerButton(t.g, a)
                  const holder = t.g.areas[a]?.heldBy
                  const heldBy = !look || !holder ? '' : `, held by ${holder === 'kingdom' ? 'a neutral kingdom' : t.empireName(holder)}`
                  const area = g.map.areas.find((x) => x.id === a)
                  const type = (area?.kind === 'land' ? terrainNow(t.g, area) : area?.kind) ?? 'land'
                  return (
                    <button key={a} type="button" {...areaHover(t, a)} className={`relative overflow-hidden ${look ? `${look.className} px-2 py-1 text-xs` : chip(false)} pl-4!`} style={look?.style} onClick={() => p.setTarget(a)} aria-label={`Move to ${t.areaName(a)}: ${count(a)} unit${count(a) === 1 ? '' : 's'} can reach it${heldBy}, ${type}`}>
                      {area && <span aria-hidden data-terrain={type} className="absolute inset-y-0 left-0 w-2 border-r border-neutral-950" style={{ background: areaTypeColour({ kind: area.kind, terrain: type }) }} />}
                      {t.areaName(a)} <span className="ml-0.5 rounded bg-neutral-800 px-1 text-[10px] tabular-nums text-neutral-300">{count(a)}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
      </div>
    )
  }

  const sent = sentTo(t.state, p.plan, target)
  const going = [...sent.values()].reduce((n, x) => n + x.unitIds.length, 0)
  const starts = [...new Set(p.reaching.map((r) => r.start))]
  // Within an area, units planned to go elsewhere come after the rest.
  const rowsOf = (start: AreaId) => p.reaching.filter((r) => r.start === start).sort((a, b) => Number(a.redirect) - Number(b.redirect))
  return (
    <div className="mb-2 flex flex-col gap-2" role="group" aria-label={`Units that can reach ${t.areaName(target)}`}>
      <div className="flex flex-wrap items-center gap-x-2 text-xs">
        <span className="text-neutral-400">To</span>
        <strong {...areaHover(t, target)} style={{ color: DESTINATION_COLOUR }}>{t.areaName(target)}</strong>
        {going > 0 && <span className="text-neutral-400">{going} going</span>}
        {conflictAt(target) && <span className="text-rose-300">⚔ another empire is there</span>}
        <button type="button" className="ml-auto text-sky-300 hover:underline" onClick={() => p.setTarget(null)}>
          ← Other area
        </button>
      </div>
      {p.note && (
        <div role="status" className="text-xs text-rose-300">
          {p.note}
        </div>
      )}
      {p.origins.map((start, i) => {
        const rows = rowsOf(start)
        const here = sent.get(start) ?? { start, unitIds: [], leaderIds: [] }
        const path = p.plan.find((mv) => mv.path[mv.path.length - 1] === target && t.g.units[mv.unitIds[0]]?.area === start)?.path ?? rows[0]?.path ?? []
        const leaders = Object.values(t.g.leaders).filter((l) => l.empireId === mover && l.area === start)
        return (
          <div key={start} ref={i === 0 ? newest : undefined} role="group" aria-label={`From ${t.areaName(start)}`} className="scroll-mt-14 rounded border border-neutral-800 p-1.5">
            <div className="mb-1 flex items-start gap-2 text-[11px] text-neutral-400">
              <span>
                <span {...areaHover(t, start)} className="font-semibold text-neutral-200">
                  {t.areaName(start)}
                </span>{' '}
                · {path.length} area{path.length === 1 ? '' : 's'} away{path.length > 1 ? ` (via ${path.slice(0, -1).map(t.areaName).join(', ')})` : ''}
              </span>
              <button type="button" className="ml-auto rounded px-1 text-neutral-500 hover:bg-neutral-800 hover:text-rose-300" aria-label={`Take ${t.areaName(start)} out`} onClick={() => p.toggleOrigin(start)}>
                ✕
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {rows.map((r) => {
                const u = t.g.units[r.unitIds[0]]
                const name = UNIT_TYPE[u.type]?.name ?? u.type
                const n = r.unitIds.filter((id) => here.unitIds.includes(id)).length
                const ship = r.byShip ? t.g.units[r.byShip] : undefined
                const shipName = (ship && UNIT_TYPE[ship.type]?.name) ?? 'a ship'
                const kind = { type: u.type, set: u.set, left: movesLeft(u) }
                return (
                  <button
                    key={r.unitIds[0]}
                    type="button"
                    className={`${chip(n > 0)} min-h-9`}
                    aria-pressed={n > 0}
                    title={`${unitChoiceTitle(kind)}${r.byShip ? `. By sea, carried by ${shipName}` : ''}`}
                    aria-label={`${name} from ${t.areaName(start)}: ${n} of ${r.unitIds.length} going${r.redirect ? ', redirect' : ''}${r.byShip ? `, by sea, carried by ${shipName}` : ''}${r.leaderIds ? `, with ${r.leaderIds.map((id) => t.g.leaders[id]?.name).join(', ')}` : ''}`}
                    onClick={() => {
                      const x = sendOneMore(t.state, me, p.plan, target, r, rows)
                      p.replacePlan(x.plan, x.note)
                    }}
                  >
                    <UnitChoice {...kind} going={n} of={r.unitIds.length} />
                    {r.redirect && <span className="ml-1 rounded bg-sky-900/60 px-1 text-[10px] text-sky-200">going elsewhere</span>}
                    {r.byShip && <span className="ml-1 inline-flex items-center gap-1 rounded bg-sky-900/60 px-1 py-0.5 text-[10px] text-sky-200">by sea {ship ? <UnitMark type={ship.type} set={ship.set} size={16} /> : 'on a ship'}</span>}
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
              {leaders.map((l) => {
                const on = here.leaderIds.includes(l.id)
                return (
                  <button
                    key={l.id}
                    type="button"
                    className={`${chip(on)} min-h-9`}
                    aria-pressed={on}
                    disabled={!here.unitIds.length}
                    title={here.unitIds.length ? undefined : 'A leader goes with units: send one first.'}
                    onClick={() => {
                      const x = setSent(t.state, me, p.plan, target, { ...here, leaderIds: on ? here.leaderIds.filter((id) => id !== l.id) : [...here.leaderIds, l.id] })
                      p.replacePlan(x.plan, x.error)
                    }}
                  >
                    ♛ {l.name} <LeaderTags types={l.types} full />
                  </button>
                )
              })}
            </div>
          </div>
        )
      })}
      {!starts.length ? (
        <span className="text-xs text-neutral-400">None of your units can get there.</span>
      ) : (
        <>
          <div role="group" aria-label="Move from">
            <div className="mb-1 text-[11px] text-neutral-400">From (here or outlined on the map)</div>
            <div className="flex flex-wrap gap-1.5">
              {starts.map((a) => {
                const n = rowsOf(a).reduce((k, r) => k + r.unitIds.length, 0)
                return (
                  <button key={a} type="button" {...areaHover(t, a)} className={chip(p.origins.includes(a))} aria-pressed={p.origins.includes(a)} onClick={() => p.toggleOrigin(a)} aria-label={`From ${t.areaName(a)}: ${n} unit${n === 1 ? '' : 's'} can go`}>
                    {t.areaName(a)} <span className="ml-0.5 rounded bg-neutral-800 px-1 text-[10px] tabular-nums text-neutral-300">{n}</span>
                  </button>
                )
              })}
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Choose units">
            <button
              type="button"
              className={chip(false)}
              onClick={() => {
                const r = sendAll(t.state, me, p.plan, target, p.reaching)
                p.replacePlan(r.plan, r.note, [...[...sentTo(t.state, r.plan, target).keys()].filter((a) => !p.origins.includes(a)), ...p.origins])
              }}
            >
              Add all units
            </button>
            <button type="button" className={chip(false)} disabled={!going} onClick={() => p.replacePlan(p.plan.filter((mv) => mv.path[mv.path.length - 1] !== target))}>
              Clear all
            </button>
          </div>
        </>
      )}
    </div>
  )
}
