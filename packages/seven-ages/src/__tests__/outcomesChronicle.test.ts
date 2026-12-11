// Every engine outcome that moves or removes units, or changes an area, is a
// chronicle event — the chronicle export is all the chronicler reads, and a
// line in the log (`say`) never reaches it. A sweep of bot games checks each
// action against what it changed, plus direct checks of what the bots never
// do: land units carried by ship, ships lost at sea with their cargo, and
// what hidden information keeps out of the text.

import { describe, expect, it } from 'vitest'
import { CASES, buildCase } from '../../ux/playtestCases.ts'
import { simplestMove } from '../bots.ts'
import { isLand, isWater } from '../engine/map.ts'
import { ix, UNIT_TYPE } from '../engine/query.ts'
import { endOfAction } from '../engine/upkeep.ts'
import { contextFor, type GameState } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'
import type { ChronicleEvent, GameAction, GameData } from '../types.ts'
import { destinations } from '../view/movePlanner.ts'

/** What an action changed that the chronicle must tell, each with the areas (or empires) an event about it would name. */
function outcomes(before: GameData, after: GameData): { what: string; areas: string[]; empire?: string }[] {
  const out: { what: string; areas: string[]; empire?: string }[] = []
  for (const u of Object.values(before.units)) {
    const now = after.units[u.id]
    if (!now) out.push({ what: `${u.type} ${u.id} removed in ${u.area}`, areas: [u.area], empire: u.empireId })
    else if (now.area !== u.area) out.push({ what: `${u.type} ${u.id} moved ${u.area} → ${now.area}`, areas: [u.area, now.area], empire: u.empireId })
  }
  for (const [id, a] of Object.entries(after.areas)) {
    const b = before.areas[id]
    if (a.disordered && !b.disordered) out.push({ what: `${id} disordered`, areas: [id] })
    if (a.city < b.city) out.push({ what: `${id} city reduced`, areas: [id] })
    if (a.artefacts.length < b.artefacts.length) out.push({ what: `${id} artefact lost`, areas: [id] })
  }
  for (const l of Object.values(before.leaders)) if (!after.leaders[l.id]) out.push({ what: `leader ${l.name} lost`, areas: [l.area], empire: l.empireId })
  for (const e of Object.values(before.empires)) {
    if (after.empires[e.id] && after.empires[e.id].elites < e.elites) out.push({ what: `${e.name} lost an elite marker`, areas: [], empire: e.id })
  }
  return out
}

function told(added: ChronicleEvent[], o: { areas: string[]; empire?: string }): boolean {
  return added.some((e) => o.areas.some((a) => e.areas?.includes(a)) || (!o.areas.length && o.empire && e.empires?.includes(o.empire)) || (o.empire && e.kind === 'empireFalls' && e.empires?.includes(o.empire)))
}

describe('outcomes in the chronicle', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    it(`a bot game (seed ${seed}) chronicles every unit lost or moved, every area changed, every movement`, () => {
      let s = newGame({ players: 3, seed, options: { endAfterTurn: 10, artefactEffects: true, neutralKingdoms: true, pursuit: true } })
      const kinds: Record<string, number> = {}
      const inBattle: Record<string, string[]> = {}
      for (let i = 0; i < 3000 && s.status === 'active'; i++) {
        const a: GameAction = simplestMove(s, seed)
        const before = s.game.chronicle.length
        const next = play(s, a, seed * 1000 + i)
        const added = next.game.chronicle.slice(before)
        for (const e of added) kinds[e.kind] = (kinds[e.kind] ?? 0) + 1
        if (a.type === 'MOVE' || a.type === 'MOVES') expect(added.filter((e) => e.kind === 'movement'), `${a.type} is one movement event`).toHaveLength(1)
        for (const e of added) if (e.kind === 'battle' || e.kind === 'nuke') for (const x of e.areas ?? []) delete inBattle[x]
        const st = s.game.step
        const fighting = st.kind === 'conflicts' && st.conflict ? st.conflict.area : null
        for (const o of outcomes(s.game, next.game)) {
          if (told(added, o)) continue
          // Losses in a round of a conflict are told by its battle event, when the conflict ends.
          if (fighting && o.areas.includes(fighting)) inBattle[fighting] = [...(inBattle[fighting] ?? []), o.what]
          else expect(false, `${a.type}: ${o.what} — chronicled ${JSON.stringify(added.map((e) => e.text))}`).toBe(true)
        }
        s = next
      }
      if (s.status !== 'active') expect(inBattle, 'every conflict’s losses end in a battle event').toEqual({})
      expect(kinds.movement ?? 0, JSON.stringify(kinds)).toBeGreaterThan(0)
    }, 60000)
  }
})

