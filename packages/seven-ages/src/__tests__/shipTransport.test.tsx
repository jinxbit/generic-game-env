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
import { applyPlan, destinations, movesTo, reachers, routes } from '../view/movePlanner.ts'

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
    expect([...r.values()].every((legs) => legs.length === 1)).toBe(true)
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

  it('"To an area" lists land units that get there only aboard a ship, and sends them with it', () => {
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
    // In the panel: the spear shows how it would go; picking the ship offers to load it.
    render(view(s, me, []))
    fireEvent.click(screen.getByRole('button', { name: 'To an area' }))
    const name = s.game.map.areas.find((a) => a.id === target)!.name
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Move to ${name}: `) }))
    const box = screen.getByRole('group', { name: `Units that can reach ${name}` })
    expect(within(box).getByRole('button', { name: /^Spear from .*by sea, carried by Galley$/ })).toBeTruthy()
    fireEvent.click(within(box).getByRole('button', { name: /^Galley from / }))
    const load = within(box).getByRole('group', { name: /^Load the ship/ })
    fireEvent.click(within(load).getByRole('button', { name: 'Load Spear' }))
    expect(within(box).getByRole('button', { name: /^Send 2 / })).toBeEnabled()
  }, 30000)

  it('"From an area": where first, then only the units that can get there — a spear overseas aboard the galley', () => {
    const { s, me, spears } = f5()
    render(view(s, me, []))
    fireEvent.click(screen.getByRole('button', { name: /^Syria: \d+ units? can move$/ }))
    // The targets are exactly where Syria's units can go (alone, or a land unit aboard a ship there).
    const areaName = (a: string) => s.game.map.areas.find((x) => x.id === a)!.name
    const fromSyria = [...reachers(s, me, [])].filter(([, rs]) => rs.some((r) => r.start === 'syria'))
    const targets = within(screen.getByRole('group', { name: 'Move from Syria to' })).getAllByRole('button')
    expect(targets.map((b) => b.getAttribute('aria-label')!.replace(/^Move to (.*): .*$/, '$1')).sort()).toEqual(fromSyria.map(([a]) => areaName(a)).sort())
    // Overseas: only the galley and the spears it can carry are offered, nothing from elsewhere.
    const [target, rs] = fromSyria.find(([, x]) => x.some((r) => r.byShip && r.start === 'syria'))!
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Move to ${areaName(target)}: `) }))
    const box = screen.getByRole('group', { name: `Units that can reach ${areaName(target)}` })
    const offered = within(box).getAllByRole('button', { name: / from / }).map((b) => b.getAttribute('aria-label')!)
    expect(offered.every((x) => / from Syria: /.test(x))).toBe(true)
    expect(offered).toHaveLength(rs.filter((r) => r.start === 'syria').length)
    expect(rs.find((r) => r.byShip)!.unitIds).toContain(spears[0])
    fireEvent.click(within(box).getByRole('button', { name: /^Galley from / }))
    fireEvent.click(within(within(box).getByRole('group', { name: /^Load the ship/ })).getByRole('button', { name: 'Load Spear' }))
    fireEvent.click(within(box).getByRole('button', { name: /^Send 2 / }))
    // Sent: one planned move, and back to where else Syria's units can go.
    expect(screen.getByRole('button', { name: /^Submit 1 move$/ })).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Move from Syria to' })).toBeTruthy()
  }, 30000)

  it('units picked in the map ring: picking a ship offers to load one land unit, and the destinations follow', () => {
    const { s, me, ship, spears } = f5()
    const { container } = render(view(s, me, []))
    fireEvent.click(screen.getByRole('button', { name: /^Syria: \d+ units? can move$/ }))
    // The ring on the map: units first, as before.
    const galley = [...container.querySelectorAll('svg g[role="button"]')].find((el) => /^galley: 0 of /i.test(el.getAttribute('aria-label') ?? ''))
    expect(galley, 'the galley in the ring').toBeTruthy()
    fireEvent.click(galley!)
    const unitsBox = screen.getByRole('group', { name: 'Units in Syria' })
    expect(within(unitsBox).getByRole('button', { name: /^Galley: 1 of 1/ })).toBeTruthy()
    const sendTo = () => within(screen.getByRole('group', { name: 'Send them to' })).getAllByRole('button').map((b) => b.getAttribute('aria-label'))
    const shipOnly = sendTo()
    const load = within(unitsBox).getByRole('group', { name: /^Load the ship/ })
    fireEvent.click(within(load).getByRole('button', { name: 'Load Spear' }))
    // One land unit per ship: loaded, the button unloads; the carried pair reaches land overseas.
    expect(within(load).getByRole('button', { name: 'Unload Spear' })).toBeTruthy()
    const carried = sendTo()
    expect(shipOnly.length).toBeGreaterThan(0)
    // The destinations are the pair's, as the rules give them — overseas land the spear can't reach on foot among them.
    const areaName = (a: string) => s.game.map.areas.find((x) => x.id === a)!.name
    const names = carried.map((x) => x!.replace(/^Send to (.*?) \(.*$/, '$1')).sort()
    const pair = [...routes(s, me, [], [ship, spears[0]], []).keys()]
    expect(names).toEqual(pair.map(areaName).sort())
    expect(pair.some((a) => !destinations(s, s.game, me, [spears[0]], []).has(a) && s.game.map.areas.find((x) => x.id === a)?.kind === 'land')).toBe(true)
    // A second spear: the stack splits (land overland, galley by sea) or the galley carries one.
    fireEvent.click(within(unitsBox).getByRole('button', { name: /^Spear: 1 of/ }))
    const split = sendTo()
    expect(split.length).toBeGreaterThan(0)
    // Where they can't all go as one stack, they split; coast-to-coast neighbours they reach together, the spears walking (AMBIG-27).
    const three = routes(s, me, [], [ship, spears[0], spears[1]], [])
    expect(split.map((x) => x!.replace(/^Send to (.*?) \(.*$/, '$1')).sort()).toEqual([...three.keys()].map(areaName).sort())
  }, 30000)

  it('to a land neighbour along the coast, nothing is loaded: no load buttons, the land units walk (AMBIG-27)', () => {
    const { s, me, ship, spears } = f5()
    // A land neighbour of Syria the galley reaches straight along the coast.
    const hop = [...routes(s, me, [], [ship, spears[0], spears[1]], [])].find(([, legs]) => legs.length === 1 && legs[0].path.length === 1 && s.game.map.areas.find((a) => a.id === legs[0].path[0])?.kind === 'land')
    expect(hop, 'a coast-to-coast neighbour').toBeTruthy()
    const [target] = hop!
    const name = s.game.map.areas.find((a) => a.id === target)!.name
    render(view(s, me, []))
    fireEvent.click(screen.getByRole('button', { name: 'To an area' }))
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Move to ${name}: `) }))
    const box = screen.getByRole('group', { name: `Units that can reach ${name}` })
    fireEvent.click(within(box).getByRole('button', { name: /^Galley from / }))
    expect(within(box).queryByRole('group', { name: /^Load the ship/ })).toBeNull()
    fireEvent.click(within(box).getByRole('button', { name: /^Spear from / }))
    fireEvent.click(within(box).getByRole('button', { name: /^Spear from / }))
    fireEvent.click(within(box).getByRole('button', { name: /^Send 3 / }))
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
