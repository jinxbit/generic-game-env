// The button that names an area (where units move, where a holy war goes):
// filled with the colour of whoever holds the area now, as on the map, plain
// where nobody does (../empireButton.ts ownerButton). The bar on its left side
// is the area's terrain, in the map's colours (blue for a sea). Hovered or
// held down, its card opens (./areaHover.ts).

import type { ReactNode } from 'react'
import type { AreaId } from '../../types.ts'
import { areaTypeColour } from '../Board.tsx'
import { ownerButton } from '../empireButton.ts'
import { terrainNow } from '../landNow.ts'
import { areaHover } from './areaHover.ts'
import type { Table } from './context.ts'

/** `label`: what pressing it does, for screen readers; who holds the area and its terrain are added. */
export function AreaButton({ t, area: a, label, onClick, children }: { t: Table; area: AreaId; label: string; onClick: () => void; children?: ReactNode }) {
  // As the map shows it: the current holder, not the one after what is planned.
  const look = ownerButton(t.g, a)
  const holder = t.g.areas[a]?.heldBy
  const heldBy = !look || !holder ? '' : `, held by ${holder === 'kingdom' ? 'a neutral kingdom' : t.empireName(holder)}`
  const area = t.g.map.areas.find((x) => x.id === a)
  const type = (area?.kind === 'land' ? terrainNow(t.g, area) : area?.kind) ?? 'land'
  return (
    <button type="button" {...areaHover(t, a)} className={`relative overflow-hidden px-2 py-1 pl-4! text-xs ${look?.className ?? 'rounded border border-neutral-700 text-neutral-200 hover:bg-neutral-800'}`} style={look?.style} onClick={onClick} aria-label={`${label}${heldBy}, ${type}`}>
      {area && <span aria-hidden data-terrain={type} className="absolute inset-y-0 left-0 w-2 border-r border-neutral-950" style={{ background: areaTypeColour({ kind: area.kind, terrain: type }) }} />}
      {t.areaName(a)}
      {children}
    </button>
  )
}
