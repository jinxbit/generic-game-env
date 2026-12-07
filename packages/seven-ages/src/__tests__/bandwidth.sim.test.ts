// @vitest-environment node
// Bandwidth simulation for 7 Ages: plays bot games and measures, per action,
// what actually crosses the wire on the rule-enforced paths, using the real
// server-side builders (recordEntryViews / viewerEntry / flippedSince, the
// same calls respondWithViewLog makes). Not part of the suite: run with
//   BW_SIM=1 npx vitest run packages/seven-ages/src/__tests__/bandwidth.sim.test.ts
import { gzipSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'
import { describe, it } from 'vitest'
import { flippedSince, recordEntryViews, viewerEntry, viewOf, redactStateForPlayer, type GameState as SdkState, type LoggedAction } from '@game-platform/sdk'
import { simplestMove } from '../bots.ts'
import type { GameState } from '../rules.ts'
import { newGame, play } from '../testing.ts'
import { hashGameStateView } from '../../../../src/lib/gameStateHash.ts'

const enc = new TextEncoder()
const raw = (v: unknown) => enc.encode(JSON.stringify(v)).length
const gz = (v: unknown) => gzipSync(JSON.stringify(v)).length
const GAME_ID = '6f1c2a3e-8d4b-4c1a-9e7f-2b5d6c8a9f01'
const UUID = 'f3a1b2c4-5d6e-4f70-8a9b-0c1d2e3f4a5b'

// A postgres_changes message for one game_state_meta UPDATE, shaped like what
// Supabase Realtime pushes (columns list + record + old_record).
function realtimeMetaMessage(s: SdkState, version: number) {
  const record = { game_id: GAME_ID, status: s.status, phase: s.phase, turn: s.turn, version, pending_player_ids: s.pendingPlayerIds.map(() => UUID), active_player_id: s.activePlayerId ? UUID : null, updated_at: '2026-12-07T12:00:00.123456+00:00' }
  return {
    event: 'postgres_changes', ref: null, topic: `realtime:game_state:${GAME_ID}`,
    payload: { ids: [12345678], data: { schema: 'public', table: 'game_state_meta', commit_timestamp: '2026-12-07T12:00:00.123Z', type: 'UPDATE', errors: null,
      columns: [['game_id', 'uuid'], ['status', 'text'], ['phase', 'text'], ['turn', 'int4'], ['version', 'int4'], ['pending_player_ids', 'jsonb'], ['active_player_id', 'uuid'], ['updated_at', 'timestamptz']].map(([name, type]) => ({ name, type })),
      record, old_record: { game_id: GAME_ID } } },
  }
}

const SEEDS = Number(process.env.BW_SEEDS ?? 1)
const TURNS = Number(process.env.BW_TURNS ?? 16)
const PLAYERS = (process.env.BW_PLAYERS ?? '2,3,4,5,6,7').split(',').map(Number)

describe.runIf(process.env.BW_SIM)('bandwidth simulation', () => {
  it('plays and measures', () => {
    const out: unknown[] = []
    for (const n of PLAYERS) for (let seed = 1; seed <= SEEDS; seed++) {
      const t0 = Date.now()
      const opts = { map: 'ce', cardSets: ['ce'], endAfterTurn: TURNS }
      let s = newGame({ players: n, options: opts, hiddenInformationEnabled: true, seed: seed * 10 + n }) as GameState
      const genesis = s
      const viewers = s.players.map((p) => p.id)
      const hashLen = hashGameStateView({ ...viewOf(s as SdkState, viewers[0]), actionHistory: [] } as SdkState).length
      const actions: Record<string, number | string | boolean>[] = []
      let version = 1
      const samples: Record<string, number>[] = []
      const sample = (st: GameState) => {
        const plain = { ...st, actionHistory: (st.actionHistory as LoggedAction[]).map(({ views, lines, ...e }) => { void views; void lines; return e }) }
        const v0 = viewers[0]
        const coldFull = { ok: true, viewLog: true, view: viewOf(st as SdkState, v0), entries: (st.actionHistory as LoggedAction[]).map((e) => viewerEntry(e, st as SdkState, v0, false)), stateHash: 'x'.repeat(hashLen), version }
        samples.push({ i: st.actionHistory.length, turn: st.turn, rowB64: Math.ceil(gz(st) / 3) * 4, plainRowB64: Math.ceil(gz(plain) / 3) * 4, coldFullRaw: raw(coldFull), coldFullGz: gz(coldFull) })
      }
      sample(s)
      for (let i = 0; i < 6000 && s.status === 'active'; i++) {
        const a = simplestMove(s, seed)
        const before = s
        const after = play(s, a, seed * 1000 + i) as GameState
        s = recordEntryViews(before as SdkState, after as SdkState) as GameState
        version++
        if (after.actionHistory.length % 10 === 0) sample(s)
        const idx = s.actionHistory.length - 1
        const entry = s.actionHistory[idx] as LoggedAction
        // Request the acting client sends (body only).
        const req = { gameId: GAME_ID, action: a, protocol: 3, sinceActionIndex: idx, viewLog: true }
        // Per-viewer view-delta (write response for the actor, get-game-state response for the others).
        let toActorRaw = 0, toActorGz = 0, othersRaw = 0, othersGz = 0, maxViewerRaw = 0, revisedCount = 0
        const readReq = { gameId: GAME_ID, protocol: 3, sinceActionIndex: idx, viewLog: true }
        for (const v of viewers) {
          const entries = [viewerEntry(entry, s as SdkState, v)]
          const revised = flippedSince(s.actionHistory as LoggedAction[], idx, v).map((index) => {
            const { action, lines } = viewerEntry(s.actionHistory[index] as LoggedAction, s as SdkState, v, false)
            return { index, action, lines }
          })
          revisedCount += revised.length
          const body = { ok: true, viewLog: true, from: idx, entries, ...(revised.length ? { revised } : {}), stateHash: 'x'.repeat(hashLen), version }
          const r = raw(body), g = gz(body)
          maxViewerRaw = Math.max(maxViewerRaw, r)
          if (v === a.playerId) { toActorRaw = r; toActorGz = g } else { othersRaw += r; othersGz += g }
        }
        // Same move without hidden information: protocol-2 replay delta (the plain entry, no views/lines).
        const { views, lines, ...plain } = entry
        void views; void lines
        const replayBody = { ok: true, actionHistoryFrom: idx, actionHistoryAppend: [plain], actionHistoryLength: idx + 1, stateHash: 'x'.repeat(hashLen), version }
        const meta = realtimeMetaMessage(s as SdkState, version)
        const storedEntry = raw(entry)
        actions.push({
          i: idx, turn: s.turn, phase: String(s.phase), type: a.type, secret: (s as SdkState).hiddenInformationEnabled,
          req: raw(req), readReq: raw(readReq), toActorRaw, toActorGz, othersRaw, othersGz, maxViewerRaw, revisedCount,
          replayRaw: raw(replayBody), replayGz: gz(replayBody), meta: raw(meta),
          storedEntry, storedPlain: raw(plain), storedViews: raw(entry.views ?? null), storedLines: raw(entry.lines ?? null), storedByViewer: raw(entry.views?.byViewer ?? null), storedFlips: raw(entry.views?.flips ?? null),
        })
      }
      // Snapshot sizes: cold loads, history review, stored row — mid-game and end.
      const snapshots: Record<string, number>[] = []
      const mid = Math.floor(s.actionHistory.length / 2)
      for (const [label, cut] of [['mid', mid], ['end', s.actionHistory.length]] as const) {
        void label
        // Rebuild the state at `cut` by replaying is expensive; use the end state for 'end' and a prefix-approximation for 'mid' from the log.
        const state = cut === s.actionHistory.length ? s : null
        if (!state) continue
        const v0 = viewers[0]
        const coldFull = { ok: true, viewLog: true, view: viewOf(state as SdkState, v0), entries: (state.actionHistory as LoggedAction[]).map((e) => viewerEntry(e, state as SdkState, v0, false)), stateHash: 'x'.repeat(hashLen), version }
        const history = { ok: true, viewLog: true, genesisView: viewOf(genesis as SdkState, v0), entries: (state.actionHistory as LoggedAction[]).map((e) => viewerEntry(e, state as SdkState, v0)), stateHash: 'x'.repeat(hashLen), version }
        const { views: _v, ...noViews } = { views: 0, ...state }
        void _v
        const plainState = { ...state, actionHistory: (state.actionHistory as LoggedAction[]).map(({ views, lines, ...e }) => { void views; void lines; return e }) }
        snapshots.push({
          actions: state.actionHistory.length,
          viewOnlyRaw: raw(viewOf(state as SdkState, v0)), viewOnlyGz: gz(viewOf(state as SdkState, v0)),
          mapRaw: raw((state.game as { map: unknown }).map),
          coldFullRaw: raw(coldFull), coldFullGz: gz(coldFull),
          historyRaw: raw(history), historyGz: gz(history),
          storedRowRaw: raw(state), storedRowGz: gz(state), storedRowB64: Math.ceil(gz(state) / 3) * 4,
          plainRowRaw: raw(plainState), plainRowGz: gz(plainState),
          redactedFullLegacyRaw: raw(redactStateForPlayer(state as SdkState, v0)),
          genesisViewRaw: raw(viewOf(genesis as SdkState, v0)), genesisViewGz: gz(viewOf(genesis as SdkState, v0)),
        })
        void noViews
      }
      sample(s)
      out.push({ players: n, seed, turns: s.turn, status: s.status, ms: Date.now() - t0, actions, snapshots, samples })
      console.log(`n=${n} seed=${seed} actions=${actions.length} turn=${s.turn} status=${s.status} ${Date.now() - t0}ms`)
    }
    writeFileSync(process.env.BW_OUT ?? '/tmp/bw.json', JSON.stringify(out))
  }, 3_600_000)
})
