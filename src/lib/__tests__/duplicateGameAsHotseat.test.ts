// @vitest-environment node
//
// "Duplicate as hot seat" (GamePage.tsx's menu) against the
// production-simulating stack: every room made in the app is rule-enforced,
// and the database refuses a plain client's `game_state` insert for those, so
// a copy that kept the setting failed and left an empty room behind.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'

let currentClient: SupabaseClient
vi.mock('../supabase', () => ({
  get supabase() {
    return currentClient
  },
}))

const { createGame, joinGame, markReady, startGameFromLobby, getGameState, listPlayers, duplicateGameAsHotseat } = await import('../gameApi.ts')
const { createProductionStack } = await import('../../test/supabaseStack/index.ts')
type ProductionStack = Awaited<ReturnType<typeof createProductionStack>>

const ALICE = 'alice-user-id'
const BOB = 'bob-user-id'

describe('duplicateGameAsHotseat', () => {
  let stack: ProductionStack
  beforeEach(async () => {
    stack = await createProductionStack()
    stack.addUser(ALICE, { displayName: 'Alice' })
    stack.addUser(BOB, { displayName: 'Bob' })
  })
  afterEach(() => stack.dispose())

  it('copies a rule-enforced game into a hot seat room its owner can play', async () => {
    currentClient = stack.clientFor(ALICE)
    const { game } = await createGame({ name: 'Source room', gameType: 'unique-pick', playMode: 'live', userId: ALICE, displayName: 'Alice', avatarUrl: null, minPlayers: 2, maxPlayers: 2, ruleEnforcementEnabled: true })
    currentClient = stack.clientFor(BOB)
    const bob = await joinGame({ game, userId: BOB, displayName: 'Bob', avatarUrl: null })
    await markReady(bob.id, game.config_version)
    currentClient = stack.clientFor(ALICE)
    await startGameFromLobby(game)
    const source = await getGameState(game.id)

    const copy = await duplicateGameAsHotseat({ sourceGame: game, sourcePlayers: await listPlayers(game.id), sourceState: source!.state, hostUserId: ALICE })

    expect(copy).toMatchObject({ play_mode: 'hotseat', status: 'active', created_by: ALICE })
    expect(copy.settings).toMatchObject({ ruleEnforcementEnabled: false, hiddenInformationEnabled: false, rulesVersion: game.settings.rulesVersion })
    const copied = await getGameState(copy.id)
    expect(copied?.state).toMatchObject({ gameId: copy.id, turn: source!.state.turn, hiddenInformationEnabled: false })
    expect((await listPlayers(copy.id)).map((p) => [p.display_name, p.user_id])).toEqual([['Alice', ALICE], ['Bob', ALICE]])
  })
})
