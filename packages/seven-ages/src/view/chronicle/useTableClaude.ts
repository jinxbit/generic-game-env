// The platform's askClaude with the table's Claude settings applied
// (chronicleClaude.ts): every request the chronicle sends, from any panel,
// runs on the model, effort, reply budget and batch choice the table set for
// its kind. Reads the latest state when a request is sent, so a request
// chained after a settings change uses the new settings.
import { useMemo, useRef } from 'react'
import { withClaudeSettings } from '../../chronicleClaude.ts'
import type { GameState } from '../../rules.ts'
import type { AskClaude } from './autoChapter.ts'

export function useTableClaude(state: GameState, askClaude: AskClaude | null): AskClaude | null {
  const latest = useRef(state)
  latest.current = state
  return useMemo(() => (askClaude ? (request) => askClaude(withClaudeSettings(latest.current.game.chronicleClaude, request)) : null), [askClaude])
}
