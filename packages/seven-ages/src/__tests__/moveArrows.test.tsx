// The planned moves' lines on both maps: under the areas' names and units,
// clear of the middles of the areas they join, and still there to tap.

import { fireEvent, render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { MapSvg } from '../view/Board.tsx'
import { GridMap } from '../view/grid/GridMap.tsx'
import { newGame } from '../testing.ts'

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
