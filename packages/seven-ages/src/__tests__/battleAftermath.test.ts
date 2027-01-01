// What a battle's result says it changed apart from the units lost (Lior,
// 1 Jan 2027: the Sea People's glory and the level their opponent lost were
// not mentioned). Played on the cases of the empire specials.

import { describe, expect, it } from 'vitest'
import { AREAS } from '../../effects/areas.ts'
import { runCase } from '../../effects/kit.ts'
import type { ChronicleEvent } from '../types.ts'
import { battleAftermath } from '../view/battleCards.ts'

/** Each battle of a case, with its lines. */
function results(id: string, older = false): string[][] {
  const chronicle = runCase(AREAS.flatMap((a) => a.cases).find((c) => c.id === id)!).frames.at(-1)!.state.game.chronicle
  // As battles were kept before the result had its own record of this.
  const strip = (e: ChronicleEvent): ChronicleEvent => (e.kind === 'battle' ? { ...e, data: { ...e.data, after: undefined, through: undefined } } : e)
  const told = older ? chronicle.map(strip) : chronicle
  return told.filter((e) => e.kind === 'battle').map((e) => battleAftermath(e, told).map((l) => l.text))
}

describe('what a battle changed', () => {
  it('the Sea People’s glory, and the level they cost each enemy once', () => {
    const lines = results('E144-4a')
    expect(lines).toHaveLength(3)
    for (const l of lines) expect(l.filter((x) => x === 'The Red win 1 glory (land liberated from a more advanced empire).')).toHaveLength(1)
    expect(lines.flat().filter((x) => /fall back 1 progress level to 15 \(liberated by the Red\)\.$/.test(x))).toHaveLength(2)
  })

  it('a city taken, with the Mongols’ glory for it', () => {
    const [l] = results('E41-5a')
    expect(l.filter((x) => / win 1 glory /.test(x))).toHaveLength(2)
    expect(l).toContain('The city in Hungary is destroyed.')
  })

  it('a battle from before this was recorded still tells what the chronicle has', () => {
    const lines = results('E144-4a', true)
    for (const l of lines) expect(l.filter((x) => / win 1 glory /.test(x))).toHaveLength(1)
    expect(lines.flat().some((x) => /progress level/.test(x))).toBe(false)
  })
})
