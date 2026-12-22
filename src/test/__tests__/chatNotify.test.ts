// Who a chat message pings, on both channels (notify-discord-chat,
// notify-web-push-chat): everyone else seated, unless they opted out.

import { describe, expect, it } from 'vitest'
import { chatRecipientIds } from '../../../supabase/functions/_shared/chatNotify.ts'

describe('chatRecipientIds', () => {
  it('pings everyone but the sender, each once', () => {
    expect(chatRecipientIds(['ann', 'ben', 'cat', 'ben'], 'ann', [])).toEqual(['ben', 'cat'])
  })

  it('pings a player with no profile row, or no saved choice: chat notifications are on by default', () => {
    expect(chatRecipientIds(['ann', 'ben', 'cat'], 'ann', [{ user_id: 'cat', preferences: null }])).toEqual(['ben', 'cat'])
  })

  it('leaves out only those who turned them off', () => {
    const profiles = [
      { user_id: 'ben', preferences: { chatNotificationsEnabled: false } },
      { user_id: 'cat', preferences: { chatNotificationsEnabled: true } },
    ]
    expect(chatRecipientIds(['ann', 'ben', 'cat'], 'ann', profiles)).toEqual(['cat'])
  })
})
