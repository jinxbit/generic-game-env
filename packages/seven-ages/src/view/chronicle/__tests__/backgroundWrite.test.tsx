import type { ChronicleAIResponse } from '@game-platform/sdk'
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useBackgroundWrite } from '../backgroundWrite.ts'

const pending = async (): Promise<ChronicleAIResponse> => ({ ok: true, text: '', stored: false, pending: true })

describe('waiting for what Claude writes in the background', () => {
  it('ends when a newer one arrives', async () => {
    const hook = renderHook(({ marker }) => useBackgroundWrite('arrives', marker), { initialProps: { marker: 1 as number | null } })
    await act(async () => hook.result.current.start(pending))
    expect(hook.result.current.busy).toBe(true)
    hook.rerender({ marker: 2 })
    expect(hook.result.current.busy).toBe(false)
  })

  it('goes on when the newest one is deleted to be written again, whose number the new one takes', async () => {
    const hook = renderHook(({ marker }) => useBackgroundWrite('again', marker), { initialProps: { marker: 1 as number | null } })
    await act(async () => hook.result.current.start(pending))
    hook.rerender({ marker: null })
    expect(hook.result.current.busy).toBe(true)
    hook.rerender({ marker: 1 })
    expect(hook.result.current.busy).toBe(false)
  })
})
