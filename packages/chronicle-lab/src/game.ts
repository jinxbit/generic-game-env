// Stages 0 and 1: the game log and the engine story.
//
// Stage 0 reads a game export (GamePage's "Copy game export") and starts the
// chronicle over: everything a chronicle pass wrote into the game (annals,
// ledger, sources, stories, podcasts, articles) is taken out, so the run
// writes its own from nothing. This is the only place the game's rules run
// (the narrative feed replays the log); every later stage reads the engine's
// output and the run's own files.
//
// Stage 1 writes the events the annals tell, one per line (events.jsonl) and
// readable (events.md), each marked in or out of the run's slice. A slice is
// cut here once, so every later stage sees the same cut:
// - `empire:e69` (an empire's id, with or without `empire:`),
// - `kind:battle` (a chronicle event kind; see events.md),
// - `turns:2-4` or `turns:3`,
// - `events:75,76,79`.
// Several slices narrow together (all must match).
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { findGameDefinition, registerGame, replayActions, resolveHistory, startingRulesVersion } from '@game-platform/sdk'
import { buildGenesisState } from '../../../src/lib/gameGenesis.ts'
import { eventText, gameDefinition, gameDefinitionV1, gameDefinitionV2, gameDefinitionV3, gameDefinitionV4, gameDefinitionV6, gameDefinitionV7, gameDefinitionV8, gameDefinitionV9, gameDefinitionV10, gameDefinitionV11, gameDefinitionV12, gameDefinitionV13, gameDefinitionV14, gameDefinitionV15, gameDefinitionV16, gameDefinitionV17, gameDefinitionV18, gameDefinitionV19, gameDefinitionV20, gameDefinitionV21, gameDefinitionV22, gameDefinitionV23, gameDefinitionV24, gameDefinitionV25, gameDefinitionV26, gameDefinitionV27, gameDefinitionV28, gameDefinitionV29, gameDefinitionV30, gameDefinitionV31, gameDefinitionV32, gameDefinitionV33, gameDefinitionV34, gameDefinitionV35, gameDefinitionV36, gameDefinitionV37, gameDefinitionV38, gameDefinitionV39, gameDefinitionV40, gameDefinitionV41, gameDefinitionV42, gameDefinitionV43, gameDefinitionV44, gameDefinitionV45, gameDefinitionV46, gameDefinitionV47, gameDefinitionV48, gameDefinitionV49, gameDefinitionV50, gameDefinitionV51, gameDefinitionV55, gameDefinitionV56, gameDefinitionV57, gameDefinitionV58, gameDefinitionV60, gameDefinitionV61, gameDefinitionV62, gameDefinitionV63, gameDefinitionV64, gameDefinitionV65, gameDefinitionV66, gameDefinitionV67, gameDefinitionV59, gameDefinitionV54, gameDefinitionV53, gameDefinitionV52, narrativeFeed, UNTOLD_KINDS, type ChronicleEvent, type GameData, type GameState, type NarrativeFeed } from '@game-platform/seven-ages/lab'

