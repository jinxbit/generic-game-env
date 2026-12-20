// Temples in the Civilise planner (Lior, 20 Dec 2026: "Separate the area from
// the type of temple. Also, show how much the temple will contribute to the
// religious score."): the religion is one pick, the area another, and each area
// button says what the temple adds to that religion's score (its temple value,
// 11.016b), from the plan's outcome (view/table/CivilisePlanner.tsx TemplePicker).
import { cleanup, fireEvent, render, within } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { contextFor, gameDefinition, type GameState } from '../rules.ts'
import { landAreasOf } from '../engine/query.ts'
import { religiousValue } from '../engine/harvest.ts'
import { createRandom } from '@game-platform/sdk'
import { arrange, newGame, play } from '../testing.ts'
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

/** A Deus Vult Civilise of an empire with 2+ undisordered land areas, Christian and Muslim, no temples yet. */
function templeMoment(): { s: GameState; areas: string[] } {
  let s = newGame({ players: 3, seed: 5, options: { endAfterTurn: 12, deusVult: true } })
  for (let i = 0; i < 4000 && s.status === 'active'; i++) {
    const st = s.game.step
    if (st.kind === 'civilise' && st.empireId && st.stage === 0 && !st.drawnLeader) {
      const areas = landAreasOf(contextFor(s, null), st.empireId).filter((a) => !s.game.areas[a].disordered)
      if (areas.length >= 2) {
        const out = arrange(s, (g) => {
          const e = g.empires[st.empireId!]
          e.cardArtefacts = [...e.cardArtefacts.filter((id) => id !== 'christianity' && id !== 'islam'), 'christianity', 'islam']
          for (const a of Object.keys(g.areas)) g.areas[a].temple = null
        })
        return { s: out, areas }
      }
    }
    s = play(s, simplestMove(s, 3), 6000 + i)
  }
  throw new Error('no such Civilise came up')
}

describe('Temples in the Civilise planner', () => {
  it('picks the religion, then the area, and each area shows what it adds to the score', () => {
    const { s, areas } = templeMoment()
    const st = s.game.step
    if (st.kind !== 'civilise') throw new Error('not civilising')
    const name = (a: string) => s.game.map.areas.find((x) => x.id === a)!.name
    const e = s.game.empires[st.empireId!]
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={st.player} submitting={false} onAction={() => {}} platform={platform} />)
    const temples = [...document.querySelectorAll('section')].find((x) => x.firstElementChild?.textContent?.includes('Temples'))!
    // No button names a religion and an area together.
    expect(within(temples).queryAllByRole('button').some((b) => /Temple of .* in /.test(b.textContent ?? ''))).toBe(false)
    const religionStep = temples.querySelector('[data-pick-step="1"]') as HTMLElement
    expect(within(religionStep).getAllByRole('button').map((b) => b.textContent)).toEqual(['Christianity', 'Islam'])
    fireEvent.click(within(religionStep).getByRole('button', { name: 'Islam' }))
    const areaStep = temples.querySelector('[data-pick-step="2"]') as HTMLElement
    const labels = within(areaStep).getAllByRole('button').map((b) => b.textContent ?? '')
    expect(labels.length).toBe(areas.length)
    // The score each area shows is the temple value the plan would leave.
    for (const a of areas) {
      const label = labels.find((l) => l.startsWith(name(a)))!
      const r = gameDefinition.applyAction(s, { type: 'CIVILISE', playerId: st.player, parts: [{ type: 'BUILD_TEMPLE', area: a, religion: 'islam' }], end: false }, createRandom('t', 0))
      if (!r.ok) throw new Error(r.error)
      const gain = religiousValue(contextFor(r.state, null), r.state.game.empires[e.id], 'islam')
      expect(label).toContain(`score ${gain > 0 ? '+' : gain < 0 ? '−' : '±'}${Math.abs(gain)}`)
      expect(label).not.toContain('glory')
    }
    fireEvent.click(within(areaStep).getByRole('button', { name: new RegExp(`^${name(areas[0])}`) }))
    // The plan now holds that temple.
    expect(document.body.textContent).toContain(`Temple of Islam in ${name(areas[0])}`)
  }, 120000)
})
