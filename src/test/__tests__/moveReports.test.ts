// @vitest-environment node
//
// "Bad move" end to end (src/lib/moveReports.ts, 0010_move_reports.sql): a
// seated player's report goes through the real client and the policy, nobody
// reads it back but the service role, and what the lab writes out is a
// position in which the computer player makes that very move again.

import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chooseMove, explain } from '@game-platform/seven-ages/ai'
import type { GameState as SevenAges } from '@game-platform/seven-ages/rules'
import { applyLoggedAction } from '@game-platform/sdk'
import { newGame, play, simplestMove } from '@game-platform/seven-ages/testing'
import { createClient } from '@supabase/supabase-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readMoveReports, writeMoveReports, type ReportedMove } from '../../../packages/chronicle-lab/src/moveReports.ts'
import { saveMoveReport } from '../../lib/moveReports.ts'
import { createProductionStack, type ProductionStack } from '../supabaseStack/index.ts'

const client = vi.hoisted(() => ({ current: null as unknown }))
vi.mock('../../lib/supabase', () => ({
  get supabase() {
    return client.current
  },
}))

const GAME = '3f1c2d4e-0000-4000-8000-0000000000d1'
const ALICE = 'auth-user-alice'
const BOB = 'auth-user-bob' // not in the room

describe('reporting a computer player’s bad move', () => {
  let stack: ProductionStack
  let dir: string
  let before: SevenAges
  let after: SevenAges

  beforeEach(async () => {
    stack = await createProductionStack()
    stack.addUser(ALICE)
    stack.addUser(BOB)
    stack.db.seed('games', { id: GAME, game_type: 'seven-ages', status: 'active', play_mode: 'hotseat', created_by: ALICE, visibility: 'private', settings: { ruleEnforcementEnabled: true } })
    stack.db.seed('players', { id: 'p1', game_id: GAME, user_id: ALICE, seat_index: 0 })
    dir = mkdtempSync(join(tmpdir(), 'reports-'))
    after = newGame({ players: 2, seed: 3, playMode: 'hotseat' }) as SevenAges
    for (let i = 0; i < 6; i++) {
      before = after
      after = play(before, chooseMove(before, before.pendingPlayerIds[0]), i)
    }
  })
  afterEach(() => {
    stack.dispose()
    rmSync(dir, { recursive: true, force: true })
  })

  const service = () => createClient(stack.url, stack.serviceRoleKey, { auth: { persistSession: false } })
  const report = (user: string, comment = ' It should have waited. ') => {
    client.current = stack.clientFor(user)
    const at = after.actionHistory.length - 1
    return saveMoveReport(GAME, user, { from: at, to: at, comment, notes: { thoughts: [] } }, before, after)
  }

  it('keeps the position, the move and the comment, for the service role alone', async () => {
    expect(await report(ALICE)).toEqual({ ok: true })
    const { data } = await stack.clientFor(ALICE).from('move_reports').select('*')
    expect(data).toEqual([])

    const [written] = writeMoveReports(await readMoveReports(service()), dir)
    const kept = JSON.parse(readFileSync(written.file, 'utf8')) as ReportedMove
    expect(kept.comment).toBe('It should have waited.')
    expect(kept.notes).toEqual({ thoughts: [] })
    expect(kept.position).toEqual(JSON.parse(JSON.stringify({ ...before, actionHistory: [] })))
    expect(kept.moves).toEqual(JSON.parse(JSON.stringify(after.actionHistory.slice(-1))))
    const { playerId } = kept.moves[0].action
    expect(explain(kept.position, playerId as string, kept.moves[0].action as never).same).toBe(true)
    // Written once: a second look leaves the file, and what was added to it, alone.
    expect(writeMoveReports(await readMoveReports(service()), dir)[0].isNew).toBe(false)
  })

  it('keeps a best move played on the side, which is in no log, and writes it apart from the bad ones', async () => {
    client.current = stack.clientFor(ALICE)
    const player = before.pendingPlayerIds[0]
    const aside = play(before, simplestMove(before, 1), 99)
    const from = after.actionHistory.length - 1
    const notes = { best: 'replayed', player, instead: after.actionHistory.slice(-1) }
    expect(await saveMoveReport(GAME, ALICE, { from, to: from - 1, comment: 'Safer.', notes }, before, after, aside.actionHistory.slice(-1))).toEqual({ ok: true })
    const [written] = writeMoveReports(await readMoveReports(service()), join(dir, 'bad-moves'))
    expect(written.file).toContain('/best-moves/')
    const kept = JSON.parse(readFileSync(written.file, 'utf8')) as ReportedMove
    expect(kept).toMatchObject({ best: 'replayed', player, comment: 'Safer.' })
    // The very same position again, dice and all.
    const again = kept.moves.reduce((s, x) => {
      const r = applyLoggedAction(s, x)
      if (!r.ok) throw new Error(r.error)
      return r.state as SevenAges
    }, kept.position)
    expect(again.game).toEqual(JSON.parse(JSON.stringify(aside.game)))
  })

  it('outlives its room', async () => {
    await report(ALICE)
    await service().from('games').delete().eq('id', GAME)
    expect((await readMoveReports(service())).map((r) => r.gameId)).toEqual([null])
  })

  it('is refused from someone who is not in the room, and for a move taken back', async () => {
    expect((await report(BOB)).ok).toBe(false)
    after = { ...after, actionHistory: [...after.actionHistory, { action: { type: 'UNDO_ACTION', playerId: null }, turn: after.turn, timestamp: '' }] }
    client.current = stack.clientFor(ALICE)
    const at = after.actionHistory.length - 2
    expect(await saveMoveReport(GAME, ALICE, { from: at, to: at, comment: '' }, before, after)).toEqual({ ok: false, error: 'This move has been taken back.' })
  })
})
