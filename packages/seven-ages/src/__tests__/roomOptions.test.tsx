// New rooms start on the CE world map with optional rules 6, 7, 10, 12, 14,
// 16 and the Kingdoms units on (NEW_ROOM_OPTIONS); the room form offers no
// other map. A room that stored no options, or not every key, keeps the old
// fallback (DEFAULT_GAME_OPTIONS), so an older room's genesis can't change.

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { DEFAULT_GAME_OPTIONS, gameDefinition, NEW_ROOM_OPTIONS, normalizeGameOptions } from '../rules.ts'
import { newGame } from '../testing.ts'
import type { GameOptions } from '../types.ts'
import { OptionsEditor } from '../view/OptionsEditor.tsx'

afterEach(cleanup)

describe('room options', () => {
  it('a new room starts on the CE map and deck with rules 6, 7, 10, 12, 14, 16 and the Kingdoms units', () => {
    expect(gameDefinition.newRoomOptions).toBe(NEW_ROOM_OPTIONS)
    expect(normalizeGameOptions(NEW_ROOM_OPTIONS)).toEqual(NEW_ROOM_OPTIONS)
    expect(NEW_ROOM_OPTIONS).toMatchObject({ map: 'ce', cardSets: ['ce'], pursuit: true, technology: true, neutralKingdoms: true, deusVult: true, marines: true, artefactEffects: true, kingdomsUnits: true, firstPlayerStarts: true })
    const on = (Object.keys(NEW_ROOM_OPTIONS) as (keyof GameOptions)[]).filter((k) => NEW_ROOM_OPTIONS[k] === true && DEFAULT_GAME_OPTIONS[k] !== true)
    expect(on.sort()).toEqual(['artefactEffects', 'deusVult', 'firstPlayerStarts', 'kingdomsUnits', 'marines', 'neutralKingdoms', 'pursuit', 'technology'])
    const s = newGame({ players: 3, options: NEW_ROOM_OPTIONS })
    expect(s.options.map).toBe('ce')
    expect(s.game.map.areas.length).toBeGreaterThan(300)
  })

  it('a room that stored no options, or only some, keeps the old fallback: the sample map, no optional rules', () => {
    expect(gameDefinition.defaultOptions).toBe(DEFAULT_GAME_OPTIONS)
    expect(normalizeGameOptions(undefined)).toEqual(DEFAULT_GAME_OPTIONS)
    expect(normalizeGameOptions({ colours: 5 })).toEqual({ ...DEFAULT_GAME_OPTIONS, colours: 5 })
    expect(DEFAULT_GAME_OPTIONS).toMatchObject({ map: 'sample', cardSets: ['core-sample'], pursuit: false, technology: false, neutralKingdoms: false, deusVult: false, marines: false, artefactEffects: false, kingdomsUnits: false })
  })

  it('the room form offers only the CE map, its scenarios and its cards; an older sample-map room can move to it', () => {
    let value: GameOptions = NEW_ROOM_OPTIONS
    const { rerender } = render(<OptionsEditor value={value} onChange={(v) => (value = v)} />)
    expect(screen.getByText(/7 Ages CE world map/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Use the CE map' })).toBeNull()
    expect(screen.queryByText(/Sample: the Old World/)).toBeNull()
    expect(screen.queryByText(/core|sample/i, { selector: 'label' })).toBeNull()
    const scenario = screen.getByRole('combobox', { name: /Scenario/ })
    const scenarios = [...scenario.querySelectorAll('option')].map((o) => o.textContent ?? '').filter((t) => t !== 'Normal game')
    expect(scenarios.length).toBeGreaterThan(0)
    expect(scenarios.every((t) => /CE map/.test(t)), scenarios.join(' | ')).toBe(true)
    rerender(<OptionsEditor value={DEFAULT_GAME_OPTIONS} onChange={(v) => (value = v)} />)
    fireEvent.click(screen.getByRole('button', { name: 'Use the CE map' }))
    expect(value.map).toBe('ce')
    expect(value.cardSets).toEqual(['ce'])
  })
})
