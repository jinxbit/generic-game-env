// The empires a card could go on, the player's own apart from the other
// players', on the side it is likely meant for: their own for something good,
// the others' for something harmful. The other side is hardly ever picked, so
// it is folded (Lior, 24 Dec 2026), its line saying how many are in it. With
// nothing on the likely side there is nothing to fold it behind, and it is
// simply listed. Used for artefacts (./CivilisePlanner.tsx: red ones are the
// harmful ones) and events (./EventPicker.tsx, sorted in ../eventSides.ts).

import type { ReactNode } from 'react'
import type { Empire } from '../../types.ts'
import type { Table } from './context.ts'

/** `can`: whether the empire can take it (those come first, and are counted on the folded line); left out when every empire listed can. `rows`: how a side lays out its empires, if not as one row of buttons (Heresy: by religion, ./FaithRows.tsx). */
export function EmpireSides({ t, empires, harmful, can, button, rows = (of) => of.map(button) }: { t: Table; empires: Empire[]; harmful: boolean; can?: (x: Empire) => boolean; button: (x: Empire) => ReactNode; rows?: (of: Empire[]) => ReactNode }) {
  const mine = { label: 'Your empires', of: empires.filter((x) => x.owner === t.me) }
  const theirs = { label: 'Other players’ empires', of: empires.filter((x) => x.owner !== t.me) }
  const [likely, unlikely] = harmful ? [theirs, mine] : [mine, theirs]
  const row = (of: Empire[]) => rows(can ? [...of.filter(can), ...of.filter((x) => !can(x))] : of)
  const plain = ({ label, of }: typeof mine) => (
    <div role="group" aria-label={label} className="flex w-full flex-wrap items-center gap-1.5">
      <span className="w-full text-[11px] text-neutral-400">{label}</span>
      {row(of)}
    </div>
  )
  if (!likely.of.length) return unlikely.of.length ? plain(unlikely) : null
  return (
    <>
      {plain(likely)}
      {unlikely.of.length > 0 && (
        <details className="w-full">
          <summary className="cursor-pointer py-1 text-[11px] text-neutral-400 hover:text-neutral-200">
            {unlikely.label} · {can ? `${unlikely.of.filter(can).length || 'none'} can take it` : unlikely.of.length}
          </summary>
          <div role="group" aria-label={unlikely.label} className="flex flex-wrap items-center gap-1.5 pt-1">
            {row(unlikely.of)}
          </div>
        </details>
      )}
    </>
  )
}
