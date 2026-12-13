// Stacks and the front line:
//  - the top counter of a stack is the last unit to move or be built there;
//  - other players see only that top counter of a stack (and its height),
//    and the log doesn't name what was built;
//  - a player may choose which committed units fight in the front line
//    (COMMIT.front); without one the engine's best line is used.

import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { bestFront, commitValues, previewCommit } from '../engine/conflict.ts'
import { HIDDEN_UNIT, stackOf, statsOf } from '../engine/query.ts'
import { contextFor, gameDefinition, redact, type GameState } from '../rules.ts'
import { arrange, play, rejection, scenarioGame } from '../testing.ts'
import type { GameAction, Unit } from '../types.ts'
import { buildOptions } from '../view/buildOptions.ts'

/** Plays simple moves until `stop` says so (or gives up). */
function until(state: GameState, stop: (s: GameState) => boolean): GameState | null {
  for (let seed = 1; seed <= 6; seed++) {
    let s = state
    for (let i = 0; i < 400 && s.status === 'active'; i++) {
      if (stop(s)) return s
      s = play(s, simplestMove(s, seed), seed * 1000 + i)
    }
  }
  return null
}

/** A stack of two or more of one empire's units, with its owner and an opponent. */
function aStack(state: GameState) {
  const g = state.game
  const e = Object.values(g.empires)[0]
  const unit = Object.values(g.units).find((u) => u.empireId === e.id && !u.aboard)!
  const other = state.turnOrder.find((p) => p !== e.owner)!
  // Two more counters join the first unit's stack, the second one last.
  const s = arrange(state, (game) => {
    const base: Unit = { ...game.units[unit.id] }
    game.units['t-a'] = { ...base, id: 't-a' }
    game.units['t-b'] = { ...base, id: 't-b' }
    game.stackTops = { ...(game.stackTops ?? {}), [`${unit.area}|${e.id}`]: 't-b' }
  })
  return { s, e, area: unit.area, owner: e.owner, other }
}

describe('stacks', () => {
  it('puts the last unit built into an area on top of its stack', () => {
    const s = until(scenarioGame('conflict', { players: 2 }), (x) => x.game.step.kind === 'build' && Boolean(buildOptions(x, (x.game.step as { player: string }).player)?.areas.some((a) => a.choices.some((c) => c.kind === 'unit' && c.cost <= (buildOptions(x, (x.game.step as { player: string }).player)?.money ?? 0)))))
    expect(s, 'a Production with something to build').not.toBeNull()
    const st = s!.game.step
    if (st.kind !== 'build') throw new Error('not building')
    const opts = buildOptions(s!, st.player)!
    const area = opts.areas.find((a) => a.choices.some((c) => c.kind === 'unit' && c.cost <= opts.money))!
    const choice = area.choices.find((c) => c.kind === 'unit' && c.cost <= opts.money)!
    const before = new Set(Object.keys(s!.game.units))
    const after = play(s!, { type: 'BUILD', playerId: st.player, unitType: choice.id, area: area.id, count: 1 })
    const built = Object.keys(after.game.units).find((id) => !before.has(id))!
    expect(stackOf(after.game, area.id, st.empireId)[0].id).toBe(built)
  })

  it('keeps a stack’s top while that counter stays, and picks a new one when it leaves', () => {
    const { s, e, area } = aStack(scenarioGame('conflict', { players: 2 }))
    expect(stackOf(s.game, area, e.id)[0].id).toBe('t-b')
    const moved = arrange(s, (game) => {
      delete game.units['t-b']
    })
    expect(stackOf(moved.game, area, e.id)[0].id).not.toBe('t-b')
  })

  it('shows another player only the top counter of a stack, and its height', () => {
    const { s, e, area, owner, other } = aStack(scenarioGame('conflict', { players: 2 }))
    const mine = stackOf(redact(s, owner), area, e.id)
    expect(mine.every((u) => u.type !== HIDDEN_UNIT)).toBe(true)
    const theirs = stackOf(redact(s, other), area, e.id)
    expect(theirs.length).toBe(mine.length)
    expect(theirs[0].id).toBe('t-b')
    expect(theirs[0].type).toBe(s.game.units['t-b'].type)
    expect(theirs.slice(1).every((u) => u.type === HIDDEN_UNIT)).toBe(true)
  })

  it('logs a build without naming the unit for the other players', () => {
    const s = until(scenarioGame('conflict', { players: 2 }), (x) => x.game.step.kind === 'build')
    expect(s).not.toBeNull()
    const st = s!.game.step
    if (st.kind !== 'build') throw new Error('not building')
    const opts = buildOptions(s!, st.player)!
    const area = opts.areas.find((a) => a.choices.some((c) => c.kind === 'unit'))
    expect(area, 'somewhere to build a unit').toBeTruthy()
    if (!area) return
    const choice = area.choices.find((c) => c.kind === 'unit')!
    const action: GameAction = { type: 'BUILD', playerId: st.player, unitType: choice.id, area: area.id, count: 1 }
    expect(rejection(s!, action)).toBeNull()
    const after = play(s!, action)
    const text = gameDefinition.describeAction!(action, s!, after)
    const redacted = typeof text === 'string' ? text : text.redactedMessage
    expect(redacted).toMatch(/built 1 unit in /)
    expect(redacted).not.toContain(choice.name)
    const hidden = { ...after, hiddenInformationEnabled: true }
    const other = s!.turnOrder.find((p) => p !== st.player)!
    expect(gameDefinition.isActionSecret!(after.actionHistory[after.actionHistory.length - 1], hidden, other)).toBe(true)
    expect(gameDefinition.isActionSecret!(after.actionHistory[after.actionHistory.length - 1], hidden, st.player)).toBe(false)
  })
})

