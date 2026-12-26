// The card of whatever is hovered: an area (./areaHover.ts), an empire
// (./EmpireTip.tsx), a card (./CardTip.tsx) or an ambition (./AmbitionTip.tsx),
// next to the pointer (../tooltip.tsx). MapTable shows the table's.
//
// Popups nest (Lior, 26 Dec 2026: "When a pop up is open, allow long holding a
// section of it for a nested pop up"): each card is given the table with
// hover state of its own, so what is held in it (../longPress.tsx) opens over
// it instead of taking its place, to any depth.

import { useState, type ReactNode } from 'react'
import type { AreaId } from '../../types.ts'
import { Tooltip } from '../tooltip.tsx'
import { AmbitionTipCard } from './AmbitionTip.tsx'
import { CardTipCard } from './CardTip.tsx'
import type { Table } from './context.ts'
import { EmpireTipCard } from './EmpireTip.tsx'
import { HoverCard } from './HoverCard.tsx'

export function PeekTips({ t }: { t: Table }) {
  const { peek, empirePeek, cardPeek, ambitionPeek } = t
  if (peek)
    return (
      <Tooltip x={peek.x} y={peek.y} anchor={peek.anchor} onGone={() => t.setPeek(null)}>
        <Nested t={t}>{(inner) => <HoverCard t={inner} area={peek.area} />}</Nested>
      </Tooltip>
    )
  if (empirePeek)
    return (
      <Tooltip x={empirePeek.x} y={empirePeek.y} anchor={empirePeek.anchor} onGone={() => t.setEmpirePeek(null)}>
        <Nested t={t}>{(inner) => <EmpireTipCard t={inner} peek={empirePeek} />}</Nested>
      </Tooltip>
    )
  if (cardPeek)
    return (
      <Tooltip x={cardPeek.x} y={cardPeek.y} anchor={cardPeek.anchor} onGone={() => t.setCardPeek(null)}>
        <Nested t={t}>{(inner) => <CardTipCard t={inner} id={cardPeek.card} />}</Nested>
      </Tooltip>
    )
  if (ambitionPeek)
    return (
      <Tooltip x={ambitionPeek.x} y={ambitionPeek.y} anchor={ambitionPeek.anchor} onGone={() => t.setAmbitionPeek(null)}>
        <Nested t={t}>{(inner) => <AmbitionTipCard t={inner} peek={ambitionPeek} />}</Nested>
      </Tooltip>
    )
  return null
}

/** An area's details in a panel or a preview. A past moment's (the History map) opens its popups on that moment, not on the table's present. */
export function AreaDetails({ t, area }: { t: Table; area: AreaId }) {
  return t.past ? <Nested t={t}>{(inner) => <HoverCard t={inner} area={area} inline />}</Nested> : <HoverCard t={t} area={area} inline />
}

/** A popup's card, with the hover state for the popups opened from it, and those popups. */
function Nested({ t, children }: { t: Table; children: (inner: Table) => ReactNode }) {
  const [peek, setPeek] = useState<Table['peek']>(null)
  const [empirePeek, setEmpirePeek] = useState<Table['empirePeek']>(null)
  const [cardPeek, setCardPeek] = useState<Table['cardPeek']>(null)
  const [ambitionPeek, setAmbitionPeek] = useState<Table['ambitionPeek']>(null)
  const inner: Table = { ...t, peek, setPeek, empirePeek, setEmpirePeek, cardPeek, setCardPeek, ambitionPeek, setAmbitionPeek }
  return (
    <>
      {children(inner)}
      <PeekTips t={inner} />
    </>
  )
}
