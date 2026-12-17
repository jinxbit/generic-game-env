// Loading a ship, said out loud: when the picked units include a ship, the
// land units of its area that could go aboard are offered as "Load Spear"
// buttons (both Manoeuvre modes, Orders.tsx MoveSteps and ./MoveTo.tsx). A
// ship carries one land unit across the sea (06.010; more with a special,
// the Saxons' 2 in age 2: shipCapacity). Past that the buttons say why, but
// stay usable: where the stack only steps along a coast to a land neighbour
// (RULES.md AMBIG-27) nothing is loaded at all and the land units walk, so
// the rules' answer (../movePlanner.ts `routes`) decides, not this list. With
// a target the stack reaches by land (MoveTo's `to`) the buttons aren't shown.

import { shipCapacity } from '../../engine/manoeuvre.ts'
import { borderBetween, isLand } from '../../engine/map.ts'
import { ix, UNIT_TYPE } from '../../engine/query.ts'
import type { AreaId, Unit, UnitId } from '../../types.ts'
import { movesLeft } from '../movePlanner.ts'
import type { Table } from './context.ts'

const chip = (on: boolean) => `rounded border px-2 py-1 text-xs ${on ? 'border-sky-400 bg-sky-900/60 text-sky-100' : 'border-neutral-700 text-neutral-200 hover:bg-neutral-800'} disabled:cursor-not-allowed disabled:opacity-35`
const isShip = (u: Unit | undefined) => UNIT_TYPE[u?.type ?? '']?.cls === 'ship'

export function LoadButtons({ t, area, picked, setPicked, to }: { t: Table; area: AreaId; picked: UnitId[]; setPicked: (ids: UnitId[]) => void; to?: AreaId }) {
  const s = t.g.step
  if (s.kind !== 'move' && s.kind !== 'setup') return null
  const mover = s.empireId
  // A land neighbour: the land units walk there, nothing is loaded (AMBIG-27).
  const m = ix(t.ctx)
  if (to && isLand(m, area) && isLand(m, to) && borderBetween(m, area, to)) return null
  const perShip = t.g.empires[mover] ? shipCapacity(t.ctx, t.g.empires[mover]) : 1
  const here = Object.values(t.g.units).filter((u) => u.area === area && u.empireId === mover && !u.landed && movesLeft(u) > 0)
  const ships = here.filter((u) => isShip(u) && picked.includes(u.id))
  if (!ships.length) return null
  const land = here.filter((u) => !isShip(u) && !u.aboard && UNIT_TYPE[u.type]?.cls !== 'aircraft' && UNIT_TYPE[u.type]?.cls !== 'starwars')
  const loaded = land.filter((u) => picked.includes(u.id))
  const kinds = new Map<string, Unit[]>()
  for (const u of land) kinds.set(`${u.type}|${u.set}`, [...(kinds.get(`${u.type}|${u.set}`) ?? []), u])
  if (!kinds.size) return null
  const full = loaded.length >= ships.length * perShip
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={`Load the ship${ships.length === 1 ? '' : 's'} in ${t.areaName(area)}`}>
      <span className="text-[11px] text-neutral-400">
        Across the sea, {ships.map((x) => UNIT_TYPE[x.type]?.name).join(', ')} carr{ships.length === 1 ? 'ies' : 'y'} {ships.length * perShip === 1 ? 'one land unit' : `${ships.length * perShip} land units`}:
      </span>
      {[...kinds.values()].map((of) => {
        const name = UNIT_TYPE[of[0].type]?.name ?? of[0].type
        const on = of.filter((u) => picked.includes(u.id))
        const free = of.filter((u) => !picked.includes(u.id))
        const blocked = full && !on.length
        return (
          <button
            key={of[0].id}
            type="button"
            className={chip(on.length > 0)}
            aria-pressed={on.length > 0}
            disabled={!free.length && !on.length}
            title={blocked ? `Ships are full for a sea crossing (${perShip} land unit${perShip === 1 ? '' : 's'} per ship, 06.010); along a coast to a land neighbour they walk instead.` : undefined}
            onClick={() => setPicked(on.length && (full || !free.length) ? picked.filter((id) => id !== on[on.length - 1].id) : [...picked, free[0].id])}
          >
            {on.length ? `Unload ${name}` : `Load ${name}`}
            {on.length > 1 && <span className="ml-1 opacity-70">×{on.length}</span>}
          </button>
        )
      })}
    </div>
  )
}
