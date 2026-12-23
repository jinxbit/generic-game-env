// The Political map names a realm once on every separate piece of it
// (realmLabels.ts): land areas joined by a land border or a crossing arrow
// are one piece; areas joined only by sea, or only round the map's edge, are
// separate pieces; seas are never named; kingdom land is named Neutral.

import { describe, expect, it } from 'vitest'
import { labelsOverlap, MIN_FONT, parseShape, realmGroups, realmLabels, shortNames, type RealmLabel } from '../view/realmLabels.ts'
import type { GameData, MapData } from '../types.ts'

const land = (id: string, x: number, y: number) => ({ id, name: id, grid: '', kind: 'land' as const, x, y, regions: [] })
const sea = (id: string, x: number, y: number) => ({ id, name: id, grid: '', kind: 'sea' as const, x, y, regions: [] })

// a-b-c in a row; d across a strait (arrow) from c; e across open sea from c; f only round the edge from a.
const map = {
  areas: [land('a', 0, 0), land('b', 10, 0), land('c', 20, 0), land('d', 30, 0), sea('s', 20, 10), land('e', 20, 20), land('f', -10, 0), land('g', 50, 50)],
  borders: [
    { a: 'a', b: 'b' },
    { a: 'b', b: 'c' },
    { a: 'c', b: 'd', arrow: { seas: ['s'] } },
    { a: 'c', b: 's' },
    { a: 's', b: 'e' },
    { a: 'a', b: 'f', wrap: true },
  ],
  regions: [],
} as unknown as MapData

function game(held: Record<string, string>): GameData {
  return {
    areas: Object.fromEntries(map.areas.map((a) => [a.id, { heldBy: held[a.id] ?? null }])),
    empires: { e1: { id: 'e1', name: 'Romans' }, e2: { id: 'e2', name: 'Gauls' } },
  } as unknown as GameData
}

describe('realm pieces on the Political map', () => {
  it('joins land borders and crossing arrows; splits sea-only and edge-only links; ignores seas; kingdoms are one more realm, Neutral', () => {
    const g = game({ a: 'e1', b: 'e1', c: 'e1', d: 'e1', s: 'e1', e: 'e1', f: 'e1', g: 'kingdom' })
    const groups = realmGroups(map, g).get('e1')!
    expect(groups.map((x) => [...x].sort())).toEqual([['a', 'b', 'c', 'd'], ['e'], ['f']])
    expect(realmGroups(map, g).get('kingdom' as never)).toEqual([['g']])
    expect(realmLabels(map, g).find((l) => l.empireId === 'kingdom')?.name).toBe('Neutral')
  })

  it('another empire’s area cuts a realm in two', () => {
    const groups = realmGroups(map, game({ a: 'e1', b: 'e2', c: 'e1', d: 'e1' }))
    expect(groups.get('e1')!.map((x) => [...x].sort())).toEqual([['c', 'd'], ['a']])
    expect(groups.get('e2')).toEqual([['b']])
  })

  it('puts a label on every piece, smaller on a one-area piece, inside its own areas', () => {
    const labels = realmLabels(map, game({ a: 'e1', b: 'e1', c: 'e1', d: 'e1', e: 'e1' }))
    const romans = labels.filter((l) => l.empireId === 'e1')
    expect(romans).toHaveLength(2)
    const [big, small] = romans
    expect(big.areas).toHaveLength(4)
    expect(small.areas).toEqual(['e'])
    expect(small.fontSize).toBeLessThan(big.fontSize)
    expect([small.x, small.y]).toEqual([20, 20])
    expect(big.x).toBeGreaterThanOrEqual(0)
    expect(big.x).toBeLessThanOrEqual(30)
  })

  it('a ring-shaped piece whose centre falls outside it gets its label on one of its own areas', () => {
    const ring = {
      areas: [land('n', 0, -20), land('ne', 20, -20), land('e', 20, 0), land('se', 20, 20), land('s', 0, 20), land('sw', -20, 20), land('w', -20, 0), land('nw', -20, -20), land('hole', 0, 0)],
      borders: [['n', 'ne'], ['ne', 'e'], ['e', 'se'], ['se', 's'], ['s', 'sw'], ['sw', 'w'], ['w', 'nw'], ['nw', 'n']].map(([a, b]) => ({ a, b })),
      regions: [],
    } as unknown as MapData
    const held = Object.fromEntries(ring.areas.map((a) => [a.id, a.id === 'hole' ? 'e2' : 'e1']))
    const g = { areas: Object.fromEntries(ring.areas.map((a) => [a.id, { heldBy: held[a.id] }])), empires: { e1: { id: 'e1', name: 'Romans' }, e2: { id: 'e2', name: 'Gauls' } } } as unknown as GameData
    const l = realmLabels(ring, g).find((x) => x.empireId === 'e1')!
    expect(ring.areas.some((a) => a.id !== 'hole' && a.x === l.x && a.y === l.y), `${l.x},${l.y}`).toBe(true)
  })
})

