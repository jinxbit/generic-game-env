// Ships and transport in the Manoeuvre planner (play-test F5: the
// Phoenicians' galley in Syria with spears). A ship carries one land unit
// that starts in its area (06.010), so a pick of a ship and two land units
// can't go anywhere as one stack — but it can split: the land units
// overland and the ship by sea, or the ship carrying one of them. The
// planner offers those (movePlanner.ts `routes`), lists land units that
// reach a place only aboard a ship ("by sea, carried by Galley"), and says
// what a picked ship can load — not to a land neighbour along the coast,
// where the land units walk (RULES.md AMBIG-27).

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { CASES, buildCase } from '../../ux/playtestCases.ts'
import { UNIT_TYPE } from '../engine/query.ts'
import type { GameState } from '../rules.ts'
import { arrange, play } from '../testing.ts'
import type { GameAction } from '../types.ts'
import { GameView } from '../view/GameView.tsx'
import { applyPlan, canMove, destinations, movesTo, reachers, routes, sendOneMore } from '../view/movePlanner.ts'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

afterEach(cleanup)
if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

/** F5, with the galley in Syria's port and three spears there (whatever the case's own set-up says). */
function f5() {
  let s: GameState = buildCase(CASES.find((c) => c.id === 'F5')!).genesis
  const st = s.game.step
  if (st.kind !== 'move') throw new Error('F5 doesn’t start in a Manoeuvre')
  const e = st.empireId
  s = arrange(s, (g) => {
    for (const u of Object.values(g.units)) if (u.empireId === e && UNIT_TYPE[u.type].cls === 'ship') u.area = 'syria'
    const spears = Object.values(g.units).filter((u) => u.empireId === e && u.area === 'syria' && u.type === 'spear')
    for (let i = spears.length; i < 3; i++) g.units[`t-spear-${i}`] = { id: `t-spear-${i}`, empireId: e, type: 'spear', set: g.empires[e].counterSet, area: 'syria', mp: 0 }
  })
  const units = Object.values(s.game.units).filter((u) => u.empireId === e && u.area === 'syria')
  const ship = units.find((u) => UNIT_TYPE[u.type].cls === 'ship')!.id
  const spears = units.filter((u) => u.type === 'spear').map((u) => u.id)
  return { s, me: st.player, ship, spears }
}

const view = (s: GameState, me: string, sent: GameAction[]) => <GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={(a) => sent.push(a)} platform={platform} />

