// The games on this machine's own Supabase (Lior, 11 Dec 2026: "can the lab
// support copying from and to the games that exist from the same local?").
//
// - From a game: its stored state, as a game export file under
//   `<runs>/games/`, which a run then starts from like any export (no
//   "Copy game export" by hand).
// - To a game: a run's kept annals, written into the game through the
//   game's own CHRONICLE_ANNALS action, one per kept pass in order, appended
//   to the stored log with the same compare-and-swap write as a move, so the
//   game replays them like annals Claude wrote in the game.
//
// Local only: it reads VITE_SUPABASE_URL and refuses any Supabase not on this
// machine: 127.0.0.1, localhost, or one of the machine's own network
// addresses (a dev box whose .env.local names its LAN address, such as nic's
// 192.168.20.50, so phones on the network reach the game), and takes the service-role key from
// LAB_SUPABASE_SERVICE_KEY or `supabase status`. A game with hidden
// information is refused for writing: its log carries per-viewer patches
// that only the Edge Functions record.
import { execSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import { join } from 'node:path'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { applyAction } from '@game-platform/sdk'
import type { GameAction, GameState } from '@game-platform/seven-ages/lab'
import { gunzipSync, gzipSync } from 'node:zlib'
import { decodeExport, registerSevenAges } from './game.ts'

// The platform's storage and export encodings (src/lib/gameStateCompression.ts, gameStateExport.ts), with node's zlib: gzip, base64.
const gz = (text: string) => gzipSync(Buffer.from(text, 'utf8')).toString('base64')
const ungz = (b64: string) => gunzipSync(Buffer.from(b64, 'base64')).toString('utf8')
type Stored = GameState | { __gz: string }
const fromStorage = (stored: Stored): GameState => ('__gz' in stored ? (JSON.parse(ungz(stored.__gz)) as GameState) : stored)
const forStorage = (s: GameState) => ({ __gz: gz(JSON.stringify(s)), status: s.status, phase: s.phase, turn: s.turn, pendingPlayerIds: s.pendingPlayerIds, activePlayerId: s.activePlayerId, turnOrder: s.turnOrder })
const exportText = (s: GameState) => JSON.stringify({ schema: 'game-platform/game-state-export', version: 1, exportedAt: new Date().toISOString(), gameStateZipped: gz(JSON.stringify(s)) }, null, 2)

/** This machine's own network addresses (every interface, IPv4 and IPv6). */
function ownAddresses(): string[] {
  return Object.values(networkInterfaces()).flatMap((list) => (list ?? []).map((a) => a.address))
}

/** Whether a Supabase URL points at this machine: loopback, or one of its own addresses (`own`, for tests). */
export function onThisMachine(url: string, own: string[] = ownAddresses()): boolean {
  let host: string
  try {
    const u = new URL(url)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false
    if (u.pathname !== '/' && u.pathname !== '') return false
    host = u.hostname.replace(/^\[|\]$/g, '')
  } catch {
    return false
  }
  return host === 'localhost' || host === '127.0.0.1' || host === '::1' || own.includes(host)
}

/** The local Supabase, or why there is none. */
export function localSupabase(): { ok: true; client: SupabaseClient; url: string } | { ok: false; error: string } {
  const url = process.env.VITE_SUPABASE_URL ?? ''
  if (!onThisMachine(url)) return { ok: false, error: `The lab only connects to a Supabase on this machine; VITE_SUPABASE_URL is ${url ? `"${url}"` : 'not set'}.` }
  let key = process.env.LAB_SUPABASE_SERVICE_KEY ?? ''
  if (!key) {
    try {
      const env = execSync('npx supabase status -o env', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 30_000 })
      key = /^SERVICE_ROLE_KEY="?([^"\n]+)"?/m.exec(env)?.[1] ?? ''
    } catch {
      // Not running, or no CLI: said below.
    }
  }
  if (!key) return { ok: false, error: 'No service-role key: start the local stack (supabase start), or set LAB_SUPABASE_SERVICE_KEY.' }
  return { ok: true, client: createClient(url, key, { auth: { persistSession: false } }), url }
}

function client(): SupabaseClient {
  const s = localSupabase()
  if (!s.ok) throw new Error(s.error)
  return s.client
}

