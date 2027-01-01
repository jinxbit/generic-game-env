// The battle board's "Add all units" / "Clear all" (view/table/CombatBoard.tsx):
// they fill and empty the plan; only Commit sends it. And what the board tells
// before any unit is picked: the modifiers that count anyway.

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { cardById } from '../data/cards/index.ts'
import { endMovement, flip, ownerOf } from '../../effects/kit.ts'
import { send } from '../../effects/combat/parts.ts'
import { cases } from '../../effects/combat/options.cases.ts'
import { newGame, play, simplestMove } from '../testing.ts'
import { standingModifiers } from '../engine/conflict.ts'
import { contextFor } from '../rules.ts'
import type { GameState } from '../rules.ts'
import type { GameAction, Unit } from '../types.ts'
import { GameView } from '../view/GameView.tsx'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

beforeEach(() => localStorage.clear())
afterEach(cleanup)

/** A commit with several units to choose from. */
function bigCommit(): { s: GameState; me: string; units: Unit[] } {
  let s = newGame({ players: 3 })
  for (let i = 0; i < 12000 && s.status === 'active'; i++) {
    const a = simplestMove(s, 1)
    const c = s.game.step.kind === 'conflicts' ? s.game.step.conflict : null
    if (a.type === 'COMMIT' && c) {
      const side = !c.active.ready && c.active.player === a.playerId ? c.active : c.defender
      const units = Object.values(s.game.units).filter((u) => u.area === c.area && u.empireId === side.empireId && !side.setAside.includes(u.id))
      if (units.length >= 3) return { s, me: a.playerId, units }
    }
    s = play(s, a, i)
  }
  throw new Error('no commit with three units reached')
}

it('Add all units plans every unit, Clear all holds them back, and Commit sends them', () => {
  const { s, me, units } = bigCommit()
  const sent: GameAction[] = []
  render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={(a) => void sent.push(a as GameAction)} platform={platform} />)
  expect(screen.queryByRole('button', { name: /^Clear all/ })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /^Add all units/ }))
  expect(screen.queryByTitle('Commit one (to the front line)')).toBeNull()
  expect(screen.queryByRole('button', { name: /^Add all units/ })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /^Clear all/ }))
  expect(screen.getAllByTitle('Commit one (to the front line)').length).toBeGreaterThan(0)
  fireEvent.click(screen.getByRole('button', { name: /^Add all units/ }))
  expect(sent).toEqual([])
  fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Commit ${units.length}`) }))
  expect(sent).toHaveLength(1)
  expect(sent[0]).toMatchObject({ type: 'COMMIT', playerId: me })
  expect([...(sent[0] as Extract<GameAction, { type: 'COMMIT' }>).unitIds].sort()).toEqual(units.map((u) => u.id).sort())
  // The front line is left to the rules, which take the best one.
  expect(sent[0]).not.toHaveProperty('front')
})

it('shows both sides\' modifiers that count anyway, and the total so far, before a unit is picked', () => {
  const { s: s0, me } = bigCommit()
  const s = structuredClone(s0)
  const g = s.game
  const c = g.step.kind === 'conflicts' ? g.step.conflict! : null!
  const enemyKey = c.active.player === me && !c.active.ready ? 'defender' : 'active'
  const mine = enemyKey === 'defender' ? c.active : c.defender
  // The defender on a city, against foot units and one that takes cities.
  g.areas[c.area].city = 2
  c.active.conflictDisorder = 1
  if (c.active.empireId !== 'kingdom') g.empires[c.active.empireId].elites = 3
  const attackers = Object.values(g.units).filter((u) => u.area === c.area && u.empireId === c.active.empireId)
  for (const u of attackers) u.type = 'sword'
  const ctx = () => contextFor(s, null)
  const city = () => standingModifiers(ctx(), c, 'defender').find((m) => m.label === 'city')
  expect(city()).toEqual({ label: 'city', value: 2 })
  expect(standingModifiers(ctx(), c, 'active')).toContainEqual({ label: 'elite markers', value: 3 })
  // The defender gains by the attacker's disorder, by how much hangs on the units sent.
  expect(standingModifiers(ctx(), c, 'defender').at(-1)).toMatchObject({ value: null, label: expect.stringContaining('conflict disorder') })
  // Only siege units: the city is surely lost, unless the attacker's own Reinforcements may bring others.
  for (const u of attackers) u.type = 'catapult'
  expect(city()).toBeUndefined()
  c.cards = [{ effect: 'reinforcements', side: 'defender' }]
  expect(city()).toBeUndefined()
  c.cards = [{ effect: 'reinforcements', side: 'active' }]
  expect(city()).toEqual({ label: 'city', value: 2, siege: true })
  c.cards = undefined
  for (const u of attackers.slice(1)) u.type = 'sword'
  expect(city()).toEqual(attackers.length > 1 ? { label: 'city', value: 2, siege: true } : undefined)

  render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={() => {}} platform={platform} />)
  const [first, second] = screen.getAllByRole('group', { name: 'Counts whatever is sent' })
  expect(first.textContent).toContain('+3 elite markers')
  expect(second.textContent).toContain('conflict disorder')
  const sum = standingModifiers(ctx(), c, enemyKey === 'defender' ? 'active' : 'defender').reduce((n, m) => n + (m.value ?? 0), 0)
  const card = cardById(mine.card!).value
  expect(screen.getByText(/^Before units/).textContent).toContain(`Before units ${card + sum}card ${card}`)
  fireEvent.click(screen.getByRole('button', { name: /^Add all units/ }))
  expect(screen.queryByText(/^Before units/)).toBeNull()
})

it('at sea, sends in and holds back a ship and the land units aboard together', () => {
  const marines = cases.find((x) => x.id === 'MRN-3a')!
  let s = marines.start()
  const moves = [flip('red', 'manoeuvre'), send('red', 'rome', ['westernMediterranean'], [['galley', 3], ['rifle', 1], ['archer', 1]]), endMovement('red')]
  moves.forEach((m, i) => (s = play(s, m(s), i)))
  const me = ownerOf(s.game, 'red')
  const sent: GameAction[] = []
  render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={(a) => void sent.push(a as GameAction)} platform={platform} />)
  const commits = () => screen.getByRole('button', { name: /^Commit/ }) as HTMLButtonElement
  const held = (name: RegExp) => screen.getAllByTitle('Commit one (to the front line)').find((b) => name.test(b.querySelector('svg')!.getAttribute('aria-label')!))!
  // The Rifle brings its Galley.
  fireEvent.click(held(/^Rifle/))
  expect(commits().textContent).toMatch(/Commit 2/)
  expect(commits().disabled).toBe(false)
  // In support, then held back: its ship goes with it.
  const support = screen.getByTitle('Hold one back')
  fireEvent.click(support)
  expect(screen.queryByRole('button', { name: /^Clear all/ })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /^Add all units/ }))
  expect(commits().disabled).toBe(false)
  fireEvent.click(commits())
  expect((sent[0] as Extract<GameAction, { type: 'COMMIT' }>).unitIds).toHaveLength(5)
  expect(play(s, { ...sent[0], playerId: me } as GameAction, 9).status).toBe('active')
})
