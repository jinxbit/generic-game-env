// A card whose artefact has no counter left (08.015) says so wherever the card
// is shown (Lior, 25 Dec 2026; ../view/ArtefactBadge.tsx `ctx`): on the hand's
// cards, in an opened card and in the card pop-up. An artefact in play doesn't.

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ALL_CARDS } from '../data/cards/index.ts'
import { contextFor, type GameState } from '../rules.ts'
import { newGame } from '../testing.ts'
import { ArtefactBadge, noCounterLeft } from '../view/ArtefactBadge.tsx'
import { GameView } from '../view/GameView.tsx'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}
Element.prototype.scrollIntoView ??= () => {}

let wide = 0
beforeEach(() => {
  localStorage.clear()
  wide = window.innerWidth
})
afterEach(() => {
  cleanup()
  window.innerWidth = wide
})

const cardWith = (artefact: string) => ALL_CARDS.find((c) => c.artefact === artefact)!

/** Forum and Irrigation in hand; the only Forum counter is in Egypt, one Irrigation of four too. */
function spentForum(): GameState {
  const s = newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'] } })
  const me = s.players[0].id
  // A step that asks nothing of the hand, so a tap opens a card.
  s.game.step = { kind: 'markers', waiting: [me] } as typeof s.game.step
  s.game.players[me].hand = [cardWith('forum').id, cardWith('irrigation').id]
  s.game.areas.egypt.artefacts.push({ id: 'forum', empireId: 'x' }, { id: 'irrigation', empireId: 'x' })
  return s
}

function openHand(s: GameState) {
  render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={s.players[0].id} submitting={false} onAction={() => {}} platform={platform} />)
  if (!screen.queryByRole('tab', { name: 'Hand' })) fireEvent.click(screen.getByRole('button', { name: /Open the orders/ }))
  fireEvent.click(screen.getByRole('tab', { name: 'Hand' }))
  const hand = screen.getByLabelText('Your hand')
  return (artefact: string) => within(hand).getAllByRole('button').find((b) => b.querySelector(`[data-artefact="${artefact}"]`))!
}

describe('a card whose artefact has no counter left', () => {
  it('is marked on the phone’s hand, and says where the counter is when opened', () => {
    window.innerWidth = 390
    const row = openHand(spentForum())
    expect(row('forum').textContent).toContain('none left')
    expect(row('forum').getAttribute('aria-label')).toContain('Forum (no counter left)')
    expect(row('irrigation').textContent).not.toContain('none left')
    const forum = row('forum')
    fireEvent.click(forum)
    expect(forum.parentElement!.textContent).toMatch(/No counter left, so it can’t be played: The only Forum marker is in play, in .*Egypt/)
  })

  it('is marked in the card pop-up too', () => {
    const row = openHand(spentForum())
    fireEvent.mouseMove(row('forum'))
    expect(screen.getByRole('tooltip', { name: `${cardWith('forum').empire.name} card` }).textContent).toContain('No counter left')
    fireEvent.mouseMove(row('irrigation'))
    const other = screen.getByRole('tooltip', { name: `${cardWith('irrigation').empire.name} card` }).textContent
    expect(other).not.toContain('No counter left')
    expect(other).toContain('4 counters in the game')
  })

  it('is not marked for an artefact in play, nor for governments and religions, which don’t run out', () => {
    const s = spentForum()
    const ctx = contextFor(s, null)
    expect(noCounterLeft(ctx, 'forum')).toContain('08.015')
    const { container } = render(<ArtefactBadge id="forum" />)
    expect(container.textContent).not.toContain('none left')
    for (let i = 0; i < 9; i++) s.game.areas.egypt.artefacts.push({ id: 'pantheism', empireId: 'x' })
    expect(noCounterLeft(contextFor(s, null), 'pantheism')).toBeNull()
  })
})
