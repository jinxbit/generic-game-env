// The Income, Development, Governments, Strength and Balance map modes
// (view/table/valueModes.tsx; Lior, 29 Dec 2026): what each writes on the map
// is what the engine reckons, and of another player's stack only what its top
// counter and height tell.

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { areaStrength, borderBalance } from '../engine/conflict.ts'
import { areaPays } from '../engine/production.ts'
import { stackKey } from '../engine/query.ts'
import { contextFor, redact, type GameState } from '../rules.ts'
import { arrange, newGame, play, simplestMove } from '../testing.ts'
import type { AreaId } from '../types.ts'
import { headPath, sharedLine } from '../view/fronts.ts'
import { GameView } from '../view/GameView.tsx'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

let s: GameState
let mine: { id: string; name: string; area: AreaId }
const me = () => s.players[0].id

beforeAll(() => {
  if (!('ResizeObserver' in globalThis)) {
    ;(globalThis as Record<string, unknown>).ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  }
  s = newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'], artefactEffects: true } })
  const landOf = (x: GameState, id: string) => x.game.map.areas.find((a) => a.kind === 'land' && x.game.areas[a.id].heldBy === id && Object.values(x.game.units).some((u) => u.area === a.id && u.empireId === id))
  const found = () => Object.values(s.game.empires).find((e) => landOf(s, e.id))
  for (let i = 0; i < 3000 && s.status === 'active' && !found(); i++) s = play(s, simplestMove(s, 1), i)
  const e = found()
  if (!e) throw new Error('no empire on the map')
  mine = { id: e.id, name: e.name, area: landOf(s, e.id)!.id }
  s = arrange(s, (g) => {
    const x = g.empires[e.id]
    x.owner = me()
    x.elites = 0
    x.level = 24
    x.cardArtefacts = ['democracy']
    g.blueMarkers.renaissance = 22
    const first = Object.values(g.units).find((u) => u.area === mine.area)!
    for (const u of Object.values(g.units)) if (u.area === mine.area && u.id !== first.id) delete g.units[u.id]
    first.type = 'spear'
    g.units.second = { ...first, id: 'second' }
    g.units.third = { ...first, id: 'third' }
    g.stackTops = { ...g.stackTops, [stackKey(mine.area, e.id)]: first.id }
    Object.assign(g.areas[mine.area], { city: 3, fort: true, disordered: false })
  })
})

afterEach(() => {
  cleanup()
  localStorage.clear()
})

function open(mode: string, x = s, computers: string[] = []) {
  render(<GameView state={x} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me()} submitting={false} onAction={() => {}} platform={{ ...platform, computerPlayers: computers }} />)
  fireEvent.click(within(screen.getByRole('group', { name: 'Map mode' })).getByRole('button', { name: mode }))
}

const figures = () => [...document.querySelectorAll('[data-figure]')].map((x) => [x.getAttribute('data-figure'), x.getAttribute('data-extra')])
const layer = (name: string) => within(screen.getByRole('group', { name: 'Map layers' })).getByRole('button', { name })

