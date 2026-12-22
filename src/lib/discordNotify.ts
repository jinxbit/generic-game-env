// Discord "your turn" notifications. Each player either gets a DM from the
// optional notification bot (`DISCORD_BOT_TOKEN`, when they signed in with
// Discord — supabase/functions/_shared/discordSend.ts) or pastes in their own
// webhook URL (src/components/DiscordWebhookSettings.tsx) as the fallback. The actual "it's your turn" ping is sent server-side by the
// supabase/functions/notify-discord-turn Edge Function (triggered by a
// Database Webhook on game_state UPDATE, see that function's doc comment),
// using the service-role key to read the target player's webhook URL —
// browsers no longer need (or have RLS access) to read a co-player's
// webhook URL. `sendDiscordNotification` below still lives here for
// DiscordWebhookSettings.tsx's "Send test" button, which posts to the
// signed-in player's *own* webhook to confirm it's wired up correctly —
// that's not a leak since nothing about a co-player's webhook is exposed.

// Also imported by supabase/functions/notify-discord-turn, so the message
// format has one definition — this module is in the Edge Function graph:
// keep it free of app-only imports.

const WEBHOOK_URL_PATTERN = /^https:\/\/(?:discord\.com|discordapp\.com)\/api\/webhooks\/\d+\/[\w-]+$/

export function isDiscordWebhookUrl(url: string): boolean {
  return WEBHOOK_URL_PATTERN.test(url.trim())
}

/**
 * A signed-in Supabase Auth user's Discord snowflake ID (for `<@id>` mentions),
 * taken from their Discord OAuth identity — `UserIdentity.id` is the provider's
 * own user ID, not Supabase's internal identity row ID. `null` if the user never
 * signed in with Discord (e.g. the guest auth bypass).
 *
 * Also used server-side by supabase/functions/notify-discord-turn.
 */
export function discordUserIdFromIdentities(identities: { provider: string; id: string }[] | null | undefined): string | null {
  return identities?.find((identity) => identity.provider === 'discord')?.id ?? null
}

// The real pings are built by supabase/functions/notify-discord-turn with
// this same function; the "Send test" button uses it too. Game-agnostic: the
// title, turn label and phase label come from the game's own definition.
export function turnNotificationMessage(params: {
  /** The game's name (GameDefinition.title), or the site's for a message not about one game. */
  title: string
  /** What the turn number counts (GameDefinition.turnLabel), e.g. "Round". */
  turnLabel: string
  displayName: string
  /** Discord snowflake ID to `@mention` (so the recipient is actually pinged), or null to fall back to the bold display name. */
  discordUserId: string | null
  roomName: string
  roomCode: string
  /** The game's label for the current phase (e.g. "Picking"), or null to leave it out. */
  phase: string | null
  /** Turn/round number (GameState.turn), or null to leave it out. */
  round: number | null
  /** Deep link to the game, or null if the SITE_URL Edge Function secret isn't set — falls back to the room code. */
  gameUrl: string | null
}): string {
  const details = [params.round === null ? null : `${params.turnLabel} ${params.round}`, params.phase].filter((part): part is string => !!part)
  const detailText = details.length > 0 ? ` (${details.join(' · ')})` : ''
  // With a game link, the room name itself becomes the link instead of pasting
  // the raw URL below — without one, fall back to the room code on its own line.
  const roomName = params.gameUrl ? `[${params.roomName}](${params.gameUrl})` : params.roomName
  const fallback = params.gameUrl ? '' : `\nRoom \`${params.roomCode}\``
  const mention = params.discordUserId ? `<@${params.discordUserId}>` : `**${params.displayName}**`
  return `**${params.title}** — ${mention}, it's your turn in **${roomName}**${detailText}.${fallback}`
}

/**
 * The request body for one Discord message, which may ping nobody but its
 * recipient. Room names, display names and chat lines are other people's text,
 * and a webhook posts into the recipient's own server: without
 * `allowed_mentions`, a room called "@everyone" would ping that whole server.
 */
export function discordMessageBody(content: string, recipientDiscordId: string | null): string {
  return JSON.stringify({ content, allowed_mentions: { parse: [], users: recipientDiscordId ? [recipientDiscordId] : [] } })
}

/**
 * Posts one message to a player's own webhook, for the Profile page's "Send
 * test". Throws with the reason when Discord refuses it or can't be reached:
 * telling a deleted webhook from a working one is what the test is for.
 */
export async function sendDiscordNotification(webhookUrl: string, content: string, recipientDiscordId: string | null): Promise<void> {
  let response: Response
  try {
    response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: discordMessageBody(content, recipientDiscordId),
    })
  } catch {
    throw new Error('Couldn’t reach Discord. Check your connection and try again.')
  }
  if (response.status === 401 || response.status === 404) throw new Error('Discord doesn’t know this webhook any more. Create a new one and paste its URL here.')
  if (!response.ok) throw new Error(`Discord refused the message (error ${response.status}).`)
}
