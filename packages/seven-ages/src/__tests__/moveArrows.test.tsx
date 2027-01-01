// The planned moves' lines on both maps: under the areas' names and units,
// from the counters that move to where the plan puts them, and still there to tap.

import { fireEvent, render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { MapSvg } from '../view/Board.tsx'
import { GridMap } from '../view/grid/GridMap.tsx'
import { gridFor, segments } from '../view/grid/gridLayout.ts'
import { moveRoute } from '../view/grid/moveLine.ts'
import { newGame } from '../testing.ts'
import type { Unit } from '../types.ts'

const game = newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'] } }).game
const id = (name: string) => game.map.areas.find((a) => a.name === name)!.id

describe.each([
  ['the grid map', GridMap],
  ['the outlined map', MapSvg],
])('planned moves on %s', (_, Map) => {
  const arrows = [{ from: id('Gaul'), path: [id('Germany')], count: 2, danger: true }]

  it('draws them before the names, so under them (Contents, whose names show at any zoom)', () => {
    const { container } = render(<Map map={game.map} game={game} arrows={arrows} contents />)
    const move = container.querySelector('[data-move="0"]')!
    const name = [...container.querySelectorAll('text')].find((t) => t.textContent === 'Germany')!
    expect(move.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('opens the move when its line is tapped', () => {
    const onArrowClick = vi.fn()
    const { container } = render(<Map map={game.map} game={game} arrows={arrows} onArrowClick={onArrowClick} />)
    fireEvent.click(container.querySelector('[data-move="0"] path')!)
    expect(onArrowClick).toHaveBeenCalledWith(0)
  })
})

describe('where a planned move starts and ends', () => {
  const [egypt, east, central] = ['Egypt', 'Eastern Mediterranean', 'Central Mediterranean'].map(id)
  const empire = { id: 'e1', owner: 'p1', name: 'Syracusans', counterSet: 'orange' } as unknown as (typeof game.empires)[string]
  const ship = (uid: string, area: string, coast?: Unit['coast']) => ({ id: uid, empireId: 'e1', set: 'orange', type: 'galley', area, ...(coast ? { coast } : {}) }) as Unit
  // The game as the plan leaves it: one galley still off Egypt, one arrived.
  const planned = { ...game, empires: { ...game.empires, e1: empire }, units: { s1: ship('s1', egypt, { area: egypt, sea: east }), s2: ship('s2', central) } }
  const arrows = [{ from: egypt, path: [east, central], count: 1, empireId: 'e1', units: [{ type: 'galley', from: east }] }]
  const ends = (d: string) => {
    const n = [...d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }))
    return [n[0], n[n.length - 1]]
  }

  it('runs from the ship off its coast to the ringed ship at sea (Contents)', () => {
    const { container } = render(<GridMap map={game.map} game={planned} me="p1" arrows={arrows} contents />)
    const [start, end] = ends(container.querySelector('[data-move="0"] path')!.getAttribute('d')!)
    const icon = container.querySelector(`[data-coast="${east}"]`)!
    expect(icon).toBeTruthy()
    expect(container.querySelector('[data-move-start]')).toBeNull()
    const room = gridFor(game.map.id)!.rooms.get(egypt)!
    // Off the coast: at the edge of Egypt's tile, not at its middle.
    expect(Math.min(Math.abs(start.x - room.x * 24), Math.abs(start.y - room.y * 24))).toBeLessThan(4)
    const ring = container.querySelector('[data-moved]')!
    const at = (k: string) => Number(ring.getAttribute(k))
    expect(Math.hypot(end.x - (at('x') + at('width') / 2), end.y - (at('y') + at('height') / 2))).toBeLessThan(at('width'))
  })

  it('starts at a dot when none of its units are left there', () => {
    const { container } = render(<GridMap map={game.map} game={{ ...planned, units: { s2: planned.units.s2 } }} me="p1" arrows={arrows} contents />)
    expect(container.querySelector('[data-move-start]')).toBeTruthy()
  })

  it('goes round the land and the islands on a sea', () => {
    const g = gridFor(game.map.id)!
    const west = id('Western Mediterranean')
    const mid = (a: string) => ({ x: g.rooms.get(a)!.x + g.rooms.get(a)!.w / 2, y: g.rooms.get(a)!.y + g.rooms.get(a)!.h / 2 })
    // From off Aragon, past the islands and through the strait between Numidia and Rome.
    const pts = moveRoute(g, [west, central], { x: 12.95, y: 16.6 }, mid(central))
    expect(pts.length).toBeGreaterThan(3)
    const inside = (a: string, p: { x: number; y: number }) => segments(g.shapes.get(a)!).filter(([x1, y1, x2, y2]) => y1 > p.y !== y2 > p.y && p.x < x1 + ((p.y - y1) / (y2 - y1)) * (x2 - x1)).length % 2 === 1
    for (const name of ['Numidia', 'Carthage', 'Corsica & Sardinia', 'Baeleric Is.', 'Rome'])
      for (let i = 1; i < pts.length; i++)
        for (const t of [0.1, 0.3, 0.5, 0.7, 0.9]) expect(inside(id(name), { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t })).toBe(false)
  })
})
