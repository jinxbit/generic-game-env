// The Log tab as a log of the game (../view/table/gameLog.ts, GameLog.tsx).

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { applyUndoAction, buildGameLogFrom, createRandom } from '@game-platform/sdk'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { candidateMoves } from '../bots.ts'
import { cardOf } from '../playedCard.ts'
import { gameDefinition, type GameState } from '../rules.ts'
import { newGame, play, simplestMove } from '../testing.ts'
import type { GameAction } from '../types.ts'
import type { Table } from '../view/table/context.ts'
import { GameLog } from '../view/table/GameLog.tsx'
import { gameLog, summary, type LogEntry } from '../view/table/gameLog.ts'

const PREFER = ['START_EMPIRE', 'SETUP_CAPITAL', 'BUILD', 'MOVES', 'MOVE', 'TRADE_WITH', 'URBANISE']
const ok = (s: GameState, a: GameAction) => {
  try {
    return gameDefinition.applyAction(s, a, createRandom('log', s.actionHistory.length)).ok
  } catch {
    return false
  }
}
function eager(s: GameState, seed: number): GameAction {
  for (const p of s.pendingPlayerIds) {
    const moves = candidateMoves(s, p, seed)
    for (const type of PREFER) {
      const a = moves.find((c) => c.type === type && ok(s, c))
      if (a) return a
    }
  }
  return simplestMove(s, seed)
}

const genesis = newGame({ players: 4, options: { map: 'ce', cardSets: ['ce'], artefactEffects: true }, seed: 11 })
let played = genesis
for (let i = 0; played.game.turn < 6; i++) played = play(played, eager(played, 1 + (i % 5)), 100 + i)

function logOf(s: GameState): LogEntry[] {
  const { events, state, ok: replayed } = buildGameLogFrom(genesis, s.actionHistory)
  expect(replayed).toBe(true)
  return gameLog(events, state)
}
const entries = logOf(played)
const names = new Map([...played.game.fallen, ...Object.values(played.game.empires)].map((e) => [e.id, e.name]))

describe('the log of the game', () => {
  it('has one entry for every marker flipped, in order, and one for the end of every turn', () => {
    const flips = played.actionHistory.filter((x) => x.action.type === 'FLIP' || x.action.type === 'USE_PLUS_GO')
    expect(entries.filter((e) => e.kind === 'action')).toHaveLength(flips.length)
    expect(entries.filter((e) => e.kind === 'end').map((e) => e.turn)).toEqual([1, 2, 3, 4, 5])
    for (let i = 1; i < entries.length; i++) expect(entries[i].from).toBeGreaterThanOrEqual(entries[i - 1].to)
  })

  it('never says only which button was pressed, and leaves out what the engine cites', () => {
    const texts = entries.flatMap((e) => [summary(e), ...e.details])
    for (const x of texts) expect(x).not.toMatch(/: (pass window|end movement|place markers|commit|end action|pass action|trade card)\.|\{player\}|undefined|NaN/)
    for (const e of entries) expect(summary(e)).not.toMatch(/\(\d\d\.\d{3}\)/)
  })

  it('tells a Production by its sums, with the treasury the game shows', () => {
    const built = entries.find((e) => e.action === 'production' && /build/i.test(summary(e)))!
    expect(summary(built)).toMatch(/^Earn \$\d+; .*build .* in .* \(\$\d+ left\)\.$/)
    expect(summary(built)).not.toContain(names.get(built.empireId!))
  })

  it('scores each Harvest as the players’ glory moved', () => {
    const end = entries.findLast((e) => e.kind === 'end')!
    const { events } = buildGameLogFrom(genesis, played.actionHistory)
    const line = events.find((x) => x.entryIndex === end.from)!.message
    for (const h of end.harvest!) if (h.n > 0) expect(line).toContain(`${played.players.find((p) => p.id === h.player)!.displayName} gains ${h.n} glory (Harvest glory)`)
  })

  it('says which card was played, so one that followed a cancelled card of the same name is told too', () => {
    // Lior's game of 1 Jan 2027: two Chaos on one area, the first stopped by Bad Augury.
    const { events, state } = buildGameLogFrom(genesis, played.actionHistory)
    const game = state.game as GameState['game']
    const at = entries.find((e) => e.kind === 'action')!
    const event = (player: string, name: string, cardId: number, rest: string, data = {}) => ({ turn: at.turn, kind: 'event', text: `${player} played ${name} ${rest}.`, players: [player], data: { cardId, event: name, ...data } })
    const told = [event('Computer', 'Chaos', 1126, 'on Armenia'), event('Tester', 'Bad Augury', 1137, 'to cancel Chaos', { cancels: 1126 }), event('Computer', 'Chaos', 1073, 'on Armenia'), { turn: at.turn, kind: 'artefactLost', text: 'Chaos: Great Temple in Armenia is destroyed.' }].map((e, i) => ({ ...e, seq: 100000 + i }))
    const chronicle = [...game.chronicle, ...told] as typeof game.chronicle
    const withCards = events.map((e) => (e.entryIndex === at.from && e.data ? { ...e, data: { ...(e.data as object), ev: [100000, 100003] } } : e))
    const entry = gameLog(withCards, { ...state, game: { ...game, chronicle } }).find((e) => e.from === at.from)!
    const [first, answer, second] = [1126, 1137, 1073].map(cardOf)
    expect(new Set([first, answer, second]).size).toBe(3)
    const lines = [`Computer played Chaos (${first}) on Armenia`, `Tester played Bad Augury (${answer}) to cancel Chaos (${first})`, `Computer played Chaos (${second}) on Armenia`, 'Chaos: Great Temple in Armenia is destroyed']
    expect(entry.beats[0].bits.map((b) => b.text).slice(0, 4)).toEqual(lines)
    expect(entry.parts.slice(0, 4)).toEqual(lines)
  })

  it('forgets what an Undo took back', () => {
    const last = entries.findLast((e) => e.kind === 'action')!
    const steps = played.actionHistory.length - last.from
    const undone = applyUndoAction(genesis, played, 'p1', undefined, steps)
    if (!undone.ok) throw new Error(undone.error)
    const after = logOf(undone.state as GameState)
    expect(after.filter((e) => e.kind === 'action')).toHaveLength(entries.filter((e) => e.kind === 'action').length - 1)
    expect(after.at(-1)!.to).toBeLessThan(last.from)
  })

  it('keeps glory to itself while glory is secret', () => {
    const { events, state } = buildGameLogFrom(genesis, played.actionHistory)
    const hidden = { ...state, game: { ...(state.game as GameState['game']), gloryBank: 50 } }
    for (const e of gameLog(events, hidden)) {
      expect(e.harvest).toBeNull()
      expect(e.glory).toEqual([])
      expect(e.details.join(' ')).not.toMatch(/glory/)
    }
  })
})

