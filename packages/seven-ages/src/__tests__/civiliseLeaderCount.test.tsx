// The Civilise planner's Leaders section shows the empire's leaders on the map
// against its Leader number (view/table/CivilisePlanner.tsx LeaderPicker).
import { cleanup, render } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { leaderOutlook } from '../engine/civilise.ts'
import { contextFor, type GameState } from '../rules.ts'
import { newGame, play } from '../testing.ts'
import { GameView } from '../view/GameView.tsx'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

afterEach(cleanup)
if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

function civiliseMoment(): GameState {
  let s = newGame({ players: 3, seed: 3, options: { endAfterTurn: 5 } })
  for (let i = 0; i < 3000 && s.status === 'active'; i++) {
    const st = s.game.step
    if (st.kind === 'civilise' && st.stage === 0 && st.empireId && !st.drawnLeader) return s
    s = play(s, simplestMove(s, 3), 3000 + i)
  }
  throw new Error('no Civilise came up')
}

describe('Civilise leader count', () => {
  it('shows how many leaders the empire has and may have', () => {
    const s = civiliseMoment()
    const st = s.game.step
    if (st.kind !== 'civilise') throw new Error('not civilising')
    const o = leaderOutlook(contextFor(s, null), s.game.empires[st.empireId!])
    const { container } = render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={st.player} submitting={false} onAction={() => {}} platform={platform} />)
    const lines = [...container.querySelectorAll('[data-leader-count]')]
    expect(lines.length).toBeGreaterThan(0)
    expect(lines[0].textContent).toContain(`Leaders ${o.have} of ${o.number}`)
  }, 60000)
})
