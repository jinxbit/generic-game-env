// A unit's printed values as the build picker and the area card show them
// (Lior 2026-12-20: "In the area pop-up, show also the unit values").
import { describe, expect, it } from 'vitest'
import { unitChoiceTitle } from '../view/table/UnitChoice.tsx'
import { unitValues } from '../view/UnitValues.tsx'

describe('unitValues', () => {
  it('reads front, support and movement for the counter set shade', () => {
    expect(unitValues('knight', 'red-light')).toEqual({ front: '5', support: 4, move: '3', siege: false })
    expect(unitValues('knight', 'red-striped')).toEqual({ front: '6', support: 5, move: '3', siege: false })
    expect(unitValues('knight', 'red-dark')).toEqual({ front: '6', support: 4, move: '3', siege: false })
  })
  it('reads neutral kingdom counters as striped and marks siege units', () => {
    expect(unitValues('catapult', 'kingdom')).toEqual({ front: '2', support: 5, move: '2', siege: true })
  })
  it('shows unlimited values as U and nothing for an unknown kind', () => {
    expect(unitValues('nuke', 'blue-dark')?.front).toBe('U')
    expect(unitValues('starwars', 'blue-dark')?.move).toBe('U')
    expect(unitValues('nope', 'blue-dark')).toBeNull()
  })
  it('names a unit to send with its values, and the movement left once some is spent', () => {
    expect(unitChoiceTitle({ type: 'knight', set: 'red-light', left: 3 })).toBe('Knight: front 5, support 4, movement 3')
    expect(unitChoiceTitle({ type: 'knight', set: 'red-light', left: 1 })).toBe('Knight: front 5, support 4, movement 3 (1 left)')
  })
})
