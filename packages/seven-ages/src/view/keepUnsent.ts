// Text a player wrote isn't lost when sending it fails. A box is cleared as
// soon as its text is sent, so the next thing can be written; if the
// platform's answer comes back and the game doesn't hold the text (the
// connection dropped, the server refused it), it goes back into the box.
//
// The platform's onAction resolves once the write was answered, but not with
// how it went (@game-platform/sdk's ui.ts), so the game itself is asked: the
// answer's state and this hook's own update are drawn together, and the check
// runs after that draw. A host that returns no promise is left alone.

import { useCallback, useEffect, useState } from 'react'
import type { GameState } from '../rules.ts'
import type { GameAction, PlayerId } from '../types.ts'

interface Answered {
  stored: (s: GameState) => boolean
  giveBack: () => void
}

/** `keep(onAction(…), stored, giveBack)`: once answered, `giveBack` runs unless `stored` finds the text in the game. */
export function useKeepUnsent(state: GameState): (sent: unknown, stored: Answered['stored'], giveBack: Answered['giveBack']) => void {
  const [answered, setAnswered] = useState<Answered[]>([])
  useEffect(() => {
    if (!answered.length) return
    for (const x of answered) if (!x.stored(state)) x.giveBack()
    setAnswered([])
  }, [answered, state])
  return useCallback((sent, stored, giveBack) => {
    if (sent instanceof Promise) void sent.then(() => setAnswered((all) => [...all, { stored, giveBack }]))
  }, [])
}

/** Whether an action of this type was logged since the game was `before` (a pasted reply kept: a story, an episode, sources). */
export function actionStored(before: GameState, type: GameAction['type']): (s: GameState) => boolean {
  const from = before.actionHistory.length
  return (s) => s.actionHistory.slice(from).some((e) => e.action.type === type)
}

/** Whether a note sent when the game was `before` is in the journal now (the same words may have been noted earlier). */
export function noteStored(before: GameState, author: PlayerId, text: string): (s: GameState) => boolean {
  const count = (s: GameState) => s.game.journal.filter((n) => n.author === author && n.text === text.trim()).length
  const was = count(before)
  return (s) => count(s) > was
}
