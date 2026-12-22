// Sends a Discord ping when someone posts in a game's chat (CHAT_PLAN.md
// §20). Sibling of notify-discord-lifecycle/notify-discord-turn
// (see notify-discord-turn's doc comment for the full "why server-side"
// rationale) — this one watches `chat_messages` instead of `game_state` or
// `players`/`games`.
//
// Trigger: a Supabase Database Webhook on `chat_messages` INSERT, configured
// the same way as every other notify-* function (an `x-webhook-secret`
// header matching this function's `DISCORD_CHAT_WEBHOOK_SECRET` secret) —
// see README's "Chat message notifications" section. Registered by the Set
// Up Chat Notifications workflow, like the other notify-* families.
//
// In-game chat only: a `game_id is null` row (site-wide chat) is ignored —
// CHAT_PLAN.md never gave site-wide chat an unread indicator either (§13),
// same "no natural per-recipient moment" reasoning applies to a notification.
// Async games only, same rule as every other notify-* function: a live
// player already sees new messages over `chat_messages`' own Realtime
// subscription (CHAT_PLAN.md §5), and hotseat has nobody remote to ping.
//
// Unlike the turn/lifecycle pings, this is gated by its own per-player
// toggle on top of having a Discord webhook configured at all —
// `profiles.preferences.chatNotificationsEnabled`
// (src/lib/chatNotificationPreference.ts), default **on** — so only an explicit `false` opts a player
// out, not merely leaving the preference unset.
//
// `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` are provided automatically in
// the Edge Function runtime — the service-role key is what lets this read
// any player's `profiles.discord_webhook_url`/`preferences` regardless of
// RLS, same as every other notify-* function.
//
// Delivery: bot DM first, personal webhook as fallback — see
// _shared/discordSend.ts.

import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import { chatRecipientIds, type ChatProfile } from '../_shared/chatNotify.ts'
import { gameLabels } from '../_shared/games.ts'
import { gameUrlFor, type InvocationLog, lookupFailed, ok, serveNotify } from '../_shared/notify.ts'
import { roomText, sendDiscordToUsers } from '../_shared/discordSend.ts'

// A chat message can be up to 2000 chars (`chat_messages`' check
// constraint) — far too long for a ping. Trimmed with an ellipsis, not
// rejected; the full message is always readable in the game itself.
const BODY_PREVIEW_MAX = 200

interface GameRow {
  id: string
  room_code: string
  name: string
  play_mode: string
  /** Which registered game the room plays — names it in the notification. */
  game_type: string
}

interface PlayerRow {
  id: string
  user_id: string
  display_name: string
}

interface ChatMessageRow {
  id: number
  game_id: string | null
  sender_id: string
  body: string
}

function previewBody(body: string): string {
  const trimmed = body.trim()
  return trimmed.length > BODY_PREVIEW_MAX ? `${trimmed.slice(0, BODY_PREVIEW_MAX)}…` : trimmed
}

async function handleChatMessage(supabase: SupabaseClient, message: ChatMessageRow, log: InvocationLog): Promise<Response> {
  if (!message.game_id) return ok('site-wide chat, no notification')

  log.gameId = message.game_id
  const { data: game, error: gameError } = await supabase.from('games').select('id, room_code, name, play_mode, game_type').eq('id', message.game_id).maybeSingle()
  if (gameError) return lookupFailed('game', gameError)
  // Live players see the message over Realtime; hotseat has nobody remote to
  // ping — same async-only rule as every other notify-* function.
  if (!game || (game as GameRow).play_mode !== 'async') return ok('not an async game')

  const { data: players, error: playersError } = await supabase.from('players').select('id, user_id, display_name').eq('game_id', message.game_id)
  if (playersError) return lookupFailed('players', playersError)
  const allPlayers = (players ?? []) as PlayerRow[]
  const sender = allPlayers.find((p) => p.user_id === message.sender_id)
  const seatedUserIds = allPlayers.map((p) => p.user_id)

  const { data, error: profilesError } = await supabase.from('profiles').select('user_id, discord_webhook_url, preferences').in('user_id', seatedUserIds)
  // Not "nobody opted out": a failed read must not ping those who did.
  if (profilesError) return lookupFailed('profiles', profilesError)
  const profiles = data as (ChatProfile & { discord_webhook_url: string | null })[]
  const recipientIds = chatRecipientIds(seatedUserIds, message.sender_id, profiles)
  if (recipientIds.length === 0) return ok('no recipients')

  const senderName = sender?.display_name ?? 'Someone'
  const game_ = game as GameRow
  const content = `**${gameLabels(game_.game_type).title}** — **${senderName}** in ${roomText(game_.name, game_.room_code, gameUrlFor(game_.room_code))}: ${previewBody(message.body)}`

  const webhooks = new Map(profiles.map((p) => [p.user_id, p.discord_webhook_url]))
  log.sends = await sendDiscordToUsers(supabase, recipientIds, webhooks, content)
  return ok('ok')
}

serveNotify<ChatMessageRow>('notify_discord_chat', 'DISCORD_CHAT_WEBHOOK_SECRET', async (payload, supabase, log) => {
  if (payload.type !== 'INSERT' || payload.table !== 'chat_messages' || !payload.record) return ok('ignored')
  return handleChatMessage(supabase, payload.record, log)
})
