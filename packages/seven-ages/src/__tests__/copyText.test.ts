import { afterEach, describe, expect, it, vi } from 'vitest'
import { copyText } from '../view/chronicle/copyText.ts'

afterEach(() => {
  document.getElementById('copy-fallback')?.remove()
  vi.unstubAllGlobals()
})

describe('copying a brief', () => {
  it('copies through the Clipboard API when it is allowed', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    await copyText('the brief')
    expect(writeText).toHaveBeenCalledWith('the brief')
    expect(document.getElementById('copy-fallback')).toBeNull()
  })

  it('shows the text to copy by hand when the browser refuses', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('NotAllowedError')) } })
    await expect(copyText('the brief')).rejects.toThrow()
    const box = document.getElementById('copy-fallback')!
    expect(box.querySelector('textarea')!.value).toBe('the brief')
  })

  it('says so when there is nothing to copy', async () => {
    await expect(copyText('')).rejects.toThrow()
    expect(document.getElementById('copy-fallback')!.textContent).toContain('nothing to copy')
  })
})
