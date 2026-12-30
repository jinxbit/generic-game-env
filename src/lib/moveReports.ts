// "Bad move": a person's report of a computer player's move, kept in
// move_reports (supabase/migrations/0010_move_reports.sql) with the position
// it was made in, so whoever improves the computer player can put it back
// there and later test that it does better. The game's view asks for it
// (PlatformSlots.reportMove) and knows only which log entries it means; the
// position and the moves are added here. Written by the browser itself on both
// write paths: a report is no move and leaves the game alone.
//
// "Best move" is kept the same way: the moves as played, or those of a turn
// played again on the side (`replayed`), which stand nowhere in the game's log.
// What a report says of its moves is in `notes`, the game's own.

import { resolveHistory, type GameState, type LoggedAction } from '@game-platform/sdk'
import type { MoveReport } from '@game-platform/sdk/ui'
import { compressGameStateForStorage } from './gameStateCompression'
import { supabase } from './supabase'

export const MOVE_REPORT_COMMENT_MAX = 4000

/** `before`: the state just before `report.from`; `now`: a state whose log holds the moves. `replayed`: other moves made from `before`; `report.to` is then `from - 1`, as none of the log's are meant. */
export async function saveMoveReport(gameId: string, reporterId: string, report: MoveReport, before: GameState, now: GameState, replayed?: LoggedAction[]): Promise<{ ok: true } | { ok: false; error: string }> {
  const effective = new Set(resolveHistory(now.actionHistory).effective)
  const moves = replayed ?? now.actionHistory.slice(report.from, report.to + 1).filter((entry) => effective.has(entry))
  if (!moves.length) return { ok: false, error: 'This move has been taken back.' }
  const { error } = await supabase.from('move_reports').insert({
    game_id: gameId,
    reporter_id: reporterId,
    game_type: before.gameType,
    rules_version: before.rulesVersion,
    from_entry: report.from,
    to_entry: report.to,
    comment: report.comment.trim().slice(0, MOVE_REPORT_COMMENT_MAX),
    moves,
    // Without the log: the position is what counts, and a long game's log is many times its size.
    position: await compressGameStateForStorage({ ...before, actionHistory: [] }),
    notes: report.notes ?? null,
    // The commit where the host tells it, else when the page was built (vite.config.ts).
    build: __GIT_COMMIT_SHA__ || __BUILD_ID__,
  })
  return error ? { ok: false, error: error.message } : { ok: true }
}
