// One block per focus group (TEST_PLAN.md): each starts from that group's
// scenario (scenarios.ts), checks the starting position is what the group
// was promised, and lets the test bot play on to make sure the scenario is
// a live game. Run one group with `npx vitest run packages/seven-ages -t "FG-5"`.

import { replayActions } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { SCENARIOS } from '../scenarios.ts'
import { play, scenarioGame, withoutTimestamps } from '../testing.ts'
import type { GameState } from '../rules.ts'

function playOn(state: GameState, actions: number, seed: number): GameState {
  let s = state
  for (let i = 0; i < actions && s.status === 'active'; i++) {
    const a = simplestMove(s, seed)
    expect(s.pendingPlayerIds).toContain(a.playerId)
    s = play(s, a, seed * 1000 + i)
  }
  return s
}

for (const [id, scenario] of Object.entries(SCENARIOS)) {
  const group = scenario.focus.split(' ')[0]
  describe(`${group} ${scenario.title} (scenario '${id}')`, () => {
    const players = Math.max(scenario.minPlayers, 2, ...scenario.empires.map((e) => e.seat + 1))

    it('starts with the scenario’s empires and options', () => {
      const s = scenarioGame(id, { players })
      expect(s.status).toBe('active')
      expect(Object.keys(s.game.empires).length).toBeGreaterThanOrEqual(scenario.empires.length)
      for (const [key, value] of Object.entries(scenario.options ?? {})) expect((s.options as unknown as Record<string, unknown>)[key]).toEqual(value)
      expect(s.game.chronicle.some((c) => c.kind === 'scenario')).toBe(true)
    })

    it('plays on and replays deterministically', () => {
      const start = scenarioGame(id, { players })
      const end = playOn(start, 400, players + 1)
      expect(end.actionHistory.length).toBeGreaterThan(0)
      expect(withoutTimestamps(replayActions(start, end.actionHistory))).toEqual(withoutTimestamps(end))
      // A whole game played and replayed: seconds alone, more under the full suite's load.
    }, 30_000)
  })
}
