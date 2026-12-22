// The map drawing is hundreds of areas (the grid draws them three times), so
// a glide to an area must move the view without drawing the map again. It did
// not: every press that selects an area or a card redrew it twice.

import { render } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { newGame } from '../testing.ts'
import { MapSvg } from '../view/Board.tsx'
import { GridMap } from '../view/grid/GridMap.tsx'

it.each([
  ['the outlined map', MapSvg],
  ['the grid', GridMap],
])('%s glides to an area without drawing the map again', (_name, Map) => {
  const { map } = newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'] } }).game
  const [a, b] = map.areas.map((x) => x.id)
  // The drawing asks this list about every area it draws.
  const highlight = [a]
  const asked = vi.spyOn(highlight, 'includes')
  const { rerender } = render(<Map map={map} highlight={highlight} focus={[]} focusKey={0} />)
  expect(asked).toHaveBeenCalled()
  asked.mockClear()
  rerender(<Map map={map} highlight={highlight} focus={[b]} focusKey={1} />)
  expect(asked).not.toHaveBeenCalled()
  rerender(<Map map={map} highlight={highlight} selected={b} focus={[b]} focusKey={1} />)
  expect(asked).toHaveBeenCalled()
})
