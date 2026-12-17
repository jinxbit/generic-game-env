// Named leaders on a card's description and in popups carry their types
// spelled out (Lior 2026-12-17: "show which types they are").

import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ALL_CARDS } from '../data/cards/index.ts'
import { newGame } from '../testing.ts'
import { HandList } from '../view/HandCard.tsx'
import { leaderTypeName, NamedLeader } from '../view/LeaderTags.tsx'
import { stackChips } from '../view/grid/GridMap.tsx'
import type { GameData, Leader } from '../types.ts'

describe('named leader types', () => {
  it('spells out every type beside the name', () => {
    render(<NamedLeader name="Hammurabi" types={['administrator', 'tactician']} age={1} />)
    expect(screen.getByText('Hammurabi')).toBeTruthy()
    expect(screen.getByText('Administrator')).toBeTruthy()
    expect(screen.getByText('Tactician')).toBeTruthy()
    expect(leaderTypeName('religious')).toBe('Religious')
  })

  it('shows them in an opened hand card', () => {
    const card = ALL_CARDS.find((c) => c.empire.namedLeaders?.some((l) => l.types.length))!
    const leader = card.empire.namedLeaders!.find((l) => l.types.length)!
    render(<HandList state={newGame({ players: 3 })} hand={[card.id]} />)
    fireEvent.click(screen.getAllByRole('button').find((b) => b.textContent?.includes(card.empire.name))!)
    const name = screen.getByText(leader.name)
    const tags = [...name.parentElement!.querySelectorAll('span[title]')].map((x) => x.textContent)
    expect(tags).toEqual(leader.types.map(leaderTypeName))
  })

  it('shows each leader on the Contents map as its types\' letters', () => {
    const leader = (named: boolean, types: Leader['types']): Leader => ({ id: named ? 'l1' : 'l2', counter: 'c', name: named ? 'Hammurabi' : 'Leader', types, named, empireId: 'e1', area: 'a1' })
    const chips = stackChips({ units: {} } as unknown as GameData, 'a1', { empireId: 'e1', colour: '#f00', name: 'Babylon', units: [], leaders: [leader(true, ['administrator', 'tactician']), leader(false, [])], mine: true })
    expect(chips.map((c) => c.text)).toEqual(['Ad·Ta', '—'])
    expect(chips[0].title).toBe('Hammurabi: Administrator, Tactician')
    expect(chips[1].title).toBe('Leader: no ability')
  })
})