let registered = false
/** Registers 7 Ages (every rules version a recorded game may use), once: a version already registered (the workbench's server can load this module twice) is left as it is. */
export function registerSevenAges(): void {
  if (registered) return
  for (const d of [gameDefinition, gameDefinitionV57, gameDefinitionV58, gameDefinitionV60, gameDefinitionV61, gameDefinitionV62, gameDefinitionV63, gameDefinitionV64, gameDefinitionV65, gameDefinitionV66, gameDefinitionV67, gameDefinitionV59, gameDefinitionV56, gameDefinitionV55, gameDefinitionV54, gameDefinitionV53, gameDefinitionV52, gameDefinitionV51, gameDefinitionV50, gameDefinitionV49, gameDefinitionV48, gameDefinitionV47, gameDefinitionV46, gameDefinitionV45, gameDefinitionV44, gameDefinitionV43, gameDefinitionV42, gameDefinitionV41, gameDefinitionV40, gameDefinitionV39, gameDefinitionV38, gameDefinitionV37, gameDefinitionV36, gameDefinitionV35, gameDefinitionV34, gameDefinitionV33, gameDefinitionV32, gameDefinitionV31, gameDefinitionV30, gameDefinitionV29, gameDefinitionV28, gameDefinitionV27, gameDefinitionV26, gameDefinitionV25, gameDefinitionV24, gameDefinitionV23, gameDefinitionV22, gameDefinitionV21, gameDefinitionV20, gameDefinitionV19, gameDefinitionV18, gameDefinitionV17, gameDefinitionV16, gameDefinitionV15, gameDefinitionV14, gameDefinitionV13, gameDefinitionV12, gameDefinitionV11, gameDefinitionV10, gameDefinitionV9, gameDefinitionV8, gameDefinitionV7, gameDefinitionV6, gameDefinitionV4, gameDefinitionV3, gameDefinitionV2, gameDefinitionV1]) if (!findGameDefinition(d.id, d.rulesVersion)) registerGame(d)
  registered = true
}

export function hashOf(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 12)
}

/** The game state in a game export file (src/lib/gameStateExport.ts's format). */
export function decodeExport(text: string): GameState {
  const file = JSON.parse(text.trim()) as { schema?: string; gameStateZipped?: string }
  if (file.schema !== 'game-platform/game-state-export' || typeof file.gameStateZipped !== 'string') throw new Error('Not a game export: expected the JSON file from "Copy game export".')
  const state = JSON.parse(gunzipSync(Buffer.from(file.gameStateZipped, 'base64')).toString('utf8')) as GameState
  if (state.gameType !== gameDefinition.id) throw new Error(`Not a 7 Ages game (${String(state.gameType)}).`)
  return state
}

/** What chronicle passes wrote into a game: taken out so a run starts from nothing. */
const WRITTEN: (keyof GameData)[] = ['annals', 'annalsThroughEvent', 'annalsLedger', 'annalCritiques', 'annalSources', 'annalsSourcedThrough', 'chronicleStories', 'chroniclePodcasts', 'chronicleArticles']

export function freshState(state: GameState): GameState {
  const g = { ...state.game }
  for (const k of WRITTEN) delete g[k]
  return { ...state, game: g }
}

/** `empire:e7,e14`: the events of any of these empires (an empire slice of several picks them all). */
export type Slice = { kind: 'empire'; empires: string[] } | { kind: 'kind'; eventKind: string } | { kind: 'turns'; from: number; to: number } | { kind: 'events'; seqs: number[] }

export function parseSlice(text: string): Slice {
  const [head, ...rest] = text.split(':')
  const body = rest.join(':').trim()
  if (head === 'empire' && body) {
    const empires = [...new Set(body.split(',').map((x) => x.trim().replace(/^empire:/, '')).filter(Boolean))]
    if (empires.length) return { kind: 'empire', empires }
  }
  if (head === 'kind' && body) return { kind: 'kind', eventKind: body }
  if (head === 'turns' && /^\d+(-\d+)?$/.test(body)) {
    const [a, b] = body.split('-').map(Number)
    return { kind: 'turns', from: a, to: b ?? a }
  }
  if (head === 'events' && /^\d+(,\d+)*$/.test(body)) return { kind: 'events', seqs: body.split(',').map(Number) }
  throw new Error(`Unknown slice "${text}". Use empire:<id>[,<id>], kind:<event kind>, turns:<a>-<b> or events:<n>,<n>.`)
}

export function sliceLabel(slices: Slice[]): string {
  if (!slices.length) return 'whole game'
  return slices.map((s) => (s.kind === 'empire' ? `empire:${s.empires.join(',')}` : s.kind === 'kind' ? `kind:${s.eventKind}` : s.kind === 'turns' ? `turns:${s.from}-${s.to}` : `events:${s.seqs.join(',')}`)).join(' + ')
}

