// @vitest-environment jsdom
import { listGames } from '@game-platform/sdk'
import { renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { GAME_UI_LOADERS, loadGameUi, useGameUi } from '../ui'

describe('game UIs', () => {
  it('has one for every registered game, under its own id', async () => {
    expect(Object.keys(GAME_UI_LOADERS).sort()).toEqual(listGames().map((game) => game.id).sort())
    for (const id of Object.keys(GAME_UI_LOADERS)) expect((await loadGameUi(id))?.id).toBe(id)
  })

  it('answers null for a game this site does not host, inherited names included', async () => {
    expect(await loadGameUi('chess')).toBeNull()
    expect(await loadGameUi('constructor')).toBeNull()
    expect(renderHook(() => useGameUi('chess')).result.current).toBeNull()
  })

  it('follows the game type', async () => {
    const { result, rerender } = renderHook(({ id }: { id: string | null }) => useGameUi(id), { initialProps: { id: null as string | null } })
    expect(result.current).toBeUndefined()
    rerender({ id: 'unique-pick' })
    await waitFor(() => expect(result.current?.id).toBe('unique-pick'))
    rerender({ id: 'shark' })
    await waitFor(() => expect(result.current?.id).toBe('shark'))
  })
})
