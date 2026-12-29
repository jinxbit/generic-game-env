// A card's start conditions, as one headed block of rows: the ages it may start
// in (with the special ones and their conditions), where, its set-up number and
// its money, and for a card in hand whether it could start now. The opened hand
// card (./table/HandTray.tsx), the card tooltip (./table/CardTip.tsx) and the
// card details of an empire on the map (./table/EmpireCardDetails.tsx) all show
// this block (Lior, 29 Dec 2026: the start conditions were "missing from the
// empire information on the card / pop up": the opened hand card had none, and
// the others spread them over unlabelled lines, without a word on where a card
// with a start rule starts). The wording is ./startConditionsText.ts.

import type { ReactNode } from 'react'
import { startAge } from '../engine/start.ts'
import type { Ctx } from '../engine/context.ts'
import type { Card, GameData } from '../types.ts'
import { agesText } from './agesText.ts'
import { conditionalStarts, onlyIfText, setupSentence, startAreasText, startMoneyText } from './startConditionsText.ts'

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[3.25rem_1fr] gap-1">
      <span className="text-neutral-500">{label}</span>
      <span className="min-w-0">{children}</span>
    </div>
  )
}

const ages = (list: number[]) => `age${list.length === 1 ? '' : 's'} ${agesText(list)}`

/** `now`: also whether the card could start now, for one that isn't on the map yet. */
export function StartConditions({ g, card, now, note, className = '' }: { g: GameData; card: Card; now?: Ctx; /** A line under the areas, such as where they show. */ note?: string; className?: string }) {
  const e = card.empire
  const nameOf = (id: string) => {
    const a = g.map.areas.find((x) => x.id === id)
    return a ? `${a.name} (${a.grid})` : id
  }
  const onlyIf = onlyIfText(e, nameOf)
  const where = startAreasText(e, nameOf)
  let start: ReturnType<typeof startAge> | null = null
  if (now) {
    try {
      start = startAge(now, card)
    } catch {
      start = null
    }
  }
  return (
    <section className={`flex flex-col gap-0.5 text-neutral-300 ${className}`} aria-label={`Start conditions of ${e.name}`}>
      <div className="font-semibold text-amber-200">Start conditions</div>
      <Row label="Ages">
        {e.ages.length > 0 && agesText(e.ages)}
        {onlyIf ? `, ${onlyIf}` : ''}
        {conditionalStarts(e, nameOf).map((x, i) => (
          <span key={i} className="block text-amber-200/80">
            also {ages(x.ages)} {x.when}
          </span>
        ))}
        {(e.startConditions || e.startAreaAges) && !g.lateSpecials ? <span className="block text-neutral-500">The condition is printed only: this game's rules version doesn't apply it.</span> : null}
      </Row>
      <Row label="Where">
        {where || 'no fixed area'}
        {note && <span className="block text-neutral-500">{note}</span>}
      </Row>
      <Row label="Set-up">{setupSentence(e)}</Row>
      <Row label="Money">{startMoneyText(e)}</Row>
      {start && <Row label="Now">{'age' in start ? <span className="text-emerald-300">could start in age {start.age}, level {start.level}</span> : <span className="text-neutral-400">{start.problem}</span>}</Row>}
    </section>
  )
}
