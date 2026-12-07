// Empire identities (data/identities): every CE empire has a menu of 5-8,
// each with a distinct name and id and all three parts written.

import { describe, expect, it } from 'vitest'
import { CE_CARDS } from '../data/cards/ce/index.ts'
import { CE_IDENTITY_SPECS, EMPIRE_IDENTITIES, IDENTITY_MENU_SIZE, identitiesOf, identityIdOf } from '../data/identities/index.ts'

describe('empire identities', () => {
  it('cover every CE empire card and nothing else', () => {
    expect([...EMPIRE_IDENTITIES.keys()].sort((a, b) => a - b)).toEqual(CE_CARDS.map((c) => c.id).sort((a, b) => a - b))
    expect(Object.keys(CE_IDENTITY_SPECS)).toHaveLength(165)
  })

  it('makes ids from names', () => {
    expect(identityIdOf('The Drinkers of Haoma')).toBe('drinkersOfHaoma')
    expect(identityIdOf('Market of Everything')).toBe('marketOfEverything')
  })

  it.each(CE_CARDS.map((c) => [c.empire.name, c.id] as const))('%s has a full menu', (_name, id) => {
    const menu = identitiesOf(id)
    expect(menu.length).toBeGreaterThanOrEqual(IDENTITY_MENU_SIZE.min)
    expect(menu.length).toBeLessThanOrEqual(IDENTITY_MENU_SIZE.max)
    expect(new Set(menu.map((x) => x.id)).size).toBe(menu.length)
    for (const x of menu) {
      expect(x.name).toMatch(/^The /)
      for (const text of [x.name, x.life, x.contradiction]) {
        expect(text.trim()).toBe(text)
        expect(text.length).toBeGreaterThan(3)
        expect(text.length).toBeLessThanOrEqual(160)
      }
    }
  })

  it('gives nothing for a card without a menu (the sample deck)', () => {
    expect(identitiesOf(1)).toEqual([])
  })
})
