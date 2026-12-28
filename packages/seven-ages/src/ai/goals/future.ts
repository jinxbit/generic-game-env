// The fifth goal (Lior, 28 Dec 2026: "Without units and no income - the empire
// is useless ... at least this should be recognized", "more important than
// destiny, I would like the ai to realize the empire is done for").
//
// An empire is done for when it earns next to nothing at a Harvest, no scoring
// place is near or within its reach, and its income hardly feeds its units, so
// that it can't build itself out of it either. Attacks it could make are left out:
// in nine games they told the same empires apart. It is judged anew at every
// decision: one whose chances come back is played on with.
//
// The judgement itself is ../evaluate.ts `futures`, since what the empire's units
// and progress are worth hangs on it: they are there to win glory with later, and
// it won't. From that alone it follows that it takes the action no better empire
// wants, mostly a Destiny in search of a new one, and that it is given up once a
// card in hand can start another (../player.ts `outlook`).

import type { Ctx } from '../../engine/context.ts'
import { ix } from '../../engine/query.ts'
import type { AreaId, Empire } from '../../types.ts'
import type { Future } from '../evaluate.ts'
import { WEIGHTS } from '../weights.ts'
import type { Finding, Goal } from './goal.ts'

const tenth = (x: number) => String(Math.round(10 * x) / 10 || 0)

/** Why it is done for, in short. */
export const doneForText = (e: Empire): string => `${e.name}: done for. It earns next to nothing, nothing it could reach would change that, and its income hardly feeds its units.`

function findingOf(ctx: Ctx, e: Empire, f: Future): Finding {
  const m = ix(ctx)
  const held: AreaId[] = Object.keys(ctx.g.areas).filter((a) => ctx.g.areas[a].heldBy === e.id)
  const disorder = held.filter((a) => ctx.g.areas[a].disordered).map((a) => m.area.get(a)!.name)
  return {
    empireId: e.id,
    verdict: 'doneFor',
    stake: 0,
    reasons: [
      {
        text: doneForText(e),
        parts: [
          { label: 'Earns', value: 0, shown: tenth(f.rate), sum: 'glory at a Harvest, by the places it holds now' },
          { label: 'Near', value: 0, shown: tenth(f.near), sum: 'for scoring places it is a step or two short of' },
          { label: 'In reach', value: 0, shown: tenth(f.reach), sum: 'for free areas its units could take' },
          { label: 'Income', value: 0, shown: `$${tenth(f.income)}`, sum: `a turn, to feed ${f.units} unit${f.units === 1 ? '' : 's'}${disorder.length ? `; ${disorder.join(', ')} in disorder` : ''}` },
        ],
        areas: held,
      },
    ],
  }
}

export const future: Goal = {
  id: 'future',
  name: 'Future',
  question: 'Can this empire still win glory, or is it done for?',
  stake: 'glory at stake',
  verdicts: [
    {
      id: 'doneFor',
      label: 'Done for',
      tone: 'alarm',
      means: `It earns less than ${WEIGHTS.doneFor} glory at a Harvest, all that is near or in its reach counted in, and its income hardly feeds its units. It gets only actions no other empire has a use for, and makes way for a new one once a card can start it. Judged anew every turn.`,
    },
  ],
  assess(ctx, _me, ev) {
    return {
      findings: [...ev.futures].filter(([, f]) => f.doneFor).map(([id, f]) => findingOf(ctx, ctx.g.empires[id], f)),
      // What follows is in what the empire's own units and progress count for (../evaluate.ts).
      worth: () => 0,
    }
  },
}
