// The generic forms ("All options", ../view/ActionPanel.tsx) wait for every
// choice the rules need: sent without one, the move was refused with a message
// about a card "not in your hand".

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { newGame } from '../testing.ts'
import { ActionPanel } from '../view/ActionPanel.tsx'

afterEach(cleanup)

it('sends a form only once its card is chosen', () => {
  const s = newGame({ players: 2 })
  const me = s.pendingPlayerIds[0]
  const onAction = vi.fn()
  render(<ActionPanel state={s} me={me} submitting={false} onAction={onAction} selected={null} onSelect={() => {}} />)
  const form = within(screen.getByRole('group', { name: 'Bid a card' }))
  const submit = form.getByRole<HTMLButtonElement>('button', { name: 'Submit' })
  expect(submit.disabled).toBe(true)
  expect(submit.title).toBe('Still to choose: Card')
  const card = s.game.players[me].hand[0]
  fireEvent.click(form.getByRole('button', { name: new RegExp(`^#${card} `) }))
  fireEvent.click(submit)
  expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ type: 'BID', cardId: card }))
})
