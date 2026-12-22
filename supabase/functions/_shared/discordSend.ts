// Shared Discord delivery for every notify-discord-* function (ported from
// Rise & Fall's issue #737).
//
// A player is reached by, in order:
//   1. a **DM from the notification bot** — when the `DISCORD_BOT_TOKEN`
//      secret is set and the player signed in with Discord (their Discord
//      snowflake comes from the OAuth identity, so they paste nothing);
//   2. their personal **webhook URL** (`profiles.discord_webhook_url`) — the
//      original mechanism, kept as a fallback for anyone the bot can't reach
//      (no shared server with the bot, DMs from server members turned off, no
//      Discord identity) and for projects with no bot configured.
//
// Discord only lets a bot open a DM with someone who shares a server with it,
// so players have to join the one (tiny, private) server the bot lives in.
//
// Best-effort and never throws: a failed send is reported in the returned
// outcome so callers can log it. Never log the bot token or a webhook URL.

import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import { discordMessageBody, discordUserIdFromIdentities, isDiscordWebhookUrl } from '../../../src/lib/discordNotify.ts'
import type { SendOutcome } from './notify.ts'

const DISCORD_API = 'https://discord.com/api/v10'

/** The longest Discord may ask us to wait before we give up on a send, in seconds. */
const MAX_RETRY_AFTER_S = 5

/**
 * One request to Discord, tried once more if it was refused for coming too
 * fast (429). A game that starts pings every player at the same moment, and
 * the bot's limit counts across all of them, so a refusal usually means "in a
 * second", and dropping it lost that player's ping for good.
 */
async function discordFetch(url: string, init: RequestInit): Promise<Response> {
  const res = await fetch(url, init)
  if (res.status !== 429) return res
  const header = res.headers.get('Retry-After')
  const seconds = header === null ? 1 : Number(header)
  if (!(seconds >= 0 && seconds <= MAX_RETRY_AFTER_S)) return res
  await new Promise((resolve) => setTimeout(resolve, seconds * 1000))
  return fetch(url, init)
}

/** A room as a message names it: a link to it, or its code without a SITE_URL to link to. */
export function roomText(name: string, roomCode: string, url: string | null): string {
  return url ? `[${name}](${url})` : `**${name}** (room \`${roomCode}\`)`
}

export interface DiscordSendOutcome {
  /** Discord's HTTP status, or 'no-destination', 'invalid-webhook', 'fetch-error'. */
  result: number | string
  /** Which route delivered it (or was last tried). */
  via?: 'bot' | 'webhook'
  /** Discord's error body on a non-2xx, trimmed — it names the reason. */
  detail?: string
}

/** The user's Discord snowflake, or null if they never signed in with Discord (or the lookup fails). */
export async function resolveDiscordUserId(supabase: SupabaseClient, userId: string): Promise<string | null> {
  try {
    const { data } = await supabase.auth.admin.getUserById(userId)
    return discordUserIdFromIdentities(data?.user?.identities ?? null)
  } catch {
    return null
  }
}

function delivered(outcome: DiscordSendOutcome): boolean {
  return typeof outcome.result === 'number' && outcome.result >= 200 && outcome.result < 300
}

async function failure(res: Response, via: 'bot' | 'webhook'): Promise<DiscordSendOutcome> {
  return { result: res.status, via, detail: (await res.text().catch(() => '')).slice(0, 200) }
}

async function sendBotDm(botToken: string, discordUserId: string, content: string): Promise<DiscordSendOutcome> {
  try {
    const headers = { 'Content-Type': 'application/json', Authorization: `Bot ${botToken}` }
    const channelRes = await discordFetch(`${DISCORD_API}/users/@me/channels`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ recipient_id: discordUserId }),
    })
    if (!channelRes.ok) return await failure(channelRes, 'bot')
    const channel = (await channelRes.json()) as { id?: string }
    if (!channel.id) return { result: 'fetch-error', via: 'bot', detail: 'no DM channel id returned' }
    const res = await discordFetch(`${DISCORD_API}/channels/${channel.id}/messages`, {
      method: 'POST',
      headers,
      body: discordMessageBody(content, discordUserId),
    })
    return res.ok ? { result: res.status, via: 'bot' } : await failure(res, 'bot')
  } catch (err) {
    return { result: 'fetch-error', via: 'bot', detail: String(err).slice(0, 200) }
  }
}

async function sendWebhook(webhookUrl: string, discordUserId: string | null, content: string): Promise<DiscordSendOutcome> {
  try {
    const res = await discordFetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: discordMessageBody(content, discordUserId),
    })
    return res.ok ? { result: res.status, via: 'webhook' } : await failure(res, 'webhook')
  } catch (err) {
    return { result: 'fetch-error', via: 'webhook', detail: String(err).slice(0, 200) }
  }
}

export async function sendDiscordToPlayer(params: {
  discordUserId: string | null
  webhookUrl: string | null | undefined
  content: string
}): Promise<DiscordSendOutcome> {
  const botToken = Deno.env.get('DISCORD_BOT_TOKEN')
  let botOutcome: DiscordSendOutcome | null = null
  if (botToken && params.discordUserId) {
    botOutcome = await sendBotDm(botToken, params.discordUserId, params.content)
    if (delivered(botOutcome)) return botOutcome
  }

  if (params.webhookUrl) {
    if (!isDiscordWebhookUrl(params.webhookUrl)) return botOutcome ?? { result: 'invalid-webhook' }
    const webhookOutcome = await sendWebhook(params.webhookUrl.trim(), params.discordUserId, params.content)
    // If both routes failed, report the bot's outcome — it was the primary.
    return botOutcome && !delivered(webhookOutcome) ? botOutcome : webhookOutcome
  }
  return botOutcome ?? { result: 'no-destination' }
}

/** True when a player could be reached by *some* route — lets callers skip the auth lookup for nobody. */
export function hasDestination(webhookUrl: string | null | undefined): boolean {
  return Boolean(Deno.env.get('DISCORD_BOT_TOKEN')) || Boolean(webhookUrl)
}

/** Sends one message to each of these players; `webhooks` holds their webhook URLs by user id. */
export async function sendDiscordToUsers(supabase: SupabaseClient, userIds: string[], webhooks: Map<string, string | null>, content: string): Promise<SendOutcome[]> {
  return Promise.all(
    userIds.map(async (userId): Promise<SendOutcome> => {
      const webhookUrl = webhooks.get(userId)
      if (!hasDestination(webhookUrl)) return { userId, result: 'no-webhook' }
      const discordUserId = await resolveDiscordUserId(supabase, userId)
      const { result, detail } = await sendDiscordToPlayer({ discordUserId, webhookUrl, content })
      return { userId, result, detail }
    }),
  )
}

/** These users' webhook URLs by user id, for `sendDiscordToUsers`. */
export async function loadDiscordWebhooks(supabase: SupabaseClient, userIds: string[]): Promise<{ webhooks: Map<string, string | null> } | { error: { message: string } }> {
  const { data, error } = await supabase.from('profiles').select('user_id, discord_webhook_url').in('user_id', userIds)
  if (error) return { error }
  return { webhooks: new Map(((data ?? []) as { user_id: string; discord_webhook_url: string | null }[]).map((p) => [p.user_id, p.discord_webhook_url])) }
}
