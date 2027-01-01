// Rivers on both maps: told from the empires' outlines beside them, neither
// hiding the other (Lior, 24 Dec 2026: the Rhine was lost beside a blue empire).

import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MapSvg, RIVER_COLOUR, RIVER_EDGE } from '../view/Board.tsx'
import { GridMap } from '../view/grid/GridMap.tsx'
import { newGame } from '../testing.ts'

const game = structuredClone(newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'] } }).game)

describe.each([
  ['the grid map', GridMap],
  ['the outlined map', MapSvg],
])('rivers on %s', (_, MapView) => {
  it('are light lines, each on a dark bed drawn before any of them', () => {
    const { container } = render(<MapView map={game.map} game={game} />)
    const rivers = [...container.querySelectorAll('[data-river]')]
    const beds = new Map([...container.querySelectorAll('path')].filter((p) => p.getAttribute('stroke') === RIVER_EDGE).map((p) => [p.getAttribute('d'), p]))
    expect(rivers.length).toBeGreaterThan(10)
    for (const r of rivers) {
      expect(r.getAttribute('stroke')).toBe(RIVER_COLOUR)
      const bed = beds.get(r.getAttribute('d'))!
      expect(Number(bed.getAttribute('stroke-width'))).toBeGreaterThan(Number(r.getAttribute('stroke-width')))
    }
    // In each copy of the world, every bed comes before the first river.
    const copy = [...rivers[0].parentElement!.children]
    const first = copy.indexOf(rivers[0])
    expect(copy.slice(first).filter((p) => p.getAttribute('stroke') === RIVER_EDGE)).toEqual([])
    expect(first).toBeGreaterThan(10)
  })

  it('are darkened with the land while other areas are highlighted, but for those along a highlighted one (Lior, 1 Jan 2027)', () => {
    const lit = (name?: string) => {
      const highlight = name ? [game.map.areas.find((a) => a.name === name)!.id] : []
      const rivers = [...render(<MapView map={game.map} game={game} highlight={highlight} dimOthers />).container.querySelectorAll('[data-river]')]
      return rivers.filter((r) => Number(r.getAttribute('opacity') ?? 1) > 0.3).length / rivers.length
    }
    expect(lit()).toBe(1)
    // Gaul has no river; the Rhine runs along Burgundy.
    expect(lit('Gaul')).toBe(0)
    expect(lit('Burgundy')).toBeGreaterThan(0)
    expect(lit('Burgundy')).toBeLessThan(0.2)
  })
})

it('an area picked on the grid keeps its outline beside a river', () => {
  const id = (name: string) => game.map.areas.find((a) => a.name === name)!.id
  const outlines = (name: string) => render(<GridMap map={game.map} game={game} selected={id(name)} />).container.querySelectorAll(`[clip-path="url(#lit-clip-${id(name)})"]`).length
  // The Rhine runs along Burgundy; Gaul has no river. (Each is drawn once per copy of the world.)
  expect(outlines('Gaul')).toBeGreaterThan(0)
  expect(outlines('Burgundy')).toBe(2 * outlines('Gaul'))
})
