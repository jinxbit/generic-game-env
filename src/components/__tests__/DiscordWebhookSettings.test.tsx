// "Send test" tells whether the webhook works, not only that it was tried.

import type { User } from '@supabase/supabase-js'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/gameApi', () => ({ getDiscordWebhookUrl: async () => 'https://discord.com/api/webhooks/1/abc', saveDiscordWebhookUrl: vi.fn() }))

const { DiscordWebhookSettings } = await import('../DiscordWebhookSettings')

afterEach(() => vi.unstubAllGlobals())

async function sendTest(fetchResult: () => Promise<Response>) {
  vi.stubGlobal('fetch', vi.fn(fetchResult))
  render(<DiscordWebhookSettings user={{ id: 'ann', identities: [] } as unknown as User} />)
  fireEvent.click(await screen.findByText('Send test'))
}

describe('DiscordWebhookSettings', () => {
  it('says so when Discord took the message', async () => {
    await sendTest(async () => new Response(null, { status: 204 }))
    expect(await screen.findByText('Sent!')).toBeInTheDocument()
  })

  it('says why when the webhook is gone', async () => {
    await sendTest(async () => new Response('{}', { status: 404 }))
    expect(await screen.findByText(/doesn’t know this webhook/)).toBeInTheDocument()
    expect(screen.queryByText('Sent!')).not.toBeInTheDocument()
  })

  it('says so when Discord cannot be reached', async () => {
    await sendTest(async () => {
      throw new TypeError('Failed to fetch')
    })
    expect(await screen.findByText(/Couldn’t reach Discord/)).toBeInTheDocument()
  })
})
