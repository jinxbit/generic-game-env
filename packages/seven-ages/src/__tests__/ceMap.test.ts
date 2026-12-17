// The CE world map (data/maps/ce.ts) and the CE deck together: the map is
// well formed, every named start area on a CE card is an area of it, and a
// whole game plays on it with the CE cards and replays.

import { replayActions } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { CE_CARDS } from '../data/cards/ce/index.ts'
import { CE_MAP } from '../data/maps/ce.ts'
import { MAPS } from '../data/maps/index.ts'
import { indexMap, normalizeMap, regionsOfArea, siteReligions } from '../engine/map.ts'
import { normalizeGameOptions } from '../rules.ts'
import { newGame, play, withoutTimestamps } from '../testing.ts'

describe('7 Ages CE world map', () => {
  const ix = indexMap(CE_MAP)

  it('names the regions an area counts in, regions before continents (the area card)', () => {
    const names = (a: string) => regionsOfArea(ix, a).map((r) => r.name)
    expect(names('fukien')).toEqual(['China', 'Asia'])
    expect(names('palestine')).toEqual(['Asia'])
    // A sea counts in the regions of the land it touches (11.012).
    expect(names('southChinaSea')).toEqual(expect.arrayContaining(['China', 'S.E. Asia', 'Asia']))
    expect(names('southChinaSea').indexOf('Asia')).toBeGreaterThan(names('southChinaSea').indexOf('China'))
  })

  it('is a valid map with unique ids, every land area with a terrain', () => {
    expect(normalizeMap(CE_MAP)).not.toBeNull()
    expect(CE_MAP.areas.length).toBe(341)
    for (const a of CE_MAP.areas) if (a.kind === 'land') expect(a.terrain).toBeTruthy()
  })

  it('is one connected world (the Pacific wraps round the edges)', () => {
    const seen = new Set<string>()
    const todo = [CE_MAP.areas[0].id]
    while (todo.length) {
      const a = todo.pop()!
      if (seen.has(a)) continue
      seen.add(a)
      todo.push(...ix.neighbours.get(a)!)
    }
    expect(seen.size).toBe(CE_MAP.areas.length)
    expect(ix.neighbours.get('mendocino')).toContain('hawaiianIslands')
  })

  it('has the crossing arrows, canals and regions the rules name', () => {
    const border = (a: string, b: string) => CE_MAP.borders.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a))
    expect(border('apulia', 'sicily')?.arrow).toBeTruthy()
    expect(border('bismarckArchipelago', 'solomons')?.arrow).toBeTruthy()
    expect(border('balticSea', 'northSea')?.canal).toBe('kiel')
    // The Baltic and the North Sea also meet round Denmark (AMBIG-28): laid
    // over the map by indexMap (STRAITS), not written into it.
    expect(border('balticSea', 'northSea')?.strait).toBeUndefined()
    expect(ix.border.get('balticSea|northSea')?.strait).toBe(true)
    expect(border('easternMediterranean', 'redSea')?.strait).toBeUndefined()
    expect(border('easternMediterranean', 'redSea')?.canal).toBe('suez')
    expect(border('carribean', 'gulfOfPanama')?.canal).toBe('panama')
    const area = (id: string) => CE_MAP.areas.find((a) => a.id === id)!
    // The living rules' own examples ("Glory from areas").
    expect(area('solomons').regions).toEqual(['australasia', 'asia'])
    expect(area('timorBali').regions).toEqual(['seAsia', 'asia'])
    expect(area('iceland').regions).toEqual(['britain', 'europe'])
    expect(ix.regionsOf.get('japaneseCoast')).toContain('neAsia')
    expect([...ix.regionsOf.get('centralMediterranean')!]).toEqual(expect.arrayContaining(['africa', 'italy', 'europe']))
    expect(siteReligions(area('palestine'))).toEqual(['christianity', 'judaism'])
    expect(area('mecca').religiousSite).toBe('islam')
  })

  it('has every named start area of the CE cards', () => {
    const ids = new Set(CE_MAP.areas.map((a) => a.id))
    const missing = CE_CARDS.flatMap((c) => c.empire.starts.filter((s) => !ids.has(s)).map((s) => `${c.empire.name}: ${s}`))
    expect(missing).toEqual([])
  })

  it('is picked with the map option, and a scenario keeps the sample map', () => {
    expect(normalizeGameOptions({ map: 'ce' }).map).toBe('ce')
    expect(normalizeGameOptions({ map: 'nowhere' }).map).toBe('sample')
    expect(newGame({ options: { map: 'ce', cardSets: ['ce'] } }).game.map.id).toBe(MAPS.ce.map.id)
  })
})

describe('FG-0 a whole game on the CE map with the CE deck (bot)', () => {
  it('plays to the end and replays deterministically', () => {
    const start = newGame({ players: 4, options: { map: 'ce', cardSets: ['ce'], endAfterTurn: 3 }, seed: 5 })
    let s = start
    for (let i = 0; i < 3000 && s.status === 'active'; i++) {
      const a = simplestMove(s, 5)
      expect(s.pendingPlayerIds).toContain(a.playerId)
      s = play(s, a, 5000 + i)
    }
    expect(s.status).toBe('completed')
    expect(Object.keys(s.game.empires).length).toBeGreaterThan(0)
    expect(withoutTimestamps(replayActions(start, s.actionHistory))).toEqual(withoutTimestamps(s))
  }, 30_000) // a whole game played and replayed: seconds alone, more under the full suite's load
})
