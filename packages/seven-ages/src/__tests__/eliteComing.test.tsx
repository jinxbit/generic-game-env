// The Romans' elite marker between the battle that earns it and the end of
// the Manoeuvre, when it arrives: in the battle's result, on the empire's card
// and in its tooltip (view/table/EliteComing.tsx; Lior, 31 Dec 2026).

import type { PlatformSlots } from '@game-platform/sdk/ui'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { by, check, endAction, endMovement, march, play, runCase, until, type EffectCase, type EmpireSpec } from '../../effects/kit.ts'
import { beforeStart, far, fightOver, orders, rise } from '../../effects/specials/parts.ts'
import type { GameState } from '../rules.ts'
import { GameView } from '../view/GameView.tsx'
import { eliteComing, eliteFromBattle } from '../view/table/EliteComing.tsx'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }
if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}
Element.prototype.scrollIntoView ??= () => {}
afterEach(cleanup)

/** Rome rises, fighting Blue for its start area, takes Cis-Alpine from Blue in its free Manoeuvre, and Caesar may move again. */
function romans(blue: Partial<EmpireSpec> = {}): GameState[] {
  const c: EffectCase = {
    id: 'elite',
    title: 'Romans',
    covers: [],
    start: () => beforeStart({ no: 12, age: 2, blue: { areas: [far(0), 'cisalpine', 'rome'], units: { cisalpine: [['spear', 1]], rome: [['spear', 1]] }, ...blue } }),
    script: [
      ...rise({ no: 12, age: 2 }),
      ...orders('red', [['sword', 2, 5]], 'rome'),
      play('Caesar leads them.', by('red', { type: 'SETUP_LEADER', name: 'Caesar', area: 'rome' })),
      play('Red has built all it wants.', endAction('red')),
      until('Rome is won.', (s) => s.game.step.kind === 'move', check('Red moves', (s) => s.game.step.kind, 'move')),
      play('Into Cis-Alpine.', march('red', 'rome', ['cisalpine'], { count: 3, leaders: true })),
      play('Red has finished moving.', endMovement('red')),
      until('Cis-Alpine is won.', fightOver),
      play('Caesar stays.', endMovement('red')),
    ],
  }
  const run = runCase(c)
  expect(run.problems).toEqual([])
  return run.frames.map((f) => f.state)
}

const rome = (s: GameState) => Object.values(s.game.empires).find((e) => e.name === 'Romans')!
const battles = (s: GameState) => s.game.chronicle.filter((e) => e.kind === 'battle')
const props = (s: GameState) => ({ state: s, players: s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' })), myPlayerId: rome(s)?.owner ?? s.players[0].id, submitting: false, onAction: () => {}, platform })

describe('the Romans’ elite marker on its way', () => {
  const states = romans()
  const paid = states.at(-1)!
  const won = states.at(-2)!
  const fighting = states.findLast((s) => battles(s).length === 1)!

  it('is coming from the battle on, until the Manoeuvre ends', () => {
    expect(eliteComing(fighting.game, rome(fighting))).toBe(false)
    expect(rome(won).elites).toBe(0)
    expect(eliteComing(won.game, rome(won))).toBe(true)
    expect(rome(paid).elites).toBe(1)
    expect(eliteComing(paid.game, rome(paid))).toBe(false)
  })

  it('belongs to the battle that liberated land, not to the one of the set-up', () => {
    expect(battles(won).map((b) => b.areas?.[0])).toEqual(['rome', 'cisalpine'])
    expect(battles(won).map((b) => eliteFromBattle(won.game, b)?.coming)).toEqual([undefined, true])
    expect(battles(paid).map((b) => eliteFromBattle(paid.game, b)?.coming)).toEqual([undefined, false])
  })

  it('is not promised to an empire with 3', () => {
    const full = structuredClone(won)
    rome(full).elites = 3
    expect(eliteComing(full.game, rome(full))).toBe(false)
    expect(eliteFromBattle(full.game, battles(full)[1])).toBeNull()
  })

  it('shows in the battle’s result, on the empire’s card and in its tooltip', () => {
    const r = render(<GameView {...props(fighting)} />)
    expect(screen.queryByLabelText('Elite marker coming')).toBeNull()
    act(() => r.rerender(<GameView {...props(won)} />))
    expect(within(screen.getByRole('dialog', { name: /Result of the battle/ })).getByLabelText('Elite marker earned').textContent).toBe('+1 elite marker coming: the Romans liberated land from another player. It arrives when this Manoeuvre ends (1 in all, however many areas they take).')
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    const card = screen.getAllByLabelText('Elite marker coming')[0].parentElement!
    expect(card.textContent).toContain('0 elite +1 ')
    fireEvent.mouseMove(within(card).getByText('Trade', { selector: 'span' }), { clientX: 50, clientY: 50 })
    expect(within(screen.getByRole('tooltip', { name: 'Romans empire' })).getByLabelText('Elite marker coming').textContent).toBe('+1 elite marker when this Manoeuvre ends, for land liberated from another player')
  })
})
