import { describe, expect, it } from 'vitest'
import { toggleBuildPick, type BuildArea } from '../view/buildOptions.ts'
import type { AreaId } from '../types.ts'

const unit = { kind: 'unit' as const, id: 'INF', name: 'Infantry', cost: 1 }
const area = (id: string, canBuild: boolean): BuildArea => ({ id: id as AreaId, name: id, grid: '', choices: canBuild ? [unit] : [], unavailable: [] })
const ids = (...x: string[]) => x as AreaId[]

describe('toggleBuildPick', () => {
  const areas = [area('A', true), area('B', false), area('C', false), area('D', true)]
  it('adds an area while a picked one can still build', () => {
    expect(toggleBuildPick(areas, ids('A', 'B'), 'D' as AreaId)).toEqual(ids('A', 'B', 'D'))
  })
  it('drops a picked area', () => {
    expect(toggleBuildPick(areas, ids('B', 'C'), 'B' as AreaId)).toEqual(ids('C'))
  })
  it('replaces the picks when none of them can build any more', () => {
    expect(toggleBuildPick(areas, ids('B', 'C'), 'D' as AreaId)).toEqual(ids('D'))
  })
  it('starts from nothing', () => {
    expect(toggleBuildPick(areas, [], 'A' as AreaId)).toEqual(ids('A'))
  })
})
