// What the table shows for an area left with no units (Lior, 19 Dec 2026: a
// Plague emptied areas mid-Civilise and the map still showed them as the
// empire's). The rules already count such an area as nobody's (query.ts
// `controller`: control is units present, 06.001), but the engine clears what
// it held — owner, capital, fort, disorder, artefacts, leaders — only at the
// end of the action (engine/upkeep.ts clearVacantAreas, 02.014). The table
// shows it cleared at once, exactly as clearVacantAreas will leave it; the
// game state itself is untouched, so replay is unaffected. Returns the same
// object when no area needs it, so memos keyed on it hold.

import type { AreaState, Empire, GameData } from '../types.ts'

export function withVacantCleared(g: GameData): GameData {
  const occupied = new Set<string>()
  for (const k in g.units) occupied.add(g.units[k].area)
  const stale = (a: AreaState) => a.heldBy !== null || a.capitalOf !== null || a.fort || a.disordered || a.artefacts.length > 0
  const vacant = Object.keys(g.areas).filter((id) => !occupied.has(id) && stale(g.areas[id]))
  const leaders = Object.values(g.leaders).filter((l) => l.area && !occupied.has(l.area))
  if (!vacant.length && !leaders.length) return g
  const areas = { ...g.areas }
  const empires: Record<string, Empire> = { ...g.empires }
  for (const id of vacant) {
    const a = areas[id]
    if (a.capitalOf && empires[a.capitalOf]?.capital === id) empires[a.capitalOf] = { ...empires[a.capitalOf], capital: null }
    areas[id] = { ...a, heldBy: null, capitalOf: null, fort: false, disordered: false, artefacts: [] }
  }
  const keptLeaders = { ...g.leaders }
  for (const l of leaders) delete keptLeaders[l.id]
  return { ...g, areas, empires, leaders: keptLeaders }
}
