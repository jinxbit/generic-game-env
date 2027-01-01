// Whether an empire sits in a Dark age (10.002: the shaded spaces of the
// progress track, data/progress.ts isDark), shown on its card in the Empires
// dock and in its tooltip (./table/EmpireTip.tsx). It reads the same facts
// Free progress does (engine/turn.ts): this turn's Fundamentalism puts every
// empire in a dark age, and a Scientist, Eureka! or Enlightenment lets a dark
// empire progress anyway — so the badge says whether the dark age bites now.
// On the Progress track (./table/ProgressTrack.tsx) an empire's counter carries
// a struck-out moon while its dark age is lifted (Lior, 1 Jan 2027: "Mark on
// the empire tokens that the empire dark age is lifted").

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

/** A struck-out moon on a dark disc: this empire's dark age is lifted. Drawn, as it must read at some 10px. */
export function DarkAgeLiftedIcon({ size, className = '' }: { size: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" aria-hidden="true" className={className} data-dark-age-lifted>
      <circle cx="6" cy="6" r="5.6" fill="#2e1065" stroke="#fff" strokeWidth="0.8" />
      <path d="M7 1.9A4.2 4.2 0 1 0 10.1 7.9 4 4 0 0 1 7 1.9Z" fill="#ede9fe" />
      <path d="M2.2 2.9 9.1 9.8" stroke="#2e1065" strokeWidth="2.4" />
      <path d="M2.4 2.4 9.6 9.6" stroke="#fbbf24" strokeWidth="1.1" strokeLinecap="round" />
    </svg>
  )
}
