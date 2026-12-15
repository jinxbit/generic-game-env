// Every card shows its artefact (view/ArtefactBadge.tsx), and Civilise's
// card stage offers only the artefacts the rules would take now, each on only
// the empires it could go on (view/table/CivilisePlanner.tsx ArtefactPicker).

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { ARTEFACT_BY_ID, ARTEFACTS } from '../data/artefacts.ts'
import { cardById } from '../data/cards/index.ts'
import { landAreasOf } from '../engine/query.ts'
import { contextFor, type GameState } from '../rules.ts'
import { arrange, newGame, play, rejection } from '../testing.ts'
import type { PlayerId } from '../types.ts'
import { ArtefactBadge, ArtefactEffect, artefactEffect } from '../view/ArtefactBadge.tsx'
import { GameView } from '../view/GameView.tsx'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

afterEach(cleanup)
if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

/** A bot game played until a player is at the card stage of Civilise on an empire. */
function civiliseMoment(): GameState {
  let s = newGame({ players: 3, seed: 3, options: { endAfterTurn: 5 } })
  for (let i = 0; i < 3000 && s.status === 'active'; i++) {
    const st = s.game.step
    if (st.kind === 'civilise' && st.stage === 0 && st.empireId && !st.drawnLeader) return s
    s = play(s, simplestMove(s, 3), 3000 + i)
  }
  throw new Error('no Civilise came up')
}

/** Whether the rules take the card's artefact on some empire (in some area) now. */
function playable(s: GameState, me: PlayerId, cardId: number): boolean {
  const ctx = contextFor(s, null)
  return Object.values(s.game.empires).some((e) =>
    [undefined, ...landAreasOf(ctx, e.id)].some((area) => !rejection(s, { type: 'CIVILISE', playerId: me, parts: [{ type: 'PLAY_ARTEFACT', cardId, empireId: e.id, ...(area ? { area } : {}) }], end: false })),
  )
}

describe('artefacts on cards', () => {
  it('Civilise offers only the artefacts that can be played, and every hand card shows its artefact', () => {
    let s = civiliseMoment()
    const st = s.game.step
    if (st.kind !== 'civilise') throw new Error('not civilising')
    const me = st.player
    // Pantheism (any age) and Social Media (age 7, needs Computing and Satellites).
    s = arrange(s, (g) => {
      g.players[me].hand = [9, 61]
    })
    expect(playable(s, me, 9)).toBe(true)
    expect(playable(s, me, 61)).toBe(false)
    const { container } = render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={() => {}} platform={platform} />)
    const offered = within(screen.getByRole('group', { name: 'Artefacts you can play' })).getAllByRole('button')
    expect(offered.map((b) => b.querySelector('[data-artefact]')?.getAttribute('data-artefact'))).toEqual(['pantheism'])
    // The hand (its own panel, a tab of the left dock) shows both cards' artefacts, Social Media included.
    fireEvent.click(screen.getByRole('tab', { name: 'Hand' }))
    const shown = new Set([...container.querySelectorAll('[data-artefact]')].map((x) => x.getAttribute('data-artefact')))
    expect(shown).toContain(cardById(61).artefact)
    expect(shown).toContain(ARTEFACT_BY_ID.pantheism.id)
    // Each shows the ages it may be played in.
    const badge = (id: string) => [...container.querySelectorAll(`[data-artefact="${id}"]`)].map((x) => x.textContent)
    expect(badge('socialMedia')).toContain(`${ARTEFACT_BY_ID.socialMedia.name}age 7`)
    expect(badge('pantheism')).toContain(`${ARTEFACT_BY_ID.pantheism.name}any age`)
    // Picking it offers only the empires the rules take it on.
    fireEvent.click(offered[0])
    const ctx = contextFor(s, null)
    for (const e of Object.values(s.game.empires)) {
      const ok = [undefined, ...landAreasOf(ctx, e.id)].some((area) => !rejection(s, { type: 'CIVILISE', playerId: me, parts: [{ type: 'PLAY_ARTEFACT', cardId: 9, empireId: e.id, ...(area ? { area } : {}) }], end: false }))
      const button = screen.queryAllByRole('button').find((b) => b.textContent === e.name && b.parentElement?.textContent?.startsWith('on'))
      expect(Boolean(button), e.name).toBe(ok)
    }
  }, 60000)
})

describe('what an artefact does', () => {
  it('every artefact says what it does, on hover and under the badge', () => {
    for (const a of ARTEFACTS) expect(artefactEffect(a), a.id).toBeTruthy()
    const { container } = render(
      <div>
        <ArtefactBadge id="greatWall" />
        <ArtefactEffect id="greatWall" />
        <ArtefactEffect id="colossus" />
      </div>,
    )
    expect(container.querySelector('[data-artefact="greatWall"]')?.getAttribute('title')).toContain(ARTEFACT_BY_ID.greatWall.effect)
    expect(container.querySelector('[data-artefact-effect="greatWall"]')?.textContent).toBe(ARTEFACT_BY_ID.greatWall.effect)
    expect(container.querySelector('[data-artefact-effect="colossus"]')?.textContent).toContain('ships glory icon')
  })
})
