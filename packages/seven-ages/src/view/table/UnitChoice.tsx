// A kind of unit on a button that sends it somewhere (./MoveTo.tsx, and
// ./Orders.tsx MoveSteps): its icon in the counter colour, how many of the
// kind go, and its values as the build picker shows them, "front-support |
// move", instead of its name (Lior, 24 Dec 2026). The movement is what the
// unit has left, amber once some is spent. The name stays in the button's
// label and in its tooltip (unitChoiceTitle). The unit that removing disorder costs
// (./Orders.tsx DisorderButtons) looks the same, without a count: UnitFace.

import { UNIT_TYPE } from '../../engine/query.ts'
import { unitColour } from '../Board.tsx'
import { ink } from '../MapPieces.tsx'
import { UnitIcon } from '../unitIcons.tsx'
import { unitValues, UnitValues } from '../UnitValues.tsx'

interface Kind {
  type: string
  set: string
  /** Movement points left (../movePlanner.ts movesLeft); left out where the unit isn't going anywhere. */
  left?: number
}

/** "Spear: front 1, support 2, movement 2 (1 left)". */
export function unitChoiceTitle({ type, set, left }: Kind): string {
  const name = UNIT_TYPE[type]?.name ?? type
  const v = unitValues(type, set)
  if (!v) return name
  return `${name}: front ${v.front}, support ${v.support}, movement ${v.move}${spent(v.move, left) ? ` (${left} left)` : ''}`
}

const spent = (move: string, left: number | undefined) => left !== undefined && move !== 'U' && left < Number(move)

/** A unit's icon in its counter colour, on its own: decoration, so whatever holds it names the unit. */
export function UnitMark({ type, set, size }: { type: string; set: string; size: number }) {
  const fill = unitColour(set)
  return (
    <svg width={size} height={size} className="shrink-0" aria-hidden>
      <UnitIcon type={type} x={0} y={0} size={size} fill={fill} ink={ink(fill)} />
    </svg>
  )
}

/** One unit of a kind: icon and printed values, no count. Decoration too: whatever holds it names the unit. */
export function UnitFace({ type, set }: { type: string; set: string }) {
  return (
    <span className="pointer-events-none inline-flex items-center gap-1.5 align-middle">
      <UnitMark type={type} set={set} size={26} />
      <UnitValues type={type} set={set} className="flex text-[11px] text-neutral-300" />
    </span>
  )
}

export function UnitChoice({ type, set, left, going, of }: Kind & { going: number; of: number }) {
  return (
    <span className="pointer-events-none inline-flex items-center gap-1.5 align-middle">
      <UnitMark type={type} set={set} size={26} />
      <span className="flex flex-col items-start leading-tight">
        <span className="font-semibold tabular-nums">{going ? `${going}/${of}` : `×${of}`}</span>
        <UnitValues type={type} set={set} left={left} className="flex text-[11px] text-neutral-300" />
      </span>
    </span>
  )
}
