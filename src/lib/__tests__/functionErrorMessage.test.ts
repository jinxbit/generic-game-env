import { describe, expect, it, vi } from 'vitest'
import { functionErrorMessage } from '../gameApi.ts'

vi.mock('../supabase', () => ({ supabase: {} }))

const failed = (body: string, status = 500) => ({ message: 'Edge Function returned a non-2xx status code', context: new Response(body, { status }) })

describe('functionErrorMessage', () => {
  it("returns the function's own refusal", async () => {
    expect(await functionErrorMessage(failed(JSON.stringify({ ok: false, error: 'That chapter is too long.' }), 400))).toBe('That chapter is too long.')
  })

  it('explains a server that is behind the rules asked for', async () => {
    for (const error of ['Game "seven-ages" rules version 27 isn\'t registered in this deployment.', "Rules version 27 isn't registered in this deployment.", 'Unknown action CHANGE_RULES.', 'Unknown action: CHANGE_RULES']) {
      expect(await functionErrorMessage(failed(JSON.stringify({ ok: false, error }), 400))).toMatch(/doesn't have these newer rules yet/)
    }
  })

  it('says what the runtime said when the function could not boot', async () => {
    const boot = JSON.stringify({ code: 'BOOT_ERROR', message: 'Worker failed to boot (please check logs)' })
    expect(await functionErrorMessage(failed(boot, 503))).toBe("The game server couldn't run this (HTTP 503): BOOT_ERROR: Worker failed to boot (please check logs)")
  })

  it('shows a plain-text body, and falls back to the generic message with the status', async () => {
    expect(await functionErrorMessage(failed('upstream connect error', 502))).toBe("The game server couldn't run this (HTTP 502): upstream connect error")
    expect(await functionErrorMessage(failed('', 502))).toBe('Edge Function returned a non-2xx status code (HTTP 502)')
    expect(await functionErrorMessage({ message: 'Failed to send a request to the Edge Function' })).toBe('Failed to send a request to the Edge Function')
  })
})
