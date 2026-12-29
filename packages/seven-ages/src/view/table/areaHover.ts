// Every button or row in the panels that names an area (where to build, a
// capital, a leader's place, a retreat, a power's target, a plan item, an
// empire card's areas…) behaves the same, by spreading these props on it:
//  - hovering it lights the area on the map and shows the area's hover card
//    at the cursor (Shift keeps it shut, ../tooltip.tsx) — MapTable draws it;
//  - a right-click glides the map to the area without choosing it;
//  - a left-click does what the button does.

import type { MouseEvent } from 'react'
import type { AreaId } from '../../types.ts'
import type { Table } from './context.ts'

export function areaHover(t: Pick<Table, 'setPeek' | 'centre'>, area: AreaId | null | undefined) {
  if (!area) return {}
  return {
    onMouseMove: (e: MouseEvent) => t.setPeek({ area, x: e.clientX, y: e.clientY, anchor: e.currentTarget }),
    onMouseLeave: () => t.setPeek(null),
    onMouseDown: (e: MouseEvent) => {
      if (e.button === 0) t.setPeek(null)
    },
    onContextMenu: (e: MouseEvent) => {
      e.preventDefault()
      t.centre(area)
    },
  }
}
