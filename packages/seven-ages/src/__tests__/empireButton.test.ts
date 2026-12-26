// The buttons that name an empire or an area (../view/empireButton.ts): an
// empire's has a band of its colour, an area's is filled with its holder's and
// its name can be read on every counter colour.

import { describe, expect, it } from 'vitest'
import { COLOUR_HEX } from '../data/units.ts'
import type { GameData } from '../types.ts'
import { stripesOf } from '../view/counterStripes.tsx'
import { contrast, empireButton, ownerButton } from '../view/empireButton.ts'

const sets = Object.keys(COLOUR_HEX).filter((c) => c !== 'kingdom').flatMap((c) => ['light', 'striped', 'dark'].map((shade) => [`${c}-${shade}`, COLOUR_HEX[c as keyof typeof COLOUR_HEX][shade as 'light']]))

describe('empire buttons', () => {
  it.each(sets.filter(([set]) => !set.endsWith('-striped')))('%s is a band of its colour on a plain button', (set, hex) => {
    expect(empireButton(set).style).toEqual({ borderLeft: `10px solid ${hex}` })
  })

  it.each(sets.filter(([set]) => set.endsWith('-striped')))('%s is a band in its light and dark stripes', (set) => {
    const { light, dark } = stripesOf(COLOUR_HEX[set.split('-')[0]].striped)!
    const { backgroundImage, backgroundSize } = empireButton(set).style
    expect(backgroundImage).toContain(light)
    expect(backgroundImage).toContain(dark)
    expect(backgroundSize).toBe('10px 100%')
  })

  it('marks the picked one', () => {
    expect(empireButton('red-dark', true).className).toContain('border-amber-400')
    expect(empireButton('red-dark').className).not.toContain('border-amber-400')
  })
})

describe('area buttons', () => {
  it.each(sets)('held by %s: filled with its colour, the name readable on it', (set, hex) => {
    const g = { areas: { rome: { heldBy: 'e1' } }, empires: { e1: { counterSet: set } } } as unknown as GameData
    const { style } = ownerButton(g, 'rome')!
    const colours = String(style.background).match(/#[0-9a-f]{6}/g)!
    expect(new Set(colours).size).toBe(set.endsWith('-striped') ? 2 : 1)
    if (!set.endsWith('-striped')) expect(style.background).toBe(hex)
    for (const c of colours) expect(contrast(c, String(style.color))).toBeGreaterThanOrEqual(4.4)
  })
})
