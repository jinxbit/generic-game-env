// Builds offer only the modern side of each counter (view/modernUnits.ts).

import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { UNIT_TYPES } from '../data/units.ts'
import type { GameState } from '../rules.ts'
import { play, scenarioGame } from '../testing.ts'
import { buildOptions } from '../view/buildOptions.ts'
import { modernOnly, outdates } from '../view/modernUnits.ts'

const ids = (units: { id: string; cost: number; ok?: boolean }[]) => modernOnly(units, (u) => u.ok !== false).map((u) => u.id)

describe('modernOnly', () => {
  it('replaces the older side of every counter but the fighter', () => {
    const old = UNIT_TYPES.filter((o) => UNIT_TYPES.some((m) => outdates(m.id, o.id))).map((o) => o.id)
    expect(old.sort()).toEqual(['archer', 'catapult', 'chariot', 'galley', 'hsArcher', 'ltHorse', 'shipOfTheLine', 'spear', 'sword'])
  })
  it('leaves other counters alone', () => {
    expect(ids([{ id: 'spear', cost: 2 }, { id: 'sword', cost: 2 }, { id: 'rifle', cost: 2 }])).toEqual(['sword', 'rifle'])
  })
  it('keeps the older side when it is cheaper, or the only one that can be built now', () => {
    expect(ids([{ id: 'chariot', cost: 3 }, { id: 'knight', cost: 4 }])).toEqual(['chariot', 'knight'])
    expect(ids([{ id: 'chariot', cost: 4 }, { id: 'knight', cost: 4, ok: false }])).toEqual(['chariot', 'knight'])
    expect(ids([{ id: 'chariot', cost: 4, ok: false }, { id: 'knight', cost: 4, ok: false }])).toEqual(['knight'])
  })
})

describe('buildOptions', () => {
  it('offers rifles, not spears, to an empire advanced enough for them', () => {
    let s: GameState = scenarioGame('conflict', { players: 2 })
    for (let i = 0; i < 800 && s.game.step.kind !== 'build'; i++) s = play(s, simplestMove(s, 1), i)
    s = structuredClone(s)
    const st = s.game.step
    if (st.kind !== 'build') throw new Error('no Production build reached')
    const e = s.game.empires[st.empireId]
    e.money = 50
    const offered = () => new Set(buildOptions(s, st.player)!.areas.flatMap((a) => [...a.choices, ...a.unavailable].map((c) => c.id)))
    e.level = 27
    expect(offered().has('spear')).toBe(true)
    e.level = 28
    expect(offered().has('rifle')).toBe(true)
    expect(offered().has('spear')).toBe(false)
  })
})
