// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { UNIT_TYPES } from '../data/units.ts'
import { SITE_ICONS, UNIT_ICONS } from '../view/unitIcons.tsx'

describe('unit icons (Contents map mode)', () => {
  it('has a different icon for every unit type, and none left over', () => {
    expect(Object.keys(UNIT_ICONS).sort()).toEqual(UNIT_TYPES.map((t) => t.id).sort())
    expect(new Set(Object.values(UNIT_ICONS).map((d) => d('#fff', '#000'))).size).toBe(UNIT_TYPES.length)
  })

  it('draws well-formed markup', () => {
    for (const [type, draw] of Object.entries({ ...UNIT_ICONS, ...SITE_ICONS })) {
      const doc = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${draw('#ffffff', '#111827')}</svg>`, 'image/svg+xml')
      expect(doc.querySelector('parsererror'), type).toBeNull()
      expect(draw('#ffffff', '#111827'), type).not.toMatch(/undefined|NaN/)
    }
  })
})
