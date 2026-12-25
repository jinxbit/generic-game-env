// Notes for next turn (JournalNote.ahead, view/table/AheadNote.tsx): written
// while an empire takes its action, sent with the next move, and shown beside
// the empire at the next action selection.

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { newGame, play, rejection, simplestMove } from '../testing.ts'
import { redact, type GameState } from '../rules.ts'
import type { GameAction } from '../types.ts'
import { GameView } from '../view/GameView.tsx'
import { aheadNote, currentPlan, planOccasion } from '../notePlan.ts'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

/** An empire at its Civilise. */
function acting(): { s: GameState; me: string; empire: string; name: string } {
  let s = newGame({ players: 2 })
  for (let i = 0; i < 2000 && s.status === 'active'; i++) {
    const st = s.game.step
    if (st.kind === 'civilise' && st.empireId && !st.drawnLeader) return { s, me: st.player, empire: st.empireId, name: s.game.empires[st.empireId].name }
    s = play(s, simplestMove(s, 1), i)
  }
  throw new Error('no Civilise reached')
}

/** On to this player's next action selection. */
function nextSelection(s: GameState, me: string): GameState {
  const turn = s.game.turn
  for (let i = 0; i < 2000 && s.status === 'active'; i++) {
    if (s.game.turn > turn && s.game.step.kind === 'markers' && s.game.step.waiting.includes(me)) return s
    s = play(s, simplestMove(s, 1), i)
  }
  throw new Error('no action selection reached')
}

const view = (s: GameState, me: string, onAction: (a: GameAction) => void) => <GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={onAction} platform={platform} />
const noteFor = (me: string, empire: string, text: string): GameAction => ({ type: 'NOTE', playerId: me, text, private: true, empireId: empire, ahead: true })

