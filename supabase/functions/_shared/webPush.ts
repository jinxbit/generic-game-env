// Shared Web Push delivery for every notify-web-push* function — the twin of
// ./discordSend.ts. Every one of them uses the same `VAPID_PUBLIC_KEY`/
// `VAPID_PRIVATE_KEY`/`VAPID_CONTACT` secrets and the same subscribers.

import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3'
import { gameUrlFor, type InvocationLog, lookupFailed, type SendOutcome } from './notify.ts'

interface PushSubscriptionRow {
  user_id: string
  endpoint: string
  p256dh: string
  auth: string
}

function pushServiceHost(endpoint: string): string {
  try {
    return new URL(endpoint).host
  } catch {
    return 'invalid-endpoint'
  }
}

/** The game's page for a notification to open: without SITE_URL a relative path, which the service worker resolves against its own origin. */
export function pushGameUrl(roomCode: string): string {
  return gameUrlFor(roomCode) ?? `/game/${roomCode}`
}

/**
 * Pushes one message to every browser these users have subscribed. Returns a
 * 500 for a call that could tell nobody (no keys, no subscriptions read), or
 * null; the sends themselves are best-effort, each one's outcome on `log`.
 */
export async function pushToUsers(
  supabase: SupabaseClient,
  userIds: string[],
  message: { title: string; body: string; url: string },
  log: InvocationLog,
): Promise<Response | null> {
  if (userIds.length === 0) return null
  const publicKey = Deno.env.get('VAPID_PUBLIC_KEY')
  const privateKey = Deno.env.get('VAPID_PRIVATE_KEY')
  if (!publicKey || !privateKey) return new Response('VAPID keys not configured', { status: 500 })
  webpush.setVapidDetails(Deno.env.get('VAPID_CONTACT') ?? 'mailto:admin@example.com', publicKey, privateKey)

  const { data, error } = await supabase.from('push_subscriptions').select('user_id, endpoint, p256dh, auth').in('user_id', userIds)
  if (error) return lookupFailed('subscriptions', error)

  const rows = (data ?? []) as PushSubscriptionRow[]
  const sent = await Promise.all(
    rows.map(async (sub): Promise<SendOutcome> => {
      const service = pushServiceHost(sub.endpoint)
      try {
        const res = await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(message))
        return { userId: sub.user_id, service, result: res.statusCode }
      } catch (err) {
        // A 404/410 means the browser dropped the subscription (uninstalled,
        // permission revoked, storage cleared) — clean it up so future pings
        // don't keep trying a dead endpoint. Any other error is best-effort.
        const status = (err as { statusCode?: number }).statusCode
        if (status === 404 || status === 410) {
          await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
        }
        const detail = String((err as { body?: unknown }).body ?? err).slice(0, 200)
        return { userId: sub.user_id, service, result: status ?? 'send-error', detail }
      }
    }),
  )
  const subscribed = new Set(rows.map((sub) => sub.user_id))
  log.sends = [...sent, ...userIds.filter((id) => !subscribed.has(id)).map((userId) => ({ userId, result: 'no-subscription' }))]
  return null
}