function matches(e: ChronicleEvent, s: Slice): boolean {
  if (s.kind === 'empire') return (e.empires ?? []).some((id) => s.empires.includes(id))
  if (s.kind === 'kind') return e.kind === s.eventKind
  if (s.kind === 'turns') return e.turn >= s.from && e.turn <= s.to
  return s.seqs.includes(e.seq)
}

/** The events the annals tell (never the untold kinds: turn starts, harvests, ...). */
export function toldEvents(state: GameState): ChronicleEvent[] {
  return state.game.chronicle.filter((e) => !UNTOLD_KINDS.has(e.kind))
}

/** The told events in the slices, or null when the run tells the whole game. */
export function sliceEvents(state: GameState, slices: Slice[]): number[] | null {
  if (!slices.length) return null
  return toldEvents(state).filter((e) => slices.every((s) => matches(e, s))).map((e) => e.seq)
}

export interface StoryEvent {
  seq: number
  turn: number
  kind: string
  /** The engine's line, de-gamed as the annals brief gives it (chronicleHappenings eventText): no players, unit names, rule numbers or ages. */
  text: string
  /** The game record's own line (stage 0, the game logs), unit names and all. Never sent to the annals. */
  record: string
  empires: { id: string; name: string }[]
  areas: string[]
  entities: string[]
  inSlice: boolean
}

/** Stage 1: the engine's story of the game, one record per told event. */
export function engineStory(state: GameState, feed: NarrativeFeed, slice: number[] | null): StoryEvent[] {
  const entities = new Map<number, Set<string>>()
  for (const r of feed.records) {
    if (r.takenBack) continue
    for (const seq of r.events) {
      const set = entities.get(seq) ?? new Set<string>()
      for (const id of r.entities) set.add(id)
      entities.set(seq, set)
    }
  }
  const inSlice = slice ? new Set(slice) : null
  return toldEvents(state).map((e) => ({
    seq: e.seq,
    turn: e.turn,
    kind: e.kind,
    text: eventText(e, state),
    record: e.text,
    empires: (e.empires ?? []).map((id) => ({ id, name: feed.empireNames[id] ?? id })),
    areas: e.areas ?? [],
    entities: [...(entities.get(e.seq) ?? [])].sort(),
    inSlice: inSlice ? inSlice.has(e.seq) : true,
  }))
}

/**
 * Stage 1 as Markdown: the engine's de-gamed lines (what the annals brief
 * says of each event). With `record`, stage 0's game log instead: the same
 * events in the game record's own words.
 */
export function storyMarkdown(events: StoryEvent[], label: string, record = false): string {
  const out = [
    record ? '# Game log' : '# Translate: the engine story',
    '',
    record ? 'The game record\'s own words for every told event, unit names and all. The annals never see these lines: they get the engine story (1-story/events.md).' : 'Each told event as the engine passes it on to the annals: no players, unit names, rule numbers or ages. The game log, in the game\'s own words, is 0-game/record.md.',
    '',
    `Slice: ${label}. ${events.filter((e) => e.inSlice).length} of ${events.length} told events are in it (marked ●).`,
    '',
  ]
  const kinds = new Map<string, number>()
  for (const e of events) kinds.set(e.kind, (kinds.get(e.kind) ?? 0) + 1)
  out.push(`Event kinds: ${[...kinds].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}`, '')
  let turn = -1
  for (const e of events) {
    if (e.turn !== turn) {
      turn = e.turn
      out.push(`## Turn ${turn}`, '')
    }
    const who = e.empires.map((x) => `${x.name} (${x.id})`).join(', ')
    out.push(`- ${e.inSlice ? '●' : '○'} #${e.seq} **${e.kind}**${who ? ` · ${who}` : ''}: ${record ? e.record : e.text}`)
  }
  return out.join('\n') + '\n'
}