describe('areaStrength', () => {
  it('adds up its own units and, apart, what defending the area adds', () => {
    const mineSees = areaStrength(contextFor(s, null), mine.area, me())!
    expect(mineSees).toMatchObject({ who: mine.id, hidden: 0 })
    expect(mineSees.units!.low).toBe(mineSees.units!.high)
    const by = (label: string) => mineSees.defence.find((m) => m.label === label)?.value
    expect(by('fort')).toBe(2)
    expect(by('city')).toBe(3)
  })

  it('counts elite markers with the units', () => {
    const elite = arrange(s, (g) => void (g.empires[mine.id].elites = 2))
    const [plain, more] = [s, elite].map((x) => areaStrength(contextFor(x, null), mine.area, me())!)
    expect(more.units!.low).toBe(plain.units!.low + 2)
    expect(more.defence).toEqual(plain.defence)
  })

  it('tells another player a range that does not depend on the hidden units', () => {
    const other = s.players[1].id
    const theirs = areaStrength(contextFor(s, null), mine.area, other)!
    expect(theirs.hidden).toBe(2)
    expect(theirs.units!.high).toBeGreaterThan(theirs.units!.low)
    const swapped = arrange(s, (g) => {
      g.units.second.type = 'elephant'
      g.units.third.type = 'elephant'
    })
    expect(areaStrength(contextFor(swapped, null), mine.area, other)).toEqual(theirs)
  })

  it('counts a computer player’s stack in full', () => {
    const other = s.players[1].id
    const ctx = contextFor(s, null)
    const shown = areaStrength(ctx, mine.area, other, [me()])!
    expect(shown).toEqual(areaStrength(ctx, mine.area, me()))
    expect(shown.line.map((u) => u.type)).toEqual(['spear', 'spear', 'spear'])
    // Not from a redacted state, which doesn't hold the units.
    expect(areaStrength(contextFor({ ...s, game: redact(s, other) }, null), mine.area, other, [me()])!.hidden).toBe(2)
  })

  it('gives a range for a ship at sea whose cargo a redacted viewer can’t see', () => {
    const other = s.players[1].id
    const sea = s.game.map.areas.find((a) => a.kind !== 'land')!.id
    const carrying = arrange(s, (g) => {
      const spear = g.units.second
      g.units.ship = { ...spear, id: 'ship', type: 'galley', area: sea }
      g.units.marine = { ...spear, id: 'marine', area: sea, aboard: 'ship' }
    })
    const own = areaStrength(contextFor(carrying, null), sea, me())!
    const seen = areaStrength(contextFor({ ...carrying, game: redact(carrying, other) }, null), sea, other, [me()])!
    expect(seen.hidden).toBe(1)
    expect(seen.line).toEqual([])
    expect(seen.units!.low).toBeLessThanOrEqual(own.units!.low)
    expect(seen.units!.high).toBeGreaterThanOrEqual(own.units!.high)
    expect(seen.units!.high).toBeGreaterThan(seen.units!.low)
    // Of a person's ship, not even that it carries anything.
    const empty = arrange(carrying, (g) => void delete g.units.marine)
    expect(areaStrength(contextFor(carrying, null), sea, other)).toEqual(areaStrength(contextFor(empty, null), sea, other))
  })

  it('is null where no unit stands', () => {
    const empty = s.game.map.areas.find((a) => !Object.values(s.game.units).some((u) => u.area === a.id))!
    expect(areaStrength(contextFor(s, null), empty.id, me())).toBeNull()
  })
})

describe('the map modes', () => {
  it('Income writes what an area pays', () => {
    open('Income')
    const value = areaPays(contextFor(s, null), mine.area)!.value
    expect(Number.isInteger(value)).toBe(true)
    expect(figures()).toContainEqual([`$${value}`, null])
    expect(screen.getByRole('group', { name: 'Area income' })).toHaveTextContent('Production')
    expect(layer('Units')).toBeDisabled()
  })

  it('Development writes the level and the number of blue artefacts, and names them in the key', () => {
    open('Development')
    expect(figures()).toContainEqual(['24', '1'])
    expect(screen.getByRole('group', { name: 'Development' })).toHaveTextContent(`${mine.name} level 24, age 4 Renaissance`)
  })

  it('Governments lists who has which, and keeps the units’ switch', () => {
    open('Governments')
    expect(screen.getByRole('group', { name: 'Governments' })).toHaveTextContent(`Democracy · ${mine.name}`)
    expect(screen.getAllByText('DEMOCRACY').length).toBeGreaterThan(0)
    expect(layer('Units')).toBeEnabled()
  })

  it('Strength writes the units’ strength with the defence beside it', () => {
    open('Strength')
    const x = areaStrength(contextFor(s, null), mine.area, me())!
    expect(figures()).toContainEqual([String(x.units!.low), `+${x.defence.reduce((n, m) => n + m.value, 0)}`])
    expect(layer('Sites')).toHaveAttribute('aria-pressed', 'true')
  })

  it('Strength shows a computer player’s stack in full, and what its units bring on the area card', () => {
    const computer = s.players[1].id
    const theirs = arrange(s, (g) => void (g.empires[mine.id].owner = computer))
    open('Strength', theirs)
    expect(figures().some(([text]) => text?.includes('–'))).toBe(true)
    cleanup()
    open('Strength', theirs, [computer])
    expect(figures().some(([text]) => text?.includes('–'))).toBe(false)
    fireEvent.mouseEnter(document.querySelector(`[data-area="${mine.area}"]`)!)
    expect(screen.getByTestId('area-strength')).toHaveTextContent(/Front: Spear\S* \d ×2 · Support: Spear\S* \d/)
  })
})

