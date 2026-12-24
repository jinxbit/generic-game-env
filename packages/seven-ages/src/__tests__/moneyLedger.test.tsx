// Every empire's income and spending by turn (view/table/moneyLedger.ts), read
// from the past, and its folded section on the empire's card
// (view/table/IncomeSpending.tsx).

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { applyLoggedAction, createRandom, resolveHistory } from '@game-platform/sdk'
import type { PastStates, PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { candidateMoves } from '../bots.ts'
import { gameDefinition, type GameState } from '../rules.ts'
import { arrange, newGame, play, simplestMove } from '../testing.ts'
import type { ChronicleEvent, GameAction } from '../types.ts'
import { GameView } from '../view/GameView.tsx'
import { ledgerAfter, type Ledger, type LedgerTurn } from '../view/table/moneyLedger.ts'
import { worldHistory } from '../view/table/worldHistory.ts'

if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

afterEach(cleanup)

const genesis = newGame({ players: 3 })

const ok = (s: GameState, a: GameAction) => {
  try {
    return gameDefinition.applyAction(s, a, createRandom('ledger', s.actionHistory.length)).ok
  } catch {
    return false
  }
}
/** Starts empires, builds and trades when it can, so money moves. */
function move(s: GameState, seed: number): GameAction {
  for (const p of s.pendingPlayerIds) {
    const all = candidateMoves(s, p, seed)
    for (const type of ['START_EMPIRE', 'SETUP_CAPITAL', 'BUILD', 'TRADE_WITH']) {
      const a = all.find((c) => c.type === type && ok(s, c))
      if (a) return a
    }
  }
  return simplestMove(s, seed)
}
function advance(turn: number): GameState {
  let s = genesis
  for (let i = 0; i < 2500 && s.status === 'active' && s.game.turn < turn; i++) s = play(s, move(s, i % 3), i)
  return s
}
const live = advance(6)

const past = (): PastStates => ({
  start: genesis,
  steps: resolveHistory(live.actionHistory).effective.map((entry) => ({ entry, inEffect: true })),
  next: (before, { entry }) => {
    const r = applyLoggedAction(before, entry)
    if (!r.ok) throw new Error(r.error)
    return r.state
  },
})

const total = (rows: LedgerTurn[]) => rows.flatMap((r) => r.lines).reduce((n, l) => n + l.amount, 0)
const kinds = (book: Ledger, id: string) => Object.fromEntries(book[id].flatMap((r) => r.lines).map((l) => [l.kind, l.amount]))

describe('the income and spending of every empire', () => {
  it('adds up to its treasury, turn by turn', async () => {
    const book = (await worldHistory().read(past()))!.at(-1)!.ledger
    const seen = new Set<string>()
    for (const e of Object.values(live.game.empires)) {
      const rows = book[e.id] ?? []
      expect(total(rows)).toBe(e.money)
      rows.forEach((r, i) => expect(r.left).toBe(total(rows.slice(0, i + 1))))
      expect(rows.map((r) => r.turn)).toEqual([...new Set(rows.map((r) => r.turn))].sort((a, b) => a - b))
      for (const l of rows.flatMap((r) => r.lines)) seen.add(l.kind)
    }
    for (const k of ['start', 'income', 'upkeep', 'units']) expect(seen).toContain(k)
    expect(seen).not.toContain('other')
  })

  /** An empire of p1 building, with money to spend. */
  const building = () => {
    let s = genesis
    for (let i = 0; i < 2500 && s.game.step.kind !== 'build'; i++) s = play(s, move(s, i % 3), i)
    const st = s.game.step
    if (st.kind !== 'build') throw new Error('nobody builds')
    return { s: arrange(s, (g) => void (g.empires[st.empireId].money = 40)), id: st.empireId, player: st.player }
  }
  const after = (s: GameState, a: GameAction) => {
    const next = play(s, a)
    const fresh = next.game.chronicle.slice(s.game.chronicle.length)
    return { next, book: ledgerAfter({}, s, next.game, a.type, fresh) }
  }

  it('tells units, a fort and an elite marker of one build apart', () => {
    const { s, id, player } = building()
    const unit = candidateMoves(s, player, 0).find((a) => a.type === 'BUILD' && ok(s, a))!
    const fort = Object.keys(s.game.areas).map((area) => ({ type: 'BUILD_FORT', playerId: player, area }) as GameAction).find((a) => ok(s, a))!
    const { next, book } = after(s, { type: 'BUILD_PLAN', playerId: player, parts: [unit, fort, { type: 'BUILD_ELITE' }] } as unknown as GameAction)
    const k = kinds(book, id)
    expect(k.forts).toBe(-5)
    expect(k.elite).toBeLessThanOrEqual(-3)
    expect(k.units).toBeLessThan(0)
    expect(k.forts + k.elite + k.units).toBe(next.game.empires[id].money - 40)
  })

  it('counts what a short treasury pays for the units it keeps as upkeep', () => {
    const { s, id, player } = building()
    const st = s.game.step
    const short = arrange(s, (g) => {
      const u = Object.values(g.units).find((x) => x.empireId === id)!
      for (const i of [0, 1]) g.units[`x${i}`] = { ...u, id: `x${i}` }
      g.step = { kind: 'maintain', marker: 'marker' in st ? st.marker! : '', player, empireId: id }
      g.empires[id].money = Object.values(g.units).filter((x) => x.empireId === id).length - 1
    })
    const { book } = after(short, { type: 'DISBAND', playerId: player, unitIds: ['x0'] })
    expect(kinds(book, id)).toEqual({ upkeep: -short.game.empires[id].money })
  })

  it('names the sums the chronicle tells, for both sides', () => {
    const [a, b] = Object.values(live.game.empires)
    const s = arrange(live, (g) => {
      g.empires[a.id].money = 10
      g.empires[b.id].money = 10
    })
    const book = (events: Partial<ChronicleEvent>[], x: number, y: number) =>
      ledgerAfter({}, s, arrange(s, (g) => ((g.empires[a.id].money = x), (g.empires[b.id].money = y))).game, 'X', events as ChronicleEvent[])
    const crisis = book([{ kind: 'eventMoney', empires: [a.id, b.id], data: { amount: 4, from: b.id, had: 10 } }], 14, 4)
    expect([kinds(crisis, a.id), kinds(crisis, b.id)]).toEqual([{ events: 4 }, { events: -6 }])
    const fallen = book([{ kind: 'capitalFalls', empires: [a.id, b.id] }], 0, 15)
    expect([kinds(fallen, a.id), kinds(fallen, b.id)]).toEqual([{ war: -10 }, { war: 5 }])
    const tithe = book([{ kind: 'tithe', empires: [a.id, b.id], data: { money: 1 } }], 9, 11)
    expect([kinds(tithe, a.id), kinds(tithe, b.id)]).toEqual([{ tithe: -1 }, { tithe: 1 }])
  })
})

describe('the section on the empire’s card', () => {
  const show = (platform: Partial<PlatformSlots>) =>
    render(
      <GameView
        state={live}
        players={live.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#888' }))}
        myPlayerId={live.pendingPlayerIds[0]}
        submitting={false}
        onAction={() => {}}
        platform={{ title: 'x', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: () => null, chatUnread: 0, log: null, ...platform } as PlatformSlots}
      />,
    )

  it('reads the past only once opened, then lists the turns, the latest first', async () => {
    const pastStates = vi.fn(async () => past())
    show({ pastStates })
    const button = screen.getAllByRole('button', { name: /Income and spending/ })[0]
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(pastStates).not.toHaveBeenCalled()
    fireEvent.click(button)
    const section = await screen.findByRole('group', { name: /^Income and spending of/ })
    expect(section.textContent).toContain('Next Production')
    await waitFor(() => expect(within(section).queryAllByRole('listitem').length).toBeGreaterThan(0), { timeout: 20000 })
    const turns = within(section).getAllByRole('listitem').map((x) => Number(/\d+/.exec(x.getAttribute('aria-label')!)![0]))
    expect(turns).toEqual([...turns].sort((a, b) => b - a))
    fireEvent.click(button)
    expect(screen.queryByRole('group', { name: /^Income and spending of/ })).toBeNull()
  }, 30000)

  it('is left out while the history is reviewed, and where there is no past to read', () => {
    show({ pastStates: async () => past(), reviewBanner: <p>Reviewing</p> })
    expect(screen.queryByRole('button', { name: /Income and spending/ })).toBeNull()
    cleanup()
    show({})
    expect(screen.queryByRole('button', { name: /Income and spending/ })).toBeNull()
  })
})