/** Stage 0 and 1 together: the fresh state, its feed and the story. */
/**
 * The export's moves replayed through the engine as it is now, from a genesis
 * rebuilt from the state (as src/test/fixtures/productionGames does): so an
 * old export gets what the engine records today (builds, since 11 Dec 2026)
 * with no re-export. The chronicle passes' own moves (CHRONICLE_*) are left
 * out: a run writes its own, and their event numbers would no longer match.
 * Null, with why, when the replay fails (the run then uses the export as it is).
 */
export function replayExport(state: GameState): { state: GameState } | { problem: string } {
  try {
    const players = state.players.map((p, i) => ({ id: p.id, game_id: state.gameId, user_id: p.authUserId ?? `seat-${i}`, display_name: p.displayName, avatar_url: null, seat_index: i, color: p.color, is_active: true, ready_for_version: 0, joined_at: new Date(0).toISOString() }))
    const at = new Date(0).toISOString()
    const game = { id: state.gameId, game_type: state.gameType, room_code: 'LAB', name: 'Replayed in the lab', play_mode: state.playMode, status: 'active', min_players: players.length, max_players: players.length, created_by: players[0]?.user_id ?? 'lab', created_at: at, updated_at: at, settings: { skipHotseatPassGate: false, ruleEnforcementEnabled: true, hiddenInformationEnabled: state.hiddenInformationEnabled ?? false, gameOptions: state.options, rulesVersion: startingRulesVersion(state) }, config_version: 0, visibility: 'private', assets: Object.fromEntries(Object.entries(state.assets ?? {}).map(([kind, data]) => [kind, { mode: 'chosen', assetId: null, name: 'From the recorded game', data }])) }
    const genesis = buildGenesisState(game as never, players as never, state.setupRandom)
    const history = resolveHistory(state.actionHistory).effective.filter((e) => !String((e.action as { type?: string }).type).startsWith('CHRONICLE'))
    return { state: replayActions(genesis, history) as GameState }
  } catch (e) {
    return { problem: e instanceof Error ? e.message : String(e) }
  }
}

/**
 * The export's own event numbers -> today's replay's (prepare's): each event
 * the export recorded, matched by kind, turn and text, where the replay told
 * more around it. For annals written against the export, as the lab's tests'
 * recorded ones are. Identity when the replay fails or tells nothing new.
 */
export function replayedSeqs(exportText: string): Map<number, number> {
  registerSevenAges()
  const exported = decodeExport(exportText)
  const replayed = replayExport(exported)
  const out = new Map<number, number>()
  const fresh = 'state' in replayed ? replayed.state.game.chronicle : exported.game.chronicle
  const used = new Set<number>()
  const same = (a: string[] | undefined, b: string[] | undefined) => (a ?? []).join() === (b ?? []).join()
  for (const e of exported.game.chronicle) {
    const r = fresh.find((x) => !used.has(x.seq) && x.kind === e.kind && x.turn === e.turn && x.text.startsWith(e.text)) ?? fresh.find((x) => !used.has(x.seq) && x.kind === e.kind && x.turn === e.turn && same(x.empires, e.empires) && same(x.areas, e.areas))
    if (r) used.add(r.seq)
    out.set(e.seq, r ? r.seq : e.seq)
  }
  return out
}

export function prepare(exportText: string, slices: Slice[]): { state: GameState; feed: NarrativeFeed; story: StoryEvent[]; slice: number[] | null; replay: string | null } {
  registerSevenAges()
  const exported = decodeExport(exportText)
  const replayed = replayExport(exported)
  const state = freshState('state' in replayed ? replayed.state : exported)
  const feed = narrativeFeed(state)
  if (feed.problem) throw new Error(`The game can't be replayed here: ${feed.problem}`)
  const slice = sliceEvents(state, slices)
  if (slice && !slice.length) throw new Error(`The slice ${sliceLabel(slices)} has no told events.`)
  return { state, feed, story: engineStory(state, feed, slice), slice, replay: 'problem' in replayed ? replayed.problem : null }
}