/** Two rivals side by side: `mine`'s stack of three spears, and one spear of another player's empire on a land area next to it. */
function rivals(owner = s.players[1].id): { x: GameState; there: AreaId } {
  const land = (id: AreaId) => s.game.map.areas.find((a) => a.id === id)?.kind === 'land'
  const there = s.game.map.borders.flatMap((b) => (b.a === mine.area ? [b.b] : b.b === mine.area ? [b.a] : [])).find(land)!
  const x = arrange(s, (g) => {
    for (const u of Object.values(g.units)) if (u.area === there) delete g.units[u.id]
    g.empires.rival = { ...structuredClone(g.empires[mine.id]), id: 'rival', name: 'Rivals', owner, level: 4, cardArtefacts: [], capital: null }
    g.units.theirs = { ...g.units.second, id: 'theirs', empireId: 'rival', area: there }
    Object.assign(g.areas[there], { heldBy: 'rival', city: 0, fort: false, disordered: false })
  })
  return { x, there }
}

describe('borderBalance', () => {
  it('sets each side’s units, area and ages ahead against the other’s', () => {
    const { x, there } = rivals()
    const ctx = contextFor(x, null)
    const [a, b] = borderBalance(ctx, [mine.area, there], me(), [s.players[1].id])!
    const plus = a.defence.reduce((n, m) => n + m.value, 0)
    expect(a.ahead).toBeGreaterThan(0)
    expect(b.ahead).toBe(0)
    expect(a.total).toEqual({ low: a.units!.low + plus + a.ahead, high: a.units!.high + plus + a.ahead })
    expect(borderBalance(ctx, [there, mine.area], me(), [s.players[1].id])).toEqual([b, a])
  })

  it('is null between one player’s empires, under a Peace treaty, and where only one side has units', () => {
    const { x, there } = rivals()
    const between = (y: GameState) => borderBalance(contextFor(y, null), [mine.area, there], me())
    expect(between(x)).not.toBeNull()
    expect(between(rivals(me()).x)).toBeNull()
    expect(between(arrange(x, (g) => void g.peaceTreaties.push({ a: 'rival', b: mine.id, areaA: there, areaB: mine.area })))).toBeNull()
    expect(between(arrange(x, (g) => void delete g.units.theirs))).toBeNull()
  })
})

describe('the Balance mode', () => {
  it('marks the border with an arrowhead into the weaker side, and gives both sums on the area card', () => {
    const { x, there } = rivals()
    open('Balance', x, [s.players[1].id])
    const front = [...document.querySelectorAll('[data-front]')].find((el) => el.getAttribute('data-front')!.split('|').sort().join() === [mine.area, there].sort().join())!
    expect(front).toHaveAttribute('data-into', there)
    expect(layer('Units')).toBeDisabled()
    const [a, b] = borderBalance(contextFor(x, null), [mine.area, there], me(), [s.players[1].id])!
    fireEvent.mouseEnter(document.querySelector(`[data-area="${mine.area}"]`)!)
    expect(screen.getByTestId('area-balance')).toHaveTextContent(`${a.total!.low} against ${b.total!.low}`)
  })
})

describe('a border on the outlined map', () => {
  it('runs where the two shapes do, its arrowhead pointing into the second', () => {
    const shapes = { one: 'M0 0 20 0 20 20 0 20Z', two: 'M21 0 40 0 40 20 21 20Z', far: 'M50 0 60 0 60 20 50 20Z' }
    const line = sharedLine(shapes, 'one', 'two')!
    expect(line.at[0]).toBeCloseTo(20)
    expect(line.to[0]).toBeCloseTo(1)
    expect(headPath([0, 0], [1, 0], 10)).toContain('L6.5 0')
    expect(sharedLine(shapes, 'one', 'far')).toBeNull()
  })
})

describe('empires’ borders', () => {
  const outlines = () => document.querySelectorAll('[data-realm-outline]').length
  it('show in every mode that doesn’t colour land by its holder', () => {
    for (const mode of ['Terrain', 'Range', 'Religion', 'Zones', 'Income', 'Development', 'Governments', 'Strength', 'Balance']) {
      open(mode)
      expect(outlines(), mode).toBeGreaterThan(0)
      cleanup()
    }
    for (const mode of ['Political', 'Contents']) {
      open(mode)
      expect(outlines(), mode).toBe(0)
      cleanup()
    }
  })
})
