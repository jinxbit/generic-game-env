import type { GameState, LoggedAction } from '@game-platform/sdk'
import { gunzipFromBase64, gzipToBase64 } from './gzip.ts'

/**
 * Large log entries kept outside `game_state`, with a stub in their place —
 * supabase/migrations/0009_game_history_entries.sql says why.
 *
 * In short: a rule-enforced game's state is stored as one gzipped blob that
 * every move reads, unpacks, repacks and rewrites. Nearly every log entry is
 * a few hundred bytes, but a few carry tens of KB of chronicle text, and in a
 * long 7 Ages game those few were most of the blob. Each of them is now
 * written once to `game_history_entries` (when the write that logged it is
 * stored), and the stored state keeps a stub instead: the entry's turn and
 * timestamp, its action's small fields (its type, playerId and anything else
 * under STUB_FIELD_MAX_BYTES as JSON), and `stubOf`, the row's id.
 *
 * A stub is enough for everything a normal move does with old entries: the
 * framework's undo/redo bookkeeping reads only types and player ids, the
 * fingerprint only the log's length, and a move's answer only sends entries
 * logged since the browser's cursor, which are never stubs yet. Wherever the
 * whole entry is needed — a replay (undo, redo, checkpoints), a read that
 * sends old entries to a browser, the chronicle functions, a game whose rules
 * read the log (`GameDefinition.rulesReadActionHistory`) — the Edge Functions
 * fill the stubs back in first with hydrateHistory. A stub never reaches a
 * browser: every response is built from a state hydrated at least from the
 * first entry it sends (`hydrateHistoryFrom` callers in
 * supabase/functions/_shared/gameEnforcement.ts).
 *
 * The stubbing itself (stubLargeEntries) only measures entries logged since
 * the last stored write (`stubbedTo` on the stored state, see
 * gameStateCompression.ts), so a move serialises its own new entry, not the
 * whole log again. Entries before that are the stored ones, unchanged (the log
 * is append-only, invariant 3), so a stored stub is put back at its position
 * even where the entry was hydrated in between: storing a hydrated state never
 * writes the same entry twice.
 */

/** An entry whose JSON is at least this long is kept outside game_state. */
export const STUB_MIN_BYTES = 4096

/** An action field whose JSON is at most this long stays on the stub. */
export const STUB_FIELD_MAX_BYTES = 256

/** A stored log entry standing in for one kept in game_history_entries. */
export type HistoryStub = LoggedAction & { stubOf: string }

/** One row to write to game_history_entries. */
export interface HistoryEntryRow {
  id: string
  game_id: string
  entry: string
}

export function isHistoryStub(entry: unknown): entry is HistoryStub {
  return typeof entry === 'object' && entry !== null && typeof (entry as Partial<HistoryStub>).stubOf === 'string'
}

function newRowId(): string {
  const crypto = globalThis.crypto
  if (crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
}

function makeStub(entry: LoggedAction, id: string): HistoryStub {
  const action: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(entry.action as unknown as Record<string, unknown>)) {
    if (value === undefined) continue
    if (key === 'type' || key === 'playerId' || JSON.stringify(value).length <= STUB_FIELD_MAX_BYTES) action[key] = value
  }
  return {
    action: action as unknown as LoggedAction['action'],
    turn: entry.turn,
    timestamp: entry.timestamp,
    ...(entry.viaAdminMode ? { viaAdminMode: entry.viaAdminMode } : {}),
    stubOf: id,
  }
}

/** How a game's log was stored when it was loaded: the stored entries (stubs included) and how far they were measured. */
export interface StoredHistory {
  history: LoggedAction[]
  stubbedTo: number
}

/**
 * The log as it is to be stored: positions before `stored.stubbedTo` keep
 * the stub stored there, if any, and each entry from there on that is
 * STUB_MIN_BYTES or longer as JSON becomes a new stub, with the row to write
 * for it. Returns `history` itself when nothing changed.
 */
export async function stubLargeEntries(gameId: string, history: LoggedAction[], stored: StoredHistory): Promise<{ history: LoggedAction[]; rows: HistoryEntryRow[] }> {
  let out: LoggedAction[] | null = null
  const rows: HistoryEntryRow[] = []
  const measuredTo = Math.min(stored.stubbedTo, stored.history.length)
  for (let i = 0; i < history.length; i++) {
    const entry = history[i]
    if (isHistoryStub(entry)) continue
    let stub: HistoryStub | null = null
    if (i < measuredTo) {
      const was = stored.history[i]
      if (isHistoryStub(was)) stub = was
    } else {
      const json = JSON.stringify(entry)
      if (json.length >= STUB_MIN_BYTES) {
        const id = newRowId()
        rows.push({ id, game_id: gameId, entry: await gzipToBase64(json) })
        stub = makeStub(entry, id)
      }
    }
    if (stub) {
      out ??= history.slice()
      out[i] = stub
    }
  }
  return { history: out ?? history, rows }
}

/** Does `history` hold a stub at `from` or later? */
export function hasHistoryStubsFrom(history: readonly unknown[], from = 0): boolean {
  for (let i = Math.max(0, from); i < history.length; i++) if (isHistoryStub(history[i])) return true
  return false
}

/** Reads game_history_entries rows by id (the Edge Functions pass one using the service role: the table is server-only). Missing ids are simply absent. */
export type HistoryEntryReader = (ids: string[]) => Promise<{ id: string; entry: string }[]>

/**
 * `history` with every stub from `from` on replaced by its whole entry, read
 * with `read`. Returns `history` itself when there is nothing to fill in.
 * Throws if a row is missing — a stub with no row means the game can't be
 * replayed, which must surface rather than send a stub to a browser.
 */
export async function hydrateHistory(read: HistoryEntryReader, history: LoggedAction[], from = 0): Promise<LoggedAction[]> {
  const wanted = new Map<string, number[]>()
  for (let i = Math.max(0, from); i < history.length; i++) {
    const entry = history[i]
    if (!isHistoryStub(entry)) continue
    const at = wanted.get(entry.stubOf)
    if (at) at.push(i)
    else wanted.set(entry.stubOf, [i])
  }
  if (wanted.size === 0) return history
  const found = new Map<string, string>()
  for (const row of await read([...wanted.keys()])) found.set(row.id, row.entry)
  const out = history.slice()
  for (const [id, positions] of wanted) {
    const gz = found.get(id)
    if (gz === undefined) throw new Error(`Log entry ${id} is missing from game_history_entries`)
    const entry = JSON.parse(await gunzipFromBase64(gz)) as LoggedAction
    for (const i of positions) out[i] = entry
  }
  return out
}

/** `state` with its log hydrated from `from` on (see hydrateHistory); `state` itself when there was nothing to fill in. */
export async function hydrateStateHistory<S extends GameState>(read: HistoryEntryReader, state: S, from = 0): Promise<S> {
  const history = await hydrateHistory(read, state.actionHistory, from)
  return history === state.actionHistory ? state : { ...state, actionHistory: history }
}
