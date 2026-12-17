// Planning a Manoeuvre (see ./useMovePlan.ts) on the plain page view
// (GameView.tsx PageView, used without the platform's slots). The map table has
// no ring: units are picked in its Orders (Lior, 17 Dec 2026). Two pieces:
//  - RadialUnits: drawn on the map around the area you clicked — a ring of
//    small unit shields (with their movement points left) and the leaders
//    there. Click a shield for one more of that kind; past the last it goes
//    back to none. Click a leader to take it along. Units already planned to
//    move are their own kinds, after the rest (pickGroups).
//  - MovePanel: what you're doing, the planned moves (each can be dropped),
//    and Submit, which sends them all as one action.
// The Orders panel (./table/Orders.tsx MoveFlow) offers the same steps as
// buttons — area, destination, then the units that can get there
// (./table/MoveTo.tsx) — so no map click is needed.
// The map does the rest — arrows for the plan, outlines for where the picked
// units can go.

import { statsOf } from '../engine/query.ts'
import type { GameAction, GameData, PlayerId } from '../types.ts'
import { groupUnits } from './groupUnits.ts'
import { movesLeft } from './movePlanner.ts'
import type { MovePlan } from './useMovePlan.ts'
import { UnitShield } from './UnitShield.tsx'

function moverOf(game: GameData): string {
  return game.step.kind === 'move' ? game.step.empireId : ''
}

/** The units and leaders the plan puts in the picked area; movement counted from where each really stands. */
export function pickable(game: GameData, plan: MovePlan) {
  const empireId = plan.empireId || moverOf(game)
  const g = plan.preview
  const units = plan.origin ? Object.values(game.units).filter((u) => u.empireId === empireId && g.units[u.id]?.area === plan.origin && (plan.movable ? plan.movable.has(u.id) : !u.landed && movesLeft(u) > 0)) : []
  const leaders = plan.origin && plan.source === 'manoeuvre' ? Object.values(game.leaders).filter((l) => l.empireId === empireId && g.leaders[l.id]?.area === plan.origin) : []
  const planned = new Set(plan.plan.flatMap((mv) => mv.unitIds))
  return { units: units.map((u) => ({ type: u.type, set: u.set, front: statsOf(u).front, support: statsOf(u).support, move: movesLeft(u), id: u.id, planned: planned.has(u.id) })), leaders }
}

type PickUnit = ReturnType<typeof pickable>['units'][number]

/**
 * The picked area's units as the ring and the Orders panel offer them: one
 * entry per kind (`same` = every unit of it), units already planned to move a
 * kind of their own, after the rest (Lior, 13 Dec 2026).
 */
export function pickGroups(units: PickUnit[]): { unit: PickUnit; same: PickUnit[] }[] {
  return [false, true].flatMap((planned) => groupUnits(units.filter((u) => u.planned === planned))).map(({ unit }) => ({
    unit,
    same: units.filter((u) => u.planned === unit.planned && u.type === unit.type && u.set === unit.set && u.front === unit.front && u.support === unit.support && u.move === unit.move),
  }))
}

