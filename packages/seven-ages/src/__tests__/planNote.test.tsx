// Plan notes (notePlan.ts, view/table/PlanNote.tsx): a note per empire written
// while placing the action markers, stored as a journal NOTE with `plan`, shown
// back to its author when that empire's marker comes up, and read by the
// chronicle as the ruler's intent for that turn's action.

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { newGame, play, rejection, simplestMove } from '../testing.ts'
import { redact, type GameState } from '../rules.ts'
import type { GameAction } from '../types.ts'
import { GameView } from '../view/GameView.tsx'
import { currentPlan, planOccasion } from '../notePlan.ts'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

/** A marker placement where the first player waiting owns an empire. */
function markersWithEmpire(): { s: GameState; me: string; empire: string } {
  let s = newGame({ players: 2 })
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

function show(s: GameState, me: string, onAction: (a: GameAction) => void) {
  return render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={onAction} platform={platform} />)
}

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('plan notes', () => {
  it('are stored in the journal with the marker face, private, and hidden from the others', () => {
    const { s, me, empire } = markersWithEmpire()
    const after = play(s, { type: 'NOTE', playerId: me, text: 'Push to the river.', private: true, empireId: empire, plan: { action: 'manoeuvre' } })
    const n = after.game.journal[after.game.journal.length - 1]
    expect(n).toMatchObject({ author: me, empireId: empire, private: true, plan: { action: 'manoeuvre' }, turn: s.game.turn })
    expect(currentPlan(after.game, me, empire)?.text).toBe('Push to the river.')
    const other = s.players.find((p) => p.id !== me)!.id
    expect(redact(after, other).journal.some((x) => x.plan)).toBe(false)
    expect(planOccasion(n)).toBe(', planning this turn’s Manoeuvre')
  })

  it('refuses a face on a public note, and a plan without an empire', () => {
    const { s, me, empire } = markersWithEmpire()
    expect(rejection(s, { type: 'NOTE', playerId: me, text: 'x', private: false, empireId: empire, plan: { action: 'trade' } })).toMatch(/secret marker/)
    expect(rejection(s, { type: 'NOTE', playerId: me, text: 'x', private: true, empireId: null, plan: { action: 'trade' } })).toMatch(/one of your empires/)
    expect(rejection(s, { type: 'NOTE', playerId: me, text: 'x', private: false, empireId: empire, plan: { action: null } })).toBeNull()
  })

  it('are written under each empire’s marker and sent before the markers, each after the last write', async () => {
    const { s, me, empire } = markersWithEmpire()
    const sent: GameAction[] = []
    const pending: (() => void)[] = []
    show(s, me, (a) => {
      sent.push(a)
      if (a.type === 'NOTE') return new Promise<void>((resolve) => pending.push(resolve)) as unknown as void
    })
    const name = s.game.empires[empire].name
    fireEvent.change(screen.getByLabelText(`Your note for ${name}`), { target: { value: ' Take the coast before Egypt does. ' } })
    // No marker in front; each empire gets the first face still left.
    for (const x of screen.queryAllByLabelText('Remove this marker')) fireEvent.click(x)
    const rows = [...new Set(screen.getAllByRole('button', { name: /\(\d+ left\)$/ }).map((b) => b.closest('.flex-wrap')!))] // a face may sit in a hover wrapper
    for (const row of rows) fireEvent.click([...row.querySelectorAll('button')].find((b) => !b.disabled)!)
    const face = (rows[0].querySelector('button.bg-amber-600') as HTMLElement).getAttribute('aria-label')!.split(' ')[0].toLowerCase()
    const lock = screen.getByText('Lock in markers').closest('button')!
    expect(lock.hasAttribute('disabled')).toBe(false)
    fireEvent.click(lock)
    expect(sent).toEqual([{ type: 'NOTE', playerId: me, text: 'Take the coast before Egypt does.', private: s.options.privateNotes, empireId: empire, plan: { action: s.options.privateNotes ? face : null } }])
    await act(async () => pending.shift()!())
    expect(sent.map((a) => a.type)).toEqual(['NOTE', 'PLACE_MARKERS'])
  })

  it('come back when the empire’s marker can be flipped and while it acts', () => {
    const { s: start, me, empire } = markersWithEmpire()
    let s = play(start, { type: 'NOTE', playerId: me, text: 'Build, build, build.', private: true, empireId: empire, plan: { action: 'production' } })
    let flipSeen = false
    let actSeen = false
    for (let i = 0; i < 400 && s.status === 'active' && s.game.turn === start.game.turn && !(flipSeen && actSeen); i++) {
      const st = s.game.step
      if (s.pendingPlayerIds.includes(me) && !flipSeen && st.kind === 'flip' && s.game.markers.some((m) => m.owner === me && m.empireId === empire && !m.flipped && (m.face === st.action || m.face === 'wild'))) {
        show(s, me, () => {})
        expect(screen.getByLabelText(`Your note for ${s.game.empires[empire].name}`).textContent).toContain('Build, build, build.')
        cleanup()
        flipSeen = true
      }
      if (s.pendingPlayerIds.includes(me) && !actSeen && st.kind !== 'flip' && st.kind !== 'markers' && 'empireId' in st && st.empireId === empire) {
        show(s, me, () => {})
        expect(screen.getByText(`✎ Your plan for ${s.game.empires[empire].name}`)).toBeTruthy()
        // ✕ closes it to a small ✎ on the heading's line that brings it back.
        fireEvent.click(screen.getAllByRole('button', { name: 'Close your note' })[0])
        expect(screen.queryByText(`✎ Your plan for ${s.game.empires[empire].name}`)).toBeNull()
        expect(JSON.parse(localStorage.getItem('seven-ages:closedPlanNotes')!)).toHaveLength(1) // kept over a reload
        fireEvent.click(screen.getAllByRole('button', { name: 'Open your plan note' })[0])
        expect(screen.getByText(`✎ Your plan for ${s.game.empires[empire].name}`)).toBeTruthy()
        expect(localStorage.getItem('seven-ages:closedPlanNotes')).toBe('[]')
        cleanup()
        actSeen = true
      }
      s = play(s, simplestMove(s, 1), i)
    }
    expect(flipSeen).toBe(true)
    expect(actSeen).toBe(true)
  })
})