/** Past the stance window the empire's last move opens (Stances.tsx), unchanged. */
const passStances = () => {
  if (screen.queryByRole('dialog')) fireEvent.keyDown(window, { key: 'Enter' })
}

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('notes for next turn', () => {
  it('are kept one per empire and turn, hidden from the others, and taken back when emptied', () => {
    const { s, me, empire } = acting()
    let after = play(s, noteFor(me, empire, 'Trade next.'))
    after = play(after, noteFor(me, empire, 'Trade next, then the coast.'))
    const note = aheadNote(after.game, me, empire, s.game.turn)!
    expect(after.game.journal.filter((n) => n.ahead)).toEqual([note])
    expect(note.text).toBe('Trade next, then the coast.')
    expect(planOccasion(note)).toBe(', thinking ahead to next turn')
    expect(currentPlan(after.game, me, empire)).toBeNull()
    expect(redact(after, s.players.find((p) => p.id !== me)!.id).journal.some((n) => n.ahead)).toBe(false)
    expect(play(after, noteFor(me, empire, '')).game.journal.some((n) => n.ahead)).toBe(false)
  })

  it('need an empire of yours, and only they may be empty', () => {
    const { s, me, empire } = acting()
    expect(rejection(s, { type: 'NOTE', playerId: me, text: 'x', private: true, empireId: null, ahead: true })).toMatch(/one of your empires/)
    expect(rejection(s, { type: 'NOTE', playerId: me, text: ' ', private: true, empireId: empire })).toMatch(/Write something/)
  })

  it('go before the next move, once', () => {
    const { s, me, empire, name } = acting()
    const sent: GameAction[] = []
    render(view(s, me, (a) => void sent.push(a)))
    fireEvent.click(screen.getByRole('button', { name: `Note for ${name} next turn` }))
    fireEvent.change(screen.getByLabelText(`Your note for ${name} next turn`), { target: { value: ' Trade next. ' } })
    fireEvent.click(screen.getByText('End Civilise'))
    passStances()
    expect(sent.map((a) => a.type)).toEqual(['NOTE', 'CIVILISE'])
    expect(sent[0]).toEqual({ ...noteFor(me, empire, 'Trade next.'), private: s.options.privateNotes })
  })

  it('save on their own, then read as saved; a failed save stays unsaved, and a change from elsewhere wins', () => {
    const { s, me, empire, name } = acting()
    const sent: GameAction[] = []
    const { rerender } = render(view(s, me, (a) => void sent.push(a)))
    const open = () => fireEvent.click(screen.getByRole('button', { name: `Note for ${name} next turn` }))
    const box = () => screen.getByLabelText(`Your note for ${name} next turn`) as HTMLTextAreaElement
    open()
    fireEvent.change(box(), { target: { value: 'Trade next.' } })
    fireEvent.click(screen.getByText('Save now'))
    expect(sent).toHaveLength(1)
    open()
    expect(screen.getByText('Save now')).toBeTruthy() // the game doesn't hold it yet
    const saved = play(s, noteFor(me, empire, 'Trade next.'))
    rerender(view(saved, me, (a) => void sent.push(a)))
    expect(box().value).toBe('Trade next.')
    expect(screen.queryByText('Save now')).toBeNull()
    rerender(view(play(saved, noteFor(me, empire, 'Build next.')), me, (a) => void sent.push(a)))
    expect(box().value).toBe('Build next.')
    expect(screen.queryByText('Save now')).toBeNull()
  })

  it('are shown beside the empire at the next action selection, and not the one after', () => {
    const { s, me, empire, name } = acting()
    const next = nextSelection(play(s, noteFor(me, empire, 'Trade next.')), me)
    expect(next.game.empires[empire]?.owner).toBe(me)
    render(view(next, me, () => {}))
    expect(screen.getByLabelText(`Your note from last turn for ${name}`).textContent).toContain('Trade next.')
    cleanup()
    render(view(nextSelection(play(next, simplestMove(next, 1)), me), me, () => {}))
    expect(screen.queryByLabelText(`Your note from last turn for ${name}`)).toBeNull()
  })

  it('on a phone are behind one pencil at the panel’s top right, on every tab, with the plan of this turn', () => {
    const { s, me, empire, name } = acting()
    const wide = window.innerWidth
    window.innerWidth = 390
    try {
      const sent: GameAction[] = []
      const planned = play(s, { type: 'NOTE', playerId: me, text: 'Raise a leader.', private: true, empireId: empire, plan: { action: null } })
      render(view(planned, me, (a) => void sent.push(a)))
      if (!screen.queryByRole('tab', { name: 'Orders' })) fireEvent.click(screen.getByRole('button', { name: /Open the orders/ }))
      fireEvent.click(screen.getByRole('button', { name: 'Close your note' }))
      expect(screen.queryByRole('button', { name: 'Open your plan note' })).toBeNull()
      expect(screen.queryByRole('button', { name: `Note for ${name} next turn` })).toBeNull()
      for (const tab of ['Progress', 'Orders']) {
        fireEvent.click(screen.getByRole('tab', { name: tab }))
        expect(screen.queryByLabelText(`Your note for ${name} next turn`)).toBeNull()
        fireEvent.click(screen.getByRole('button', { name: 'Empire notes' }))
        expect(within(screen.getByRole('group', { name: 'Empire notes' }).parentElement!).getByText('Raise a leader.')).toBeTruthy()
        expect(screen.getByLabelText(`Your note for ${name} next turn`)).toBeTruthy()
      }
      fireEvent.change(screen.getByLabelText(`Your note for ${name} next turn`), { target: { value: 'Trade next.' } })
      fireEvent.click(within(screen.getByRole('region', { name: `Note for ${name} next turn` })).getByText('Save now'))
      expect(sent).toMatchObject([{ type: 'NOTE', text: 'Trade next.', empireId: empire, ahead: true }])
      expect(screen.queryByLabelText(`Your note for ${name} next turn`)).toBeNull()
    } finally {
      cleanup()
      window.innerWidth = wide
    }
  })

  it('on a phone can be written while you wait for the others', () => {
    let { s } = acting()
    const { me } = acting()
    for (let i = 0; i < 2000 && s.status === 'active' && s.pendingPlayerIds.includes(me); i++) s = play(s, simplestMove(s, 1), i)
    const wide = window.innerWidth
    window.innerWidth = 390
    try {
      render(view(s, me, () => {}))
      if (!screen.queryByRole('tab', { name: 'Orders' })) fireEvent.click(screen.getByRole('button', { name: /Open the orders/ }))
      fireEvent.click(screen.getByRole('button', { name: 'Empire notes' }))
      expect(screen.getByLabelText(/^Your note for .* next turn$/)).toBeTruthy()
    } finally {
      cleanup()
      window.innerWidth = wide
    }
  })
})
