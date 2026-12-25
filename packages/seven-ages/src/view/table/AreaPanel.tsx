// The Area panel: the details of the area selected last, kept on show until
// another is selected (Lior, 25 Dec 2026). It is the hover card's content
// (./HoverCard.tsx) in a panel, so it stays readable while the pointer is
// elsewhere, and the area can lose its selection (a second click, a plan
// sent) without it going blank. Read afresh each time, so it follows the
// game, and a plan being made, like the hover card does.
//
// "Selected" is any click on the map, the ~ search, or an area opened from
// another panel (`Table.lastArea`, set in ./MapTable.tsx).

import type { Table } from './context.ts'
import { HoverCard } from './HoverCard.tsx'

/** `shown`: the table whose areas are read, the past one on the History map. */
export function AreaPanel({ t, shown = t }: { t: Table; shown?: Table }) {
  const area = t.lastArea
  if (!area) return <p className="text-xs text-neutral-500">Select an area on the map to see its details here.</p>
  return (
    <section aria-label="Area details" className="flex flex-col gap-2 text-xs">
      <HoverCard t={shown} area={area} inline />
      <button type="button" data-key-role="info" onClick={() => t.showAreas([area])} className="self-start rounded border border-neutral-700 px-2 py-0.5 text-neutral-300 hover:bg-neutral-800" title={`Move the map to ${t.areaName(area)}`}>
        Show on the map
      </button>
    </section>
  )
}
