// Keeps every area's list of effects, its cases and the game together
// (./README.md): each case plays through the real rules with every check
// holding, each effect has a case, each case names real effects, everything
// the game has in the area is on the list, and the list quotes the text the
// game shows today.
//
// The lists' Cases column is written by this test: after adding or renaming a
// case run
//   npx vitest run packages/seven-ages/effects -u

import { describe, expect, it } from 'vitest'
import { AREAS } from './areas.ts'
import { withCases } from './doc.ts'
import { runCase } from './kit.ts'

const dup = (ids: string[]) => ids.filter((id, i) => ids.indexOf(id) !== i)

it('no two effects and no two cases share an id', () => {
  expect(dup(AREAS.flatMap((a) => a.doc.effects.map((e) => e.id)))).toEqual([])
  expect(dup(AREAS.flatMap((a) => a.cases.map((c) => c.id)))).toEqual([])
})

describe.each(AREAS.map((a) => [a.title, a] as const))('%s', (_, area) => {
  it('every effect on the list has a case, or says why it can’t', () => {
    const covered = new Set(area.cases.flatMap((c) => c.covers))
    expect(area.doc.effects.filter((e) => !covered.has(e.id) && !/^none: \S/.test(e.cases)).map((e) => `${e.id} ${e.text}`)).toEqual([])
  })

  it('every case covers effects that are on the list', () => {
    const known = new Set(area.doc.effects.map((e) => e.id))
    expect(area.cases.filter((c) => !c.covers.length || c.covers.some((id) => !known.has(id))).map((c) => c.id)).toEqual([])
  })

  it('everything the game has here is on the list, with the text the game shows for it', () => {
    // A difference here means the game changed: look at that section's effects and cases again, then bring its “In the game” line up to date.
    expect(area.doc.subjects).toEqual(Object.fromEntries(area.subjects.map((s) => [s.id, s.text ?? ''])))
  })

  it('the list names the cases of each effect', async () => {
    await expect(withCases(area.doc.markdown, area.cases)).toMatchFileSnapshot(`./${area.id}/EFFECTS.md`)
  })

  it.each(area.cases.map((c) => [c.id, c.title, c] as const))('%s: %s', (_id, _title, c) => {
    expect(runCase(c).problems).toEqual([])
  })
})
