// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadOrReload } from '../lazyPage'

const gone = () => Promise.reject(new Error('Failed to fetch dynamically imported module'))

describe('loadOrReload', () => {
  beforeEach(() => sessionStorage.clear())
  afterEach(() => vi.restoreAllMocks())

  it('hands over what loaded, without a reload', async () => {
    const reload = vi.fn()
    expect(await loadOrReload(async () => 'page', reload)).toBe('page')
    expect(reload).not.toHaveBeenCalled()
  })

  it('reloads the tab when a deploy replaced the file, but only once', async () => {
    const reload = vi.fn()
    void loadOrReload(gone, reload)
    await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce())
    await expect(loadOrReload(gone, reload)).rejects.toThrow('Failed to fetch')
    expect(reload).toHaveBeenCalledOnce()
  })

  it('does not reload while offline: that would lose the page for a browser error', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const reload = vi.fn()
    await expect(loadOrReload(gone, reload)).rejects.toThrow('Failed to fetch')
    expect(reload).not.toHaveBeenCalled()
  })
})
