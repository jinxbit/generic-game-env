// A striped counter set is drawn in stripes, its light and dark sets flat
// (../view/counterStripes.tsx), and what is written on the stripes can be read.

import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { COLOUR_HEX, COLOURS } from '../data/units.ts'
import { stripesOf, swatch } from '../view/counterStripes.tsx'
import { contrast } from '../view/empireButton.ts'
import { ink } from '../view/MapPieces.tsx'
import { UnitIcon } from '../view/unitIcons.tsx'

describe('striped counter sets', () => {
  it.each(COLOURS)('%s: only the striped set has stripes, and its ink reads on both', (c) => {
    const { light, striped, dark } = COLOUR_HEX[c]
    expect(stripesOf(light)).toBeNull()
    expect(stripesOf(dark)).toBeNull()
    expect(swatch(light)).toBe(light)
    const s = stripesOf(striped)!
    expect(swatch(striped)).toContain('repeating-linear-gradient')
    for (const on of [s.light, s.faint, s.under]) expect(contrast(on, ink(striped))).toBeGreaterThanOrEqual(4.4)
  })

  it('leaves neutral kingdoms plain', () => expect(stripesOf(COLOUR_HEX.kingdom.striped)).toBeNull())

  it('draws a counter with stripes of its own', () => {
    const icon = (fill: string) => render(<svg><UnitIcon type="spear" x={0} y={0} size={20} fill={fill} ink={ink(fill)} /></svg>).container
    const striped = icon(COLOUR_HEX.red.striped)
    const id = striped.querySelector('linearGradient')!.id
    expect(striped.querySelector('rect')?.getAttribute('fill')).toBe(`url(#${id})`)
    expect(icon(COLOUR_HEX.red.dark).querySelector('linearGradient')).toBeNull()
  })
})
