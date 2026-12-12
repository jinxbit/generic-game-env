// Whether an empire sits in a Dark age (10.002: the shaded spaces of the
// progress track, data/progress.ts isDark), shown on its card in the Empires
// dock and in its tooltip (./table/EmpireTip.tsx). It reads the same facts
// Free progress does (engine/turn.ts): this turn's Fundamentalism puts every
// empire in a dark age, and a Scientist, Eureka! or Enlightenment lets a dark
// empire progress anyway — so the badge says whether the dark age bites now.

import { isDark } from '../data/progress.ts'
import { leaderTypeCount } from '../engine/query.ts'
import type { Ctx } from '../engine/context.ts'
import type { Empire } from '../types.ts'

export interface DarkAge {
  /** On a dark space, or everyone is dark this turn (Fundamentalism). */
  dark: boolean
  /** Why it doesn't hold the empire back this turn, if it doesn't. */
  lifted: string | null
  /** One line: what the dark age does to this empire. */
  text: string
}

export function darkAgeOf(ctx: Ctx, e: Empire): DarkAge {
  const g = ctx.g
  const mods = g.progressMods?.turn === g.turn ? g.progressMods : null
  const onSpace = isDark(e.level)
  const dark = onSpace || Boolean(mods?.dark)
  if (!dark) return { dark, lifted: null, text: '' }
  const lifted = mods?.eureka?.includes(e.id) ? 'Eureka!' : mods?.light ? 'Enlightenment' : leaderTypeCount(ctx, e.id, 'scientist') > 0 ? 'its Scientist' : null
  const why = onSpace ? `Level ${e.level} is a Dark age space` : 'Fundamentalism: every empire is in a dark age this turn'
  const blue = ctx.opts.artefactEffects ? ' A blue artefact needs a Scientist, in the Scientist’s area (08.023).' : ''
  const text = lifted ? `${why}, but ${lifted} lets it progress at Free progress.${blue}` : `${why}: no Free progress without a Scientist (10.002).${blue}`
  return { dark, lifted, text }
}

/** A small "Dark age" tag; dimmed when a Scientist or a card lifts it this turn. Its title explains. */
export function DarkAgeBadge({ dark, className = '' }: { dark: DarkAge; className?: string }) {
  if (!dark.dark) return null
  return (
    <span className={`shrink-0 rounded px-1 text-[10px] font-semibold ${dark.lifted ? 'bg-violet-950 text-violet-300/70' : 'bg-violet-800 text-violet-50'} ${className}`} title={dark.text}>
      ☾ Dark age{dark.lifted ? ' (lifted)' : ''}
    </span>
  )
}
