// Where an area's name, markers and units sit on the outlined map (view/areaBlock.ts).

import { describe, expect, it } from 'vitest'
import { blockSpot } from '../view/areaBlock.ts'

const rect = (x: number, y: number, w: number, h: number) => `M${x} ${y} ${x + w} ${y} ${x + w} ${y + h} ${x} ${y + h}Z`

describe('an area’s block on the outlined map', () => {
  it('sits high in the area, all of it inside, when it fits', () => {
    const s = blockSpot({ a: rect(100, 100, 60, 60) }, 'a', 130, 145, 30, 20)!
    expect(s.x).toBe(130)
    expect(s.top).toBeGreaterThan(100)
    expect(s.top).toBeLessThan(106)
  })

  it('leaves a label point at the edge for where the block fits', () => {
    const s = blockSpot({ b: rect(100, 100, 80, 40) }, 'b', 102, 120, 30, 20)!
    expect(s.x - 15).toBeGreaterThan(100)
    expect(s.top + 20).toBeLessThan(140)
  })

  it('keeps most of a block too big for its area on the area, and has no spot without an outline', () => {
    const shapes = { c: rect(100, 100, 24, 14) }
    const s = blockSpot(shapes, 'c', 101, 101, 30, 18)!
    expect(Math.abs(s.x - 112)).toBeLessThan(8)
    expect(s.top).toBeGreaterThan(92)
    expect(s.top).toBeLessThan(106)
    expect(blockSpot(shapes, 'nowhere', 0, 0, 10, 10)).toBeNull()
  })
})
