// The globe: its baked geometry against the game's map, the camera that turns
// it, and how the map modes colour it. The drawing itself needs a graphics
// card, so it is looked at in the UX harness (ux/harness.html?view=globe).

import { describe, expect, it } from 'vitest'
import { CE_MAP } from '../data/maps/ce.ts'
import { withLateBorders } from '../engine/map.ts'
import { gameDefinition } from '../rules.ts'
import { newGame } from '../testing.ts'
import type { MapBorder } from '../types.ts'
import { RIVER_COLOUR, TERRAIN_FILL, unitColour } from '../view/Board.tsx'
import { framing, groundAt, holdAt, rotation, turn, zoomAt } from '../view/globe/camera.ts'
import { dot, globeMesh, narrowest, ownerAt, vecOf } from '../view/globe/globeMesh.ts'
import { fillsOf, linesOf, outline } from '../view/globe/globePaint.ts'

const m = globeMesh()
const kind = new Map(CE_MAP.areas.map((a) => [a.id, a.kind]))
const pair = (a: string, b: string) => [a, b].sort().join('-')
const touching = new Set(m.edges.map((e) => pair(m.owners[e.a], m.owners[e.b])))

describe('the globe’s geometry', () => {
  it('covers the whole sphere once, every area on it', () => {
    let total = 0
    const seen = new Set<string>()
    for (let k = 0; k < m.owner.length; k++) {
      const [a, b, c] = [0, 1, 2].map((j) => m.points.subarray(3 * m.tris[3 * k + j], 3 * m.tris[3 * k + j] + 3))
      const triple = a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])
      total += 2 * Math.atan2(triple, 1 + dot(a, b) + dot(b, c) + dot(c, a))
      seen.add(m.owners[m.owner[k]])
    }
    expect(total).toBeCloseTo(4 * Math.PI, 2)
    expect(CE_MAP.areas.filter((a) => !seen.has(a.id))).toEqual([])
  })

  it('puts each area’s name on its own ground', () => {
    expect(CE_MAP.areas.filter((a) => m.owners[ownerAt(m, m.spots[m.index.get(a.id)!].at)] !== a.id).map((a) => a.id)).toEqual([])
  })

  it('has places where they are', () => {
    const at = (lon: number, lat: number) => m.owners[ownerAt(m, vecOf(lon, lat))]
    expect([at(31, 26.5), at(-1.5, 52.5), at(134, -23), at(0, 90)]).toEqual(['egypt', 'england', 'uluru', '#ice'])
  })

  it('lets every two neighbours touch, or shows the crossing between them', () => {
    const borders: MapBorder[] = withLateBorders(CE_MAP, gameDefinition.rulesVersion).borders
    const apart = borders.filter((b) => !touching.has(pair(b.a, b.b)))
    expect(apart.filter((b) => !b.arrow && !b.canal).map((b) => pair(b.a, b.b))).toEqual([])
    expect(apart.filter((b) => !narrowest(m, b.a, b.b)).map((b) => pair(b.a, b.b))).toEqual([])
  })

  it('has the Tasman Sea and New Zealand touch the areas the printed map puts round them', () => {
    const round = [['tasmanSea', 'greatAustralianBight'], ['tasmanSea', 'murray'], ['tasmanSea', 'tasmania'], ['tasmanSea', 'newZealand'], ['newZealand', 'pacificIslands']]
    expect(round.filter(([a, b]) => !touching.has(pair(a, b)))).toEqual([])
  })

  it('has the Cape Basin between The Cape and the seas west of it, as printed', () => {
    const west = ['westAfricanCoast', 'tristanDeCunha']
    expect([...west, 'namibia'].filter((id) => !touching.has(pair('capeBasin', id)))).toEqual([])
    expect(west.filter((id) => touching.has(pair('theCape', id)))).toEqual([])
  })

  it('never lets two lands touch that are no neighbours', () => {
    const neighbours = new Set(withLateBorders(CE_MAP, gameDefinition.rulesVersion).borders.map((b) => pair(b.a, b.b)))
    const false_ = [...touching].filter((p) => p.split('-').every((id) => kind.get(id) === 'land') && !neighbours.has(p))
    expect(false_).toEqual([])
  })
})

