// Who a Peace treaty was signed with (Lior, 25 Dec 2026: "Show with whom the
// peace treaty was signed"). Its marker (`AreaState.artefacts`) only says whose
// it is; the two sides are in `GameData.peaceTreaties`, read here from one
// side: the area hover card (./HoverCard.tsx) and the empire card's artefacts
// (./ArtefactLine.tsx) name the other.

import type { AreaId, EmpireId, GameData } from '../../types.ts'

export interface TreatySide {
  empire: EmpireId
  area: AreaId
  /** The other side: its empire, and the area it signed in. */
  other: EmpireId
  otherArea: AreaId
}

/** The first empire's side of every treaty in force: its marker is always on the map. */
const firstSides = (g: GameData): TreatySide[] => g.peaceTreaties.map((t) => ({ empire: t.a, area: t.areaA, other: t.b, otherArea: t.areaB }))

/** The second empire's side, which has a marker from rules version 37 on (`GameData.printedTreaty`). */
const secondSides = (g: GameData): TreatySide[] => g.peaceTreaties.map((t) => ({ empire: t.b, area: t.areaB, other: t.a, otherArea: t.areaA }))

/**
 * The treaty the empire's `nth` Peace treaty marker in the area stands for
 * (two can share an area with an Artist there). None for a marker whose
 * treaty is over, which stayed on the map before rules version 36.
 */
export function treatyOf(g: GameData, area: AreaId, empire: EmpireId, nth = 0): TreatySide | undefined {
  return [...firstSides(g), ...(g.printedTreaty ? secondSides(g) : [])].filter((s) => s.area === area && s.empire === empire)[nth]
}

/** The sides without a marker on the map: every second empire's, before rules version 37. */
export const unmarkedTreaties = (g: GameData): TreatySide[] => (g.printedTreaty ? [] : secondSides(g))
