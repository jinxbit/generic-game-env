// Sends Discord pings for the game *lifecycle* events that happen away from
// the board — a player joining the lobby, the game starting, or the game
// being canceled — for async games. Sibling of notify-discord-turn (see that
// function's doc comment for the full "why server-side" rationale); kept as
// its own function rather than folded into it because those events are on
// other tables, so they need their own Database Webhooks either way, and
// this dispatches on `payload.table` internally instead of diffing one row
// shape.
//
// The fourth lifecycle event, **game finished**, is not here: it is a
// `game_state` UPDATE, exactly what notify-discord-turn's own webhook
// already delivers, so it lives there. Watching that table
// from here too would mean a second hook and a second function invocation on
// every action write in every game, to catch the one write per game that
// completes it.
//
// Trigger: two separate Supabase Database Webhooks (registered by the Set Up
// Lifecycle Notifications workflow — see README's "Lobby & game lifecycle
// notifications" section), both targeting this function:
//   - `players` INSERT -> a player joined the lobby
//   - `games` UPDATE   -> the game started (status lobby -> active) or was
//                          canceled (status -> canceled)
// Each sends the standard Database Webhook payload
// (`{ type, table, record, old_record }`). Configure both webhooks to send
// the same `x-webhook-secret` header, matching this function's
// `DISCORD_LIFECYCLE_WEBHOOK_SECRET` secret.
//
// `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` are provided automatically in
// the Edge Function runtime, same as notify-discord-turn — the service-role
// key is what lets this read any player's `profiles.discord_webhook_url`
// regardless of RLS.
//
// Delivery: bot DM first, personal webhook as fallback — see
// _shared/discordSend.ts.

import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import { gameLabels } from '../_shared/games.ts'
import { loadDiscordWebhooks, roomText, sendDiscordToUsers } from '../_shared/discordSend.ts'
import { gameUrlFor, type InvocationLog, lookupFailed, ok, serveNotify } from '../_shared/notify.ts'

interface GameRow {
  id: string
  room_code: string
  name: string
  play_mode: string
  /** Which registered game the room plays — names it in the notification. */
  game_type: string
  status: string
}

interface NewPlayerRow {
  id: string
  game_id: string
  display_name: string
}

/** Tells everyone seated in the game, but for `exceptPlayerId`. */
async function notifyPlayers(supabase: SupabaseClient, game: GameRow, text: string, log: InvocationLog, exceptPlayerId?: string): Promise<Response> {
  let query = supabase.from('players').select('user_id').eq('game_id', game.id)
  if (exceptPlayerId) query = query.neq('id', exceptPlayerId)
  const { data: players, error } = await query
  if (error) return lookupFailed('players', error)
  const userIds = (players as { user_id: string }[]).map((p) => p.user_id)
  if (userIds.length === 0) return ok('no players to tell')

  const loaded = await loadDiscordWebhooks(supabase, userIds)
  if ('error' in loaded) return lookupFailed('profiles', loaded.error)
  log.sends = await sendDiscordToUsers(supabase, userIds, loaded.webhooks, `**${gameLabels(game.game_type).title}** — ${text}`)
  return ok('ok')
}

async function handlePlayerJoined(supabase: SupabaseClient, newPlayer: NewPlayerRow, log: InvocationLog): Promise<Response> {
  log.gameId = newPlayer.game_id
  const { data, error } = await supabase.from('games').select('id, room_code, name, play_mode, status, game_type').eq('id', newPlayer.game_id).maybeSingle()
  if (error) return lookupFailed('game', error)
  const game = data as GameRow | null
  // Live players see the join over Realtime; hotseat has nobody remote to
  // ping — same async-only rule as the turn pings.
  if (!game || game.play_mode !== 'async') return ok('not an async game')
  return notifyPlayers(supabase, game, `**${newPlayer.display_name}** joined ${roomText(game.name, game.room_code, gameUrlFor(game.room_code))}.`, log, newPlayer.id)
}

async function handleGameStatusChange(supabase: SupabaseClient, oldGame: GameRow, game: GameRow, log: InvocationLog): Promise<Response> {
  log.gameId = game.id
  // A `games` UPDATE fires for any column change (name, settings, ...), not
  // just status — only react when status actually moved.
  if (game.play_mode !== 'async' || oldGame.status === game.status) return ok('no relevant status change')

  const room = roomText(game.name, game.room_code, gameUrlFor(game.room_code))
  if (oldGame.status === 'lobby' && game.status === 'active') return notifyPlayers(supabase, game, `${room} has started!`, log)
  if (game.status === 'canceled') return notifyPlayers(supabase, game, `${room} was canceled.`, log)
  return ok('no relevant status change')
}

serveNotify<unknown>('notify_discord_lifecycle', 'DISCORD_LIFECYCLE_WEBHOOK_SECRET', async (payload, supabase, log) => {
  if (payload.table === 'players' && payload.type === 'INSERT' && payload.record) {
    return handlePlayerJoined(supabase, payload.record as NewPlayerRow, log)
  }
  if (payload.table === 'games' && payload.type === 'UPDATE' && payload.record && payload.old_record) {
    return handleGameStatusChange(supabase, payload.old_record as GameRow, payload.record as GameRow, log)
  }
  return ok('ignored')
})
