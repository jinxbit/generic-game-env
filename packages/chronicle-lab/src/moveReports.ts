// "Bad move": the computer player's moves a person reported from "What
// happened" (the platform's src/lib/moveReports.ts, table move_reports), as
// files for whoever improves the computer player. One file per report, named
// by when it was made; one already written is left alone, so notes added to it
// stay. A file is a test case as it is: `explain(position, moves[0].playerId,
// moves[0].action)` thinks that move through again.
//
// "Best move" comes the same way: the best there was in the position, as it
// was played or as a person played it again on the side (`best`). Its moves are
// a whole action or choice of actions, everybody's, from `position` on:
// `applyLoggedAction` makes them again one by one, with the same dice. They
// are not moves to be ashamed of, so they go to a folder of their own.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { LoggedAction } from '@game-platform/sdk'
import type { GameState } from '@game-platform/seven-ages/lab'

export interface ReportedMove {
  id: string
  /** Null once the room is deleted. */
  gameId: string | null
  at: string
  comment: string
  rulesVersion: number
  /** The commit of the page it was reported from, or when it was built (base 36 milliseconds). */
  build: string
  /** The places of `moves` in the game's log. */
  from: number
  to: number
  /** The game just before the first of `moves`, with an empty log. */
  position: GameState
  /** The moves meant, as logged, with the numbers drawn. */
  moves: LoggedAction[]
  /** What the computer player said it was thinking, when that was worked out in time: `{ thoughts }` (seven-ages ai/thoughts.ts). */
  notes: unknown
  /** Set for a best move: as it was 'played' in the game, or 'replayed' by hand from the position (`from` is where in the log that is, and none of the log's own moves are meant). */
  best?: 'played' | 'replayed'
  /** Whose best move it is. */
  player?: string
  /** What had been played in the game instead of a replayed one. */
  instead?: LoggedAction[]
}

/** What the game's view says of a best move (seven-ages view/table/bestMove.ts BestMoveNotes). */
type BestNotes = Required<Pick<ReportedMove, 'best' | 'player'>> & Pick<ReportedMove, 'instead'>
const bestOf = (notes: unknown): Partial<BestNotes> => {
  const n = notes as BestNotes | null
  return n?.best ? { best: n.best, player: n.player, ...(n.instead ? { instead: n.instead } : {}) } : {}
}

const PAGE = 20

/** The reports of 7 Ages moves, oldest first. `db` needs the service role: nobody else may read them. */
export async function readMoveReports(db: SupabaseClient): Promise<ReportedMove[]> {
  const out: ReportedMove[] = []
  for (;;) {
    const { data, error } = await db.from('move_reports').select('*').eq('game_type', 'seven-ages').order('created_at', { ascending: true }).range(out.length, out.length + PAGE - 1)
    if (error) throw new Error(error.message)
    for (const r of data ?? []) {
      const stored = r.position as GameState | { __gz: string }
      const position = '__gz' in stored ? (JSON.parse(gunzipSync(Buffer.from(stored.__gz, 'base64')).toString('utf8')) as GameState) : stored
      out.push({ id: r.id, gameId: r.game_id, at: r.created_at, comment: r.comment, rulesVersion: r.rules_version, build: r.build, from: r.from_entry, to: r.to_entry, position, moves: r.moves, notes: r.notes, ...bestOf(r.notes) })
    }
    if ((data ?? []).length < PAGE) return out
  }
}

/** Writes each report into `dir`, or a best move into `best-moves` beside it, as `<when>-<id>.json`, but for those already there. */
export function writeMoveReports(reports: ReportedMove[], dir: string): { file: string; report: ReportedMove; isNew: boolean }[] {
  return reports.map((report) => {
    const to = report.best ? join(dirname(dir), 'best-moves') : dir
    mkdirSync(to, { recursive: true })
    const file = join(to, `${new Date(report.at).toISOString().replace(/[-:]/g, '').slice(0, 15)}-${report.id.slice(0, 8)}.json`)
    const isNew = !existsSync(file)
    if (isNew) writeFileSync(file, JSON.stringify(report))
    return { file, report, isNew }
  })
}
