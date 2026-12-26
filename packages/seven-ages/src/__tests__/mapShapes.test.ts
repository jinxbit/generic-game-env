// The outlined map's coasts where the trace had taken printed names for land
// (view/mapShapes.ts): who owns a point that used to be drawn wrong.

import { describe, expect, it } from 'vitest'
import { MAP_SHAPES, MAP_WIDTH } from '../view/mapShapes.ts'

const RINGS = Object.entries(MAP_SHAPES['ce-world']).map(([id, path]) => ({
  id,
  rings: path.split('Z').map((ring) => {
    const n = (ring.match(/[\d.]+/g) ?? []).map(Number)
    return n.flatMap((x, i) => (i % 2 ? [] : [[x, n[i + 1]]]))
  }),
}))

/** The areas whose outline holds the point: an odd number of edges to its right. */
function areasAt(x: number, y: number): string[] {
  const crossings = (ring: number[][]) => ring.filter(([ax, ay], i) => {
    const [bx, by] = ring[(i + 1) % ring.length]
    return ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)
  }).length
  return RINGS.filter(({ rings }) => rings.reduce((n, r) => n + crossings(r), 0) % 2).map(({ id }) => id)
}

describe('the outlined CE map', () => {
  it.each([
    ['west of Portugal, under its name', 262, 383.3, 'bayOfBiscay'],
    ['between Ireland and Scotland', 302, 287, 'theFaeroes'],
    ['the Irish Sea', 303, 296, 'theFaeroes'],
    ['east of Scotland, under its name', 321, 276, 'northSea'],
    ['east of England, under its name', 326, 297, 'northSea'],
    ['the Sea of Azov', 473, 339, 'blackSea'],
    ['the Kerch Strait', 476, 346, 'blackSea'],
    ['the Sound', 368, 288, 'balticSea'],
    ['north of Llanos, under AMERICA', 72, 346, 'carribean'],
    ['the Sea of Japan, under NORTH EAST ASIA', 655, 65, 'seaOfJapan'],
    ['Crimea', 465, 349, 'ukraine'],
    ['Zealand', 364, 287.5, 'denmark'],
    ["the Tasman Sea at the map's edge", 1020, 350, 'tasmanSea'],
    ["the South Pacific at the map's edge", 1020, 60, 'southPacific'],
  ])('%s', (_, x, y, id) => {
    expect(areasAt(x, y)).toEqual([id])
  })

  it('draws the islands at the Pacific edge whole, within the map', () => {
    for (const id of ['raratonga', 'samoa', 'tonga', 'fiji', 'tasmania', 'blueMountains', 'murray']) {
      const xs = RINGS.find((r) => r.id === id)!.rings.flat().map(([x]) => x)
      expect(Math.max(...xs), id).toBeGreaterThan(1008)
      expect(Math.max(...xs), id).toBeLessThan(MAP_WIDTH['ce-world'])
    }
  })
})
