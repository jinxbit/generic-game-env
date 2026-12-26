// "Units cost half" on the empire card and in its tooltip, with why and until
// when (view/table/HalfPrice.tsx; Lior, 26 Dec 2026).

import type { PlatformSlots } from '@game-platform/sdk/ui'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { areasOf } from '../engine/query.ts'
import { contextFor, type GameState } from '../rules.ts'
import { arrange, newGame, play, simplestMove } from '../testing.ts'
import type { ChronicleEvent, GameData } from '../types.ts'
import { GameView } from '../view/GameView.tsx'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }
if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}
afterEach(cleanup)

/** Turn 36, with a second empire, another player's, to have lost areas to. */
function moment(edit: (g: GameData, id: string, rival: string) => void) {
  let s: GameState = newGame({ players: 3, options: { artefactEffects: true } })
  const holder = () => Object.values(s.game.empires).find((e) => areasOf(contextFor(s, null), e.id).length > 0)
  for (let i = 0; i < 600 && !holder(); i++) s = play(s, simplestMove(s, 1), i)
  const { id, owner } = holder()!
  const rival = 'rival'
  s = arrange(s, (g) => {
    g.turn = 36
    g.empires[rival] = { ...structuredClone(g.empires[id]), id: rival, name: 'Rivals', owner: s.players.find((p) => p.id !== owner)!.id, homeland: null, capital: null } as unknown as GameData['empires'][string]
    edit(g, id, rival)
  })
  return { s, e: s.game.empires[id] }
}

const battle = (g: GameData, turn: number, area: string, active: string, defender: string, winner: 'active' | 'defender'): ChronicleEvent => ({ seq: 9000 + g.chronicle.length, turn, when: 'start', kind: 'battle', text: 'A battle.', empires: [active, defender], areas: [area], data: { winner } })

const show = (s: GameState, me: string) => render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={() => {}} platform={platform} />)
const lines = () => screen.queryAllByLabelText('Unit prices').map((x) => x.textContent)

describe('units at half price', () => {
  it('say which area the Democracy lost, when, and until when, on the card and in the tooltip', () => {
    const { s, e } = moment((g, id, rival) => {
      g.empires[id].cardArtefacts = ['democracy']
      g.empires[id].lostAreaTurn = 35
      const [a, b, c] = g.map.areas
      a.name = 'Argentina'
      // The one that counts, its own failed attack there afterwards, one it held, and one of an earlier turn.
      g.chronicle.push(battle(g, 35, a.id, rival, id, 'active'), battle(g, 35, a.id, id, rival, 'defender'), battle(g, 35, b.id, rival, id, 'defender'), battle(g, 34, c.id, rival, id, 'active'))
    })
    show(s, e.owner)
    const text = 'Units cost half: Democracy that lost Argentina in turn 35, until the end of turn 36'
    expect(lines()).toContain(text)
    const card = screen.getAllByLabelText('Unit prices')[0].parentElement!
    fireEvent.mouseMove(within(card).getByText('Trade', { selector: 'span' }), { clientX: 50, clientY: 50 })
    expect(within(screen.getByRole('tooltip', { name: `${e.name} empire` })).getByLabelText('Unit prices').textContent).toBe(text)
  })

  it('name no area when the battles don’t settle it, and a World war beside it makes a quarter', () => {
    const { s, e } = moment((g, id) => {
      g.empires[id].cardArtefacts = ['democracy']
      g.empires[id].lostAreaTurn = 36
      g.worldWar = 80
    })
    show(s, e.owner)
    expect(lines()).toContain('Units cost a quarter: Democracy that lost an area in turn 36, until the end of turn 37; World war, while it lasts')
  })

  it('are not mentioned at full price: a loss two turns ago, or no Democracy', () => {
    const { s, e } = moment((g, id) => {
      g.empires[id].cardArtefacts = ['democracy']
      g.empires[id].lostAreaTurn = 34
    })
    show(s, e.owner)
    expect(lines()).toEqual([])
    cleanup()
    const other = moment((g, id) => {
      g.empires[id].cardArtefacts = []
      g.empires[id].lostAreaTurn = 35
    })
    show(other.s, other.e.owner)
    expect(lines()).toEqual([])
  })
})
