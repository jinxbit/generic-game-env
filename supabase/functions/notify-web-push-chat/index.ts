// Sends a Web Push notification when someone posts in a game's chat
// (CHAT_PLAN.md §20). Structurally identical to notify-discord-chat
// (see that function's doc comment for the full trigger/scope rationale —
// in-game only, async games only, gated via `profiles.preferences.
// chatNotificationsEnabled`, default on); only the wording and the delivery
// (../_shared/webPush.ts) differ. The title is the room's game's
// (../_shared/games.ts).
//
// Trigger: the *same* Supabase Database Webhook on `chat_messages` INSERT
// that triggers notify-discord-chat can also target this function (Database
// Webhooks support multiple targets per table/event), with its own
// `x-webhook-secret` matching this function's `PUSH_CHAT_WEBHOOK_SECRET`
// secret. Reuses the same `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`/
// `VAPID_CONTACT`/`SITE_URL` secrets as notify-web-push — same subscriber
// pool, no new keypair needed. See README's "Chat message notifications"
// section — no automated setup workflow exists for this one yet.

import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import { chatRecipientIds, type ChatProfile } from '../_shared/chatNotify.ts'
import { gameLabels } from '../_shared/games.ts'
import { type InvocationLog, lookupFailed, ok, serveNotify } from '../_shared/notify.ts'
import { pushGameUrl, pushToUsers } from '../_shared/webPush.ts'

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
  if (!game || (game as GameRow).play_mode !== 'async') return ok('not an async game')

  const { data: players, error: playersError } = await supabase.from('players').select('id, user_id, display_name').eq('game_id', message.game_id)
  if (playersError) return lookupFailed('players', playersError)
  const allPlayers = (players ?? []) as PlayerRow[]
  const sender = allPlayers.find((p) => p.user_id === message.sender_id)
  const seatedUserIds = allPlayers.map((p) => p.user_id)

  const { data: profiles, error: profilesError } = await supabase.from('profiles').select('user_id, preferences').in('user_id', seatedUserIds)
  // Not "nobody opted out": a failed read must not ping those who did.
  if (profilesError) return lookupFailed('profiles', profilesError)
  const recipientIds = chatRecipientIds(seatedUserIds, message.sender_id, profiles as ChatProfile[])
  if (recipientIds.length === 0) return ok('no recipients')

  const senderName = sender?.display_name ?? 'Someone'
  const game_ = game as GameRow
  const message_ = { title: gameLabels(game_.game_type).title, body: `${senderName} in ${game_.name}: ${previewBody(message.body)}`, url: pushGameUrl(game_.room_code) }
  return (await pushToUsers(supabase, recipientIds, message_, log)) ?? ok('ok')
}

serveNotify<ChatMessageRow>('notify_web_push_chat', 'PUSH_CHAT_WEBHOOK_SECRET', async (payload, supabase, log) => {
  if (payload.type !== 'INSERT' || payload.table !== 'chat_messages' || !payload.record) return ok('ignored')
  return handleChatMessage(supabase, payload.record, log)
})
