// Sends "it's your turn" Web Push notifications for async games — the
// notification-half of PWA support. Structurally identical to
// notify-discord-turn (see that function's doc comment for the full
// rationale on why this runs server-side). Who to ping is decided by
// ../_shared/turnNotify.ts, shared with notify-discord-turn; the delivery is
// ../_shared/webPush.ts, shared with the other notify-web-push-* functions.
//
// Trigger: the *same* Supabase Database Webhook on `game_state` UPDATE that
// triggers notify-discord-turn can also target this function (Database
// Webhooks support multiple targets per table/event) — see README's "Push
// notifications" section for setup, including this function's own secret
// header so it can't be triggered by anyone who finds the URL.
//
// Like notify-discord-turn, that one webhook feeds two pings: "it's your
// turn", and the **game finished** lifecycle push, since a game finishing is
// itself a `game_state` UPDATE. See notify-discord-turn's doc comment for
// why that moved here out of notify-web-push-lifecycle, which still sends
// the three lifecycle pings that live on other tables.

import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import { gameLabels } from '../_shared/games.ts'
import { type InvocationLog, lookupFailed, ok, serveNotify } from '../_shared/notify.ts'
import { type GameStateRow, justFinished, newlyPendingActorIds, phaseLabel, turnNumber } from '../_shared/turnNotify.ts'
import { pushGameUrl, pushToUsers } from '../_shared/webPush.ts'

async function handleGameFinished(supabase: SupabaseClient, gameId: string, log: InvocationLog): Promise<Response> {
  const { data: game, error: gameError } = await supabase.from('games').select('room_code, name, play_mode, game_type').eq('id', gameId).maybeSingle()
  if (gameError) return lookupFailed('game', gameError)
  // Live players watched it end over Realtime; hotseat is one shared device.
  if (!game || game.play_mode !== 'async') return ok('not an async game')

  const { data: players, error: playersError } = await supabase.from('players').select('user_id').eq('game_id', gameId)
  if (playersError) return lookupFailed('players', playersError)
  const userIds = (players as { user_id: string }[]).map((p) => p.user_id)
  if (userIds.length === 0) return ok('no players')

  const message = { title: gameLabels(game.game_type).title, body: `${game.name} has finished!`, url: pushGameUrl(game.room_code) }
  return (await pushToUsers(supabase, userIds, message, log)) ?? ok('ok')
}

serveNotify<GameStateRow>('notify_web_push', 'PUSH_NOTIFY_WEBHOOK_SECRET', async (payload, supabase, log) => {
  if (payload.type !== 'UPDATE' || payload.table !== 'game_state' || !payload.record || !payload.old_record) {
    return ok('ignored')
  }

  // The write that completes a game leaves nobody pending, so these two
  // branches can't both have something to say about the same payload.
  log.gameId = payload.record.game_id
  if (justFinished(payload.old_record.state, payload.record.state)) {
    log.phase = 'finished'
    return handleGameFinished(supabase, payload.record.game_id, log)
  }

  const nowPending = newlyPendingActorIds(payload.old_record, payload.record)
  log.nowPending = nowPending
  if (nowPending.length === 0) {
    return ok('no new pending players')
  }

  const gameId = payload.record.game_id

  const { data: game, error: gameError } = await supabase
    .from('games')
    .select('room_code, name, play_mode, game_type')
    .eq('id', gameId)
    .maybeSingle()
  if (gameError) return lookupFailed('game', gameError)
  // Live players already get pushed the update via Realtime; hotseat is one
  // shared device with nobody to page. Only async games need a ping.
  if (!game || game.play_mode !== 'async') return ok('not an async game')

  const phase = phaseLabel(payload.record.state, game.game_type)
  const labels = gameLabels(game.game_type)
  const round = turnNumber(payload.record.state)
  // Same detail format as src/lib/discordNotify.ts's turnNotificationMessage.
  const details = [round === null ? null : `${labels.turnLabel} ${round}`, phase].filter((part): part is string => !!part)
  const detailText = details.length > 0 ? ` (${details.join(' · ')})` : ''
  log.phase = phase
  log.round = round

  const { data: players, error: playersError } = await supabase.from('players').select('id, user_id').in('id', nowPending)
  if (playersError) return lookupFailed('players', playersError)
  if (!players || players.length === 0) return ok('no matching players')

  const message = { title: labels.title, body: `It's your turn in ${game.name}${detailText}.`, url: pushGameUrl(game.room_code) }
  const userIds = players.map((p) => p.user_id)
  return (await pushToUsers(supabase, userIds, message, log)) ?? ok('ok')
})