describe('fitted realm names on an outlined map', () => {
  // Like Phoenicia beside Babylonia: two small Phoenician areas (a 30 x 20 box
  // each, side by side) next to one long, thin Babylonian area running
  // diagonally past them, and a big Persian block further off.
  const rect = (x: number, y: number, w: number, h: number) => `M${x} ${y} ${x + w} ${y} ${x + w} ${y + h} ${x} ${y + h}Z`
  const shapes: Record<string, string> = {
    syria: rect(0, 0, 30, 20),
    lebanon: rect(0, 20, 30, 20),
    babylon: 'M30 0 50 0 110 60 90 60Z',
    persia: rect(120, 0, 120, 80),
  }
  const outlined = {
    areas: [land('syria', 15, 10), land('lebanon', 15, 30), land('babylon', 70, 30), land('persia', 180, 40)],
    borders: [
      { a: 'syria', b: 'lebanon' },
      { a: 'syria', b: 'babylon' },
      { a: 'lebanon', b: 'babylon' },
    ],
    regions: [],
  } as unknown as MapData
  const g = {
    areas: { syria: { heldBy: 'e1' }, lebanon: { heldBy: 'e1' }, babylon: { heldBy: 'e2' }, persia: { heldBy: 'e3' } },
    empires: { e1: { id: 'e1', name: 'Phoenicians' }, e2: { id: 'e2', name: 'Babylonians' }, e3: { id: 'e3', name: 'Persians' } },
  } as unknown as GameData

  const inPiece = (l: RealmLabel) => {
    const polys = l.areas.flatMap((id) => parseShape(shapes[id]))
    const inside = (x: number, y: number) => polys.some((p) => {
      let c = false
      const v = p.pts
      for (let i = 0, j = v.length - 2; i < v.length; j = i, i += 2) if (v[i + 1] > y !== v[j + 1] > y && x < ((v[j] - v[i]) * (y - v[i + 1])) / (v[j + 1] - v[i + 1]) + v[i]) c = !c
      return c
    })
    const rad = (l.angle * Math.PI) / 180
    const [ux, uy] = [Math.cos(rad), Math.sin(rad)]
    const hw = l.length / 2
    const hh = l.fontSize * 0.4
    return [-hw, 0, hw].every((t) => [-hh, hh].every((o) => inside(l.x + t * ux - o * uy, l.y + t * uy + o * ux)))
  }

  it('keeps each name inside its own piece, apart from the others, at no less than the minimum size', () => {
    const labels = realmLabels(outlined, g, undefined, shapes)
    for (const l of labels) {
      expect(inPiece(l), `${l.name} at ${l.x},${l.y} ${l.angle}° size ${l.fontSize}`).toBe(true)
      expect(l.fontSize).toBeGreaterThanOrEqual(MIN_FONT)
    }
    for (const a of labels) for (const b of labels) if (a !== b) expect(labelsOverlap(a, b), `${a.name} / ${b.name}`).toBe(false)
    expect(labels.find((l) => l.empireId === 'e3')!.name).toBe('Persians')
    // The thin Babylonian strip runs along its own diagonal.
    const bab = labels.find((l) => l.empireId === 'e2')
    expect(bab).toBeDefined()
    expect(Math.abs(bab!.angle)).toBeGreaterThan(20)
  })

  it('writes a name in the broad part of its realm, clear of the borders', () => {
    // A thin arm to the west (with most of the areas' centres) and a broad block to the east.
    const l = { arm1: rect(0, 40, 40, 8), arm2: rect(40, 40, 40, 8), arm3: rect(80, 40, 40, 8), block: rect(120, 0, 100, 90) }
    const m = {
      areas: [land('arm1', 20, 44), land('arm2', 60, 44), land('arm3', 100, 44), land('block', 122, 4)],
      borders: [{ a: 'arm1', b: 'arm2' }, { a: 'arm2', b: 'arm3' }, { a: 'arm3', b: 'block' }],
      regions: [],
    } as unknown as MapData
    const held = { areas: Object.fromEntries(Object.keys(l).map((id) => [id, { heldBy: 'e3' }])), empires: g.empires } as unknown as GameData
    const [name] = realmLabels(m, held, undefined, l)
    expect(name.angle).toBe(0)
    expect(name.x - name.length / 2).toBeGreaterThan(125)
    expect(name.x + name.length / 2).toBeLessThan(215)
    expect(Math.abs(name.y - 45)).toBeLessThan(15)
  })

  it('keeps a name out of what is taken in its areas, and draws it smaller when allowed (the grid)', () => {
    const l = { west: rect(0, 0, 24, 24), east: rect(24, 0, 24, 24) }
    const m = { areas: [land('west', 12, 12), land('east', 36, 12)], borders: [{ a: 'west', b: 'east' }], regions: [] } as unknown as MapData
    const held = { areas: { west: { heldBy: 'e3' }, east: { heldBy: 'e3' } }, empires: g.empires } as unknown as GameData
    const taken = { west: [0, 9, 24, 24], east: [24, 9, 48, 24] } as Record<string, [number, number, number, number]>
    const [name] = realmLabels(m, held, undefined, l, undefined, { taken })
    expect(name.y + name.fontSize * 0.4).toBeLessThan(9.6)
    // Too narrow for the name at the usual smallest size, at any slant: a small name when that is allowed.
    const small = { west: rect(0, 0, 14, 6) }
    expect(realmLabels(m, held, (id) => id === 'west', small)).toEqual([])
    expect(realmLabels(m, held, (id) => id === 'west', small, undefined, { minFont: 2 })).toHaveLength(1)
  })

  it('shortens a name to its first word, never clips a word, and drops one that fits nowhere', () => {
    const tiny = { ...shapes, syria: rect(0, 0, 22, 9), lebanon: rect(200, 200, 2, 2), babylon: rect(100, 100, 24, 9) }
    const map2 = { ...outlined, areas: [land('syria', 11, 4), land('lebanon', 201, 201), land('babylon', 112, 104)], borders: [] } as unknown as MapData
    const g2 = { areas: { syria: { heldBy: 'e1' }, lebanon: { heldBy: 'e2' }, babylon: { heldBy: 'e3' } }, empires: { ...g.empires, e3: { id: 'e3', name: 'Beaker People' } } } as unknown as GameData
    const labels = realmLabels(map2, g2, undefined, tiny)
    expect(labels.find((l) => l.empireId === 'e3')?.name).toBe('Beaker')
    expect(labels.find((l) => l.empireId === 'e1')).toBeUndefined()
    expect(labels.find((l) => l.empireId === 'e2')).toBeUndefined()
    expect(shortNames('Phoenicians')).toEqual([])
  })
})
