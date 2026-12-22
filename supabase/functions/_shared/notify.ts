// What every notify-* function does around its own decision of whom to tell
// what: check the webhook secret, turn a crash into a 500, find the room's
// address, and write one log line per call.
//
// The log line exists because these functions fail out of sight. A skipped
// ping answers 200 with its reason only in the body, which the invocation list
// doesn't show, and a refused send (Discord's 429, a push service's 403) stops
// nothing — so without it a missed ping leaves no trace. Never log a webhook
// URL or a push endpoint: whoever holds one can post to that player.

import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2'

/** One attempt to reach one player. */
export interface SendOutcome {
  playerId?: string
  userId: string
  /** The service's HTTP status, or a word for why nothing was sent ('no-webhook', 'no-subscription', 'fetch-error', …). */
  result: number | string
  /** Push service host (web push only) — enough to tell browsers apart. */
  service?: string
  /** The service's error body on a refusal, trimmed — it names the reason. */
  detail?: string
}

/** What a handler adds to its call's log line. */
export interface InvocationLog {
  gameId?: string
  phase?: string | null
  round?: number | null
  nowPending?: string[]
  sends?: SendOutcome[]
}

/** The standard Supabase Database Webhook payload. */
export interface DatabaseWebhookPayload<Row> {
  type: string
  table: string
  record: Row | null
  old_record: Row | null
}

export function ok(text: string): Response {
  return new Response(text, { status: 200 })
}

/** A failed database read, as a 500: a broken lookup must show up as a failed call, not as nobody to tell. */
export function lookupFailed(what: string, error: { message: string }): Response {
  return new Response(`${what} lookup failed: ${error.message}`, { status: 500 })
}

/**
 * The game's page on the site, or null without a usable SITE_URL secret
 * (`supabase secrets set SITE_URL=...`). Only the origin is used, so a value
 * that is by accident a whole page URL still gives a correct link.
 */
export function gameUrlFor(roomCode: string): string | null {
  const siteUrl = Deno.env.get('SITE_URL')
  if (!siteUrl) return null
  try {
    return `${new URL(siteUrl).origin}/game/${roomCode}`
  } catch {
    return null
  }
}

/**
 * Serves one notify-* function. `secretName` is the secret its Database
 * Webhook sends as `x-webhook-secret`, so nobody who finds the URL can trigger
 * it; `evt` names the function in the logs.
 */
export function serveNotify<Row>(
  evt: string,
  secretName: string,
  handle: (payload: DatabaseWebhookPayload<Row>, supabase: SupabaseClient, log: InvocationLog) => Promise<Response>,
): void {
  Deno.serve(async (req) => {
    const log: InvocationLog = {}
    let res: Response
    try {
      const expectedSecret = Deno.env.get(secretName)
      if (expectedSecret && req.headers.get('x-webhook-secret') !== expectedSecret) {
        res = new Response('Unauthorized', { status: 401 })
      } else {
        const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
        res = await handle((await req.json()) as DatabaseWebhookPayload<Row>, supabase, log)
      }
    } catch (err) {
      res = new Response(`unexpected error: ${String(err)}`, { status: 500 })
    }
    console.log(JSON.stringify({ evt, status: res.status, outcome: await res.clone().text(), ...log }))
    return res
  })
}