describe('the Log tab', () => {
  afterEach(cleanup)

  function open(slots: Partial<PlatformSlots> = {}) {
    const reviewAt = vi.fn()
    const undoFrom = vi.fn()
    const platform: PlatformSlots = { title: '', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>every move</p>, logEvents: buildGameLogFrom(genesis, played.actionHistory), reviewAt, undoFrom, ...slots }
    const t = { g: played.game, name: (id: string) => id, empireName: (id: string) => names.get(id) ?? id, showAreas: vi.fn() } as unknown as Table
    render(<GameLog t={t} platform={platform} />)
    return { reviewAt, undoFrom }
  }

  it('opens an entry to look back at it or undo from it', () => {
    const { reviewAt, undoFrom } = open()
    const e = entries.findLast((x) => x.kind === 'action' && x.turn === 5)!
    const row = within(screen.getByRole('region', { name: 'Turn 5' })).getAllByRole('listitem')[1]
    fireEvent.click(within(row).getByRole('button', { expanded: false }))
    fireEvent.click(within(row).getByRole('button', { name: /^Undo this/ }))
    expect(undoFrom).toHaveBeenCalledWith(e.from)
    fireEvent.click(within(row).getByRole('button', { name: 'Look at the board then' }))
    expect(reviewAt).toHaveBeenCalledWith(e.to)
  })

  it('shows the last turns first, more on asking, and every move behind its switch', () => {
    open()
    expect(screen.queryByRole('region', { name: 'Turn 2' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Earlier turns' }))
    expect(screen.getByRole('region', { name: 'Set-up' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'All moves' }))
    expect(screen.getByText('every move')).toBeTruthy()
  })

  it('offers no undo from a log that was cut short, and says how far it has read a long one', () => {
    open({ logEvents: { ...buildGameLogFrom(genesis, played.actionHistory), ok: false } })
    expect(screen.getByText(/The log ends early/)).toBeTruthy()
    fireEvent.click(within(screen.getByRole('region', { name: 'Turn 5' })).getAllByRole('listitem')[1].querySelector('button')!)
    expect(screen.queryByRole('button', { name: /^Undo this/ })).toBeNull()
    cleanup()
    open({ logEvents: null, logReading: 0.42 })
    expect(screen.getByText('Reading the game… 42%')).toBeTruthy()
  })
})
