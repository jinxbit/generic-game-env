// A plan an Undo gives back reads like one just made (Lior, 25 Dec 2026): a
// build's units with what each costs and, for a new empire's set-up in areas
// others stand in, the combat to come; a Manoeuvre's moves from where they start.

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { previewConflict } from '../engine/conflict.ts'
import { startsOf, UNIT_TYPE } from '../engine/query.ts'
import { contextFor, type GameState } from '../rules.ts'
import { arrange, play, scenarioGame } from '../testing.ts'
import type { AreaId, BuildPlanPart, GameAction } from '../types.ts'
import { buildOptions } from '../view/buildOptions.ts'
import { reachers } from '../view/movePlanner.ts'
import { GameView } from '../view/GameView.tsx'

beforeEach(() => localStorage.clear())
afterEach(cleanup)

if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }
const show = (s: GameState, me: string) => render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={() => {}} platform={platform} />)

/** Plays simple moves until `stop` finds what it looks for. */
function reach<T>(stop: (s: GameState) => T | null): T {
  for (let seed = 1; seed <= 6; seed++) {
    let s = scenarioGame('conflict', { players: 2 })
    for (let i = 0; i < 400 && s.status === 'active'; i++) {
      const hit = stop(s)
      if (hit) return hit
      s = play(s, simplestMove(s, seed), seed * 1000 + i)
    }
  }
  throw new Error('not reached')
}

/** What an Undo of `action` leaves: the game as it was, with both entries in the log. */
function undo(s: GameState, action: GameAction): GameState {
  const entry = { ...s.actionHistory[s.actionHistory.length - 1], action }
  return { ...s, actionHistory: [...s.actionHistory, entry, { ...entry, action: { type: 'UNDO_ACTION', playerId: action.playerId } }] } as GameState
}

/** A set-up with a unit it can pay for in each of two start areas, a kingdom's unit in both. */
function contestedSetup() {
  return reach((s) => {
    const st = s.game.step
    if (st.kind !== 'setup' || st.stage !== 'build') return null
    const [a, b] = startsOf(s.game.empires[st.empireId])
    if (!a || !b || Object.values(s.game.units).some((u) => u.area === a || u.area === b)) return null
    const x = arrange(s, (g) => {
      g.empires[st.empireId].money = 20
      for (const area of [a, b]) {
        g.units[`k-${area}`] = { id: `k-${area}`, empireId: 'kingdom', type: 'sword', set: 'kingdom', area, mp: 0 }
        g.areas[area].heldBy = 'kingdom'
      }
    })
    const parts: BuildPlanPart[] = []
    let cur = x
    for (const area of [a, b]) {
      const c = buildOptions(cur, st.player)?.areas.find((o) => o.id === area)?.choices.find((o) => o.kind === 'unit')
      if (!c) return null
      const part: BuildPlanPart = { type: 'BUILD', unitType: c.id, area, count: 1 }
      parts.push(part)
      cur = play(cur, { ...part, playerId: st.player } as GameAction)
    }
    return { s: x, built: cur, me: st.player, areas: [a, b] as AreaId[], parts }
  })
}

