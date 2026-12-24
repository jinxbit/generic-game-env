// A unit's printed values, as the counter shows them: "front-support | move"
// (e.g. "2-1 | 3"), read from STATS for the counter set's shade. A Nuke's
// front and Star Wars' movement are unlimited and show as "U"; a siege unit
// says so in the tooltip. Used under each tile of the build picker
// (./table/Orders.tsx) and beside each unit kind in the area card
// (./table/HoverCard.tsx), and on the units a Manoeuvre can send
// (./table/UnitChoice.tsx), so they all read the same. With `left`, the
// movement shown is what the unit still has, amber once some is spent.

import { parseCounterSet, STATS } from '../data/units.ts'
import { UNIT_TYPE } from '../engine/query.ts'

export function unitValues(type: string, set: string | undefined): { front: string; support: number; move: string; siege: boolean } | null {
  const shade = !set || set === 'kingdom' ? 'striped' : parseCounterSet(set).shade
  const st = STATS[type]?.[shade]
  if (!st) return null
  const ut = UNIT_TYPE[type]
  return {
    front: ut?.cls === 'nuke' ? 'U' : String(st.front),
    support: st.support,
    move: ut?.cls === 'starwars' ? 'U' : String(st.move),
    siege: Boolean(ut?.siege),
  }
}

export function UnitValues({ type, set, left, className = '' }: { type: string; set: string | undefined; left?: number; className?: string }) {
  const v = unitValues(type, set)
  if (!v) return null
  const spent = left !== undefined && v.move !== 'U' && left < Number(v.move)
  return (
    <span
      className={`items-center whitespace-nowrap tabular-nums ${className}`}
      title={`Front ${v.front}, support ${v.support}, movement ${v.move}${spent ? ` (${left} left)` : ''}${v.siege ? "; siege: the defender's city value does not count" : ''}`}
      aria-label={`front ${v.front}, support ${v.support}, movement ${v.move}${spent ? `, ${left} left` : ''}`}
      data-testid="unit-values"
    >
      <span className="font-semibold text-neutral-100">
        {v.front}-{v.support}
      </span>
      <span className="mx-0.5 text-neutral-500">|</span>
      <span className={spent ? 'text-amber-300' : 'text-sky-300'}>{spent ? left : v.move}</span>
    </span>
  )
}
