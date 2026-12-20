// An area emptied mid-action shows as nobody's at once (../view/vacantAreas.ts; Lior, 19 Dec 2026).

import { describe, expect, it } from 'vitest'
import { clearVacantAreas } from '../engine/upkeep.ts'
import { contextFor } from '../rules.ts'
import { arrange, newGame, simplestMove, play } from '../testing.ts'
import { withVacantCleared } from '../view/vacantAreas.ts'

describe('withVacantCleared', () => {
  it('leaves a game with no emptied area as it is (same object)', () => {
    const s = newGame()
    expect(withVacantCleared(s.game)).toBe(s.game)
  })

  it('shows an emptied area exactly as the end of the action will leave it', () => {
    let s = newGame()
    for (let i = 0; i < 400 && !Object.values(s.game.areas).some((a) => a.capitalOf); i++) s = play(s, simplestMove(s)!)
    const capital = Object.keys(s.game.areas).find((id) => s.game.areas[id].capitalOf)!
    const emptied = arrange(s, (g) => {
      for (const u of Object.values(g.units)) if (u.area === capital) delete g.units[u.id]
      g.areas[capital].fort = true
    })
    const shown = withVacantCleared(emptied.game)
    const ctx = contextFor(emptied, null)
    clearVacantAreas(ctx)
    expect(shown.areas[capital]).toEqual(ctx.g.areas[capital])
    expect(shown.areas[capital].heldBy).toBeNull()
    const owner = emptied.game.areas[capital].capitalOf!
    expect(shown.empires[owner].capital).toBeNull()
    expect(emptied.game.areas[capital].heldBy).not.toBeNull()
  })
})
