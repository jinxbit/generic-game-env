// Every card shows its artefact (view/ArtefactBadge.tsx), and Civilise's
// card stage offers only the artefacts the rules would take now, each on only
// the empires it could go on (view/table/CivilisePlanner.tsx ArtefactPicker).

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { ARTEFACT_BY_ID, ARTEFACTS } from '../data/artefacts.ts'
import { ALL_CARDS, cardById } from '../data/cards/index.ts'
import { landAreasOf } from '../engine/query.ts'
import { contextFor, type GameState } from '../rules.ts'
import { cardOf } from '../playedCard.ts'
import { arrange, newGame, play, rejection } from '../testing.ts'
import type { PlayerId } from '../types.ts'
import { ArtefactBadge, ArtefactEffect, artefactEffect } from '../view/ArtefactBadge.tsx'
import { GameView } from '../view/GameView.tsx'
import { blockedReasons } from '../view/table/CivilisePlanner.tsx'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

afterEach(cleanup)
if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

/** A bot game played until a player is at the card stage of Civilise on an empire, the others with at least `others` empires. */
function civiliseMoment(others = 0): GameState {
  let s = newGame({ players: 3, seed: 3, options: { endAfterTurn: 5 } })
  for (let i = 0; i < 3000 && s.status === 'active'; i++) {
    const st = s.game.step
    if (st.kind === 'civilise' && st.stage === 0 && st.empireId && !st.drawnLeader && Object.values(s.game.empires).filter((e) => e.owner !== st.player).length >= others) return s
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
  it('a black artefact has a light line round its diamond, so it shows on the dark panels', () => {
    const line = (id: string) => render(<ArtefactBadge id={id} />).container.querySelector('path')!.getAttribute('stroke')
    expect(line('generalAI')).toBe('#e5e7eb')
    expect(line('internet')).toBe('#e5e7eb')
    expect(line('capitalism')).toBe('#0b0f17')
  })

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
    // Picking it offers the empires the rules take it on; the others are shown but can't be pressed.
    fireEvent.click(offered[0])
    const ctx = contextFor(s, null)
    const onWhich = within(screen.getByRole('group', { name: /^On which empire\?/ }))
    for (const e of Object.values(s.game.empires)) {
      const ok = [undefined, ...landAreasOf(ctx, e.id)].some((area) => !rejection(s, { type: 'CIVILISE', playerId: me, parts: [{ type: 'PLAY_ARTEFACT', cardId: 9, empireId: e.id, ...(area ? { area } : {}) }], end: false }))
      const button = onWhich.queryAllByRole('button', { hidden: true }).find((b) => b.textContent === e.name)
      expect(button?.getAttribute('aria-disabled') !== 'true', e.name).toBe(ok)
      const row = onWhich.getByRole('group', { hidden: true, name: e.owner === me ? 'Your empires' : 'Other players’ empires' })
      expect(row.contains(button!), e.name).toBe(true)
      // Pantheism is a good thing to have: the other players' empires are folded away.
      expect(button!.closest('details') !== null, e.name).toBe(e.owner !== me)
    }
    expect(screen.getByText(/^Other players’ empires · /).closest('details')!.open).toBe(false)
  }, 60000)

  // Lior, 2 Jan 2027: "It should be clear which card is played", in both the events and the artefacts.
  it('each artefact names its card and opens its pop-up, before and after it is picked', () => {
    let s = civiliseMoment()
    const st = s.game.step
    if (st.kind !== 'civilise') throw new Error('not civilising')
    const me = st.player
    s = arrange(s, (g) => {
      g.players[me].hand = [9]
    })
    const { container } = render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={() => {}} platform={platform} />)
    const popup = `${cardById(9).empire.name} card`
    const button = within(screen.getByRole('group', { name: 'Artefacts you can play' })).getByRole('button', { name: `Pantheism (the ${cardOf(9)})` })
    expect(button.textContent).toContain(cardOf(9))
    fireEvent.mouseMove(button)
    expect(screen.getByRole('tooltip', { name: popup })).toBeTruthy()
    fireEvent.mouseLeave(button)
    expect(screen.queryByRole('tooltip', { name: popup })).toBeNull()
    fireEvent.click(button)
    const answer = container.querySelector('[data-pick-step="1"][data-answered] [data-artefact]')!
    expect(answer.parentElement!.textContent).toContain(cardOf(9))
    fireEvent.mouseMove(answer)
    expect(screen.getByRole('tooltip', { name: popup })).toBeTruthy()
  }, 60000)

  // Lior, 24 Dec 2026: the Shogun were just missing from Paved roads' empires, with nothing saying why.
  it('an empire that can’t take the artefact is greyed, and a tap says why', () => {
    let s = civiliseMoment()
    const st = s.game.step
    if (st.kind !== 'civilise' || !st.empireId) throw new Error('not civilising')
    const me = st.player
    const dark = st.empireId
    const other = Object.values(s.game.empires).find((e) => e.id !== dark)!
    // Paved roads (blue, ages 2-7): the acting empire in a Dark age with no leader, another in age 3.
    const cardId = ALL_CARDS.find((c) => c.artefact === 'pavedRoads')!.id
    s = arrange(s, (g) => {
      g.players[me].hand = [cardId]
      g.empires[dark].level = 13
      g.empires[other.id].level = 10
      g.leaders = {}
      for (const a of Object.values(g.areas)) a.artefacts = []
    })
    s = { ...s, options: { ...s.options, artefactEffects: true, takeThat: 'off' } }
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={() => {}} platform={platform} />)
    fireEvent.click(within(screen.getByRole('group', { name: 'Artefacts you can play' })).getByRole('button'))
    const step = within(screen.getByRole('group', { name: /^On which empire\?/ }))
    expect(step.getByRole('button', { hidden: true, name: other.name }).getAttribute('aria-disabled')).toBeNull()
    const button = step.getByRole('button', { name: s.game.empires[dark].name })
    expect(button.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(button)
    const why = screen.getByRole('tooltip', { name: `Why not ${s.game.empires[dark].name}` })
    expect(why.textContent).toContain('In a Dark age a blue artefact needs a Scientist')
    // The tap picked nothing, and the next press anywhere closes the pop-up.
    expect(screen.getByRole('group', { name: /^On which empire\?/ })).toBeTruthy()
    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('tooltip', { name: /^Why not/ })).toBeNull()
  }, 60000)

  it('a red artefact is offered on the other players’ empires, the player’s own folded', () => {
    let s = civiliseMoment()
    const st = s.game.step
    if (st.kind !== 'civilise' || !st.empireId) throw new Error('not civilising')
    const me = st.player
    const red = ALL_CARDS.find((c) => ARTEFACT_BY_ID[c.artefact]?.id === 'heresy')!
    expect(ARTEFACT_BY_ID[red.artefact].colour).toBe('red')
    s = arrange(s, (g) => {
      g.players[me].hand = [red.id]
      for (const e of Object.values(g.empires)) e.cardArtefacts = ['pantheism']
    })
    s = { ...s, options: { ...s.options, takeThat: 'off' } }
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={() => {}} platform={platform} />)
    fireEvent.click(within(screen.getByRole('group', { name: 'Artefacts you can play' })).getByRole('button'))
    expect(screen.getByText(/^Your empires · /).closest('details')!.open).toBe(false)
    expect(screen.getByRole('group', { name: 'Other players’ empires' }).closest('details')).toBeNull()
  }, 60000)

  // Lior, 30 Dec 2026: a Heresy costs every empire of the faith, so the choice is by religion.
  it('Heresy lists the empires by religion, naming the player’s own of the same faith', () => {
    let s = civiliseMoment(3)
    const st = s.game.step
    if (st.kind !== 'civilise' || !st.empireId) throw new Error('not civilising')
    const me = st.player
    const mine = s.game.empires[st.empireId]
    const others = Object.values(s.game.empires).filter((e) => e.owner !== me)
    const faith = (i: number) => ['pantheism', 'buddhism', null][Math.min(i, 2)]
    s = arrange(s, (g) => {
      g.players[me].hand = [ALL_CARDS.find((c) => c.artefact === 'heresy')!.id]
      for (const e of Object.values(g.empires)) e.cardArtefacts = []
      g.empires[mine.id].cardArtefacts = ['pantheism']
      others.forEach((e, i) => (g.empires[e.id].cardArtefacts = faith(i) ? [faith(i)!] : []))
    })
    s = { ...s, options: { ...s.options, artefactEffects: true, takeThat: 'off' } }
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={() => {}} platform={platform} />)
    fireEvent.click(within(screen.getByRole('group', { name: 'Artefacts you can play' })).getByRole('button'))
    const theirs = within(screen.getByRole('group', { name: 'Other players’ empires' }))
    expect(theirs.getAllByRole('group').map((x) => x.getAttribute('aria-label'))).toEqual(['Buddhism', 'Pantheism', 'No religion'])
    const row = (name: string) => theirs.getByRole('group', { name })
    expect(within(row('Pantheism')).getAllByRole('button').map((b) => b.textContent)).toEqual([others[0].name])
    expect(within(row('Buddhism')).getAllByRole('button').map((b) => b.textContent)).toEqual([others[1].name])
    expect(within(row('No religion')).getAllByRole('button').every((b) => b.getAttribute('aria-disabled') === 'true')).toBe(true)
    expect(row('Pantheism').textContent).toContain(`also your ${mine.name}`)
    expect(row('Buddhism').textContent).not.toContain('also')
  }, 60000)

  it('reasons that differ by area name the areas', () => {
    const name = (a: string) => a.toUpperCase()
    expect(blockedReasons([{ area: 'a', why: 'Dark.' }, { area: 'b', why: 'Dark.' }], name)).toEqual(['Dark.'])
    expect(blockedReasons([{ area: 'a', why: 'A has one.' }, { area: 'b', why: 'Dark.' }, { area: 'c', why: 'Dark.' }], name)).toEqual(['B, C: Dark.', 'A has one.'])
  })

  // Players missed the area row: it was one more row of look-alike buttons under the empire row.
  it('an artefact for the map is picked in numbered steps, the area last, and the areas are lit on the map', () => {
    let s = civiliseMoment()
    const st = s.game.step
    if (st.kind !== 'civilise' || !st.empireId) throw new Error('not civilising')
    const me = st.player
    const e = s.game.empires[st.empireId]
    const ctx = contextFor(s, null)
    const [a, b] = landAreasOf(ctx, e.id)
    // The Forum (any age): only on an undisordered area with a city — give one of the empire's areas a city.
    s = arrange(s, (g) => {
      g.players[me].hand = [1069]
      for (const x of landAreasOf(ctx, e.id)) g.areas[x].city = 0
      g.areas[a].city = 1
      g.areas[a].disordered = false
    })
    const takes = (area: string) => !rejection(s, { type: 'CIVILISE', playerId: me, parts: [{ type: 'PLAY_ARTEFACT', cardId: 1069, empireId: e.id, area }], end: false })
    expect(takes(a)).toBe(true)
    if (b) expect(takes(b)).toBe(false)
    const { container } = render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={() => {}} platform={platform} />)
    fireEvent.click(within(screen.getByRole('group', { name: 'Artefacts you can play' })).getByRole('button'))
    // Step 1 folds to its answer; step 2 asks for the empire.
    expect(container.querySelector('[data-pick-step="1"][data-answered]')?.textContent).toContain('Forum')
    fireEvent.click(within(screen.getByRole('group', { name: /^On which empire\?/ })).getByRole('button', { name: e.name }))
    expect(container.querySelector('[data-pick-step="2"][data-answered]')?.textContent).toContain(e.name)
    // Step 3: its own question, only the areas the rules take, and the map lights them.
    const step3 = within(screen.getByRole('group', { name: `Forum: in which ${e.name} area?` }))
    const areaName = (x: string) => s.game.map.areas.find((m) => m.id === x)!.name
    expect(step3.getAllByRole('button', { name: /^(?!Highlight on the map)/ }).map((x) => x.textContent)).toEqual([areaName(a)])
    // The standard area button (Lior, 26 Dec 2026): the holder's colour and the terrain; the question names the artefact.
    const place = step3.getByRole('button', { name: /^(?!Highlight on the map)/ })
    expect(place.getAttribute('aria-label')).toMatch(new RegExp(`^Forum in ${areaName(a)}, held by `))
    expect(place.style.background).not.toBe('')
    expect(place.querySelector('[data-terrain]')).not.toBeNull()
    expect(screen.getAllByText('+ Forum').length).toBeGreaterThan(0)
    // Picking the area adds it to the plan, and the picker starts over.
    fireEvent.click(step3.getByRole('button', { name: /^(?!Highlight on the map)/ }))
    expect(screen.queryByRole('group', { name: `Forum: in which ${e.name} area?` })).toBeNull()
    expect(screen.getAllByText(new RegExp(`Play Forum \\(.* card\\) on ${e.name} in ${areaName(a)}`)).length).toBeGreaterThan(0)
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
