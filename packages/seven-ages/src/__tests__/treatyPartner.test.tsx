// A Peace treaty names the empire it was signed with, in the area's details
// and on the empire card (Lior, 25 Dec 2026: "Show with whom the peace treaty
// was signed").
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it } from 'vitest'
import { landAreasOf } from '../engine/query.ts'
import { contextFor, type GameState } from '../rules.ts'
import { arrange, newGame, play, simplestMove } from '../testing.ts'
import { GameView } from '../view/GameView.tsx'
import { treatyOf, unmarkedTreaties } from '../view/table/treaties.ts'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}
Element.prototype.scrollIntoView ??= () => {}

afterEach(() => {
  cleanup()
  localStorage.clear()
})

/** Two players' empires with a treaty in force; `marked`: whether the second has its marker (rules version 37). */
function moment(marked: boolean) {
  let s: GameState = newGame({ players: 2, options: { artefactEffects: true } })
  const pair = () => {
    const all = Object.values(s.game.empires).filter((e) => landAreasOf(contextFor(s, null), e.id).length)
    const b = all.find((e) => e.owner !== all[0].owner)
    return s.game.step.kind === 'markers' && b ? [all[0], b] : null
  }
  for (let i = 0; i < 2000 && !pair(); i++) s = play(s, simplestMove(s, 1), i)
  const [a, b] = pair()!
  const [areaA, areaB] = [a, b].map((e) => landAreasOf(contextFor(s, null), e.id)[0])
  const state = arrange(s, (g) => {
    for (const x of Object.values(g.areas)) x.artefacts = []
    g.areas[areaA].artefacts = [{ id: 'peaceTreaty', empireId: a.id }]
    if (marked) g.areas[areaB].artefacts = [{ id: 'peaceTreaty', empireId: b.id }]
    g.printedTreaty = marked || undefined
    g.peaceTreaties = [{ a: a.id, b: b.id, areaA, areaB }]
  })
  const { container } = render(<GameView state={state} players={state.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={state.pendingPlayerIds[0]} submitting={false} onAction={() => {}} platform={platform} />)
  const name = (id: string) => state.game.map.areas.find((x) => x.id === id)!.name
  const details = (id: string) => {
    fireEvent.click(container.querySelector(`[data-area="${id}"]`)!)
    fireEvent.click(screen.getByRole('tab', { name: 'Area' }))
    return screen.getByRole('region', { name: 'Area details' })
  }
  return { a, b, areaA, areaB, name, details }
}

describe.each([true, false])('a Peace treaty (marker in both empires: %s)', (marked) => {
  it('names the other side in the details of both areas', () => {
    const { a, b, areaA, areaB, name, details } = moment(marked)
    expect(details(areaA)).toHaveTextContent(`Peace treaty (${a.name})Signed with ${b.name}, in ${name(areaB)}`)
    expect(details(areaB)).toHaveTextContent(`Peace treaty (${b.name})Signed with ${a.name}, in ${name(areaA)}`)
  })

  it('names the other side on both empire cards', () => {
    const { a, b, areaA, areaB, name } = moment(marked)
    const tab = screen.queryByRole('tab', { name: /^Empires/ })
    if (tab) fireEvent.click(tab)
    for (const x of screen.getAllByRole('button', { expanded: false })) if (/ emp\./.test(x.textContent!)) fireEvent.click(x)
    const lines = screen.getAllByLabelText('Artefacts').map((x) => x.textContent)
    expect(lines).toContainEqual(expect.stringContaining(`in ${name(areaA)}with ${b.name}`))
    expect(lines).toContainEqual(expect.stringContaining(`in ${name(areaB)}with ${a.name}`))
  })
})

it('before rules version 37, a marker is never taken for a treaty the empire signed second in the same area', () => {
  const g = structuredClone(newGame({ players: 2 }).game)
  g.printedTreaty = undefined
  g.peaceTreaties = [
    { a: 'x', b: 'b', areaA: 'syria', areaB: 'egypt' },
    { a: 'b', b: 'y', areaA: 'egypt', areaB: 'persia' },
  ]
  g.areas.egypt.artefacts = [{ id: 'peaceTreaty', empireId: 'b' }]
  expect(treatyOf(g, 'egypt', 'b')?.other).toBe('y')
  expect(unmarkedTreaties(g).map((s) => [s.empire, s.other])).toEqual([['b', 'x'], ['y', 'b']])
})
