// Which blue artefacts an empire has, on its card and in its tooltip
// (view/table/BlueArtefacts.tsx; Lior, 25 Dec 2026): its own counters on the
// map, and those it has by being at or past their marker on the Progress track.

import type { PlatformSlots } from '@game-platform/sdk/ui'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { areasOf } from '../engine/query.ts'
import { contextFor, type GameState } from '../rules.ts'
import { arrange, newGame, play, simplestMove } from '../testing.ts'
import { GameView } from '../view/GameView.tsx'
import { blueArtefactsOf } from '../view/table/BlueArtefacts.tsx'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }
if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}
afterEach(cleanup)

/** An empire at level 24 with a Forum and Universal suffrage of its own; Renaissance's marker is at 24 and Printing's at 25. */
function moment(artefactEffects = true) {
  let s: GameState = newGame({ players: 3, options: { artefactEffects } })
  const holder = () => Object.values(s.game.empires).find((e) => areasOf(contextFor(s, null), e.id).length > 0)
  for (let i = 0; i < 600 && !holder(); i++) s = play(s, simplestMove(s, 1), i)
  const { id } = holder()!
  const area = areasOf(contextFor(s, null), id)[0]
  s = arrange(s, (g) => {
    g.empires[id].level = 24
    g.blueMarkers = { renaissance: 24, printing: 25, universalSuffrage: 30 }
    g.areas[area].artefacts = [{ id: 'forum', empireId: id }, { id: 'universalSuffrage', empireId: id }]
  })
  return { s, e: s.game.empires[id], area, areaName: s.game.map.areas.find((a) => a.id === area)!.name }
}

describe('the blue artefacts an empire has', () => {
  it('are its own counters and those whose marker it has reached on the Progress track', () => {
    const { s, e, area } = moment()
    expect(blueArtefactsOf(contextFor(s, null), e)).toEqual([
      { id: 'renaissance', areas: [], level: 24 },
      { id: 'universalSuffrage', areas: [area], level: 30 },
    ])
  })

  it('are only its own counters without option 16, where the track gives nothing', () => {
    const { s, e } = moment(false)
    expect(blueArtefactsOf(contextFor(s, null), e).map((x) => x.id)).toEqual(['universalSuffrage'])
  })

  it('show on the empire card and in its tooltip, apart from its other artefacts', () => {
    const { s, e, areaName } = moment()
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={e.owner} submitting={false} onAction={() => {}} platform={platform} />)
    const text = `Blue artefacts:Renaissance(track, level 24)Universal suffragein ${areaName}`
    const line = screen.getAllByLabelText('Blue artefacts').find((x) => x.textContent === text)!
    const card = line.parentElement!
    expect(within(card).getByLabelText('Artefacts').textContent).toContain('Forum')
    expect(within(card).getByLabelText('Artefacts').textContent).not.toContain('Universal suffrage')
    fireEvent.mouseMove(within(card).getByText('Trade', { selector: 'span' }), { clientX: 50, clientY: 50 })
    expect(within(screen.getByRole('tooltip', { name: `${e.name} empire` })).getByLabelText('Blue artefacts').textContent).toBe(text)
  })
})
