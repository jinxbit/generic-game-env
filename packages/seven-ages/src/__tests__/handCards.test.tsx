// The hand cards in the board view: each card leads with its starting ages,
// says whether it could start now, and opens to the rest of the card.

import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { cardById } from '../data/cards/index.ts'
import { newGame } from '../testing.ts'
import { agesText } from '../view/agesText.ts'
import { HandList } from '../view/HandCard.tsx'
import { SpecialText } from '../view/SpecialText.tsx'

describe('hand cards', () => {
  it('writes starting ages compactly', () => {
    expect(agesText([1])).toBe('1')
    expect(agesText([1, 2])).toBe('1, 2')
    expect(agesText([2, 3, 4, 5])).toBe('2–5')
    expect(agesText([1, 2, 5, 6, 7])).toBe('1, 2, 5–7')
    expect(agesText([1, 2, 3, 4, 5, 6, 7])).toBe('any')
  })

  it('shows every card in hand with its ages, sorted by earliest age, and expands on click', () => {
    const state = newGame({ players: 3 })
    const me = state.turnOrder[0]
    const hand = state.game.players[me].hand.filter(Boolean)
    expect(hand.length).toBeGreaterThan(0)
    const { container } = render(<HandList state={state} hand={hand} />)
    const names = [...container.querySelectorAll('strong.truncate')].map((n) => n.textContent)
    const sorted = [...hand].map(cardById).sort((a, b) => Math.min(...a.empire.ages) - Math.min(...b.empire.ages))
    expect(names.map((n) => sorted.find((c) => c.empire.name === n) && Math.min(...sorted.find((c) => c.empire.name === n)!.empire.ages))).toEqual(sorted.map((c) => Math.min(...c.empire.ages)))
    const first = cardById(hand[0])
    const button = screen.getAllByRole('button').find((b) => b.textContent?.includes(first.empire.name))!
    expect(button.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(button)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getAllByText(`Event: ${first.event.name}`, { exact: false }).length).toBeGreaterThan(0)
  })

  it('marks which parts of an empire’s special are in force (Hapsburgs c46, Saxons c23)', () => {
    const hapsburgs = cardById(1046)
    const { container, rerender } = render(<SpecialText card={hapsburgs} on rules={8} />)
    const status = () => [...container.querySelectorAll('[data-status]')].map((n) => n.getAttribute('data-status'))
    // Rules version 8: 'Convert Franks (c21) or Germans (c33)…' runs; the marriage marker stays text.
    expect(status()).toEqual(['active', 'text', 'text'])
    rerender(<SpecialText card={cardById(1023)} on rules={8} />)
    expect(status()).toEqual(['partial'])
    // Rules version 10: the marriage marker and the Saxon ships run too.
    rerender(<SpecialText card={hapsburgs} on rules={10} />)
    expect(status()).toEqual(['active', 'active', 'active'])
    rerender(<SpecialText card={cardById(1023)} on rules={10} />)
    expect(status()).toEqual(['active'])
    // A rules version 1 game: nothing in force.
    rerender(<SpecialText card={hapsburgs} on={false} />)
    expect(status()).toEqual(['text', 'text', 'text'])
    expect(screen.getByText(/rules version 1/)).toBeTruthy()
  })
})
