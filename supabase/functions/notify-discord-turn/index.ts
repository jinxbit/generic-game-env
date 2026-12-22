// Sends "it's your turn" Discord pings for async games. Runs server-side
// (Supabase Edge Function) instead of a player's browser — see
// src/lib/discordNotify.ts and README.md's "Discord turn notifications"
// section for why this moved off the client (webhook URLs no longer need
// to be readable by co-players, and the ping no longer depends on a
// browser tab staying open after the triggering write).
//
// Trigger: a Supabase Database Webhook on `game_state` UPDATE (registered by
// the Set Up Discord Notifications workflow, see README) POSTs the standard
// Database Webhook payload here — `{ type: 'UPDATE', table: 'game_state',
// record, old_record }` — with `record`/`old_record` being the new/old
// game_state rows. Configure the webhook to send a custom header
// `x-webhook-secret: <a random value>` and set that same value as this
// function's `DISCORD_NOTIFY_WEBHOOK_SECRET` secret, so this endpoint can't
// be triggered by anyone who finds the URL.
//
// That one webhook feeds two different pings. Besides "it's your turn", this
// function also sends the **game finished** lifecycle ping, because a game
// finishing *is* a `game_state` UPDATE — same table, same event, same
// payload. Watching it from notify-discord-lifecycle instead would mean a
// second hook and a second function invocation on every action write in
// every game to catch the one write per game that completes it. The other
// three lifecycle events are on other tables and are that function's; see
// its doc comment.
//
// `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` are provided automatically
// in the Edge Function runtime — the service-role key is what lets this
// read any player's `profiles.discord_webhook_url` regardless of RLS
// (`profiles` is own-row readable only, since no browser needs another
// player's webhook URL), and lets it call
// `auth.admin.getUserById` to resolve each player's Discord snowflake ID
// (from their Discord OAuth identity) so the ping can `@mention` them —
// a plain name in a webhook message doesn't actually notify anyone.
//
// Delivery: a DM from the notification bot (`DISCORD_BOT_TOKEN` secret) when
// the player signed in with Discord, falling back to their personal webhook
// URL — see _shared/discordSend.ts.

import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import { gameLabels } from '../_shared/games.ts'
import { turnNotificationMessage } from '../../../src/lib/discordNotify.ts'
import { hasDestination, loadDiscordWebhooks, resolveDiscordUserId, roomText, sendDiscordToPlayer, sendDiscordToUsers } from '../_shared/discordSend.ts'
import { gameUrlFor, type InvocationLog, lookupFailed, ok, type SendOutcome, serveNotify } from '../_shared/notify.ts'
import { type GameStateRow, justFinished, newlyPendingActorIds, phaseLabel, turnNumber } from '../_shared/turnNotify.ts'

// The message itself (turnNotificationMessage) comes from
// src/lib/discordNotify.ts, shared with the "Send test" button, so the two
// can't drift apart.

async function handleGameFinished(supabase: SupabaseClient, gameId: string, log: InvocationLog): Promise<Response> {
  const { data: game, error: gameError } = await supabase.from('games').select('room_code, name, play_mode, game_type').eq('id', gameId).maybeSingle()
  if (gameError) return lookupFailed('game', gameError)
  // Live players watched it end over Realtime; hotseat is one shared device.
  // Same async-only rule as the turn ping below.
  if (!game || game.play_mode !== 'async') return ok('not an async game')

  const { data: players, error: playersError } = await supabase.from('players').select('user_id').eq('game_id', gameId)
  if (playersError) return lookupFailed('players', playersError)
  const userIds = (players as { user_id: string }[]).map((p) => p.user_id)
  if (userIds.length === 0) return ok('no players')

  const loaded = await loadDiscordWebhooks(supabase, userIds)
  if ('error' in loaded) return lookupFailed('profiles', loaded.error)
  const message = `**${gameLabels(game.game_type).title}** — ${roomText(game.name, game.room_code, gameUrlFor(game.room_code))} has finished!`
  log.sends = await sendDiscordToUsers(supabase, userIds, loaded.webhooks, message)
  return ok('ok')
}

serveNotify<GameStateRow>('notify_discord_turn', 'DISCORD_NOTIFY_WEBHOOK_SECRET', async (payload, supabase, log) => {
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

  const gameUrl = gameUrlFor(game.room_code)
  const phase = phaseLabel(payload.record.state, game.game_type)
  const labels = gameLabels(game.game_type)
  const round = turnNumber(payload.record.state)
  log.phase = phase
  log.round = round

  const { data: players, error: playersError } = await supabase
    .from('players')
    .select('id, user_id, display_name')
    .in('id', nowPending)
  if (playersError) return lookupFailed('players', playersError)
  if (!players || players.length === 0) return ok('no matching players')

  const loaded = await loadDiscordWebhooks(
    supabase,
    players.map((p) => p.user_id),
  )
  if ('error' in loaded) return lookupFailed('profiles', loaded.error)

  log.sends = await Promise.all(
    players.map(async (player): Promise<SendOutcome> => {
      const webhookUrl = loaded.webhooks.get(player.user_id)
      if (!hasDestination(webhookUrl)) return { playerId: player.id, userId: player.user_id, result: 'no-webhook' }

      // Look up the player's Discord snowflake ID: it addresses the bot DM and
      // lets the ping @mention them (a plain name in a webhook message doesn't
      // notify anyone) — falls back to the bold display name if the lookup
      // fails or they never signed in with Discord (e.g. the guest auth bypass).
      const discordUserId = await resolveDiscordUserId(supabase, player.user_id)

      const outcome = await sendDiscordToPlayer({
        discordUserId,
        webhookUrl,
        content: turnNotificationMessage({
          title: labels.title,
          turnLabel: labels.turnLabel,
          displayName: player.display_name,
          discordUserId,
          roomName: game.name,
          roomCode: game.room_code,
          phase,
          round,
          gameUrl,
        }),
      })
      return { playerId: player.id, userId: player.user_id, result: outcome.result, detail: outcome.detail }
    }),
  )

  return ok('ok')
})
