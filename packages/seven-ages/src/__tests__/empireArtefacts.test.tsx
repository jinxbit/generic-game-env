// The artefacts an empire has, on its card and in its tooltip
// (view/table/ArtefactLine.tsx; Lior, 25 Dec 2026): its own markers on the
// map, and those it has by being at or past their marker on the Progress track.

import type { PlatformSlots } from '@game-platform/sdk/ui'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { areasOf } from '../engine/query.ts'
import { contextFor, type GameState } from '../rules.ts'
import { arrange, newGame, play, simplestMove } from '../testing.ts'
import { GameView } from '../view/GameView.tsx'
import { empireArtefacts } from '../view/table/ArtefactLine.tsx'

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

describe('the artefacts an empire has', () => {
  it('are its own markers and the blue ones whose marker it has reached on the Progress track', () => {
    const { s, e, area } = moment()
    expect(empireArtefacts(contextFor(s, null), e)).toEqual([
      { id: 'forum', area },
      { id: 'universalSuffrage', area },
      { id: 'renaissance', level: 24 },
    ])
  })

  it('are only its own markers without option 16, where the track gives nothing', () => {
    const { s, e } = moment(false)
    expect(empireArtefacts(contextFor(s, null), e).map((x) => x.id)).toEqual(['forum', 'universalSuffrage'])
  })

  it('show on the empire card and in its tooltip, in one list', () => {
    const { s, e, areaName } = moment()
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={e.owner} submitting={false} onAction={() => {}} platform={platform} />)
    const text = `Artefacts:Forumany agein ${areaName}Universal suffrageages 5–7in ${areaName}Renaissanceages 4–7(track, level 24)`
    const line = screen.getAllByLabelText('Artefacts').find((x) => x.textContent === text)!
    const card = line.parentElement!
    fireEvent.mouseMove(within(card).getByText('Trade', { selector: 'span' }), { clientX: 50, clientY: 50 })
    expect(within(screen.getByRole('tooltip', { name: `${e.name} empire` })).getByLabelText('Artefacts').textContent).toBe(text)
  })
})
