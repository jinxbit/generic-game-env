import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { RulesUpdatePanel } from '../RulesUpdatePanel'

const available = [{ version: 15, note: 'Fifteen.' }, { version: 16, note: 'Sixteen.' }]
const panel = (choosing = false) => {
  const onApply = vi.fn()
  const onDismiss = vi.fn()
  render(<RulesUpdatePanel title="7 Ages" current={14} available={available} takesHold="from the next turn" choosing={choosing} busy={false} onApply={onApply} onDismiss={onDismiss} />)
  return { onApply, onDismiss }
}

describe('RulesUpdatePanel', () => {
  it('offers the newest rules, to apply or ignore', () => {
    const { onApply, onDismiss } = panel()
    expect(screen.getByText(/new rules: version 16/)).toBeInTheDocument()
    expect(screen.queryByText(/Sixteen/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }))
    expect(onApply).toHaveBeenCalledWith(16)
    fireEvent.click(screen.getByRole('button', { name: 'Ignore' }))
    expect(onDismiss).toHaveBeenCalled()
  })

  it('says what each version changes, and lets an earlier one be picked', () => {
    const { onApply } = panel(true)
    expect(screen.getByText(/Sixteen/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: /Version 15/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Apply version 15' }))
    expect(onApply).toHaveBeenCalledWith(15)
  })
})