export interface LocalGame {
  id: string
  name: string
  code: string | null
  status: string
  playMode: string
  updatedAt: string
  turn: number | null
  /** Where its annals reach, and how many entries: what a push would add to. */
  annalsThrough: number
  annals: number
  lastEvent: number
  hiddenInformation: boolean
  /** Its empires, with the codes slices and passes use (`empire:e69`): those on the map, then the fallen. */
  empires: LocalEmpire[]
}

export interface LocalEmpire {
  /** The empire's code, as in `empire:e69` and pass folders (`turn-05-e69`). */
  id: string
  name: string
  /** The player who holds (or held) it. */
  player: string
  fallen: boolean
}

/** A game's empires with their codes: those on the map in the game's own order, then the fallen; each empire once. */
export function empiresOf(state: GameState): LocalEmpire[] {
  const player = (id: string) => state.players.find((p) => p.id === id)?.displayName ?? id
  const seen = new Set<string>()
  const out: LocalEmpire[] = []
  for (const [list, fallen] of [[Object.values(state.game.empires), false], [state.game.fallen, true]] as const) {
    for (const e of list) {
      if (seen.has(e.id)) continue
      seen.add(e.id)
      out.push({ id: e.id, name: e.name, player: player(e.owner), fallen })
    }
  }
  return out
}

/** The 7 Ages games on the local Supabase, newest first. */
export async function listLocalGames(): Promise<LocalGame[]> {
  registerSevenAges()
  const db = client()
  const { data: games, error } = await db.from('games').select('id, name, room_code, status, play_mode, updated_at, game_type').eq('game_type', 'seven-ages').order('updated_at', { ascending: false }).limit(50)
  if (error) throw new Error(error.message)
  const out: LocalGame[] = []
  for (const g of games ?? []) {
    const state = await stateOf(db, g.id as string).catch(() => null)
    out.push({
      id: g.id as string,
      name: (g.name as string) ?? '',
      code: (g.room_code as string | null) ?? null,
      status: g.status as string,
      playMode: g.play_mode as string,
      updatedAt: g.updated_at as string,
      turn: state?.state.turn ?? null,
      annalsThrough: state?.state.game.annalsThroughEvent ?? 0,
      annals: state?.state.game.annals?.length ?? 0,
      lastEvent: state?.state.game.chronicle.at(-1)?.seq ?? 0,
      hiddenInformation: !!state?.state.hiddenInformationEnabled,
      empires: state ? empiresOf(state.state) : [],
    })
  }
  return out
}

/**
 * A local game's stored state. Its log may hold stubs for large entries the
 * Edge Functions keep in game_history_entries (src/lib/historyStubs.ts):
 * `hydrate` puts each whole entry back, for anything that reads the log.
 */
async function stateOf(db: SupabaseClient, gameId: string, options: { hydrate?: boolean } = {}): Promise<{ state: GameState; version: number; compressed: boolean }> {
  const { data, error } = await db.from('game_state').select('state, version').eq('game_id', gameId).maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) throw new Error('That game has no state yet (not started).')
  const stored = data.state as Stored
  const state = fromStorage(stored)
  return { state: options.hydrate ? await hydrated(db, state) : state, version: data.version as number, compressed: '__gz' in stored }
}

/** `state` with every stub in its log replaced by the whole entry from game_history_entries (the same encoding as src/lib/historyStubs.ts). */
async function hydrated(db: SupabaseClient, state: GameState): Promise<GameState> {
  const ids = state.actionHistory.map((e) => (e as { stubOf?: unknown }).stubOf).filter((id): id is string => typeof id === 'string')
  if (ids.length === 0) return state
  const found = new Map<string, string>()
  for (let i = 0; i < ids.length; i += 50) {
    const { data, error } = await db.from('game_history_entries').select('id, entry').in('id', ids.slice(i, i + 50))
    if (error) throw new Error(error.message)
    for (const row of data ?? []) found.set(row.id as string, row.entry as string)
  }
  const actionHistory = state.actionHistory.map((e) => {
    const id = (e as { stubOf?: unknown }).stubOf
    if (typeof id !== 'string') return e
    const gzipped = found.get(id)
    if (gzipped === undefined) throw new Error(`Log entry ${id} is missing from game_history_entries.`)
    return JSON.parse(ungz(gzipped)) as GameState['actionHistory'][number]
  })
  return { ...state, actionHistory }
}

