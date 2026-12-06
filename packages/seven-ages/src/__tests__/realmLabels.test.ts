// The Political map names a realm once on every separate piece of it
// (realmLabels.ts): land areas joined by a land border or a crossing arrow
// are one piece; areas joined only by sea, or only round the map's edge, are
// separate pieces; seas are never named.

import { describe, expect, it } from 'vitest'
import { realmGroups, realmLabels } from '../view/realmLabels.ts'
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
  it('joins land borders and crossing arrows; splits sea-only and edge-only links; ignores seas and kingdoms', () => {
    const g = game({ a: 'e1', b: 'e1', c: 'e1', d: 'e1', s: 'e1', e: 'e1', f: 'e1', g: 'kingdom' })
    const groups = realmGroups(map, g).get('e1')!
    expect(groups.map((x) => [...x].sort())).toEqual([['a', 'b', 'c', 'd'], ['e'], ['f']])
    expect(realmGroups(map, g).has('kingdom' as never)).toBe(false)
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
