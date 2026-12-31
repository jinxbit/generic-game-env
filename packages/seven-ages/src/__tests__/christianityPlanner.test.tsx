// Christianity's conversion move is planned with the Manoeuvre planner
// (useMovePlan with source 'christianity'): the areas it can start from, the
// units it can send and where, are exactly the power's legal moves
// (engine/powers.ts christianityTargets), and Submit sends one PRE_ACTION
// the rules accept.

import { act, cleanup, fireEvent, render, renderHook, screen, within } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { availablePreActions, christianityTargets } from '../engine/powers.ts'
import { isLand } from '../engine/map.ts'
import { ix, UNIT_TYPE } from '../engine/query.ts'
import { contextFor, type GameState } from '../rules.ts'
import { newGame, play, rejection } from '../testing.ts'
import type { GameAction } from '../types.ts'
import { GameView } from '../view/GameView.tsx'
import { convertAction, convertMoves } from '../view/christianityPlan.ts'
import { useMovePlan } from '../view/useMovePlan.ts'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

afterEach(cleanup)
if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

/** A bot game where every empire is Christian, played until one may convert before its action. */
function convertMoment(): GameState {
  let s = newGame({ players: 3, seed: 2, options: { endAfterTurn: 5, artefactEffects: true } })
  for (let i = 0; i < 3000 && s.status === 'active'; i++) {
    if (s.game.step.kind === 'flip') {
      s = structuredClone(s)
      for (const e of Object.values(s.game.empires)) if (!e.cardArtefacts.includes('christianity')) e.cardArtefacts = ['christianity', ...e.cardArtefacts]
    }
    const st = s.game.step
    if (st.kind === 'preAction') {
      const ctx = contextFor(s, null)
      const e = s.game.empires[s.game.markers.find((m) => m.id === st.marker)!.empireId!]
      if (availablePreActions(ctx, e, st.used).includes('christianityConvert') && christianityTargets(ctx, e).convert.length) return s
    }
    s = play(s, simplestMove(s, 2), 2000 + i)
  }
  throw new Error('no conversion came up')
}

/** A press on an area of the map. */
const pressArea = (id: string) => fireEvent.click(document.querySelector(`[data-area="${id}"]`)!)

/** Its unit's button, unless it was picked already (the only kind there). */
function pickUnit(s: GameState, unit: string) {
  const button = within(screen.getByRole('group', { name: /^Units in / })).getByRole('button', { name: new RegExp(`^${UNIT_TYPE[s.game.units[unit].type].name}:`) })
  if (button.getAttribute('aria-pressed') !== 'true') fireEvent.click(button)
}

function legal(s: GameState) {
  const st = s.game.step
  if (st.kind !== 'preAction') throw new Error('not before an action')
  const e = s.game.empires[s.game.markers.find((m) => m.id === st.marker)!.empireId!]
  const convert = christianityTargets(contextFor(s, null), e).convert
  const byUnit = new Map<string, string[]>()
  for (const c of convert) for (const u of c.units) byUnit.set(u, [...(byUnit.get(u) ?? []), c.area].sort())
  return { me: st.player, byUnit }
}