/** F5: the Phoenicians' galley in Syria with a spear, in a Manoeuvre. */
function f5(hidden = false) {
  let s: GameState = buildCase(CASES.find((c) => c.id === 'F5')!).genesis
  const st = s.game.step
  if (st.kind !== 'move') throw new Error('F5 doesn’t start in a Manoeuvre')
  const e = st.empireId
  s = arrange(s, (g) => {
    for (const u of Object.values(g.units)) if (u.empireId === e && UNIT_TYPE[u.type].cls === 'ship') u.area = 'syria'
    for (let i = 0; i < 2; i++) g.units[`t-spear-${i}`] = { id: `t-spear-${i}`, empireId: e, type: 'spear', set: g.empires[e].counterSet, area: 'syria', mp: 0 }
  })
  if (hidden) s = { ...s, hiddenInformationEnabled: true }
  const ship = Object.values(s.game.units).find((u) => u.empireId === e && u.area === 'syria' && UNIT_TYPE[u.type].cls === 'ship')!
  return { s, me: st.player, e, ship, spear: 't-spear-0' }
}

describe('transport and losses at sea in the chronicle', () => {
  it('a land unit carried by ship says so: what, carried by which ship, from where, landing where', () => {
    const { s, me, ship, spear } = f5()
    const m = ix({ g: s.game } as never)
    const ways = destinations(s, s.game, me, [ship.id, spear], [])
    const [to, path] = [...ways].find(([a, p]) => isLand(m, a) && p.some((x) => isWater(m, x)))!
    const next = play(s, { type: 'MOVE', playerId: me, unitIds: [ship.id, spear], leaderIds: [], path })
    const ev = next.game.chronicle.filter((e) => e.kind === 'movement').at(-1)!
    const name = (id: string) => s.game.map.areas.find((a) => a.id === id)!.name
    expect(ev.text).toContain(`ship a Spear from ${name('syria')} to ${name(to)}, carried by a ${UNIT_TYPE[ship.type].name}`)
    expect(ev.data?.moves).toEqual([expect.objectContaining({ from: 'syria', to, by: 'sea', carried: 1 })])
  })

  it('a march of several stacks is one event, grouped by destination', () => {
    const { s, me, spear } = f5()
    const to = [...destinations(s, s.game, me, ['t-spear-1'], [])].find(([, p]) => p.length === 1)![0]
    const next = play(s, { type: 'MOVES', playerId: me, moves: [{ unitIds: [spear], leaderIds: [], path: [to] }, { unitIds: ['t-spear-1'], leaderIds: [], path: [to] }] })
    const added = next.game.chronicle.slice(s.game.chronicle.length).filter((e) => e.kind === 'movement')
    expect(added).toHaveLength(1)
    expect(added[0].text).toMatch(/^The .+ march from Syria into .+ \(2 Spears\)/)
  })

  it('with hidden information the text gives counts, not unit types', () => {
    const { s, me, ship, spear } = f5(true)
    const m = ix({ g: s.game } as never)
    const [, path] = [...destinations(s, s.game, me, [ship.id, spear], [])].find(([a, p]) => isLand(m, a) && p.some((x) => isWater(m, x)))!
    const next = play(s, { type: 'MOVE', playerId: me, unitIds: [ship.id, spear], leaderIds: [], path })
    const ev = next.game.chronicle.filter((e) => e.kind === 'movement').at(-1)!
    expect(ev.text).toMatch(/ship a unit from Syria to .+, carried by a ship/)
    expect(ev.text).not.toMatch(/Spear|Galley/)
    // Unit ids are opaque in a real game (u<N>); this fixture names its units by type, so they are left out of the check.
    expect(JSON.stringify(ev.data).replace(/"unitIds":\[[^\]]*\],?/g, '')).not.toMatch(/spear|galley/)
  })

  it('a galley lost far from a friendly coast is chronicled, and the land unit it carried goes down with it', () => {
    const { s, e, ship, spear } = f5()
    const m = ix({ g: s.game } as never)
    const ctx = contextFor(s, null)
    const owned = (a: string) => ctx.g.areas[a]?.heldBy === e
    const far = s.game.map.areas.find((a) => isWater(m, a.id) && a.kind !== 'ocean' && !(m.neighbours.get(a.id) ?? []).some(owned))!
    ctx.g.units[ship.id].area = far.id
    ctx.g.units[spear].area = far.id
    ctx.g.units[spear].aboard = ship.id
    endOfAction(ctx)
    const lost = ctx.g.chronicle.filter((x) => x.kind === 'lostAtSea')
    expect(ctx.g.units[ship.id]).toBeUndefined()
    expect(ctx.g.units[spear]).toBeUndefined()
    expect(lost.map((x) => x.text)).toEqual([
      expect.stringMatching(new RegExp(`lose a ${UNIT_TYPE[ship.type].name} in ${far.name}: too far from a friendly coast`)),
      expect.stringMatching(new RegExp(`lose a Spear in ${far.name}: gone down with the ship that carried them`)),
    ])
    expect(lost.every((x) => x.empires?.includes(e) && x.areas?.includes(far.id))).toBe(true)
  })
})
