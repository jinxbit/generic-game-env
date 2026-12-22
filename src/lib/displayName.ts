import type { User } from '@supabase/supabase-js'

/**
 * The name shown for a signed-in user: their custom display name
 * (`profiles.display_name`) if they've set one, otherwise the same
 * Discord-derived fallback chain used before that column existed. Other
 * players see this name, so an account with nothing but an email address
 * (one made in the Supabase dashboard, say) shows only the part before the
 * @, never the address.
 */
export function resolveDisplayName(user: User, profileDisplayName: string | null): string {
  return (
    profileDisplayName ??
    (user.user_metadata?.full_name as string | undefined) ??
    (user.user_metadata?.name as string | undefined) ??
    user.email?.split('@')[0] ??
    'Player'
  )
}
