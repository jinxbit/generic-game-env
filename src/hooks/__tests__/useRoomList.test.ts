// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useRoomList } from '../useRoomList'

const wake = () => act(async () => void document.dispatchEvent(new Event('visibilitychange')))

describe('useRoomList', () => {
  it('waits for the viewer, then loads once however often the screen renders', async () => {
    const load = vi.fn(async (viewer: string) => [viewer])
    const { result, rerender } = renderHook(({ viewer }: { viewer: string | null }) => useRoomList(viewer, (v) => load(v), 'Failed'), { initialProps: { viewer: null as string | null } })
    expect(load).not.toHaveBeenCalled()
    rerender({ viewer: 'ann' })
    await waitFor(() => expect(result.current.entries).toEqual(['ann']))
    rerender({ viewer: 'ann' })
    expect(load).toHaveBeenCalledTimes(1)
    rerender({ viewer: 'ben' })
    expect(result.current.entries).toBeNull()
    await waitFor(() => expect(result.current.entries).toEqual(['ben']))
  })

  it('keeps the list, with no error, when a refresh on return fails', async () => {
    const load = vi.fn(async () => ['room'])
    const { result } = renderHook(() => useRoomList('ann', load, 'Failed'))
    await waitFor(() => expect(result.current.entries).toEqual(['room']))
    load.mockRejectedValueOnce(new Error('offline'))
    await wake()
    expect(load).toHaveBeenCalledTimes(2)
    expect(result.current).toMatchObject({ entries: ['room'], error: null })
  })

  it('shows a failed first load, and clears it once a later one works', async () => {
    const load = vi.fn(async () => ['room'])
    load.mockRejectedValueOnce(new Error('offline'))
    const { result } = renderHook(() => useRoomList('ann', load, 'Failed'))
    await waitFor(() => expect(result.current.error).not.toBeNull())
    await wake()
    await waitFor(() => expect(result.current).toMatchObject({ entries: ['room'], error: null }))
  })

  it('ignores an older answer that arrives after a newer one', async () => {
    const answers: ((rooms: string[]) => void)[] = []
    const { result } = renderHook(() => useRoomList('ann', () => new Promise<string[]>((resolve) => answers.push(resolve)), 'Failed'))
    await wake()
    await act(async () => answers[1](['new']))
    await act(async () => answers[0](['old']))
    expect(result.current.entries).toEqual(['new'])
  })
})
