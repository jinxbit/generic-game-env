// How many units of a kind sit as a badge on the unit icon itself, not as
// text beside it (Lior 2026-12-20: "put the number of units badge on the unit itself").

import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { stackChips } from '../view/grid/GridMap.tsx'
import { UnitIcon } from '../view/unitIcons.tsx'
import type { GameData, Unit } from '../types.ts'

describe('unit count badge', () => {
  it('draws the count on the icon only when there is more than one', () => {
    const { container } = render(
      <svg>
        <UnitIcon type="spear" x={0} y={0} size={14} fill="#f00" ink="#fff" count={3} />
        <UnitIcon type="sword" x={20} y={0} size={14} fill="#f00" ink="#fff" count={1} />
      </svg>,
    )
    const badges = container.querySelectorAll('[data-unit-count]')
    expect(badges.length).toBe(1)
    expect(badges[0].closest('[data-unit-icon]')?.getAttribute('data-unit-icon')).toBe('spear')
    expect(badges[0].textContent).toBe('3')
  })

  it('gives an own stack\'s Contents chips the count as a badge, not trailing text', () => {
    const unit = (id: string, type: string) => ({ id, type, empireId: 'e1', area: 'a1' }) as unknown as Unit
    const chips = stackChips({ units: {} } as unknown as GameData, 'a1', { empireId: 'e1', colour: '#f00', name: 'Babylon', units: [unit('u1', 'spear'), unit('u2', 'spear'), unit('u3', 'sword')], leaders: [], mine: true })
    const spear = chips.find((c) => c.icon === 'spear')!
    const sword = chips.find((c) => c.icon === 'sword')!
    expect(spear.count).toBe(2)
    expect(spear.after).toBeUndefined()
    expect(sword.count).toBeUndefined()
  })

  it("draws someone else's stack as a pile: the top counter with how many more are under it", () => {
    const unit = (id: string, type: string) => ({ id, type, empireId: 'e1', area: 'a1' }) as unknown as Unit
    const chips = stackChips({ units: {} } as unknown as GameData, 'a1', { empireId: 'e1', colour: '#f00', name: 'Babylon', units: [unit('u1', 'spear'), unit('u2', 'spear'), unit('u3', 'sword')], leaders: [], mine: false })
    expect(chips).toHaveLength(1)
    expect(chips[0]).toMatchObject({ icon: 'spear', more: 2, title: 'Spear, 2 more under it' })
    const { container } = render(
      <svg>
        <UnitIcon type="spear" x={0} y={0} size={14} fill="#f00" ink="#fff" more={2} />
      </svg>,
    )
    expect(container.querySelector('[data-units-more]')?.textContent).toBe('+2')
    expect(container.querySelector('[data-unit-count]')).toBeNull()
  })
})
