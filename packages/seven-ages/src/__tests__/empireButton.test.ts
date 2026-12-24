// The buttons that pick an empire (../view/empireButton.ts): every counter
// colour gets a name that can be read on it, and "picked" looks different.

import { describe, expect, it } from 'vitest'
import { COLOUR_HEX } from '../data/units.ts'
import { contrast, empireButton } from '../view/empireButton.ts'

const sets = Object.keys(COLOUR_HEX).filter((c) => c !== 'kingdom').flatMap((c) => ['light', 'striped', 'dark'].map((shade) => [`${c}-${shade}`, COLOUR_HEX[c as keyof typeof COLOUR_HEX][shade as 'light']]))

describe('empire buttons', () => {
  it.each(sets)('%s is filled with its colour, its name readable on it', (set, hex) => {
    const { style } = empireButton(set)
    expect(style.background).toBe(hex)
    expect(contrast(style.background, style.color)).toBeGreaterThanOrEqual(4.4)
  })

  it('rings the picked one', () => {
    expect(empireButton('red-dark', true).className).toContain('ring-amber-300')
    expect(empireButton('red-dark').className).not.toContain('ring-amber-300')
  })
})