/** Save a local game's state as an export file under `<runs>/games/`; returns its path, for a new run's `file`. */
export async function importLocalGame(runs: string, gameId: string): Promise<{ file: string; name: string }> {
  registerSevenAges()
  const db = client()
  const { state } = await stateOf(db, gameId, { hydrate: true })
  const text = exportText(state)
  decodeExport(text)
  const dir = join(runs, 'games')
  mkdirSync(dir, { recursive: true })
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 13)
  const file = join(dir, `${gameId.slice(0, 8)}-${stamp}.json`)
  writeFileSync(file, text)
  return { file, name: `${gameId.slice(0, 8)} at turn ${state.turn}` }
}

/** A run's kept annals passes, in order: each pass's kept entries and the ledger as it stood after it. */
export function keptPasses(runDir: string): { pass: string; through: number; entries: unknown[]; ledger: string | null }[] {
  const annals = join(runDir, '2-annals')
  if (!existsSync(annals)) return []
  const out: { pass: string; through: number; entries: unknown[]; ledger: string | null }[] = []
  for (const p of readdirSync(annals).sort()) {
    const passFile = join(annals, p, 'pass.json')
    if (!existsSync(passFile)) continue
    const meta = JSON.parse(readFileSync(passFile, 'utf8')) as { through?: number; status?: string }
    const keep = readdirSync(join(annals, p)).filter((d) => existsSync(join(annals, p, d, 'parsed.json'))).sort().at(-1)
    if (!keep || typeof meta.through !== 'number') continue
    const parsed = JSON.parse(readFileSync(join(annals, p, keep, 'parsed.json'), 'utf8')) as { entries?: unknown[]; ledger?: string | null }
    if (!parsed.entries?.length) continue
    out.push({ pass: p, through: meta.through, entries: parsed.entries, ledger: parsed.ledger ?? null })
  }
  return out.sort((a, b) => a.through - b.through)
}

/**
 * Write a run's kept annals into a local game: each pass past where the
 * game's annals reach, as a CHRONICLE_ANNALS action for the game's first
 * seat, then one compare-and-swap write. Returns what was written.
 */
export async function pushRunToGame(runDir: string, gameId: string): Promise<{ written: string[]; skipped: string[]; annalsThrough: number }> {
  registerSevenAges()
  const db = client()
  // Hydrated, so the whole log is written back: the next server write stubs
  // its large entries again (as new rows; the old ones are left unused).
  const { state: stored, version } = await stateOf(db, gameId, { hydrate: true })
  if (stored.hiddenInformationEnabled) throw new Error('That game hides information: its log is written only by the server. Use a game without hidden information (a hotseat game).')
  const runGame = decodeExport(readFileSync(join(runDir, '0-game', 'game.json'), 'utf8'))
  if (runGame.gameId !== stored.gameId) throw new Error(`This run was made from another game (${runGame.gameId}).`)
  const last = stored.actionHistory.at(-1)?.action as { type?: string } | undefined
  if (last?.type === 'UNDO_ACTION') throw new Error('The game has an undone move waiting to be redone: writing now would discard it. Redo or play on first.')
  let state = stored
  const written: string[] = []
  const skipped: string[] = []
  for (const p of keptPasses(runDir)) {
    if (p.through <= (state.game.annalsThroughEvent ?? 0)) {
      skipped.push(`${p.pass} (the game's annals already reach #${state.game.annalsThroughEvent})`)
      continue
    }
    const action = { type: 'CHRONICLE_ANNALS', playerId: state.turnOrder[0], entries: p.entries, coversThroughEvent: p.through, ...(p.ledger ? { ledger: p.ledger } : {}), auto: true } as unknown as GameAction
    const r = applyAction(state as never, action as never)
    if (!r.ok) throw new Error(`${p.pass}: the game refused it: ${r.error}`)
    state = r.state as unknown as GameState
    written.push(p.pass)
  }
  if (!written.length) return { written, skipped, annalsThrough: state.game.annalsThroughEvent ?? 0 }
  const enforced = (await db.from('games').select('settings').eq('id', gameId).maybeSingle()).data?.settings?.ruleEnforcementEnabled === true
  const value = enforced ? forStorage(state) : state
  const { data, error } = await db.from('game_state').update({ state: value, turn: state.turn, active_player_id: state.activePlayerId, version: version + 1 }).eq('game_id', gameId).eq('version', version).select('version')
  if (error) throw new Error(error.message)
  if (!data?.length) throw new Error('The game changed meanwhile (a move landed): push again.')
  return { written, skipped, annalsThrough: state.game.annalsThroughEvent ?? 0 }
}