describe('Christianity’s conversion through the Manoeuvre planner', () => {
  it('offers exactly the power’s legal moves: start areas, units, destinations', () => {
    const s = convertMoment()
    const { me, byUnit } = legal(s)
    expect(new Map([...convertMoves(s, me)!.byUnit].map(([u, a]) => [u, [...a].sort()]))).toEqual(byUnit)
    const { result } = renderHook(() => useMovePlan(s, me, 'christianity'))
    const p = result.current!
    expect(p.source).toBe('christianity')
    expect(new Set(p.starts.map((x) => x.area))).toEqual(new Set([...byUnit.keys()].map((u) => s.game.units[u].area)))
    // Each unit alone reaches exactly its legal areas; two units together reach nothing (one unit per conversion).
    for (const [u, areas] of byUnit) {
      const { result: r } = renderHook(() => useMovePlan(s, me, 'christianity'))
      act(() => r.current!.setUnits([u]))
      expect([...r.current!.targets.keys()].sort()).toEqual(areas)
    }
    const ids = [...byUnit.keys()]
    if (ids.length > 1) {
      const { result: r } = renderHook(() => useMovePlan(s, me, 'christianity'))
      act(() => r.current!.setUnits(ids.slice(0, 2)))
      expect(r.current!.targets.size).toBe(0)
    }
    // The ordinary Manoeuvre planner stays off before an action.
    expect(renderHook(() => useMovePlan(s, me)).result.current).toBeNull()
  }, 60000)

  it('plans it in the Orders panel like a Manoeuvre and sends one PRE_ACTION the rules accept', () => {
    const s = convertMoment()
    const { me, byUnit } = legal(s)
    const sent: GameAction[] = []
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={(a) => sent.push(a)} platform={platform} />)
    fireEvent.click(screen.getByRole('button', { name: 'Christianity: convert' }))
    const name = (a: string) => s.game.map.areas.find((x) => x.id === a)!.name
    const [unit, areas] = [...byUnit][0]
    const from = s.game.units[unit].area
    // Where it can start from is outlined on the map, not listed (Lior, 26 Dec 2026).
    expect(screen.getByRole('heading', { name: 'Pick an outlined area on the map to send a unit from' })).toBeTruthy()
    expect(screen.queryByRole('group', { name: /can start from/ })).toBeNull()
    pressArea(from)
    pickUnit(s, unit)
    expect(screen.getByRole('heading', { name: 'Which area does it convert?' })).toBeTruthy()
    const dest = within(screen.getByRole('group', { name: 'Send it to' })).getAllByRole('button', { name: /^(?!Highlight on the map)/ })
    const sendsTo = (b: HTMLElement) => b.getAttribute('aria-label')!.replace('Send to ', '').replace(' (its kingdom may resist)', '').replace(/, .*$/, '') // then who holds it and its terrain
    expect(dest.map(sendsTo).sort()).toEqual(areas.map(name).sort())
    fireEvent.click(dest[0])
    const to = areas.find((a) => sendsTo(dest[0]) === name(a))!
    expect(screen.getByRole('heading', { name: `Ready to convert ${name(to)}` })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: `Convert ${name(to)}` }))
    expect(sent).toHaveLength(1)
    const a = sent[0] as Extract<GameAction, { type: 'PRE_ACTION' }>
    expect(a).toMatchObject({ type: 'PRE_ACTION', power: 'christianityConvert', area: to, playerId: me })
    expect(byUnit.get(a.unitId!)).toContain(to)
    expect(rejection(s, a)).toBeNull()
  }, 60000)

  it('on a phone, Convert is the main button in the Orders tab, and going on without it a smaller one', () => {
    const wide = window.innerWidth
    window.innerWidth = 390
    try {
      const s = convertMoment()
      const { me, byUnit } = legal(s)
      const unit = [...byUnit.keys()][0]
      const sent: GameAction[] = []
      render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={(a) => sent.push(a)} platform={platform} />)
      if (!screen.queryByRole('button', { name: 'Christianity: convert' })) fireEvent.click(screen.getByRole('button', { name: /Open the orders/ }))
      const goOn = () => screen.getByRole('button', { name: /^Go on to / })
      /** The Convert button beside "Go on to …" (the Plan tab has its own). */
      const beside = () => within(goOn().parentElement!).queryByRole('button', { name: /^Convert/ }) as HTMLButtonElement | null
      expect(beside()).toBeNull()
      expect(goOn().className).toContain('bg-amber-600')
      fireEvent.click(screen.getByRole('button', { name: 'Christianity: convert' }))
      expect(beside()!.disabled).toBe(true)
      expect(beside()!.className).toContain('bg-amber-600')
      expect(goOn().className).not.toContain('bg-amber-600')
      const plan = () => {
        pressArea(s.game.units[unit].area)
        pickUnit(s, unit)
        fireEvent.click(within(screen.getByRole('group', { name: 'Send it to' })).getAllByRole('button', { name: /^(?!Highlight on the map)/ })[0])
      }
      plan()
      // The move planned stands in the Orders too, and can be taken back there.
      expect(screen.getByRole('group', { name: 'The conversion planned' })).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Change the move' }))
      expect(beside()!.disabled).toBe(true)
      plan()
      fireEvent.click(beside()!)
      expect(sent).toHaveLength(1)
      expect(sent[0]).toMatchObject({ type: 'PRE_ACTION', power: 'christianityConvert', playerId: me })
      expect(rejection(s, sent[0])).toBeNull()
    } finally {
      window.innerWidth = wide
    }
  }, 60000)

  it('accepts every move it offers when several of the empire’s areas border the same neutral one', () => {
    const s = structuredClone(convertMoment())
    const { me, byUnit } = legal(s)
    const [unit, [to]] = [...byUnit][0]
    const u = s.game.units[unit]
    // A second area of the empire next to the same neutral one, with units to spare.
    const m = ix(contextFor(s, null))
    const second = [...m.neighbours.get(to)!].find((a) => a !== u.area && isLand(m, a))!
    for (const x of Object.values(s.game.units)) if (x.area === second) delete s.game.units[x.id]
    for (const id of ['extra1', 'extra2']) s.game.units[id] = { ...u, id, area: second }
    s.game.areas[second].heldBy = u.empireId
    const from = [...legal(s).byUnit].filter(([, areas]) => areas.includes(to)).map(([id]) => id)
    expect(from).toEqual(expect.arrayContaining([unit, 'extra1', 'extra2']))
    for (const [id, areas] of legal(s).byUnit) for (const area of areas) expect(rejection(s, { ...convertAction(id, area), playerId: me })).toBeNull()
  }, 60000)

  it('outlines what is left to pick, and starts over from another area pressed', () => {
    const s = convertMoment()
    const { me, byUnit } = legal(s)
    const { result } = renderHook(() => useMovePlan(s, me, 'christianity'))
    const [unit, [to]] = [...byUnit][0]
    const from = s.game.units[unit].area
    const starts = [...new Set([...byUnit.keys()].map((u) => s.game.units[u].area))].sort()
    expect([...result.current!.highlight].sort()).toEqual(starts)
    act(() => result.current!.clickArea(from))
    act(() => result.current!.setUnits([unit]))
    expect([...result.current!.highlight].sort()).toEqual([...byUnit.get(unit)!].sort())
    act(() => result.current!.clickArea(to))
    expect(result.current!.plan).toHaveLength(1)
    expect(result.current!.highlight).toEqual([])
    // Its arrow opens the same unit again.
    act(() => result.current!.pickMove(0))
    expect(result.current).toMatchObject({ plan: [], origin: from, units: [unit] })
    act(() => result.current!.clickArea(to))
    act(() => result.current!.clickArea(from))
    expect(result.current).toMatchObject({ plan: [], origin: from })
  }, 60000)

  it('picks the unit by itself when all that may go from the area are alike', () => {
    const s = structuredClone(convertMoment())
    const { me, byUnit } = legal(s)
    const from = s.game.units[[...byUnit.keys()][0]].area
    const there = [...byUnit.keys()].filter((u) => s.game.units[u].area === from)
    for (const id of there) s.game.units[id].type = s.game.units[there[0]].type
    const { result } = renderHook(() => useMovePlan(s, me, 'christianity'))
    act(() => result.current!.clickArea(from))
    expect(result.current!.units).toEqual([there[0]])
  }, 60000)
})
