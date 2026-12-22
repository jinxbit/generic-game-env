// The delivery every notify-discord-* function shares
// (supabase/functions/_shared/discordSend.ts): bot first, webhook as fallback,
// and one more try when Discord says "not so fast".

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sendDiscordToPlayer } from '../../../supabase/functions/_shared/discordSend.ts'

const webhookUrl = 'https://discord.com/api/webhooks/1/abc'
const tooFast = (retryAfter: string) => new Response('{"message":"You are being rate limited."}', { status: 429, headers: { 'Retry-After': retryAfter } })
const done = () => new Response(null, { status: 204 })

describe('sendDiscordToPlayer', () => {
  let env: Record<string, string>
  let replies: Response[]
  const fetchMock = vi.fn(async (_url: string) => replies.shift() ?? done())

  beforeEach(() => {
    vi.useFakeTimers()
    env = {}
    replies = []
    fetchMock.mockClear()
    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('Deno', { env: { get: (name: string) => env[name] } })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  async function send(discordUserId: string | null = null) {
    const sent = sendDiscordToPlayer({ discordUserId, webhookUrl, content: 'hi' })
    await vi.runAllTimersAsync()
    return sent
  }

  it('waits as long as Discord asks and tries once more', async () => {
    replies = [tooFast('1.5'), done()]
    expect(await send()).toMatchObject({ result: 204, via: 'webhook' })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('gives up after the second refusal', async () => {
    replies = [tooFast('1'), tooFast('1')]
    expect(await send()).toMatchObject({ result: 429, via: 'webhook' })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('doesn’t wait out a long ban', async () => {
    replies = [tooFast('600')]
    expect(await send()).toMatchObject({ result: 429 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('falls back to the webhook when the bot is refused', async () => {
    env.DISCORD_BOT_TOKEN = 'token'
    replies = [new Response('{"message":"Cannot send messages to this user"}', { status: 403 }), done()]
    expect(await send('42')).toMatchObject({ result: 204, via: 'webhook' })
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['https://discord.com/api/v10/users/@me/channels', webhookUrl])
  })
})