/** Opens a destination, with Syria as its origin. */
function from(s: GameState, target: string) {
  const name = s.game.map.areas.find((a) => a.id === target)!.name
  fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Move to ${name}: `) }))
  const box = screen.getByRole('group', { name: `Units that can reach ${name}` })
  fireEvent.click(within(box).getByRole('button', { name: /^From Syria: / }))
  return box
}

// Each test starts with no plan saved in the browser from the one before (../view/planStore.ts).
beforeEach(() => localStorage.clear())

describe('ship transport in the planner', () => {
  it('a ship with two land units goes coast to coast with them walking, and every way the rules accept is sent as one action', () => {
    const { s, me, ship, spears } = f5()
    const pick = [ship, spears[0], spears[1]]
    // As one stack they can't go to sea (one land unit per ship); only a coast-to-coast step, where the spears walk (AMBIG-27).
    const together = [...destinations(s, s.game, me, pick, []).values()]
    expect(together.every((path) => path.length === 1 && s.game.map.areas.find((a) => a.id === path[0])?.kind === 'land'), JSON.stringify(together)).toBe(true)
    const r = routes(s, me, [], pick, [])
    expect(r.size).toBeGreaterThan(0)
    // Together to a coast-to-coast neighbour, the spears walking (AMBIG-27): no split is needed there.
    // (Further off the stack may split: since the Black Sea meets the Eastern Mediterranean, AMBIG-31, one spear can sail to Armenia while the other walks.)
    const coastToCoast = new Set(together.map((path) => path[0]))
    expect([...r].filter(([to]) => coastToCoast.has(to)).every(([, legs]) => legs.length === 1)).toBe(true)
    // A ship and one land unit go together, overseas too.
    const pair = routes(s, me, [], [ship, spears[0]], [])
    const overseas = [...pair.keys()].filter((to) => !destinations(s, s.game, me, [spears[0]], []).has(to) && s.game.map.areas.find((a) => a.id === to)?.kind === 'land')
    expect(overseas.length).toBeGreaterThan(0)
    // Every way the rules accept, sent as one action.
    for (const [to, legs] of r) {
      expect(applyPlan(s, me, legs).error, to).toBeNull()
      const after = play(s, { type: 'MOVES', playerId: me, moves: legs.map(({ unitIds, leaderIds, path }) => ({ unitIds, leaderIds, path })) } as GameAction)
      for (const id of pick) expect(after.game.units[id]?.area ?? to, `${id} → ${to}`).toBe(to)
    }
  }, 30000)

  it('a destination lists land units that get there only aboard a ship, and sends them with it', () => {
    const { s, me, ship, spears } = f5()
    const reach = reachers(s, me, [])
    const [target, rs] = [...reach].find(([, x]) => x.some((r) => r.byShip))!
    const carried = rs.find((r) => r.byShip)!
    expect(carried.unitIds).toContain(spears[0])
    expect(destinations(s, s.game, me, [spears[0]], []).has(target), 'not overland').toBe(false)
    // Picked without a ship, they need one; with the ship they go.
    expect(movesTo(s, me, [], target, [{ start: 'syria', unitIds: [spears[0]], leaderIds: [] }]).problems.syria).toMatch(/need a ship/)
    const out = movesTo(s, me, [], target, [{ start: 'syria', unitIds: [ship, spears[0]], leaderIds: [] }])
    expect(out.problems).toEqual({})
    expect(out.error).toBeNull()
    // In the panel: the spear shows how it would go, and a press on it brings the galley.
    render(view(s, me, []))
    const box = from(s, target)
    fireEvent.click(within(box).getByRole('button', { name: /^Spear from .*: 0 of \d+ going, by sea, carried by Galley$/ }))
    expect(within(box).getByRole('button', { name: /^Spear from .*: 1 of/ })).toBeTruthy()
    expect(within(box).getByRole('button', { name: /^Galley from .*: 1 of/ })).toBeTruthy()
    // The galley carries one: a second spear can't go, so it is back to none, and the galley stays too.
    fireEvent.click(within(box).getByRole('button', { name: /^Spear from / }))
    expect(within(box).getByRole('button', { name: /^Spear from .*: 0 of/ })).toBeTruthy()
    expect(within(box).getByRole('button', { name: /^Galley from .*: 0 of/ })).toBeTruthy()
    expect(within(box).getByRole('status').textContent).toMatch(/^Only 1 of these can go: /)
  }, 30000)

  it('a land unit is offered aboard whichever ship can take it there, not just the first in the area (Lior, 25 Dec 2026)', () => {
    // Andalucia: a Galley, two Ships-of-the-line and a Rifle; Grao Para is across the ocean, where no Galley goes (06.014).
    let { s, me } = f5()
    const e = (s.game.step as { empireId: string }).empireId
    s = arrange(s, (g) => {
      for (const u of Object.values(g.units)) if (u.area === 'andalucia' || u.area === 'graoPara') delete g.units[u.id]
      const put = (id: string, type: string) => (g.units[id] = { id, empireId: e, type, set: g.empires[e].counterSet, area: 'andalucia', mp: 0 })
      put('a-galley', 'galley')
      put('b-line', 'shipOfTheLine')
      put('c-line', 'shipOfTheLine')
      put('d-rifle', 'rifle')
      g.empires[e].cardArtefacts.push('rutters')
    })
    const rows = reachers(s, me, []).get('graoPara')!.filter((r) => r.start === 'andalucia')
    const rifle = rows.find((r) => r.unitIds.includes('d-rifle'))
    expect(rifle?.byShip).toBe('b-line')
    const out = sendOneMore(s, me, [], 'graoPara', rifle!, rows)
    expect(out.note).toBeNull()
    expect(out.plan.flatMap((mv) => mv.unitIds).sort()).toEqual(['b-line', 'd-rifle'])
    // What Lior could do before the fix.
    const viaGalley = reachers(s, me, [{ unitIds: ['a-galley'], leaderIds: [], path: ['pillarsOfHercules'] }]).get('graoPara')!
    expect(viaGalley.some((r) => r.unitIds.includes('d-rifle'))).toBe(true)
  }, 30000)

  it('no ring of units on the map: the units are in the Orders (Lior, 17 Dec 2026)', () => {
    const { s, me } = f5()
    const { container } = render(view(s, me, []))
    from(s, [...reachers(s, me, [])].find(([, rs]) => rs.some((r) => r.start === 'syria'))![0])
    expect([...container.querySelectorAll('svg g[role="button"]')].some((el) => /^galley: \d+ of /i.test(el.getAttribute('aria-label') ?? ''))).toBe(false)
  }, 30000)

  it('to a land neighbour along the coast, nothing is loaded: the land units walk (AMBIG-27)', () => {
    const { s, me, ship, spears } = f5()
    // A land neighbour of Syria the galley reaches straight along the coast.
    const hop = [...routes(s, me, [], [ship, spears[0], spears[1]], [])].find(([, legs]) => legs.length === 1 && legs[0].path.length === 1 && s.game.map.areas.find((a) => a.id === legs[0].path[0])?.kind === 'land')
    expect(hop, 'a coast-to-coast neighbour').toBeTruthy()
    const [target] = hop!
    render(view(s, me, []))
    const box = from(s, target)
    fireEvent.click(within(box).getByRole('button', { name: /^Galley from / }))
    fireEvent.click(within(box).getByRole('button', { name: /^Spear from / }))
    fireEvent.click(within(box).getByRole('button', { name: /^Spear from / }))
    expect(within(box).getByText('3 going')).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Submit 1 move$/ })).toBeTruthy()
  }, 30000)

  it('says when the pick must leave a unit behind (06.021)', () => {
    const { s, me } = f5()
    const all = Object.values(s.game.units).filter((u) => u.area === 'syria' && u.empireId === (s.game.step as { empireId: string }).empireId).map((u) => u.id)
    // A land neighbour along the coast, where the whole stack could go but for 06.021.
    const ship = all.find((id) => UNIT_TYPE[s.game.units[id].type].cls === 'ship')!
    const land = all.filter((id) => id !== ship)
    const [target] = [...routes(s, me, [], [ship, ...land.slice(1)], [])].find(([, legs]) => legs.length === 1 && legs[0].path.length === 1)!
    expect(movesTo(s, me, [], target, [{ start: 'syria', unitIds: all, leaderIds: [] }]).problems.syria).toMatch(/06\.021/)
  }, 30000)
})

// Lior, 26 Dec 2026: with one ship planned from Sweden past the Magyars' in the Baltic Sea to Wales, the second
// wasn't offered to England. It may not stop in the Baltic any more (06.018), but it may still sail through it.
describe('ships past another empire’s fleet', () => {
  function sweden() {
    let s: GameState = buildCase(CASES.find((c) => c.id === 'F5')!).genesis
    const st = s.game.step
    if (st.kind !== 'move') throw new Error('F5 doesn’t start in a Manoeuvre')
    const e = st.empireId
    s = arrange(s, (g) => {
      const other = Object.keys(g.empires).find((x) => x !== e)!
      g.units = {}
      g.leaders = {}
      const put = (id: string, empireId: string, type: string, area: string) => (g.units[id] = { id, empireId, type, set: g.empires[empireId].counterSet, area, mp: 0 })
      put('rifle', e, 'rifle', 'sweden')
      put('ship-1', e, 'shipOfTheLine', 'sweden')
      put('ship-2', e, 'shipOfTheLine', 'sweden')
      put('theirs', other, 'shipOfTheLine', 'balticSea')
      for (const a of Object.values(g.areas)) if (a.heldBy === e || a.heldBy === other) a.heldBy = null
      g.areas.sweden.heldBy = e
      g.areas.balticSea.heldBy = other
    })
    return { s, me: st.player }
  }

  it('the second ship is offered past it too, to anywhere but their areas', () => {
    const { s, me } = sweden()
    const path = destinations(s, s.game, me, ['ship-1'], []).get('wales')!
    expect(path).toContain('balticSea')
    const plan = [{ unitIds: ['ship-1'], leaderIds: [], path }]
    const reach = reachers(s, me, plan)
    const row = reach.get('england')!.find((r) => !r.redirect && r.unitIds.includes('ship-2'))!
    expect(row.path).toContain('balticSea')
    expect(reach.get('balticSea')?.some((r) => r.unitIds.includes('ship-2')) ?? false).toBe(false)
    expect(canMove(s, applyPlan(s, me, plan).g, me, 'ship-2')).toBe(true)
    const both = sendOneMore(s, me, plan, 'england', row, reach.get('england')!)
    expect(both.note).toBeNull()
    const after = play(s, { type: 'MOVES', playerId: me, moves: both.plan.map(({ unitIds, leaderIds, path }) => ({ unitIds, leaderIds, path })) })
    expect([after.game.units['ship-1'].area, after.game.units['ship-2'].area]).toEqual(['wales', 'england'])
  })
})
