// The Reference panel (view/table/Reference.tsx; Lior, 26 Dec 2026): every
// government, religion and other artefact, with who has it now.

import type { PlatformSlots } from '@game-platform/sdk/ui'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { ARTEFACTS } from '../data/artefacts.ts'
import { areasOf } from '../engine/query.ts'
import { contextFor, type GameState } from '../rules.ts'
import { arrange, newGame, play, simplestMove } from '../testing.ts'
import { GameView } from '../view/GameView.tsx'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }
if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}
afterEach(() => {
  cleanup()
  localStorage.clear()
})

/** The Reference open in a game where one empire, at level 24, is a Buddhist Democracy with a Forum, and Renaissance's marker is at 24. */
function open(artefactEffects = true) {
  let s: GameState = newGame({ players: 3, options: { artefactEffects } })
  const holder = () => Object.values(s.game.empires).find((e) => areasOf(contextFor(s, null), e.id).length > 0)
  for (let i = 0; i < 600 && !holder(); i++) s = play(s, simplestMove(s, 1), i)
  const { id, name } = holder()!
  s = arrange(s, (g) => {
    g.empires[id].level = 24
    g.empires[id].cardArtefacts = ['buddhism', 'democracy']
    g.blueMarkers = { renaissance: 24 }
    g.areas[areasOf(contextFor(s, null), id)[0]].artefacts = [{ id: 'forum', empireId: id }]
  })
  render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={s.players[0].id} submitting={false} onAction={() => {}} platform={platform} />)
  fireEvent.click(screen.getByRole('tab', { name: 'Reference' }))
  return { name, sections: within(screen.getByRole('group', { name: 'Reference sections' })) }
}
const list = (title: string) => within(screen.getByRole('list', { name: `${title} list` }))

describe('the Reference', () => {
  it('has every artefact in one of its sections, with what it does and who has it', () => {
    const { name, sections } = open()
    const seen: string[] = []
    const entries = (button: string, title: string) => {
      fireEvent.click(sections.getByRole('button', { name: button }))
      seen.push(...list(title).getAllByRole('listitem').map((x) => x.getAttribute('aria-label')!))
      return list(title)
    }
    const democracy = entries('Governments', 'Governments').getByRole('listitem', { name: 'Democracy' })
    expect(democracy).toHaveTextContent('ages 2–7')
    expect(democracy).toHaveTextContent('Two Democracies trading')
    expect(democracy).toHaveTextContent(`Now:${name}`)
    const religions = entries('Religions', 'Religions')
    expect(religions.getByRole('listitem', { name: 'Buddhism' })).toHaveTextContent(`Now:${name}`)
    expect(religions.getByRole('listitem', { name: 'Islam' })).not.toHaveTextContent('Now:')
    const forum = entries('Green', 'Green artefacts').getByRole('listitem', { name: 'Forum' })
    expect(forum).toHaveTextContent('none left')
    expect(forum).toHaveTextContent(`Now:${name}`)
    const renaissance = entries('Blue', 'Blue artefacts').getByRole('listitem', { name: 'Renaissance' })
    expect(renaissance).toHaveTextContent('Leads to Great University, Printing, Industrial Revolution, Universal suffrage.')
    expect(renaissance).toHaveTextContent('On the Progress track at level 24.')
    expect(renaissance).toHaveTextContent(`Now:${name}`)
    entries('Red, black', 'Red and black artefacts')
    expect(seen.sort()).toEqual(ARTEFACTS.map((a) => a.name).sort())
  })

  it('searches every section, by name and by effect', () => {
    open()
    const search = screen.getByRole('searchbox', { name: 'Search the reference' })
    fireEvent.change(search, { target: { value: 'trade number' } })
    expect(list('Religions').getAllByRole('listitem').map((x) => x.getAttribute('aria-label'))).toEqual(['Confucianism'])
    expect(list('Blue artefacts').getByRole('listitem', { name: 'Printing' })).toBeTruthy()
    fireEvent.change(search, { target: { value: 'zeppelin' } })
    expect(screen.getByText('Nothing matches “zeppelin”.')).toBeTruthy()
  })

  it('says that artefacts only give glory without option 16, and leaves their effects out', () => {
    const { sections } = open(false)
    expect(screen.getByText(/without artefact effects/)).toBeTruthy()
    expect(list('Governments').getByRole('listitem', { name: 'Democracy' })).not.toHaveTextContent('Two Democracies')
    fireEvent.click(sections.getByRole('button', { name: 'Red, black' }))
    expect(list('Red and black artefacts').queryByRole('listitem', { name: 'General AI' })).toBeNull()
  })
})
