// Named leaders on a card's description and in popups carry their types
// spelled out (Lior 2026-12-17: "show which types they are").

import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ALL_CARDS } from '../data/cards/index.ts'
import { newGame } from '../testing.ts'
import { HandList } from '../view/HandCard.tsx'
import { leaderTypeName, NamedLeader } from '../view/LeaderTags.tsx'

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
})
