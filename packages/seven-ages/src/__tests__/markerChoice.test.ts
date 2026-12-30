// Where the Wild card goes while markers are chosen (../view/table/markerChoice.ts).

import { describe, expect, it } from 'vitest'
import { MARKER_SET } from '../engine/turn.ts'
import type { MarkerFace } from '../types.ts'
import { clearRow, type MarkerRow, pressFace, removeLoose } from '../view/table/markerChoice.ts'

/** Presses "row face" in order from three empty rows; null once a press isn't possible. */
function after(presses: string[], pool: MarkerFace[] = MARKER_SET, keys = ['a', 'b', 'c']): MarkerRow[] | null {
  let rows: MarkerRow[] | null = keys.map((key) => ({ key, face: null }))
  for (const p of presses) {
    const [key, face] = p.split(' ')
    rows = rows && pressFace(rows, key, face as MarkerFace, pool)
  }
  return rows
}
const show = (rows: MarkerRow[] | null) => rows && rows.map((r) => (r.plan ? `W:${r.plan}` : (r.face ?? '-'))).join(' ')

describe('choosing markers', () => {
  it('places an action already on another row with the Wild card', () => {
    expect(show(after(['a trade', 'b trade']))).toBe('trade W:trade -')
    // One Wild card only: a third isn't possible, nor another taken action.
    expect(after(['a trade', 'b trade', 'c trade'])).toBeNull()
  })
  it('keeps the chosen action when W is pressed, and gives its marker back when pressed again', () => {
    expect(show(after(['a trade', 'a wild']))).toBe('W:trade - -')
    expect(show(after(['a trade', 'a wild', 'a wild']))).toBe('trade - -')
  })
  it('moves the Wild card to the other row with the same action, from either row', () => {
    expect(show(after(['a trade', 'b trade', 'b wild']))).toBe('W:trade trade -')
    expect(show(after(['a trade', 'b trade', 'b wild', 'a wild']))).toBe('trade W:trade -')
    expect(show(after(['a trade', 'b trade', 'a wild']))).toBe('W:trade trade -')
  })
  it('gives the marker back when the other row lets go of it', () => {
    expect(show(after(['a trade', 'b trade', 'a destiny']))).toBe('destiny trade -')
    expect(show(after(['a trade', 'b trade', 'a trade']))).toBe('- trade -')
    expect(show(clearRow(after(['a trade', 'b trade'])!, 'a', MARKER_SET))).toBe('- trade -')
  })
  it('uses an own marker again once the action changes to a free one', () => {
    expect(show(after(['a trade', 'b trade', 'b destiny']))).toBe('trade destiny -')
  })
  it('frees a Wild card nobody needs for a taken action', () => {
    expect(show(after(['a trade', 'a wild', 'b destiny', 'c destiny']))).toBe('trade destiny W:destiny')
    // Leaving a doubled action for a taken one: the other row gets the marker, this one the Wild card.
    expect(show(after(['a trade', 'b trade', 'c destiny', 'a destiny']))).toBe('W:destiny trade destiny')
  })
  it('still allows a Wild card asked at every action, and says what it is afterwards', () => {
    expect(show(after(['a wild']))).toBe('wild - -')
    expect(show(after(['a wild', 'a trade']))).toBe('W:trade - -')
    expect(show(after(['a wild', 'a wild']))).toBe('- - -')
    expect(after(['a wild', 'b wild'])).toBeNull()
    expect(after(['a wild', 'b trade', 'c trade'])).toBeNull()
  })
  it('uses second markers before Wild cards in enhanced play', () => {
    const two = [...MARKER_SET, ...MARKER_SET]
    expect(show(after(['a trade', 'b trade', 'c trade'], two))).toBe('trade trade W:trade')
  })
  it('keeps the plans with their rows when a marker in front of the player goes', () => {
    const rows = after(['loose-0 trade', 'loose-1 destiny', 'a destiny'], MARKER_SET, ['a', 'loose-0', 'loose-1'])!
    expect(removeLoose(rows, 0, MARKER_SET)).toEqual([{ key: 'a', face: 'wild', plan: 'destiny' }, { key: 'loose-0', face: 'destiny' }])
  })
})
