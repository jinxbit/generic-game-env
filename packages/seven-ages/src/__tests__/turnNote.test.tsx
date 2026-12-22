// The turn note under the Orders (view/table/TurnNote.tsx): empty, it changes
// nothing; written in, it goes into the journal (a NOTE) right before the
// next move, and only after that note's write is done.

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { newGame, play, simplestMove } from '../testing.ts'
import type { GameState } from '../rules.ts'
import type { GameAction } from '../types.ts'
import { GameView } from '../view/GameView.tsx'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

function civiliseTurn(): { s: GameState; me: string } {
  let s = newGame({ players: 2 })
  for (let i = 0; i < 2000 && s.status === 'active'; i++) {
    const st = s.game.step
    if (st.kind === 'civilise' && st.empireId && !st.drawnLeader) return { s, me: st.player }
    s = play(s, simplestMove(s, 1), i)
  }
  throw new Error('no Civilise reached')
}

function show(s: GameState, me: string, onAction: (a: GameAction) => void) {
  return render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={onAction} platform={platform} />)
}

/** Past the stance window the empire's last move opens (Stances.tsx), unchanged. */
const passStances = () => {
  if (screen.queryByRole('dialog')) fireEvent.keyDown(window, { key: 'Enter' })
}

const box = () => screen.getByPlaceholderText(/Your thoughts this turn/) as HTMLTextAreaElement

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('turn note', () => {
  it('left empty, the move goes alone', () => {
    const { s, me } = civiliseTurn()
    const sent: GameAction[] = []
    show(s, me, (a) => void sent.push(a))
    expect(box().value).toBe('')
    fireEvent.click(screen.getByText('End Civilise'))
    passStances()
    expect(sent.map((a) => a.type)).toEqual(['CIVILISE'])
  })

  it('written in, it goes as a private NOTE before the move, which waits for the note’s write', async () => {
    const { s, me } = civiliseTurn()
    const sent: GameAction[] = []
    let finish = () => {}
    show(s, me, (a) => {
      sent.push(a)
      if (a.type === 'NOTE') return new Promise<void>((resolve) => (finish = resolve)) as unknown as void
    })
    fireEvent.change(box(), { target: { value: '  Holding the coast; I overbuilt last turn.  ' } })
    fireEvent.click(screen.getByText('End Civilise'))
    expect(sent).toEqual([{ type: 'NOTE', playerId: me, text: 'Holding the coast; I overbuilt last turn.', private: s.options.privateNotes, empireId: null }])
    expect(box().value).toBe('')
    await act(async () => finish())
    passStances()
    expect(sent.map((a) => a.type)).toEqual(['NOTE', 'CIVILISE'])
  })

  it('keeps the draft across a reload, and Save sends it alone', () => {
    const { s, me } = civiliseTurn()
    const sent: GameAction[] = []
    const first = show(s, me, (a) => void sent.push(a))
    fireEvent.change(box(), { target: { value: 'Babylon is the real threat.' } })
    first.unmount()
    show(s, me, (a) => void sent.push(a))
    expect(box().value).toBe('Babylon is the real threat.')
    fireEvent.click(screen.getByText('Save now'))
    expect(sent).toMatchObject([{ type: 'NOTE', text: 'Babylon is the real threat.' }])
  })

  it('comes back to the box when it couldn’t be sent, and stays away when it was', async () => {
    const { s, me } = civiliseTurn()
    let answer = () => {}
    const onAction = () => new Promise<void>((resolve) => (answer = resolve)) as unknown as void
    const at = (state: GameState) => <GameView state={state} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={onAction} platform={platform} />
    const { rerender } = render(at(s))
    const save = () => {
      fireEvent.change(box(), { target: { value: 'Babylon is the real threat.' } })
      fireEvent.click(screen.getByText('Save now'))
      expect(box().value).toBe('')
    }
    save()
    await act(async () => answer())
    expect(box().value).toBe('Babylon is the real threat.')
    // Refused again, with something new written meanwhile: that stays.
    save()
    fireEvent.change(box(), { target: { value: 'Another thought' } })
    await act(async () => answer())
    expect(box().value).toBe('Another thought')
    // Sent: the game holds it, the box stays empty.
    save()
    const noted = play(s, { type: 'NOTE', playerId: me, text: 'Babylon is the real threat.', private: s.options.privateNotes, empireId: null }, 1)
    await act(async () => {
      rerender(at(noted))
      answer()
    })
    expect(box().value).toBe('')
  })
})
