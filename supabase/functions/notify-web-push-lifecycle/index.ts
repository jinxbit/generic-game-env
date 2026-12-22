// Sends Web Push notifications for the game *lifecycle* events that happen
// away from the board — a player joining the lobby, the game starting, or
// the game being canceled — for async games. The fourth, **game finished**,
// is a `game_state` UPDATE and so is sent by notify-web-push, off the
// webhook it already has (see notify-discord-lifecycle's doc comment).
// Structurally identical to notify-discord-lifecycle (see that
// function's doc comment for the full trigger/dispatch rationale); only the
// wording and the delivery (../_shared/webPush.ts) differ. The title is the
// room's game's (../_shared/games.ts), like every notify-* function's.
//
// Trigger: the same two Database Webhooks as notify-discord-lifecycle
// (`players` INSERT, `games` UPDATE) can each also target this function — Database Webhooks support multiple targets per
// table/event. Configure each to send `x-webhook-secret` matching this
// function's `PUSH_LIFECYCLE_WEBHOOK_SECRET` secret. Reuses the same
// `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`/`VAPID_CONTACT`/`SITE_URL` secrets
// as notify-web-push — same subscriber pool, no new keypair needed.

import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import { gameLabels } from '../_shared/games.ts'
import { type InvocationLog, lookupFailed, ok, serveNotify } from '../_shared/notify.ts'
import { pushGameUrl, pushToUsers } from '../_shared/webPush.ts'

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

  const message = { title: gameLabels(game.game_type).title, body: text, url: pushGameUrl(game.room_code) }
  return (await pushToUsers(supabase, userIds, message, log)) ?? ok('ok')
}

async function handlePlayerJoined(supabase: SupabaseClient, newPlayer: NewPlayerRow, log: InvocationLog): Promise<Response> {
  log.gameId = newPlayer.game_id
  const { data, error } = await supabase.from('games').select('id, room_code, name, play_mode, status, game_type').eq('id', newPlayer.game_id).maybeSingle()
  if (error) return lookupFailed('game', error)
  const game = data as GameRow | null
  // Live players see the join over Realtime; hotseat has nobody remote to
  // ping — same async-only rule as the turn pings.
  if (!game || game.play_mode !== 'async') return ok('not an async game')
  return notifyPlayers(supabase, game, `${newPlayer.display_name} joined ${game.name}.`, log, newPlayer.id)
}

async function handleGameStatusChange(supabase: SupabaseClient, oldGame: GameRow, game: GameRow, log: InvocationLog): Promise<Response> {
  log.gameId = game.id
  // A `games` UPDATE fires for any column change (name, settings, ...), not
  // just status — only react when status actually moved.
  if (game.play_mode !== 'async' || oldGame.status === game.status) return ok('no relevant status change')

  if (oldGame.status === 'lobby' && game.status === 'active') return notifyPlayers(supabase, game, `${game.name} has started!`, log)
  if (game.status === 'canceled') return notifyPlayers(supabase, game, `${game.name} was canceled.`, log)
  return ok('no relevant status change')
}

serveNotify<unknown>('notify_web_push_lifecycle', 'PUSH_LIFECYCLE_WEBHOOK_SECRET', async (payload, supabase, log) => {
  if (payload.table === 'players' && payload.type === 'INSERT' && payload.record) {
    return handlePlayerJoined(supabase, payload.record as NewPlayerRow, log)
  }
  if (payload.table === 'games' && payload.type === 'UPDATE' && payload.record && payload.old_record) {
    return handleGameStatusChange(supabase, payload.old_record as GameRow, payload.record as GameRow, log)
  }
  return ok('ignored')
})
