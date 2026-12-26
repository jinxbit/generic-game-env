// Turning units back to the older side of their counter (a cannon to an
// archer) is a downgrade, and shows in red among the modernise options (Lior,
// 24 Dec 2026): in the Civilise planner and in the preview on the marker face.
// The planner keeps them in a folded section of their own (26 Dec 2026).
import { cleanup, render, screen } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { isDowngrade } from '../engine/query.ts'
import type { GameState } from '../rules.ts'
import { newGame, play } from '../testing.ts'
import { GameView } from '../view/GameView.tsx'
import { civiliseOutlook } from '../view/table/civiliseOutlook.ts'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

afterEach(cleanup)
if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

/** A Civilise of an empire at level 30 with a cannon and a spear: one can only go back, the other only forward. */
function civilising(): { s: GameState; player: string; empireId: string } {
  let s = newGame({ players: 3, seed: 3, options: { endAfterTurn: 5 } })
  for (let i = 0; i < 4000 && s.status === 'active'; i++) {
    const st = s.game.step
    if (st.kind === 'civilise' && st.empireId && !st.drawnLeader) {
      const mine = Object.values(s.game.units).filter((u) => u.empireId === st.empireId)
      if (mine.length >= 2) {
        const now = structuredClone(s)
        now.game.empires[st.empireId].level = 30
        mine.forEach((u, n) => (now.game.units[u.id].type = n % 2 ? 'spear' : 'cannon'))
        return { s: now, player: st.player, empireId: st.empireId }
      }
    }
    s = play(s, simplestMove(s, 3), 4000 + i)
  }
  throw new Error('no such Civilise came up')
}

describe('Civilise: downgrades among the modernise options', () => {
  it('knows the older side of a counter', () => {
    expect(isDowngrade('cannon', 'archer')).toBe(true)
    expect(isDowngrade('archer', 'cannon')).toBe(false)
  })

  it('shows only the downgrade in red in the planner, in a folded section', () => {
    const { s, player } = civilising()
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={player} submitting={false} onAction={() => {}} platform={platform} />)
    const down = screen.getAllByRole('button', { name: 'Archer', hidden: true })[0]
    expect(down.className).toContain('text-red-300')
    expect(down.title).toMatch(/downgrade/i)
    const fold = down.closest('details')!
    expect(fold.open).toBe(false)
    expect(fold.querySelector('summary')!.textContent).toBe('Downgrades (1)')
    const up = screen.getAllByRole('button', { name: 'Rifle' })[0]
    expect(up.className).not.toContain('red')
    expect(up.closest('details')).toBeNull()
  }, 60000)

  it('marks it in the preview', () => {
    const { s, player, empireId } = civilising()
    const row = civiliseOutlook(s, player, empireId, { area: (a) => a, empire: (e) => e })!.parts.find((p) => p.stage === 4)!
    expect(row.items.some((x) => x.endsWith('Cannon → Archer'))).toBe(true)
    expect(row.items.some((x) => x.endsWith('Spear → Rifle'))).toBe(true)
    expect(row.down).toEqual(row.items.filter((x) => x.endsWith('Archer')))
  }, 60000)
})
