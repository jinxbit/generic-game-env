// The ~ area search (Lior, 17 Dec 2026): type part of a name, arrows choose,
// Enter picks it as a map click would.

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it } from 'vitest'
import { newGame } from '../testing.ts'
import { GameView } from '../view/GameView.tsx'
import { foldName, searchAreas } from '../view/areaSearch.ts'
import type { MapArea } from '../types.ts'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

afterEach(cleanup)

const area = (id: string, name: string, grid = 'A1'): MapArea => ({ id, name, grid, kind: 'land', regions: [], x: 0, y: 0 })
const AREAS = [area('a', 'Upper Egypt', 'M6'), area('b', 'Egypt'), area('c', 'Côte d’Ivoire'), area('d', 'Negev'), area('e', 'Lower Egypt')]
const names = (h: ReturnType<typeof searchAreas>) => h.map((x) => x.area.name)

describe('searchAreas', () => {
  it('folds case, accents and a dead key left in the box', () => {
    expect(foldName('^Côte')).toBe('cote')
    expect(names(searchAreas(AREAS, 'cote', new Set()))).toEqual(['Côte d’Ivoire'])
    expect(names(searchAreas(AREAS, '^neg', new Set()))).toEqual(['Negev'])
  })

  it('puts names starting with the text first, then a word starting with it, then anywhere; choosable first in each', () => {
    expect(names(searchAreas(AREAS, 'egy', new Set()))).toEqual(['Egypt', 'Lower Egypt', 'Upper Egypt'])
    expect(names(searchAreas(AREAS, 'egy', new Set(['a'])))).toEqual(['Egypt', 'Upper Egypt', 'Lower Egypt'])
    expect(names(searchAreas(AREAS, 'gyp', new Set()))).toEqual(['Egypt', 'Lower Egypt', 'Upper Egypt'])
  })

  it('matches the grid square', () => {
    expect(names(searchAreas(AREAS, 'm6', new Set()))).toEqual(['Upper Egypt'])
  })

  it('with nothing typed lists what can be chosen, or every area when nothing can', () => {
    expect(names(searchAreas(AREAS, '', new Set(['e', 'd'])))).toEqual(['Lower Egypt', 'Negev'])
    expect(searchAreas(AREAS, ' ', new Set())).toHaveLength(AREAS.length)
  })
})

describe('the ~ window on the table', () => {
  it('opens on the key left of 1, finds an area by name, walks with the arrows and closes on Enter or Esc', async () => {
    const s = newGame({ players: 2 })
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={s.players[0].id} submitting={false} onAction={() => {}} platform={platform} />)
    expect(screen.queryByRole('dialog', { name: 'Find an area' })).toBeNull()
    fireEvent.keyDown(window, { key: '`', code: 'Backquote' })
    const dialog = await screen.findByRole('dialog', { name: 'Find an area' })
    const box = within(dialog).getByRole('textbox', { name: 'Area name' })
    const target = s.game.map.areas.find((a) => a.kind === 'land')!
    fireEvent.change(box, { target: { value: target.name } })
    const options = within(dialog).getAllByRole('option')
    expect(options[0].textContent).toContain(target.name)
    expect(options[0].getAttribute('aria-selected')).toBe('true')
    if (options.length > 1) {
      fireEvent.keyDown(box, { key: 'ArrowDown' })
      expect(within(dialog).getAllByRole('option')[1].getAttribute('aria-selected')).toBe('true')
    }
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(screen.queryByRole('dialog', { name: 'Find an area' })).toBeNull()
    // Under a resting mouse the list may scroll: only a mouse that moves picks a row.
    act(() => void fireEvent.keyDown(window, { key: '~', code: 'Backquote', shiftKey: true }))
    const rows = () => within(screen.getByRole('dialog', { name: 'Find an area' })).getAllByRole('option')
    const lit = () => rows().findIndex((o) => o.getAttribute('aria-selected') === 'true')
    fireEvent.mouseMove(rows()[2], { clientX: 5, clientY: 5 })
    fireEvent.mouseMove(rows()[3], { clientX: 5, clientY: 5 })
    expect(lit()).toBe(0)
    fireEvent.mouseMove(rows()[3], { clientX: 5, clientY: 9 })
    expect(lit()).toBe(3)
    fireEvent.keyDown(within(screen.getByRole('dialog', { name: 'Find an area' })).getByRole('textbox'), { key: 'Escape' })
    // Again, and Esc closes it without picking.
    act(() => void fireEvent.keyDown(window, { key: '~', code: 'Backquote', shiftKey: true }))
    const again = await screen.findByRole('dialog', { name: 'Find an area' })
    fireEvent.keyDown(within(again).getByRole('textbox'), { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Find an area' })).toBeNull()
  })
})
