// An empire's place by all the glory it has earned, on its card in the Empires
// dock (../view/table/empireHistory.ts gloryPlaces).

import { describe, expect, it } from 'vitest'
import type { ChronicleEvent, GameData } from '../types.ts'
import { gloryPlaces } from '../view/table/empireHistory.ts'

const event = (kind: string, glory: number, id: string): ChronicleEvent => ({ seq: 1, turn: 1, kind, text: '', empires: [id], data: { glory } }) as unknown as ChronicleEvent
const harvest = (lines: [string, number][]): ChronicleEvent => ({ seq: 1, turn: 1, kind: 'harvest', text: '', data: { lines: lines.map(([empireId, glory]) => ({ empireId, glory, what: 'cities' })) } }) as unknown as ChronicleEvent
const game = (ids: string[], chronicle: ChronicleEvent[], more: Partial<GameData> = {}): GameData => ({ empires: Object.fromEntries(ids.map((id) => [id, { id }])), chronicle, gloryBank: null, ended: null, ...more }) as unknown as GameData

describe('an empire’s place by glory', () => {
  const log = [harvest([['a', 3], ['b', 2], ['fallen', 20], ['c', 1]]), harvest([['b', 2], ['a', -1]]), event('gloryBought', 2, 'c'), event('glory', 1, 'c')]

  it('adds up Harvests, glory in between and bought glory, among the empires still on the map', () => {
    const places = gloryPlaces(game(['a', 'b', 'c', 'new'], log))!
    expect(places.get('b')).toEqual({ glory: 4, rank: 1, of: 4 })
    expect(places.get('c')).toEqual({ glory: 4, rank: 1, of: 4 })
    expect(places.get('a')).toEqual({ glory: 2, rank: 3, of: 4 })
    expect(places.get('new')).toEqual({ glory: 0, rank: 4, of: 4 })
    expect(places.has('fallen')).toBe(false)
  })

  it('follows an empire leaving the map', () => {
    expect(gloryPlaces(game(['a', 'c'], log))!.get('a')).toEqual({ glory: 2, rank: 2, of: 2 })
  })

  it('says nothing while glory is secret, nor before anyone has any', () => {
    expect(gloryPlaces(game(['a'], [...log], { gloryBank: 50 }))).toBeNull()
    expect(gloryPlaces(game(['a'], [...log], { gloryBank: 0, ended: { reason: 'the end' } }))).not.toBeNull()
    expect(gloryPlaces(game(['a', 'b'], []))).toBeNull()
  })
})
