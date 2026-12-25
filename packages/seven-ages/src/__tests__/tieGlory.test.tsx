// Glory an empire takes only by a tie-breaker (11.005): level with another
// empire in a category, it has more Philosophers, or as many and its player
// sits earlier from the First player. The empire card shows it differently
// (view/Ambitions.tsx): half-filled dots, a tag for the
// tie-breaker, and the words "by Philosophers" or "by turn order". Glory it
// misses the same way has struck-through dots and "lost by turn order".

import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CE_CARDS } from '../data/cards/ce/index.ts'
import type { Ctx } from '../engine/context.ts'
import { ambitionStanding } from '../engine/harvest.ts'
import { contextFor } from '../rules.ts'
import { newGame } from '../testing.ts'
import type { Empire, GloryCategory } from '../types.ts'
import { Ambitions } from '../view/Ambitions.tsx'

const MONEY: GloryCategory = { kind: 'money', n: 2 }

function world(empires: [id: string, owner: string, money: number][]): Ctx {
  const ctx = contextFor(newGame({ players: 3, options: { map: 'ce', cardSets: ['ce'] } }), null)
  ctx.g.empires = {}
  ctx.g.firstPlayer = 'p1'
  for (const [id, owner, money] of empires) {
    ctx.g.empires[id] = {
      id, cardId: CE_CARDS[0].id, owner, counterSet: 'red-dark', name: id, level: 1, money,
      capital: null, homeland: null, elites: 0, cardArtefacts: [], plusGo: 0, plusGoUsedTurn: 0,
      noCavalry: false, noShips: false, usedWildTurn: 0, tradedTurn: 0, startedTurn: 0, startAge: 1, lostAreaTurn: 0,
      defendedAgainst: [], renouncedReligions: [], passed49At: null,
    } as Empire
  }
  return ctx
}
const standing = (ctx: Ctx, id: string) => ambitionStanding(ctx, ctx.g.empires[id], MONEY)

function philosopher(ctx: Ctx, empireId: string): void {
  ctx.g.leaders[`ph-${empireId}`] = { id: `ph-${empireId}`, counter: 'Ph', name: 'Philosopher', types: ['philosopher'], named: false, empireId, area: 'greece' }
}

