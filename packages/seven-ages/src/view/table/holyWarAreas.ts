// Where the Defender of the faith may declare a holy war in the Civilise being
// planned: the Orders list these areas (./CivilisePlanner.tsx HolyWarPicker)
// and the map marks them (./MapTable.tsx), until one is picked, a religion is
// adopted instead (08.034) or the player passes (Table.holyWarPassed).

import type { AreaId } from '../../types.ts'
import type { Table } from './context.ts'

/** The areas the rules would take a holy war in, after the plan so far (the plan keeps its answers, so asking again is cheap). */
export function holyWarAreas(t: Table): AreaId[] {
  const plan = t.civilising
  const s = plan?.preview.game.step
  if (!plan || s?.kind !== 'civilise' || !s.empireId || s.favour) return []
  const g = plan.preview.game
  const me = s.empireId
  if (!g.empires[me]?.defenderOfFaith) return []
  const held = g.map.areas.filter((a) => {
    const by = g.areas[a.id]?.heldBy
    return a.kind === 'land' && by && by !== 'kingdom' && by !== me
  })
  return held.map((a) => a.id).filter((area) => !plan.check({ type: 'PLACE_HOLY_WAR', area }))
}

/** Those the map marks: none once passed. */
export const holyWarMarks = (t: Table): AreaId[] => (t.holyWarPassed ? [] : holyWarAreas(t))
