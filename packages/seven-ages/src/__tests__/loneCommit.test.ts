// Rules version 23 (Lior, 21 Dec 2026; RULES.md AMBIG-35): in a conflict, a
// side with one unit left to commit and nothing else to choose commits it
// automatically instead of being asked.

import { describe, expect, it } from 'vitest'
import { CASES, buildCase } from '../../ux/playtestCases.ts'
import { simplestMove } from '../bots.ts'
import type { GameState } from '../rules.ts'
import { arrange, play, scenarioGame } from '../testing.ts'
import type { Conflict, GameAction, GameData } from '../types.ts'

function conflictOf(s: GameState): Conflict | null {
  const st = s.game.step
  return st.kind === 'conflicts' && st.conflict ? st.conflict : null
}

/** The first commit step the scenario reaches, with the state and action just before it. */
function firstCommit(): { before: GameState; action: GameAction; at: GameState } | null {
  for (let seed = 1; seed <= 6; seed++) {
    let s = scenarioGame('conflict', { players: 2 })
    for (let i = 0; i < 400 && s.status === 'active'; i++) {
      const action = simplestMove(s, seed)
      const next = play(s, action, seed * 1000 + i)
      if (conflictOf(next)?.sub === 'commit') return { before: s, action, at: next }
      s = next
    }
  }
  return null
}

/** Leaves `keep` of each side's units in the conflict area; the rest leave the map. */
function thin(game: GameData, area: string, empires: string[], keep: number): void {
  for (const empireId of empires) {
    const there = Object.values(game.units).filter((u) => u.area === area && u.empireId === empireId)
    for (const u of there.slice(keep)) delete game.units[u.id]
    for (const u of there.slice(0, keep)) delete u.aboard
  }
  for (const [id, l] of Object.entries(game.leaders)) if (l.area === area) delete game.leaders[id]
}

describe('a lone last unit is committed automatically (rules version 23)', () => {
  const found = firstCommit()

  it('commits the other side’s only unit as soon as the first side has committed', () => {
    expect(found, 'the scenario reaches a commit').not.toBeNull()
    const c = conflictOf(found!.at)!
    expect(c.active.ready || c.defender.ready).toBe(false)
    const s = arrange(found!.at, (game) => thin(game, c.area, [c.defender.empireId], 1))
    const mine = Object.values(s.game.units).filter((u) => u.area === c.area && u.empireId === c.active.empireId && !u.aboard)
    const after = play(s, { type: 'COMMIT', playerId: c.active.player, prompt: c.prompt, unitIds: mine.slice(0, 1).map((u) => u.id), tactician: false })
    expect(after.game.lastEvents.some((t) => /commits its only unit left, .* \(committed automatically\)/.test(t))).toBe(true)
    // The round was fought: the commit step it was in is over.
    expect(conflictOf(after)?.prompt === c.prompt && conflictOf(after)?.sub === 'commit').toBe(false)
  })

  it('commits both sides’ only units when the commit step opens', () => {
    expect(found).not.toBeNull()
    const c = conflictOf(found!.at)!
    const s = arrange(found!.before, (game) => thin(game, c.area, [c.active.empireId, c.defender.empireId], 1))
    const after = play(s, found!.action)
    expect(after.game.lastEvents.filter((t) => /\(committed automatically\)/.test(t)).length).toBe(2)
    expect(conflictOf(after)?.sub === 'commit' && conflictOf(after)?.prompt === c.prompt).toBe(false)
  })

  it('still asks in a game without it (started before rules version 23)', () => {
    expect(found).not.toBeNull()
    const c = conflictOf(found!.at)!
    const s = arrange(found!.before, (game) => {
      thin(game, c.area, [c.active.empireId, c.defender.empireId], 1)
      delete game.loneCommit
    })
    const after = play(s, found!.action)
    expect(conflictOf(after)?.sub).toBe('commit')
    expect(conflictOf(after)!.active.ready || conflictOf(after)!.defender.ready).toBe(false)
  })

  it('asks when there is more than one unit to choose from', () => {
    expect(found).not.toBeNull()
    const c = conflictOf(found!.at)!
    const units = (empireId: string) => Object.values(found!.at.game.units).filter((u) => u.area === c.area && u.empireId === empireId).length
    expect(units(c.active.empireId) > 1 && units(c.defender.empireId) > 1, 'both sides have several units').toBe(true)
    expect(c.active.ready || c.defender.ready).toBe(false)
  })
  it('G9: a neutral kingdom with one spear is never asked to commit', () => {
    const built = buildCase(CASES.find((x) => x.id === 'G9')!)
    expect(built.problem).toBeNull()
    let s = built.genesis
    // Retreat offers and card picks as the bots answer them, until the Romans are asked to commit.
    for (let i = 0; i < 20 && conflictOf(s)?.sub !== 'commit'; i++) s = play(s, simplestMove(s, 1), 100 + i)
    const c = conflictOf(s)!
    expect(c.area).toBe('gaul')
    expect(c.defender.empireId).toBe('kingdom')
    // The kingdom committed its spear as the step opened; only the Romans are asked.
    expect(c.defender.ready).toBe(true)
    expect(c.active.ready).toBe(false)
    expect(s.pendingPlayerIds).toEqual([c.active.player])
    expect(s.game.lastEvents).toContain('The kingdom commits its only unit left, a Spear, in Gaul (committed automatically).')
    const romans = Object.values(s.game.units).filter((u) => u.area === 'gaul' && u.empireId === c.active.empireId && !u.aboard)
    const after = play(s, { type: 'COMMIT', playerId: c.active.player, prompt: c.prompt, unitIds: romans.map((u) => u.id), tactician: false })
    expect(conflictOf(after)?.sub === 'commit' && conflictOf(after)?.prompt === c.prompt).toBe(false)
  })
})
