// The conflict panel: before committing units, each side sees the card it
// picked from the deck (06.033); the other side's card stays face-down.

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { cardById } from '../data/cards/index.ts'
import type { GameState } from '../rules.ts'
import type { GameAction } from '../types.ts'
import { play, scenarioGame } from '../testing.ts'
import { ActionPanel } from '../view/ActionPanel.tsx'

function untilCommit(state: GameState): GameState | null {
  let s = state
  for (let seed = 1; seed <= 6; seed++) {
    s = state
    for (let i = 0; i < 400 && s.status === 'active'; i++) {
      const st = s.game.step
      if (st.kind === 'conflicts' && st.conflict?.sub === 'commit') return s
      s = play(s, simplestMove(s, seed), seed * 1000 + i)
    }
  }
  return null
}

describe('conflict panel', () => {
  it('shows the committing player their own card, and not the other side’s', () => {
    const s = untilCommit(scenarioGame('conflict', { players: 2 }))
    expect(s, 'the scenario reaches a commit step').not.toBeNull()
    const st = s!.game.step
    if (st.kind !== 'conflicts' || !st.conflict) throw new Error('no conflict')
    const c = st.conflict
    const me = c.active.ready ? c.defender.player : c.active.player
    const mine = c.active.player === me ? c.active : c.defender
    const theirs = mine === c.active ? c.defender : c.active
    render(<ActionPanel state={s!} me={me} submitting={false} onAction={() => {}} selected={null} onSelect={() => {}} />)
    expect(screen.getByText(/Conflict in/)).toBeTruthy()
    if (mine.card !== null) expect(screen.getByText(new RegExp(`Your card: #${mine.card} .* value ${cardById(mine.card).value}`))).toBeTruthy()
    if (theirs.player !== me) expect(screen.getByText('card face-down until both sides commit')).toBeTruthy()
  })
  it('lets both the attacker and the defender commit their units in the conflict area', () => {
    let s = untilCommit(scenarioGame('conflict', { players: 2 }))!
    for (let round = 0; round < 2; round++) {
      const st = s.game.step
      if (st.kind !== 'conflicts' || st.conflict?.sub !== 'commit') break
      const c = st.conflict
      const side = !c.active.ready ? c.active : c.defender
      let sent: GameAction | null = null
      render(<ActionPanel state={s} me={side.player} submitting={false} onAction={(a) => (sent = a)} selected={null} onSelect={() => {}} />)
      const boxes = screen.getAllByRole('button').filter((b) => b.hasAttribute('aria-pressed'))
      expect(boxes.length, `${side === c.active ? 'attacker' : 'defender'} sees units to commit`).toBeGreaterThan(0)
      fireEvent.click(boxes[0])
      fireEvent.click(screen.getByText('Submit'))
      cleanup()
      expect(sent).not.toBeNull()
      s = play(s, sent!)
    }
    const st = s.game.step
    expect(st.kind !== 'conflicts' || st.conflict?.round !== 1 || st.conflict.sub !== 'commit').toBe(true)
  })
})
