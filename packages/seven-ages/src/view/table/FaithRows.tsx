// The empires a Heresy could go on, a row per religion (Lior, 30 Dec 2026):
// its vote takes levels from every empire of the faith (engine/turn.ts
// `heresyEmpires`), so the choice is really which religion to split. Each
// row's heading also names the player's own faithful, which would share the
// loss: they are listed apart, folded (./EmpireSides.tsx).

import type { ReactNode } from 'react'
import type { Ctx } from '../../engine/context.ts'
import { dominantReligion } from '../../engine/query.ts'
import { heresyEmpires } from '../../engine/turn.ts'
import type { Empire, PlayerId, Religion } from '../../types.ts'
import { religionName } from '../MapPieces.tsx'
import { RELIGION_COLOUR } from '../religionColours.ts'
import { Disc } from './Religions.tsx'

/** `of`: one side's empires, those that can take it first; empires with no religion come last. */
export function FaithRows({ ctx, me, of, button }: { ctx: Ctx; me: PlayerId | null; of: Empire[]; button: (x: Empire) => ReactNode }) {
  const faiths: (Religion | null)[] = [...(Object.keys(RELIGION_COLOUR) as Religion[]), null]
  return faiths.map((faith) => {
    const row = of.filter((x) => dominantReligion(ctx, x) === faith)
    if (!row.length) return null
    const name = faith ? religionName(faith) : 'No religion'
    const mine = faith && row[0].owner !== me ? heresyEmpires(ctx, row[0]).filter((x) => x.owner === me) : []
    return (
      <div key={faith ?? 'none'} role="group" aria-label={name} className="flex w-full flex-wrap items-center gap-1.5">
        <span className="flex w-full items-center gap-1.5 text-xs text-neutral-200">
          {faith && <Disc religion={faith} />}
          <span>
            {name}
            {mine.length > 0 && <span className="text-neutral-400"> · also your {mine.map((x) => x.name).join(', ')}</span>}
          </span>
        </span>
        {row.map(button)}
      </div>
    )
  })
}
