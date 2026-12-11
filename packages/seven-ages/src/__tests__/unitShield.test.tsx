// The unit shield's value plates: in a conflict the row's own value is lit.
// The commit board passes only the row (no counted value), and the lit plate
// once showed "·" while the other row's value stayed plain — front and
// support looked swapped (Lior, 11 Dec 2026).

import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { UnitShield } from '../view/UnitShield.tsx'

afterEach(cleanup)

function plates(el: HTMLElement) {
  return [...el.querySelectorAll('g')].filter((g) => /value$/.test(g.querySelector('title')?.textContent ?? '')).map((g) => ({ label: g.querySelector('title')!.textContent, value: g.querySelector('text')!.textContent, lit: g.querySelector('rect')!.getAttribute('stroke') !== 'none' }))
}

describe('UnitShield plates', () => {
  it('lights the front value in the front line, with no counted value given', () => {
    const { container } = render(<UnitShield type="spear" front={1} support={2} role="front" />)
    expect(plates(container)).toEqual([
      { label: 'Front value', value: '1', lit: true },
      { label: 'Support value', value: '2', lit: false },
    ])
  })

  it('lights the support value in support', () => {
    const { container } = render(<UnitShield type="spear" front={1} support={2} role="support" />)
    expect(plates(container)).toEqual([
      { label: 'Front value', value: '1', lit: false },
      { label: 'Support value', value: '2', lit: true },
    ])
  })

  it('shows the counted value when one is given (a halved front)', () => {
    const { container } = render(<UnitShield type="spear" front={3} support={2} role="front" value={1} />)
    expect(plates(container)[0]).toEqual({ label: 'Front value', value: '1', lit: true })
  })
})