describe('front line', () => {
  const atCommit = () => until(scenarioGame('conflict', { players: 2 }), (x) => x.game.step.kind === 'conflicts' && x.game.step.conflict?.sub === 'commit')

  function side(s: GameState) {
    const st = s.game.step
    if (st.kind !== 'conflicts' || !st.conflict) throw new Error('no conflict')
    const c = st.conflict
    const sd = !c.active.ready ? c.active : c.defender
    const units = Object.values(s.game.units).filter((u) => u.area === c.area && u.empireId === sd.empireId && !sd.setAside.includes(u.id) && !u.aboard)
    return { c, sd, units }
  }

  it('accepts a front line of half the committed units, rounded up, and refuses any other', () => {
    const s = atCommit()
    expect(s, 'the scenario reaches a commit').not.toBeNull()
    const { c, sd, units } = side(s!)
    expect(units.length, 'two or more units to commit').toBeGreaterThanOrEqual(2)
    const ids = units.slice(0, 2).map((u) => u.id)
    const commit = (front?: string[]): GameAction => ({ type: 'COMMIT', playerId: sd.player, prompt: c.prompt, unitIds: ids, tactician: false, ...(front ? { front } : {}) })
    expect(rejection(s!, commit([ids[1]]))).toBeNull()
    expect(rejection(s!, commit(ids))).toMatch(/half the committed units/)
    expect(rejection(s!, commit(['nope']))).toMatch(/only units you commit/)
  })

  it('uses the best front line when none is named, and a chosen one is never better', () => {
    const s = atCommit()
    expect(s).not.toBeNull()
    const { sd, units } = side(s!)
    expect(units.length, 'two or more units to commit').toBeGreaterThanOrEqual(2)
    const ctx = contextFor(s!, null)
    const ids = units.map((u) => u.id)
    const auto = previewCommit(ctx, sd.player, ids)!
    const best = bestFront(units.map((u) => ({ id: u.id, ...statsOf(u) })))
    expect(previewCommit(ctx, sd.player, ids, best)!.total).toBe(auto.total)
    const rest = ids.filter((id) => !best.includes(id))
    const worst = [...rest, ...best].slice(0, best.length)
    expect(previewCommit(ctx, sd.player, ids, worst)!.total).toBeLessThanOrEqual(auto.total)
  })

  it('counts and shows galleys in a forest at −1 front and support (Terrain Effects Chart, note 2)', () => {
    const s0 = atCommit()
    expect(s0).not.toBeNull()
    const { sd } = side(s0!)
    // The battle moves to a forest (Germania on the sample map) with two of this side's galleys, like Lior's battle in Gaul.
    const s = arrange(s0!, (game) => {
      const st = game.step
      if (st.kind !== 'conflicts' || !st.conflict) throw new Error('no conflict')
      const from = st.conflict.area
      st.conflict.area = 'germania'
      for (const u of Object.values(game.units)) if (u.area === from) u.area = 'germania'
      const mine = Object.values(game.units).filter((u) => u.area === 'germania' && u.empireId === sd.empireId && !u.aboard)
      for (const u of Object.values(game.units)) if (u.area === 'germania' && u.empireId === sd.empireId && !mine.slice(0, 2).includes(u)) u.area = 'muscovy'
      for (const u of mine.slice(0, 2)) u.type = 'galley'
    })
    const { units } = side(s)
    expect(units.map((u) => u.type)).toEqual(['galley', 'galley'])
    expect(units.map((u) => [statsOf(u).front, statsOf(u).support])).toEqual([[2, 1], [2, 1]])
    const ctx = contextFor(s, null)
    const ids = units.map((u) => u.id)
    const here = commitValues(ctx, sd.player, ids)!
    expect(Object.values(here.values)).toEqual([{ front: 1, support: 0 }, { front: 1, support: 0 }])
    expect(here.notes.join(' ')).toMatch(/−1 front and support in forest/)
    // One galley in front (1), one in support (0): units 1, as the engine counts it.
    expect(previewCommit(ctx, sd.player, ids)!.unitTotal).toBe(1)
  })
})
