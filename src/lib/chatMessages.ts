import type { ChatMessageRow } from './dbTypes'

/** `a` and `b` as one list, oldest first, each message once — the same row can arrive by fetch and by Realtime. */
export function mergeChatMessages(a: ChatMessageRow[], b: ChatMessageRow[]): ChatMessageRow[] {
  const byId = new Map<number, ChatMessageRow>()
  for (const message of a) byId.set(message.id, message)
  for (const message of b) byId.set(message.id, message)
  return [...byId.values()].sort((x, y) => x.id - y.id)
}

/**
 * The loaded messages brought up to date with a fresh read of the newest page
 * — for a tab that slept while its Realtime channel was down, which replays
 * nothing it missed. A full page that starts after everything loaded so far
 * may have unread rows missing in between, so then the page replaces the list
 * (`gap`) and scrolling up pages the rest in again; anything else just merges.
 */
export function catchUpChatMessages(loaded: ChatMessageRow[], latest: ChatMessageRow[], pageSize: number): { messages: ChatMessageRow[]; gap: boolean } {
  const lastLoaded = loaded.length > 0 ? loaded[loaded.length - 1].id : null
  const gap = lastLoaded !== null && latest.length >= pageSize && latest[0].id > lastLoaded
  return { messages: gap ? latest : mergeChatMessages(loaded, latest), gap }
}
