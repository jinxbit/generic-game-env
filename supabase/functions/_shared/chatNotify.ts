// Who a chat message pings — shared by notify-discord-chat and
// notify-web-push-chat, so the two can't drift apart (as ./turnNotify.ts is
// for the turn pings).

import { resolveChatNotificationsEnabled } from '../../../src/lib/chatNotificationPreference.ts'

/** The fields of a `profiles` row this reads. `preferences` is free-form jsonb. */
export interface ChatProfile {
  user_id: string
  preferences: Record<string, unknown> | null
}

/**
 * The user ids to ping for `senderId`'s message: every other seated user, each
 * once, unless they turned chat notifications off. Someone with no profile row
 * has never saved a setting (nothing creates the row at sign-up), so they get
 * the default, as the Profile page shows them.
 */
export function chatRecipientIds(seatedUserIds: string[], senderId: string, profiles: ChatProfile[]): string[] {
  const stored = new Map(profiles.map((profile) => [profile.user_id, profile.preferences?.chatNotificationsEnabled]))
  return [...new Set(seatedUserIds)].filter((id) => {
    if (id === senderId) return false
    const value = stored.get(id)
    return resolveChatNotificationsEnabled(typeof value === 'boolean' ? value : null)
  })
}
