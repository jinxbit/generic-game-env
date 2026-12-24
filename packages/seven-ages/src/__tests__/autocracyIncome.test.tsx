// Adopting or discarding Autocracy in Civilise: the button's pop-up shows the
// income now, after and the change (view/table/IncomeChange.tsx), with the
// engine's own Production numbers.
import { cleanup, fireEvent, render } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { productionOutlook } from '../engine/production.ts'
import { inRangeOfEmpire } from '../engine/query.ts'
import { contextFor, type GameState } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'
import type { GameAction } from '../types.ts'
import { GameView } from '../view/GameView.tsx'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

afterEach(cleanup)
if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

/** A Civilise of an empire in Range of another, with no artefacts and no disorder, in an age that has governments. */
function civiliseMoment(): { s: GameState; me: string; id: string; from: string } {
  let s = newGame({ players: 3, seed: 3, options: { endAfterTurn: 8, artefactEffects: true } })
  for (let i = 0; i < 4000 && s.status === 'active'; i++) {
    const st = s.game.step
    if (st.kind === 'civilise' && st.stage === 0 && st.empireId && !st.drawnLeader) {
      const e = s.game.empires[st.empireId]
      const from = Object.values(s.game.empires).find((x) => x.id !== e.id && inRangeOfEmpire(contextFor(s, null), e, x.id))
      if (from) {
        const clean = arrange(s, (g) => {
          for (const a of Object.values(g.areas)) if (a.heldBy === e.id) a.disordered = false
          for (const x of Object.values(g.empires)) {
            x.cardArtefacts = []
            x.level = Math.max(x.level, 12)
          }
        })
        return { s: clean, me: st.player, id: e.id, from: from.id }
      }
    }
    s = play(s, simplestMove(s, 3), 3000 + i)
  }
  throw new Error('no Civilise came up')
}

const outlook = (s: GameState, id: string) => productionOutlook(contextFor(s, null), s.game.empires[id])

function popUp(s: GameState, me: string, name: string): string {
  const { container } = render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={() => {}} platform={platform} />)
  const button = [...container.querySelectorAll('button')].find((b) => b.textContent === name)
  if (!button) throw new Error(`no ${name} button`)
  expect(document.querySelector('[data-income-change]')).toBeNull()
  fireEvent.mouseMove(button, { clientX: 10, clientY: 10 })
  return document.querySelector('[data-income-change]')?.textContent ?? ''
}

function expectFigures(text: string, a: ReturnType<typeof outlook>, b: ReturnType<typeof outlook>) {
  const m = (v: number) => `${v < 0 ? '−' : ''}$${Math.abs(v)}`
  const row = (x: number, y: number) => `${m(x)}${m(y)}${x === y ? '=' : `${y > x ? '+' : ''}${m(y - x)}`}`
  expect(text).toContain(`Income${row(a.income.total, b.income.total)}`)
  expect(text).toContain(`Income − upkeep${row(a.income.total - a.upkeep, b.income.total - b.upkeep)}`)
}

describe('Autocracy’s change to the income', () => {
  it('is in the Adopt button’s pop-up', () => {
    const { s: base, me, id, from } = civiliseMoment()
    const s = arrange(base, (g) => void g.empires[from].cardArtefacts.push('autocracy'))
    const action: GameAction = { type: 'CIVILISE', playerId: me, parts: [{ type: 'ADOPT', artefact: 'autocracy', fromEmpireId: from }], end: false }
    const b = outlook(play(s, action), id)
    expect(b.income.halvings).toContain('Autocracy')
    expect(b.maintenance).toBe(0)
    const text = popUp(s, me, 'Adopt Autocracy')
    expectFigures(text, outlook(s, id), b)
    expect(text).toContain('after halved (')
  }, 60000)

  it('is in the Discard button’s pop-up, with the unrest it causes', () => {
    const { s: base, me, id } = civiliseMoment()
    const s = arrange(base, (g) => void g.empires[id].cardArtefacts.push('autocracy'))
    const after = play(s, { type: 'CIVILISE', playerId: me, parts: [{ type: 'DISCARD_FAITH', artefact: 'autocracy' }], end: false })
    const text = popUp(s, me, 'Discard Autocracy')
    expectFigures(text, outlook(s, id), outlook(after, id))
    const unrest = Object.values(after.game.areas).some((a) => a.heldBy === id && a.disordered)
    expect(text.includes('Falls into disorder')).toBe(unrest)
  }, 60000)
})
