// The action selection's "last action" line (view/table/LastActionChip.tsx):
// read from the public chronicle, the latest turn each empire acted, all its
// actions that turn, a Forum pass as a pass.

import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { ChronicleEvent, GameData } from '../types.ts'
import { LastActionChip, lastActions } from '../view/table/LastActionChip.tsx'

let seq = 0
const ev = (turn: number, kind: string, empire: string, data: Record<string, unknown>): ChronicleEvent => ({ seq: ++seq, turn, when: 'x', kind, text: '', empires: [empire], data })
const game = (chronicle: ChronicleEvent[]) => ({ chronicle }) as unknown as GameData

describe('last action per empire', () => {
  const g = game([
    ev(1, 'action', 'e1', { action: 'start' }),
    ev(2, 'action', 'e1', { action: 'production' }),
    ev(2, 'action', 'e2', { action: 'trade' }),
    ev(2, 'build', 'e2', {}),
    ev(3, 'action', 'e1', { action: 'manoeuvre' }),
    ev(3, 'action', 'e1', { action: 'manoeuvre' }),
    ev(3, 'power', 'e3', { power: 'forum', use: 'bank' }),
    ev(3, 'power', 'e4', { power: 'forum', use: 'spend' }),
  ])

  it('keeps only the latest turn each empire acted, every action of it', () => {
    const last = lastActions(g)
    expect(last.get('e1')).toEqual({ turn: 3, actions: ['manoeuvre', 'manoeuvre'] })
    expect(last.get('e2')).toEqual({ turn: 2, actions: ['trade'] })
    expect(last.get('e3')).toEqual({ turn: 3, actions: ['pass'] })
    expect(last.has('e4')).toBe(false)
  })

  it('says "Last" for the turn before, the turn number for older ones', () => {
    const last = lastActions(g)
    render(
      <>
        <LastActionChip id="e1" last={last} turn={4} />
        <LastActionChip id="e2" last={last} turn={4} />
        <LastActionChip id="e4" last={last} turn={4} />
      </>,
    )
    expect(screen.getByLabelText('Last action, last turn: Manoeuvre, Manoeuvre').textContent).toBe('Last: Manoeuvre, Manoeuvre')
    expect(screen.getByLabelText('Last action, turn 2: Trade and progress').textContent).toBe('T2: Trade')
    expect(screen.queryAllByLabelText(/^Last action/)).toHaveLength(2)
  })
})
