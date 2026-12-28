// Several players answering at once (a computer player beside a person): what
// one is still choosing isn't dropped by another's answer, and nobody's
// face-down markers are told to the others at a shared table.

import type { PlatformSlots } from '@game-platform/sdk/ui'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'
import type { GameState } from '../rules.ts'
import { newGame, play, simplestMove } from '../testing.ts'
import { choiceMark } from '../view/alongside.ts'
import { GameView } from '../view/GameView.tsx'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

function until(wanted: (s: GameState) => boolean, options: object = {}): GameState {
  let s = newGame({ players: 2, playMode: 'hotseat', options: { map: 'ce', cardSets: ['ce'], ...options } })
  for (let i = 0; i < 6000; i++) {
    if (wanted(s)) return s
    s = play(s, simplestMove(s, 1), i)
  }
  throw new Error('never came up')
}
const view = (s: GameState, me: string) => <GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={() => {}} platform={platform} />
/** The first of those awaited answers. */
const answer = (s: GameState) => play(s, simplestMove(s, 1))

beforeEach(() => localStorage.clear())
afterEach(cleanup)

it('counts another player’s answer to the same question as nothing new, and anything else as a move', () => {
  const s = until((x) => x.game.step.kind === 'markers' && x.pendingPlayerIds.length === 2)
  const [other, me] = s.pendingPlayerIds
  const at = s.actionHistory.length
  const mark = choiceMark(s, me)
  const next = answer(s)
  expect(next.actionHistory.length).toBe(at + 1)
  expect(next.pendingPlayerIds).toEqual([me])
  expect(choiceMark(next, me)).toBe(mark)
  expect(choiceMark(next, other)).not.toBe(choiceMark(s, other))
  expect(choiceMark(next, null)).not.toBe(choiceMark(s, null))
  // At a shared device the next player answers on the same page: nothing of the last one's choice is theirs.
  expect(choiceMark(next, me)).not.toBe(choiceMark(s, other))
})

it('holds for a battle’s commitments too', () => {
  const s = until((x) => x.game.step.kind === 'conflicts' && x.game.step.conflict?.sub === 'commit' && x.pendingPlayerIds.length === 2 && !x.game.window)
  const me = s.pendingPlayerIds[1]
  const next = answer(s)
  expect(next.pendingPlayerIds).toEqual([me])
  expect(choiceMark(next, me)).toBe(choiceMark(s, me))
})

it('keeps the markers chosen so far when the other player locks theirs in, without telling them', () => {
  const s = until((x) => x.game.step.kind === 'markers' && x.pendingPlayerIds.length === 2 && x.pendingPlayerIds.every((p) => Object.values(x.game.empires).some((e) => e.owner === p)))
  const [, me] = s.pendingPlayerIds
  const { rerender, container } = render(view(s, me))
  const manoeuvre = () => screen.getAllByRole('button', { name: /^Manoeuvre \(\d left\)$/ })[0]
  const before = manoeuvre().className
  fireEvent.click(manoeuvre())
  const picked = manoeuvre().className
  expect(picked).not.toBe(before)
  rerender(view(answer(s), me))
  expect(manoeuvre().className).toBe(picked)
  // The other player's empires, unfolded.
  fireEvent.click(screen.getByRole('button', { name: /3 glory · 4 cards/ }))
  expect(container.textContent).not.toMatch(/marker [SPTMDCXW] ·/)
  expect(container.textContent).toContain('marker placed')
})
