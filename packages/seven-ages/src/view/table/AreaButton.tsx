// The button that names an area: where units move, where a holy war goes, and
// wherever something is to be placed (an artefact, a leader, a temple, a city,
// a build, a capital, an event…; Lior, 26 Dec 2026: "When it is asked to place
// something somewhere, use the standard area buttons"). The question over the
// buttons says what is placed; the button only names the area. It is filled
// with the colour of whoever holds the area now, as on the map, plain where
// nobody does (../empireButton.ts ownerButton). The bar on its left side is the
// area's terrain, in the map's colours (blue for a sea). Hovered or held down,
// its card opens (./areaHover.ts).
//
// What goes with the name (a price, a count, a warning) is an AreaTag, which
// brings its own dark background: the fill can be any colour.

import type { ReactNode } from 'react'
import type { AreaId } from '../../types.ts'
import { areaTypeColour } from '../Board.tsx'
import { ownerButton } from '../empireButton.ts'
import { terrainNow } from '../landNow.ts'
import { areaHover } from './areaHover.ts'
import type { Table } from './context.ts'

const plain = (on: boolean) => `rounded border ${on ? 'border-amber-400 bg-amber-900/60 text-amber-100' : 'border-neutral-700 text-neutral-200 enabled:hover:bg-neutral-800'} disabled:cursor-not-allowed disabled:opacity-40`

/**
 * `label`: what pressing it does, for screen readers (with what its tags say); who holds the area and its terrain are added.
 * `on`: for a button that stays picked, whether it is. `name`: in place of the area's own name.
 */
export function AreaButton({ t, area: a, label, onClick, on, disabled, title, name, className = '', children }: { t: Table; area: AreaId; label: string; onClick: () => void; on?: boolean; disabled?: boolean; title?: string; name?: string; className?: string; children?: ReactNode }) {
  // As the map shows it: the current holder, not the one after what is planned.
  const look = ownerButton(t.g, a, on)
  const holder = t.g.areas[a]?.heldBy
  const heldBy = !look || !holder ? '' : `, held by ${holder === 'kingdom' ? 'a neutral kingdom' : t.empireName(holder)}`
  const area = t.g.map.areas.find((x) => x.id === a)
  const type = (area?.kind === 'land' ? terrainNow(t.g, area) : area?.kind) ?? 'land'
  return (
    <button type="button" {...areaHover(t, a)} className={`relative overflow-hidden px-2 py-1 pl-4! text-xs ${look?.className ?? plain(Boolean(on))} ${className}`} style={look?.style} onClick={onClick} disabled={disabled} title={title} aria-pressed={on} aria-label={`${label}${heldBy}, ${type}`}>
      {area && <span aria-hidden data-terrain={type} className="absolute inset-y-0 left-0 w-2 border-r border-neutral-950" style={{ background: areaTypeColour({ kind: area.kind, terrain: type }) }} />}
      {name ?? t.areaName(a)}
      {children}
    </button>
  )
}

/** A few words beside the name in an area's button; nothing when empty. */
export function AreaTag({ children, className = 'text-neutral-300', title }: { children?: ReactNode; className?: string; title?: string }) {
  return (
    <span title={title} className={`ml-1 inline-block rounded bg-neutral-800 px-1 text-[10px] font-normal tabular-nums empty:hidden ${className}`}>
      {children}
    </span>
  )
}
