// A unit's printed values, as the counter shows them: "front-support | move"
// (e.g. "2-1 | 3"), read from STATS for the counter set's shade. A Nuke's
// front and Star Wars' movement are unlimited and show as "U"; a siege unit
// says so in the tooltip. Used under each tile of the build picker
// (./table/Orders.tsx) and beside each unit kind in the area card
// (./table/HoverCard.tsx), so the two read the same.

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

export function UnitValues({ type, set, className = '' }: { type: string; set: string | undefined; className?: string }) {
  const v = unitValues(type, set)
  if (!v) return null
  return (
    <span
      className={`items-center whitespace-nowrap tabular-nums ${className}`}
      title={`Front ${v.front}, support ${v.support}, movement ${v.move}${v.siege ? "; siege: the defender's city value does not count" : ''}`}
      aria-label={`front ${v.front}, support ${v.support}, movement ${v.move}`}
      data-testid="unit-values"
    >
      <span className="font-semibold text-neutral-100">
        {v.front}-{v.support}
      </span>
      <span className="mx-0.5 text-neutral-500">|</span>
      <span className="text-sky-300">{v.move}</span>
    </span>
  )
}
