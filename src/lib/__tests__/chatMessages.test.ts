import { describe, expect, it } from 'vitest'
import { catchUpChatMessages, mergeChatMessages } from '../chatMessages'
import type { ChatMessageRow } from '../dbTypes'

const rows = (...ids: number[]): ChatMessageRow[] => ids.map((id) => ({ id, game_id: null, sender_id: 'bob', body: `msg ${id}`, created_at: '' }))
const ids = (messages: ChatMessageRow[]) => messages.map((m) => m.id)

describe('mergeChatMessages', () => {
  it('keeps each message once, oldest first', () => {
    expect(ids(mergeChatMessages(rows(3, 4), rows(1, 2, 3)))).toEqual([1, 2, 3, 4])
  })
})

describe('catchUpChatMessages', () => {
  it('adds the missed messages after the loaded ones', () => {
    const { messages, gap } = catchUpChatMessages(rows(1, 2, 3), rows(2, 3, 4), 3)
    expect(ids(messages)).toEqual([1, 2, 3, 4])
    expect(gap).toBe(false)
  })

  it('starts over from the newest page when more than a page was missed', () => {
    const { messages, gap } = catchUpChatMessages(rows(1, 2, 3), rows(7, 8, 9), 3)
    expect(ids(messages)).toEqual([7, 8, 9])
    expect(gap).toBe(true)
  })

  it('merges a short page even with nothing in common, since nothing can be missing', () => {
    expect(catchUpChatMessages(rows(1), rows(5, 6), 3)).toMatchObject({ gap: false })
  })
})
