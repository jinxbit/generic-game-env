// An empire card's special, clause by clause, marked with what the engine
// runs: ✓ in force, ◐ partly (the title says which part doesn't), and plain
// for text the players apply themselves. In a game started under rules
// version 1 nothing is in force, and it says so. Cards outside the CE set
// keep their special as plain text.

import { cardSpecialClauses } from '../data/cards/ce/specialFamilies.ts'
import type { Card } from '../types.ts'

const MARK = { active: '✓', partial: '◐', text: '·' } as const

export function SpecialText({ card, on, rules, compact }: { card: Card; on: boolean; /** The game's rules version for the specials (`specialsRules`); absent = the latest. */ rules?: number; compact?: boolean }) {
  const ce = cardSpecialClauses(card.id, rules)
  if (!ce) return card.empire.specialText ? <span>{card.empire.specialText}</span> : null
  return (
    <span className={`flex flex-col ${compact ? 'gap-0' : 'gap-0.5'}`} data-testid="special-text">
      {ce.clauses.map((cl, i) => {
        const status = on ? cl.status : 'text'
        const tone = status === 'active' ? 'text-emerald-300' : status === 'partial' ? 'text-amber-300' : 'text-neutral-400'
        const why = !on ? 'Rules version 1: this game plays the special as text.' : status === 'active' ? 'In force: the rules apply it.' : status === 'partial' ? `Partly in force: ${cl.note ?? ''}` : 'Text only: apply it yourselves.'
        return (
          <span key={i} className={tone} title={why} data-status={status}>
            <span aria-hidden className="mr-1 inline-block w-3">{MARK[status]}</span>
            {cl.text}
          </span>
        )
      })}
      {!on && !compact && <span className="text-[10px] text-neutral-500">This game started under rules version 1: specials are text only.</span>}
    </span>
  )
}

/** Which rules version's specials a game plays, for SpecialText: 10, 8, or earlier (7). */
export function specialsRules(g: { moreSpecials?: boolean; lateSpecials?: boolean }): number {
  return g.lateSpecials ? 10 : g.moreSpecials ? 8 : 7
}

/** The CE card's notes other than its special (conditional ages, odd set-ups, printed start rules). */
export function notesBesidesSpecial(card: Card): string {
  const ce = cardSpecialClauses(card.id)
  const text = card.empire.specialText ?? ''
  return ce ? text.replace(ce.special, '').replace(/\s+/g, ' ').trim() : ''
}
