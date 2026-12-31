// Urbanise builds in two fertile areas or one of any other (08.042), so the
// areas that can be one of two carry the field sign (Lior, 26 Dec 2026): by
// what the land is to the empire (forest from age 6), and only where there is
// a second such area to build in.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { createRandom } from '@game-platform/sdk'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { firstLevelOf } from '../data/progress.ts'
import { landAreasOf } from '../engine/query.ts'
import { contextFor, gameDefinition, type GameState } from '../rules.ts'
import { newGame, play } from '../testing.ts'
import type { GameAction, Terrain } from '../types.ts'
import { GameView } from '../view/GameView.tsx'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

// A plan is kept in the browser: the next test starts without it.
afterEach(() => {
  cleanup()
  localStorage.clear()
  sessionStorage.clear()
})
if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

let found: GameState | null = null
/** A Civilise of an empire without cities in four areas: of these terrains in turn, the rest mountain. */
function civilising(age: number, terrains: Terrain[]): GameState {
  if (!found) {
    let s = newGame({ players: 3, seed: 3, options: { endAfterTurn: 5 } })
    for (let i = 0; i < 4000 && !found && s.status === 'active'; i++) {
      const st = s.game.step
      if (st.kind === 'civilise' && st.empireId && !st.drawnLeader && landAreasOf(contextFor(s, null), st.empireId).length) found = s
      else s = play(s, simplestMove(s, 3), 4000 + i)
    }
    if (!found) throw new Error('no such Civilise came up')
  }
  const now = structuredClone(found)
  const st = now.game.step
  if (st.kind !== 'civilise' || !st.empireId) throw new Error('not a Civilise')
  now.game.empires[st.empireId].level = firstLevelOf(age)
  const unit = Object.values(now.game.units).find((u) => u.empireId === st.empireId)!
  for (const a of now.game.map.areas) {
    if (a.kind !== 'land' || now.game.areas[a.id].heldBy || landAreasOf(contextFor(now, null), st.empireId).length >= 4) continue
    now.game.areas[a.id].heldBy = st.empireId
    now.game.units[`more-${a.id}`] = { ...unit, id: `more-${a.id}`, area: a.id }
  }
  landAreasOf(contextFor(now, null), st.empireId).forEach((a, i) => {
    now.game.map.areas.find((x) => x.id === a)!.terrain = terrains[i] ?? 'mountain'
    Object.assign(now.game.areas[a], { city: 0, disordered: false })
  })
  return now
}

function show(s: GameState) {
  const player = (s.game.step as { player: string }).player
  return render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={player} submitting={false} onAction={() => {}} platform={platform} />)
}

const buttons = () => screen.getAllByRole('button', { name: /^Urbanise .*New city/ })
const marked = () => buttons().filter((b) => b.querySelector('[data-mark="fertile"]'))

describe('Urbanise: the areas that can be one of two', () => {
  it('marks the fertile ones in the Orders and on the map', () => {
    const { container } = show(civilising(5, ['fertile', 'fertile']))
    expect(buttons().length).toBeGreaterThan(2)
    expect(marked()).toHaveLength(2)
    for (const b of marked()) expect(b.getAttribute('aria-label')).toContain('fertile')
    expect(screen.getByText(/you can build in two of these/)).toBeTruthy()
    const inOrders = marked().length + 1 // the line above them has the sign too
    expect(container.querySelectorAll('[data-mark="fertile"]').length).toBe(inOrders + 2)
  }, 60000)

  it('keeps marking the possible second area once one is picked', () => {
    show(civilising(5, ['fertile', 'fertile']))
    fireEvent.click(marked()[0])
    expect(buttons()).toHaveLength(1)
    expect(marked()).toHaveLength(1)
    expect(within(marked()[0]).getByText(/with/)).toBeTruthy()
  }, 60000)

  it('marks nothing when only one area is fertile', () => {
    show(civilising(5, ['fertile']))
    expect(marked()).toHaveLength(0)
  }, 60000)

  it('counts forest for an empire in age 6, not before', () => {
    show(civilising(5, ['fertile', 'forest']))
    expect(marked()).toHaveLength(0)
    cleanup()
    show(civilising(6, ['fertile', 'forest']))
    expect(marked()).toHaveLength(2)
  }, 60000)
})

