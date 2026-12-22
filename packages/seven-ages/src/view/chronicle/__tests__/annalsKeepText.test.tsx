// The question asked about the annals stays in its box when Claude couldn't be
// asked.
import type { ChronicleAIResponse } from '@game-platform/sdk'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { fullAnnalsState } from '../../../__tests__/annalsFixture.ts'
import { EmpireAnnalsView } from '../EmpireAnnalsView.tsx'

afterEach(cleanup)

async function ask(answer: ChronicleAIResponse) {
  const state = await fullAnnalsState()
  render(<EmpireAnnalsView state={state} me={state.players[0].id} submitting={false} onAction={() => {}} onOpen={() => {}} askClaude={async () => answer} />)
  const box = screen.getByPlaceholderText('Your question or instruction') as HTMLTextAreaElement
  fireEvent.change(box, { target: { value: 'Why did they leave?' } })
  await act(async () => fireEvent.click(screen.getByText('Ask Claude')))
  return box
}

describe('asking about the annals', () => {
  it('keeps the question when Claude could not be asked', async () => {
    expect((await ask({ ok: false, error: 'No connection.' })).value).toBe('Why did they leave?')
    expect(screen.getByText('Claude could not answer: No connection.')).toBeTruthy()
  })

  it('clears it once it was asked', async () => {
    expect((await ask({ ok: true, text: '', stored: false, pending: true })).value).toBe('')
  })
})