describe('glory by a tie-breaker', () => {
  it('is what the earlier player would lose behind the empires it is level with', () => {
    const ctx = world([['a', 'p1', 5], ['b', 'p2', 5]])
    expect(standing(ctx, 'a')).toMatchObject({ glory: 2, wonByTie: { glory: 1, philosophers: [], turnOrder: ['b'] } })
    expect(standing(ctx, 'b').wonByTie).toBeUndefined()
    // The First player moves on, and so does the glory.
    ctx.g.firstPlayer = 'p2'
    expect(standing(ctx, 'a').wonByTie).toBeUndefined()
    expect(standing(ctx, 'b')).toMatchObject({ glory: 2, wonByTie: { glory: 1, philosophers: [], turnOrder: ['a'] } })
  })

  it('covers all of it when the last paying place is tied, and none past the places', () => {
    const ctx = world([['top', 'p3', 9], ['a', 'p1', 5], ['b', 'p2', 5]])
    expect(standing(ctx, 'top').wonByTie).toBeUndefined()
    expect(standing(ctx, 'a')).toMatchObject({ glory: 1, wonByTie: { glory: 1, philosophers: [], turnOrder: ['b'] } })
    expect(standing(world([['t', 'p3', 9], ['u', 'p3', 8], ['a', 'p1', 5], ['b', 'p2', 5]]), 'a').wonByTie).toBeUndefined()
  })

  it('tells Philosophers from turn order', () => {
    const ctx = world([['a', 'p1', 5], ['b', 'p2', 5]])
    philosopher(ctx, 'b')
    expect(standing(ctx, 'a').wonByTie).toBeUndefined()
    expect(standing(ctx, 'b')).toMatchObject({ rank: 1, glory: 2, wonByTie: { glory: 1, philosophers: ['a'], turnOrder: [] } })
    // Both at once: more Philosophers than one, before the other.
    const both = world([['a', 'p1', 5], ['b', 'p2', 5], ['c', 'p3', 5]])
    philosopher(both, 'a')
    philosopher(both, 'b')
    expect(standing(both, 'a').wonByTie).toEqual({ glory: 2, philosophers: ['c'], turnOrder: ['b'] })
  })

  it('leaves out ties within one player, and clear leads', () => {
    expect(standing(world([['a', 'p1', 5], ['b', 'p1', 5]]), 'a').wonByTie).toBeUndefined()
    expect(standing(world([['a', 'p1', 6], ['b', 'p2', 5]]), 'a').wonByTie).toBeUndefined()
    expect(standing(world([['a', 'p1', 6], ['b', 'p2', 5]]), 'b').lostByTie).toBeUndefined()
    expect(standing(world([['a', 'p1', 5], ['b', 'p1', 5]]), 'b').lostByTie).toBeUndefined()
  })

  it('says what the later one misses, and to whom', () => {
    const ctx = world([['a', 'p1', 5], ['b', 'p2', 5], ['c', 'p3', 5]])
    expect(standing(ctx, 'c')).toMatchObject({ glory: 0, lostByTie: { glory: 2, philosophers: [], turnOrder: ['a', 'b'] } })
    // In the middle it both wins and misses some.
    expect(standing(ctx, 'b')).toMatchObject({ glory: 1, wonByTie: { glory: 1, turnOrder: ['c'] }, lostByTie: { glory: 1, turnOrder: ['a'] } })
    philosopher(ctx, 'c')
    expect(standing(ctx, 'a')).toMatchObject({ glory: 1, lostByTie: { glory: 1, philosophers: ['c'], turnOrder: [] } })
    // Too far down for the tie to matter.
    expect(standing(world([['t', 'p3', 9], ['u', 'p3', 8], ['a', 'p1', 5], ['b', 'p2', 5]]), 'b').lostByTie).toBeUndefined()
  })

  it('shows as half-filled dots, a tag and words', () => {
    const show = (ctx: Ctx, rows = false) => render(<Ambitions cats={[MONEY]} immediate={[]} map={null} standings={[standing(ctx, 'a')]} rows={rows} />).container
    const tied = world([['a', 'p1', 5], ['b', 'p2', 5]])
    const chip = show(tied).querySelector('[data-status]')!
    expect(chip.textContent).toBe('Most money1st●⚑')
    expect(chip.querySelectorAll('[data-dot=won]')).toHaveLength(1)
    expect(chip.querySelector('[data-tie]')).not.toBeNull()
    expect(chip.getAttribute('aria-label')).toContain('1 of it by turn order')
    expect(show(tied, true).textContent).toContain('Now 1st, +2 (1 of it by turn order)')
    const missed = render(<Ambitions cats={[MONEY]} immediate={[]} map={null} standings={[standing(tied, 'b')]} />).container.querySelector('[data-status]')!
    expect(missed.querySelectorAll('[data-dot=lost]')).toHaveLength(1)
    expect(missed.querySelector('[data-tie]')).not.toBeNull()
    expect(missed.getAttribute('aria-label')).toContain('1 lost by turn order')
    philosopher(tied, 'a')
    expect(show(tied).querySelector('[data-status]')!.textContent).toBe('Most money1st●Ph')
    expect(show(tied, true).textContent).toContain('Now 1st, +2 (1 of it by Philosophers)')
    const clear = show(world([['a', 'p1', 6], ['b', 'p2', 5]])).querySelector('[data-status]')!
    expect(clear.textContent).toBe('Most money1st●●')
    expect(clear.querySelector('[data-tie]')).toBeNull()
  })

  it('names the place on the chip, also where it pays nothing', () => {
    const ctx = world([['a', 'p1', 9], ['b', 'p2', 8], ['c', 'p3', 7], ['broke', 'p1', 0]])
    const chip = (id: string) => render(<Ambitions cats={[MONEY]} immediate={[]} map={null} standings={[standing(ctx, id)]} />).container.querySelector('[data-status]')!
    expect(chip('b').textContent).toBe('Most money2nd●○')
    expect(chip('c').textContent).toBe('Most money3rd○○')
    expect(chip('c').getAttribute('aria-label')).toBe('Most money: not scoring, 3rd')
    expect(chip('broke').textContent).toBe('Most moneynone○○')
    expect(chip('broke').getAttribute('aria-label')).toBe('Most money: not scoring, unplaced')
    // The homeland isn't a contest.
    const home: GloryCategory = { kind: 'homeland' }
    const { container } = render(<Ambitions cats={[home]} immediate={[]} map={null} standings={[ambitionStanding(ctx, ctx.g.empires.a, home)]} />)
    expect(container.querySelector('[data-place]')).toBeNull()
  })
})