describe('the globe’s camera', () => {
  const c = { lon: 0.5, lat: 0.6, r: 400 }
  it('keeps the ground under the finger while dragging and zooming', () => {
    const v = groundAt(c, 120, -80)!
    const dragged = holdAt(c, v, 20, 60)!
    const [x, y, z] = turn(rotation(dragged), v)
    expect([x * 400, y * 400]).toEqual([expect.closeTo(20, 3), expect.closeTo(60, 3)])
    expect(z).toBeGreaterThan(0)
    const [zx, zy] = turn(rotation(zoomAt(c, 900, 120, -80)), v)
    expect([zx * 900, zy * 900]).toEqual([expect.closeTo(120, 3), expect.closeTo(-80, 3)])
  })
  it('finds no ground off the globe', () => {
    expect(groundAt(c, 390, 200)).toBeNull()
  })
  it('frames areas in the middle, zooming out only as far as they need, across the date line too', () => {
    const spots = ['fiji', 'tonga'].map((id) => m.spots[m.index.get(id)!])
    const to = framing({ ...c, r: 5000 }, spots, 800, 800, 370)
    for (const s of spots) {
      const [x, y, z] = turn(rotation(to), s.at)
      expect(z).toBeGreaterThan(0.9)
      expect(Math.max(Math.abs(x * to.r), Math.abs(y * to.r))).toBeLessThan(400)
    }
    expect(framing({ ...c, r: 500 }, spots, 800, 800, 370).r).toBe(500)
  })
})

describe('the globe’s colours', () => {
  const s = newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'] } })
  const game = structuredClone(s.game)
  const empire = { id: 'x', name: 'Testers', counterSet: 'red-dark', homeland: null } as unknown as (typeof game.empires)[string]
  game.empires.x = empire
  game.areas.egypt.heldBy = 'x'
  game.areas.cyrenaica.heldBy = 'x'
  const fill = (p: object, id: string) => fillsOf(m, { map: CE_MAP, game, ...p })[m.index.get(id)!].colour
  it('shows an empire’s land in its colour on the Political map and in Contents, terrain on the Terrain map', () => {
    expect(fill({ political: true }, 'egypt')).toBe(unitColour(empire.counterSet))
    expect(fill({ contents: true }, 'egypt')).toBe(unitColour(empire.counterSet))
    expect(fill({}, 'egypt')).toBe(TERRAIN_FILL.fertile)
  })
  it('outlines areas together without the border between them', () => {
    const both = outline(m, ['egypt', 'cyrenaica'])
    const between = (e: { a: number; b: number }) => pair(m.owners[e.a], m.owners[e.b]) === 'cyrenaica-egypt'
    expect(outline(m, ['egypt']).some(between)).toBe(true)
    expect(both.some(between)).toBe(false)
  })
  it('darkens the rivers with the land while other areas are highlighted', () => {
    const rivers = (highlight: string[]) => linesOf(m, { map: CE_MAP, game, highlight, dimOthers: true }).filter((l) => l.colour === RIVER_COLOUR)
    const river = CE_MAP.borders.find((b) => b.river)!
    expect(rivers([]).every((l) => l.alpha < 1)).toBe(true)
    expect(rivers([river.a]).some((l) => l.alpha === 1)).toBe(true)
    expect(rivers([river.a]).some((l) => l.alpha < 1)).toBe(true)
  })
  it('ends a planned move in an arrowhead', () => {
    const lines = linesOf(m, { map: CE_MAP, game, arrows: [{ from: 'egypt', path: ['cyrenaica'], count: 2 }] })
    expect(lines.filter((l) => l.style === 'head')).toHaveLength(1)
  })
})
