import { describe, expect, it } from 'vitest'
import { frontierPath } from '../view/realmFrontier.ts'

// Two squares side by side, the right one traced a hair off the shared edge (a seam).
const shapes = {
  a: 'M0 0 10 0 10 10 0 10Z',
  b: 'M10.3 0 20 0 20 10 10.3 10Z',
}

describe('realm frontier', () => {
  it('leaves out the edge an area shares with another of the same realm, seams included', () => {
    expect(frontierPath(shapes, 'a', new Set(['a', 'b']))).toBe('M0 0L10 0M10 10L0 10L0 0')
    expect(frontierPath(shapes, 'b', new Set(['a', 'b']))).toBe('M10.3 0L20 0L20 10L10.3 10')
  })

  it('keeps the whole outline when the neighbour is not in the realm', () => {
    expect(frontierPath(shapes, 'a', new Set(['a']))).toBe('M0 0L10 0L10 10L0 10L0 0')
  })
})
