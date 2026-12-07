/**
 * The view push's wire names, shared by the server that sends it
 * (supabase/functions/_shared/gameEnforcement.ts's viewPushMessages) and the
 * client that receives it (gameApi.ts's subscribeToGameState). Each user gets
 * a private Realtime Broadcast topic per game; migration 0004_view_push.sql's
 * realtime.messages policy matches this exact shape, so change all three
 * together.
 *
 * Imported by the Edge Functions: keep it free of the Supabase client and of
 * extensionless relative imports.
 */

/** The private Broadcast topic a user's view pushes for one game go to. */
export function viewPushTopic(gameId: string, userId: string): string {
  return `game-view:${gameId}:${userId}`
}

/** The Broadcast event a view-delta is sent as. */
export const VIEW_PUSH_EVENT = 'view-delta'
