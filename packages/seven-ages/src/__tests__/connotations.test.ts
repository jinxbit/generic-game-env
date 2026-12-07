// Base connotations (data/connotations): every CE empire has exactly twenty,
// all distinct, short, and keyed to a real card.

import { describe, expect, it } from 'vitest'
import { CE_CARDS } from '../data/cards/ce/index.ts'
import { BASE_CONNOTATION_COUNT, BASE_CONNOTATIONS, CE_BASE_CONNOTATIONS, baseConnotationsOf } from '../data/connotations/index.ts'

/** Case, accents, punctuation and a leading article don't make two entries different. */
function normalise(entry: string): string {
  return entry
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/^\s*(the|a|an)\s+/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

describe('base connotations', () => {
  it('cover every CE empire card and nothing else', () => {
    expect(BASE_CONNOTATION_COUNT).toBe(20)
    expect([...BASE_CONNOTATIONS.keys()].sort((a, b) => a - b)).toEqual(CE_CARDS.map((c) => c.id).sort((a, b) => a - b))
    expect(Object.keys(CE_BASE_CONNOTATIONS)).toHaveLength(165)
  })

  it.each(CE_CARDS.map((c) => [c.empire.name, c.id] as const))('%s has exactly 20 distinct, short entries', (_name, id) => {
    const list = baseConnotationsOf(id)
    expect(list).toHaveLength(BASE_CONNOTATION_COUNT)
    expect(new Set(list.map(normalise)).size).toBe(list.length)
    for (const entry of list) {
      expect(entry.trim()).toBe(entry)
      expect(entry.length).toBeGreaterThan(2)
      expect(entry.length).toBeLessThanOrEqual(90)
    }
  })

  it('gives nothing for a card without a list (the sample deck)', () => {
    expect(baseConnotationsOf(1)).toEqual([])
  })
})
