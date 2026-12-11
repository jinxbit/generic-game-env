// An empire's limits as the Empires dock, the empire tooltip and the card
// tooltip show them (view/Limits.tsx): Barbarian from the card's 'no cities'
// icon (13.009) under the game's rules version, and the units it can't build —
// from the card, or for an empire on the map only what still holds.

import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { CE_ID_BASE } from '../data/cards/ce/index.ts'
import { cardById } from '../data/cards/index.ts'
import { contextFor } from '../rules.ts'
import { newGame, play } from '../testing.ts'
import { cardLimits, empireLimits } from '../view/Limits.tsx'

const ce = (n: number) => cardById(CE_ID_BASE + n)

describe('limits', () => {
  const s = newGame({ players: 2, seed: 3 })

  it('reads a card: Barbarian in every age or until an age, no cavalry / ships, a starting-age special', () => {
    expect(s.game.barbarianIcons).toBe(true)
    expect(cardLimits(s.game, ce(94)).barbarian).toBe('every age') // Early Finns
    expect(cardLimits(s.game, ce(14)).barbarian).toBe('until age 3') // Celts
    const what = (l: { cantBuild: { what: string }[] }) => l.cantBuild.map((c) => c.what)
    expect(what(cardLimits(s.game, ce(10)))).toEqual(['cavalry', 'ships'])
    expect(what(cardLimits(s.game, ce(52)))).toEqual(['cavalry in its starting age']) // Etruscans
    // Under rules version 2 the no-age icon made no Barbarian.
    const old = structuredClone(s.game)
    delete old.barbarianIcons
    expect(cardLimits(old, ce(94)).barbarian).toBeNull()
  })

  it('reads an empire on the map from what the engine plays', () => {
    let g = s
    for (let i = 0; i < 2000 && g.status === 'active' && !Object.keys(g.game.empires).length; i++) g = play(g, simplestMove(g, 3), i)
    g = structuredClone(g)
    const e = Object.values(g.game.empires)[0]
    e.cardId = CE_ID_BASE + 94
    e.noCavalry = true
    e.noShips = false
    const l = empireLimits(contextFor(g, null), e)
    expect(l.barbarian).toBe('every age')
    expect(l.cantBuild.map((c) => c.what)).toEqual(['cavalry'])
    e.noCavalry = false
    expect(empireLimits(contextFor(g, null), e).cantBuild).toEqual([])
  })
})
