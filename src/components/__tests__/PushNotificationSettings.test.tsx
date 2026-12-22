// The push switch on a device two accounts share: "on" means this account's.

import type { User } from '@supabase/supabase-js'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ ownsPushSubscription: vi.fn(), savePushSubscription: vi.fn(), deletePushSubscription: vi.fn() }))
vi.mock('../../lib/gameApi', () => api)

const { PushNotificationSettings } = await import('../PushNotificationSettings')

const makeSubscription = (endpoint: string) => ({ endpoint, toJSON: () => ({ endpoint, keys: { p256dh: 'p', auth: 'a' } }), unsubscribe: vi.fn(async () => true) })
const held = makeSubscription('https://push/old')
const fresh = makeSubscription('https://push/new')
const subscribe = vi.fn(async () => fresh)

beforeEach(() => {
  vi.stubEnv('VITE_VAPID_PUBLIC_KEY', 'AAAA')
  vi.stubGlobal('PushManager', class {})
  vi.stubGlobal('Notification', { permission: 'granted' })
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { ready: Promise.resolve({ pushManager: { getSubscription: async () => held, subscribe } }) } })
  api.savePushSubscription.mockReset().mockResolvedValue(undefined)
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'serviceWorker')
})

const show = () => render(<PushNotificationSettings user={{ id: 'ben' } as User} />)

describe('PushNotificationSettings', () => {
  it("is on when the browser's subscription is this account's", async () => {
    api.ownsPushSubscription.mockResolvedValue(true)
    show()
    expect(await screen.findByText(/\(on\)/)).toBeInTheDocument()
  })

  it("is off when it is another account's, and turning it on makes a new one", async () => {
    api.ownsPushSubscription.mockResolvedValue(false)
    show()
    expect(await screen.findByText(/\(off\)/)).toBeInTheDocument()
    fireEvent.click(screen.getByText('Turn on'))
    await waitFor(() => expect(api.savePushSubscription).toHaveBeenCalledWith('ben', expect.objectContaining({ endpoint: 'https://push/new' })))
    expect(held.unsubscribe).toHaveBeenCalled()
    expect(await screen.findByText(/\(on\)/)).toBeInTheDocument()
  })
})
