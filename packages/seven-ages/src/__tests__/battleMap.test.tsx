// The Battles map mode (view/table/battleMap.tsx; Lior, 1 Jan 2027): every
// battle of the chronicle counted where it was fought, in the last winner's
// colour, and told in the key and on the area.

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import type { GameState } from '../rules.ts'
import { arrange, newGame, play, simplestMove } from '../testing.ts'
import type { ChronicleEvent } from '../types.ts'
import { unitColour } from '../view/Board.tsx'
import { GameView } from '../view/GameView.tsx'
import type { Table } from '../view/table/context.ts'
import { battleMap, pastBattles } from '../view/table/battleMap.tsx'
import { pastTable } from '../view/table/WorldHistory.tsx'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

let s: GameState
let a: { id: string; name: string; counterSet: string }
let b: typeof a
let land: { id: string; name: string }
let sea: { id: string; name: string }

beforeAll(() => {
  if (!('ResizeObserver' in globalThis)) {
    ;(globalThis as Record<string, unknown>).ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  }
  s = newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'] } })
  for (let i = 0; i < 3000 && s.status === 'active' && Object.keys(s.game.empires).length < 2; i++) s = play(s, simplestMove(s, 1), i)
  ;[a, b] = Object.values(s.game.empires)
  land = s.game.map.areas.find((x) => x.kind === 'land')!
  sea = s.game.map.areas.find((x) => x.kind !== 'land')!
  const fight = (seq: number, turn: number, where: string, empires: string[], winner: 'active' | 'defender' | null): ChronicleEvent =>
    ({ seq, turn, kind: 'battle', text: '', players: [], empires, areas: [where], data: { winner, losses: { active: 1, defender: 3 } } }) as unknown as ChronicleEvent
  s = arrange(s, (g) => {
    g.chronicle = [fight(9001, 2, land.id, [a.id, b.id], 'active'), fight(9002, 4, sea.id, [b.id], null), fight(9003, 6, land.id, [a.id, b.id], 'defender')]
  })
})

afterEach(() => {
  cleanup()
  localStorage.clear()
})

const table = () => ({ g: s.game, state: s, players: [] }) as unknown as Table

describe('the Battles map', () => {
  it('reads who fought, a kingdom too, and who won', () => {
    expect(pastBattles(s.game.chronicle).map((x) => [x.attacker, x.defender, x.winner])).toEqual([[a.id, b.id, a.id], [b.id, 'kingdom', null], [a.id, b.id, b.id]])
    expect(pastBattles(s.game.chronicle, a.id)).toHaveLength(2)
  })

  it('counts each area’s battles in the last winner’s colour, and shades land only', () => {
    const map = battleMap(table(), null)
    expect(map.figures![land.id]).toEqual({ text: '2', colour: unitColour(b.counterSet) })
    expect(map.figures![sea.id].text).toBe('1')
    expect(Object.keys(map.tint)).toEqual([land.id])
    expect(map.scale).toEqual({ low: 2, high: 6 })
    expect(Object.keys(battleMap(table(), a.id).figures!)).toEqual([land.id])
  })

  it('knows only the battles fought by a past moment', () => {
    const past = pastTable(table(), { game: { ...s.game, chronicle: [] }, seq: 9002 })
    expect(battleMap(past, null).figures![land.id]).toEqual({ text: '1', colour: unitColour(a.counterSet) })
  })

  it('lists the battles, one empire’s on request', () => {
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={s.players[0].id} submitting={false} onAction={() => {}} platform={platform} />)
    fireEvent.click(within(screen.getByRole('group', { name: 'Map mode' })).getByRole('button', { name: 'Battles' }))
    const key = within(screen.getByRole('group', { name: 'Battles fought' }))
    const rows = () => key.getAllByTitle('Show it on the map').map((x) => x.textContent)
    expect(rows()).toHaveLength(3)
    expect(rows()[0]).toContain(`Turn 6 · ${land.name}`)
    expect(rows()[0]).toMatch(/ lost to .* · lost 1 and 3$/)
    expect(rows()[1]).toContain('Neutral kingdom: both armies destroyed')
    expect([...document.querySelectorAll('[data-figure]')].map((x) => x.getAttribute('data-figure')).sort()).toEqual(['1', '2'])
    fireEvent.change(key.getByRole('combobox', { name: 'Whose battles' }), { target: { value: a.id } })
    expect(rows()).toHaveLength(2)
    expect(document.querySelectorAll('[data-figure]')).toHaveLength(1)
  })
})