/** The radial menu, centred on (0, 0) — Board places it on the area. `k` is the map's marker scale. */
export function RadialUnits({ game, plan, k }: { game: GameData; plan: MovePlan; k: number }) {
  const { units, leaders } = pickable(game, plan)
  const groups = pickGroups(units)
  const items = groups.length + leaders.length
  if (!items) return null
  const w = 30 * k // shield width, in map units
  const h = (w * 60) / 48
  const radius = Math.max(42 * k, (items * (w + 8 * k)) / (2 * Math.PI))
  const at = (i: number) => {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / items
    return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius }
  }
  return (
    <g>
      {/* The ring is only a guide: clicks go through it to the areas underneath (destinations can be right there). */}
      <circle r={radius} fill="none" stroke="#38bdf8" strokeOpacity={0.6} strokeWidth={1.2 * k} strokeDasharray={`${3 * k} ${3 * k}`} pointerEvents="none" />
      {groups.map(({ unit, same }, i) => {
        const picked = same.filter((u) => plan.units.includes(u.id))
        const free = same.filter((u) => !plan.units.includes(u.id))
        const click = () => plan.setUnits(free.length ? [...plan.units, free[0].id] : plan.units.filter((x) => !picked.some((u) => u.id === x)))
        const { x, y } = at(i)
        return (
          <g key={unit.id} role="button" aria-pressed={picked.length > 0} aria-label={`${unit.type}: ${picked.length} of ${same.length} chosen${unit.planned ? ', already moving' : ''}`} onClick={click} style={{ cursor: 'pointer' }}>
            <title>{free.length ? 'Click to move one more' : 'All chosen — click to go back to none'}</title>
            <circle cx={x} cy={y} r={h * 0.6} fill={picked.length ? '#0369a1' : '#020617'} opacity={picked.length ? 0.75 : 0.55} stroke={picked.length ? '#7dd3fc' : 'none'} strokeWidth={1.4 * k} />
            <UnitShield box={{ x: x - w / 2, y: y - h / 2, width: w }} type={unit.type} set={unit.set} front={unit.front} support={unit.support} move={unit.move} tag={picked.length ? `${picked.length}/${same.length}` : undefined} />
            {same.length > 1 && (
              <text x={x - w / 2 - 1 * k} y={y + h / 2} textAnchor="end" fontSize={10 * k} fontWeight={800} fill="#f8fafc" stroke="#020617" strokeWidth={0.8 * k} paintOrder="stroke">
                {same.length}×
              </text>
            )}
          </g>
        )
      })}
      {leaders.map((l, j) => {
        const on = plan.leaders.includes(l.id)
        const { x, y } = at(groups.length + j)
        return (
          <g key={l.id} role="button" aria-pressed={on} aria-label={`Leader ${l.name}`} onClick={() => plan.setLeaders(on ? plan.leaders.filter((id) => id !== l.id) : [...plan.leaders, l.id])} style={{ cursor: 'pointer' }}>
            <title>{`${l.name} (${l.types.join(', ')}) — click to ${on ? 'leave behind' : 'take along'}`}</title>
            <circle cx={x} cy={y} r={w * 0.48} fill={on ? '#0369a1' : '#1e293b'} stroke={on ? '#7dd3fc' : '#fbbf24'} strokeWidth={1.4 * k} />
            <text x={x} y={y + 5 * k} textAnchor="middle" fontSize={15 * k} fill="#fbbf24">
              ♛
            </text>
            <text x={x} y={y + w * 0.48 + 9 * k} textAnchor="middle" fontSize={7 * k} fill="#f8fafc" stroke="#020617" strokeWidth={0.6 * k} paintOrder="stroke">
              {l.name}
            </text>
          </g>
        )
      })}
    </g>
  )
}

export function MovePanel({ me, plan, submitting, onAction }: { me: PlayerId; plan: MovePlan; submitting: boolean; onAction: (a: GameAction) => void }) {
  const g = plan.preview
  const name = (id: string) => g.map.areas.find((a) => a.id === id)?.name ?? id
  const submit = () => onAction({ type: 'MOVES', playerId: me, moves: plan.plan.map(({ unitIds, leaderIds, path }) => ({ unitIds, leaderIds, path })) })
  const small = 'rounded border border-neutral-600 px-2 py-0.5 text-xs'
  return (
    <fieldset className="rounded border border-sky-700 p-2 text-sm">
      <legend className="px-1 font-semibold text-sky-200">Manoeuvre — plan your moves</legend>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-neutral-300">
          {!plan.origin
            ? 'Click an outlined area with your units, or an arrow to change a move. Nothing is final until you submit.'
            : !plan.units.length
              ? `Pick units around ${name(plan.origin)} on the map.`
              : plan.targets.size
                ? `Click an outlined area to send them there${plan.pickedPlanned ? ' (or their start area to send them back)' : ''}.`
                : 'These units can’t go anywhere together.'}
        </span>
        <span className="ml-auto flex gap-1">
          {plan.origin && (
            <button type="button" className={small} onClick={plan.cancel}>
              Cancel
            </button>
          )}
          {plan.pickedPlanned && (
            <button type="button" className={small} onClick={plan.sendBack}>
              Send back
            </button>
          )}
          {plan.plan.length > 0 && (
            <button type="button" className={small} onClick={plan.clear}>
              Clear
            </button>
          )}
          <button type="button" disabled={submitting || !plan.plan.length || Boolean(plan.error)} onClick={submit} className="rounded bg-sky-700 px-3 py-0.5 text-xs font-semibold text-white disabled:opacity-40">
            Submit {plan.plan.length || ''} move{plan.plan.length === 1 ? '' : 's'}
          </button>
        </span>
      </div>
      {plan.plan.length > 0 && (
        <ol className="mt-1 flex flex-col gap-0.5 text-xs text-neutral-300">
          {plan.plan.map((mv, i) => (
            <li key={i} className="inline-flex items-center gap-1">
              <button type="button" className="rounded px-1 text-neutral-500 hover:bg-neutral-800 hover:text-rose-300" onClick={() => plan.removeMove(i)} aria-label={`Drop move ${i + 1}`} title="Drop this move">
                ✕
              </button>
              {i + 1}. {mv.unitIds.length} unit{mv.unitIds.length === 1 ? '' : 's'}
              {mv.leaderIds.length ? ` + ${mv.leaderIds.length} leader${mv.leaderIds.length === 1 ? '' : 's'}` : ''}: {[mv.from, ...mv.path].filter((a): a is string => Boolean(a)).map(name).join(' → ')}
            </li>
          ))}
        </ol>
      )}
      {plan.error && <p className="mt-1 text-xs text-rose-400">{plan.error}</p>}
    </fieldset>
  )
}