/** `civilising` with cities of 1 in every area and a Builder in the first two, in an age that allows a city of 3. */
function withBuilders(): { s: GameState; areas: string[] } {
  const s = civilising(3, ['fertile', 'fertile', 'fertile'])
  const st = s.game.step as { empireId: string }
  const areas = landAreasOf(contextFor(s, null), st.empireId)
  for (const a of areas) s.game.areas[a].city = 1
  s.game.leaders = {}
  for (const a of areas.slice(0, 2)) s.game.leaders[`b-${a}`] = { id: `b-${a}`, counter: 'test', name: 'Builder', types: ['builder'], named: false, empireId: st.empireId, area: a }
  return { s, areas: areas.map((a) => s.game.map.areas.find((x) => x.id === a)!.name) }
}

const offers = (area?: string) =>
  screen
    .getAllByRole('button', { name: /^Urbanise / })
    .map((b) => b.getAttribute('aria-label')!.replace(/, held by.*/, ''))
    .filter((l) => !area || l.startsWith(`Urbanise ${area}:`))
const pick = (label: RegExp) => fireEvent.click(screen.getByRole('button', { name: label }))

describe('Urbanise: one button per outcome (Lior, 31 Dec 2026)', () => {
  it("offers a Builder's city once, and leaves no button behind as the plan changes", () => {
    const { s, areas } = withBuilders()
    const [one, two, three] = areas
    show(s)
    for (const a of [one, two]) expect(offers(a)).toEqual([`Urbanise ${a}: City 1 → 3 (Builder)`, `Urbanise ${a}: Fort (Builder)`])
    expect(offers(three)).toHaveLength(1)
    expect(new Set(offers()).size).toBe(offers().length)

    pick(new RegExp(`^Urbanise ${one}: City`))
    expect(offers(one)).toEqual([])
    expect(offers(two)).toHaveLength(2)
    pick(new RegExp(`^Urbanise ${three}: City`))
    expect(offers(three)).toEqual([])
    expect(offers(two)).toHaveLength(2)
    expect(new Set(offers()).size).toBe(offers().length)
  }, 60000)

  it('offers the plain city again once the Builder raises a fort there', () => {
    const { s, areas } = withBuilders()
    show(s)
    pick(new RegExp(`^Urbanise ${areas[0]}: Fort`))
    expect(offers(areas[0])).toEqual([`Urbanise ${areas[0]}: City 1 → 3, fertile`])
  }, 60000)

  it('never offers a second step in a city built this Civilise', () => {
    const { s, areas } = withBuilders()
    for (const a of Object.values(s.game.areas)) if (a.city) a.city = 0
    show(s)
    pick(new RegExp(`^Urbanise ${areas[0]}: New city`))
    expect(offers(areas[0])).toEqual([])
  }, 60000)
})

describe('One step for each city in a Civilise (AMBIG-340)', () => {
  /** A Builder's city, then an Urbanise of the same area, in an age that allows both steps. */
  const twice = (v: number) => {
    const { s } = withBuilders()
    const st = s.game.step as { empireId: string; player: string }
    const [a] = landAreasOf(contextFor(s, null), st.empireId)
    s.rulesVersion = v
    s.game.oneCityStep = v >= 68 || undefined
    s.game.areas[a].city = 0
    const parts = [{ type: 'BUILDER', area: a, what: 'city' }, { type: 'URBANISE', areas: [a] }]
    return gameDefinition.applyAction(s, { type: 'CIVILISE', playerId: st.player, parts, end: false } as GameAction, createRandom('twice', 0))
  }

  it('refuses the second step from version 68, and still replays it before', () => {
    expect(twice(68)).toMatchObject({ ok: false, error: expect.stringMatching(/already built or improved/) })
    expect(twice(67).ok).toBe(true)
  }, 60000)
})
