// @vitest-environment jsdom
// The room's maximum empires per player (GameOptions.maxEmpires, 01.002):
// 0 keeps the rulebook's number (empires ÷ players, rounded up); a set cap
// means a player holding that many empires gets no marker in front of them,
// so they can only act with the empires they have (01.003).

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { newGame, play, rejection, simplestMove } from '../testing.ts'
import { NEW_ROOM_OPTIONS, normalizeGameOptions, type GameState } from '../rules.ts'
import type { GameOptions } from '../types.ts'
import { OptionsEditor } from '../view/OptionsEditor.tsx'
import { ActionPanel } from '../view/ActionPanel.tsx'

afterEach(cleanup)

/** The first marker placement where a waiting player owns an empire. */
function markersWithEmpire(options: Partial<GameOptions>): { s: GameState; me: string; empire: string } {
  let s = newGame({ players: 2, options })
  for (let i = 0; i < 2000 && s.status === 'active'; i++) {
    const st = s.game.step
    if (st.kind === 'markers') {
      const me = st.waiting.find((p) => Object.values(s.game.empires).some((e) => e.owner === p))
      if (me) return { s, me, empire: Object.values(s.game.empires).find((e) => e.owner === me)!.id }
    }
    s = play(s, simplestMove(s, 1), i)
  }
  throw new Error('no marker placement with an empire reached')
}

describe('maximum empires per player', () => {
  it('reads as the rulebook number when a room stored none', () => {
    expect(normalizeGameOptions({}).maxEmpires).toBe(0)
    expect(normalizeGameOptions({ maxEmpires: 3 }).maxEmpires).toBe(3)
    expect(normalizeGameOptions({ maxEmpires: -1 }).maxEmpires).toBe(0)
  })

  it('a player at the room’s cap may place markers only on their empires', () => {
    const { s, me, empire } = markersWithEmpire({ maxEmpires: 1 })
    const prompt = (s.game.step as { prompt: number }).prompt
    expect(rejection(s, { type: 'PLACE_MARKERS', playerId: me, prompt, placements: [{ empireId: empire, face: 'production' }, { empireId: null, face: 'manoeuvre' }] })).toMatch(/maximum number of empires/)
    expect(rejection(s, { type: 'PLACE_MARKERS', playerId: me, prompt, placements: [{ empireId: empire, face: 'production' }] })).toBeNull()
  })

  it('without a cap the same player still gets a marker in front of them', () => {
    const { s, me, empire } = markersWithEmpire({})
    const prompt = (s.game.step as { prompt: number }).prompt
    expect(rejection(s, { type: 'PLACE_MARKERS', playerId: me, prompt, placements: [{ empireId: empire, face: 'production' }, { empireId: null, face: 'manoeuvre' }] })).toBeNull()
  })

  it('the room form sets the cap with a button and shows only that one chosen', () => {
    const changes: GameOptions[] = []
    const { rerender } = render(createElement(OptionsEditor, { value: NEW_ROOM_OPTIONS, onChange: (o: GameOptions) => changes.push(o) }))
    fireEvent.click(screen.getByRole('button', { name: '2 each' }))
    expect(changes.at(-1)!.maxEmpires).toBe(2)
    rerender(createElement(OptionsEditor, { value: changes.at(-1)!, onChange: (o: GameOptions) => changes.push(o) }))
    const two = screen.getByRole('button', { name: '2 each' })
    expect(two.getAttribute('aria-pressed')).toBe('true')
    // The chosen look must not sit beside the plain one's colours: Tailwind's stylesheet order, not class order, would pick neutral.
    expect(two.className).toContain('border-amber-500')
    expect(two.className).not.toContain('border-neutral-700')
    expect(screen.getByRole('button', { name: `Rulebook: ${NEW_ROOM_OPTIONS.colours * 3} empires ÷ players` }).getAttribute('aria-pressed')).toBe('false')
    // The cap is per player, not a player count (a room with 5 players once picked "5" meaning that).
    expect(screen.getByText(/not the number of players/)).toBeTruthy()
  })

  it('the classic action panel offers no marker in front of a player at the cap', () => {
    const capped = markersWithEmpire({ maxEmpires: 1 })
    render(createElement(ActionPanel, { state: capped.s, me: capped.me, submitting: false, onAction: () => {}, selected: null, onSelect: () => {} }))
    expect(screen.queryByText('In front of you')).toBeNull()
    expect(screen.queryByRole('button', { name: '+ marker in front of you' })).toBeNull()
    cleanup()
    const free = markersWithEmpire({})
    render(createElement(ActionPanel, { state: free.s, me: free.me, submitting: false, onAction: () => {}, selected: null, onSelect: () => {} }))
    expect(screen.getByText('In front of you')).toBeTruthy()
  })
})