describe('a plan an Undo gives back', () => {
  it('lists a build’s prices and the combat it leads to', () => {
    const { s, me, areas, parts } = contestedSetup()
    show(undo(s, { type: 'BUILD_PLAN', playerId: me, parts, end: true }), me)
    const dock = screen.getByRole('region', { name: 'Your plan' })
    expect(dock.textContent).toContain('Restored from your undone plan')
    for (const p of parts) {
      if (p.type !== 'BUILD') continue
      const row = within(dock).getByText(new RegExp(`^${UNIT_TYPE[p.unitType].name} in `), { selector: `li:nth-child(${parts.indexOf(p) + 1}) span` }).closest('li')!
      expect(row.textContent).toMatch(/−\$[1-9]/)
    }
    for (const a of areas) {
      const name = s.game.map.areas.find((x) => x.id === a)!.name
      expect(within(dock).getByRole('group', { name: `Combat in ${name}` }).textContent).toContain('Before the card')
    }
    // Dropping a unit takes its combat away.
    const first = s.game.map.areas.find((x) => x.id === areas[0])!.name
    fireEvent.click(within(dock).getAllByRole('button', { name: /^Drop / })[0])
    expect(within(dock).queryByRole('group', { name: `Combat in ${first}` })).toBeNull()
  })

  it('shows for a set-up what the game then says when the build ends', () => {
    const { built, me, areas } = contestedSetup()
    const ended = play(built, { type: 'END_ACTION', playerId: me })
    expect(ended.game.step).toMatchObject({ kind: 'conflicts', after: 'setup', conflict: null })
    for (const a of areas) {
      const planned = previewConflict(contextFor(built, null), a, me)
      expect(planned).not.toBeNull()
      expect(previewConflict(contextFor(ended, null), a, me)).toEqual(planned)
    }
  })

  // Rules version 45 (GameData.noStartInvasion, RULES.md AMBIG-54): the last Manoeuvre's crossings and landings are remembered past its end.
  it('gives a set-up’s defender no bonus from an earlier Manoeuvre into the area', () => {
    const { built, me, areas } = contestedSetup()
    const labels = (newRules: boolean, when: (s: GameState) => GameState) => {
      const s = when(arrange(built, (g) => {
        g.moveMemory = { pass: 1, strategistOnly: false, specialLeft: 0, invaded: [areas[0]], crossed: [areas[0]], startControl: [] }
        g.noStartInvasion = newRules
      }))
      return previewConflict(contextFor(s, null), areas[0], me)!.defender.detail.modifiers.map((m) => m.label)
    }
    for (const when of [(s: GameState) => s, (s: GameState) => play(s, { type: 'END_ACTION', playerId: me })]) {
      expect(labels(false, when)).toEqual(expect.arrayContaining(['river or crossing', 'invasion']))
      expect(labels(true, when)).not.toContain('river or crossing')
      expect(labels(true, when)).not.toContain('invasion')
    }
  })

  // Lior, 25 Dec 2026: the unit buttons count the clicks, and the click past the last resets them; they neither vanish nor grey out.
  it('counts what is planned on the unit buttons, and a click past the last takes it back', () => {
    const { s: start, me, areas } = contestedSetup()
    const s = arrange(start, (g) => {
      const st = g.step
      if (st.kind === 'setup') g.empires[st.empireId].money = 7
    })
    const name = s.game.map.areas.find((x) => x.id === areas[0])!.name
    show(s, me)
    fireEvent.click(screen.getAllByRole('button').find((x) => x.getAttribute('aria-pressed') !== null && x.textContent?.startsWith(name))!)
    const offered = buildOptions(s, me)!.areas.find((a) => a.id === areas[0])!.choices.filter((c) => c.kind === 'unit')
    const unit = offered[0]
    const labels = () => screen.getAllByRole('button').filter((x) => offered.some((c) => x.textContent?.includes(c.name)) && x.className.includes('w-16'))
    const button = () => labels().find((x) => x.textContent?.includes(unit.name))!
    const names = labels().map((x) => offered.find((c) => x.textContent!.includes(c.name))!.id)
    // By kind, then the older first.
    const kinds = names.map((id) => UNIT_TYPE[id])
    for (let i = 1; i < kinds.length; i++) if (kinds[i].cls === kinds[i - 1].cls) expect(kinds[i].level).toBeGreaterThan(kinds[i - 1].level)
    expect(button().textContent).toContain(`×${unit.pool!.left}`)
    let n = 0
    while (button().getAttribute('aria-label')!.startsWith('Build ')) {
      fireEvent.click(button())
      n++
      expect(button().textContent).toContain(`${n}/`)
      expect(labels()).toHaveLength(names.length)
      for (const b of labels()) expect((b as HTMLButtonElement).disabled).toBe(false)
    }
    expect(n).toBeGreaterThan(0)
    fireEvent.click(button())
    expect(button().textContent).toContain(`×${unit.pool!.left}`)
    expect(screen.getByText('Nothing planned yet.')).toBeTruthy()
  })

  it('says where each move starts', () => {
    const { s, me, from, to, action } = reach((s) => {
      const st = s.game.step
      if (st.kind !== 'move' || s.game.disorderRemovedThisPass) return null
      for (const [area, rows] of reachers(s, st.player, [])) {
        const row = rows.find((r) => !r.byShip)
        if (!row) continue
        const action: GameAction = { type: 'MOVES', playerId: st.player, moves: [{ unitIds: [row.unitIds[0]], leaderIds: [], path: row.path }] }
        return { s, me: st.player, from: row.start, to: area, action }
      }
      return null
    })
    show(undo(s, action), me)
    const name = (id: string) => s.game.map.areas.find((x) => x.id === id)!.name
    const row = within(screen.getByRole('region', { name: 'Your moves' })).getAllByRole('listitem')[0]
    expect(row.textContent).toContain(`: ${name(from)} → `)
    expect(row.textContent).toContain(name(to))
  })
})
