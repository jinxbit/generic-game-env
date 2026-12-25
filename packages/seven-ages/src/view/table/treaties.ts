// Who a Peace treaty was signed with (Lior, 25 Dec 2026: "Show with whom the
// peace treaty was signed"). Its marker (`AreaState.artefacts`) only says whose
// it is; the two sides are in `GameData.peaceTreaties`, read here from one
// side: the area hover card (./HoverCard.tsx) and the empire card's artefacts
// (./EmpiresPanel.tsx) name the other.

import type { AreaId, EmpireId, GameData } from '../../types.ts'

export interface TreatySide {
  empire: EmpireId
  area: AreaId
  /** The other side: its empire, and the area it signed in. */
  other: EmpireId
  otherArea: AreaId
}

/** Every treaty in force from each of its two sides. */
const sides = (g: GameData): TreatySide[] =>
  g.peaceTreaties.flatMap((t) => [
    { empire: t.a, area: t.areaA, other: t.b, otherArea: t.areaB },
    { empire: t.b, area: t.areaB, other: t.a, otherArea: t.areaA },
  ])

/**
 * The treaty the empire's `nth` Peace treaty marker in the area stands for
 * (two can share an area with an Artist there). None for a marker whose
 * treaty is over, which stayed on the map before rules version 36.
 */
export function treatyOf(g: GameData, area: AreaId, empire: EmpireId, nth = 0): TreatySide | undefined {
  return sides(g).filter((s) => s.area === area && s.empire === empire)[nth]
}

/** Treaties whose side has no marker on the map: the second empire's, before rules version 37. */
export function unmarkedTreaties(g: GameData): TreatySide[] {
  const marked = (s: TreatySide) => g.areas[s.area]?.artefacts.some((x) => x.id === 'peaceTreaty' && x.empireId === s.empire)
  return sides(g).filter((s) => !marked(s))
}
