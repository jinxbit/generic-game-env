// Card choices and events from the Orders panel, without the hand tray:
// the hand as buttons in every step that asks for cards (in step with the
// tray), Destiny events, and Civilise events with the targets the rules
// accept — and a Civilise plan that survives an event played meanwhile.

import { eventOnCard } from '../playedCard.ts'
import { CASES, buildCase } from '../../ux/playtestCases.ts'
import { act, cleanup, fireEvent, render, renderHook, screen, within } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it } from 'vitest'
import { areasOf } from '../engine/query.ts'
import { startAge } from '../engine/start.ts'
import { CE_ID_BASE } from '../data/cards/ce/index.ts'
import { ARTEFACT_BY_ID } from '../data/artefacts.ts'
import { ALL_CARDS, cardById } from '../data/cards/index.ts'
import { contextFor, type GameState } from '../rules.ts'
import { arrange, newGame, play, simplestMove } from '../testing.ts'
import type { CivilisePart, GameAction } from '../types.ts'
import { groupAreasByContinent } from '../view/areaGroups.ts'
import { EVENT_CHOICE_SIDE, EVENT_TARGET_SIDE } from '../view/eventSides.ts'
import { eventTargets, infiltrated } from '../view/eventTargets.ts'
import { GameView } from '../view/GameView.tsx'
import { problem } from '../view/probe.ts'
import { useCivilisePlan } from '../view/table/useCivilisePlan.ts'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }
// Sample cards: their events have effects (data/cards/sample.ts).
const GOLD_MINE = 2 // civilise, needs an empire
const PLAGUE = 4 // civilise, needs an area of an empire
const KISMET = 7 // destiny, no target

afterEach(cleanup)

// jsdom has no ResizeObserver; the resizable docks need one.
if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

function until(kind: 'destiny' | 'civilise'): GameState {
  let s = newGame({ players: 2 })
  for (let i = 0; i < 3000 && s.status === 'active'; i++) {
    const st = s.game.step
    if (st.kind === kind && (kind !== 'civilise' || (st.kind === 'civilise' && st.empireId && !st.drawnLeader))) return s
    s = play(s, simplestMove(s, 1), i)
  }
  throw new Error(`no ${kind} reached`)
}

const withHand = (s: GameState, me: string, cards: number[]) =>
  arrange(s, (g) => {
    g.players[me].hand = [...g.players[me].hand.filter((c) => !cards.includes(c as number)), ...cards]
    g.cardIds = [...new Set([...g.cardIds, ...cards])]
  })

const view = (s: GameState, me: string, sent: GameAction[]) => <GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={(a) => sent.push(a)} platform={platform} />

describe('cards from the Orders panel', () => {
  it('Destiny: the hand as buttons, picked as in the tray, and a Destiny event played from a button', () => {
    let s = until('destiny')
    const st = s.game.step
    if (st.kind !== 'destiny') throw new Error('not Destiny')
    const me = st.player
    s = withHand(s, me, [KISMET])
    const sent: GameAction[] = []
    render(view(s, me, sent))
    const box = screen.getByRole('group', { name: 'Cards to discard' })
    const hand = s.game.players[me].hand.filter(Boolean)
    expect(within(box).getAllByRole('button', { pressed: false })).toHaveLength(hand.length)
    const first = within(box).getAllByRole('button')[0]
    fireEvent.click(first)
    expect(first.getAttribute('aria-pressed')).toBe('true')
    // No details panel opens in the planner (the tooltip has them); the hand (its own panel, a tab of the left dock) shows the same pick.
    expect(screen.queryByLabelText(/^About /)).toBeNull()
    fireEvent.click(screen.getByRole('tab', { name: 'Hand' }))
    expect(within(screen.getByLabelText('Your hand')).getAllByRole('button', { pressed: true })).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Discard 1 and draw' })).toBeEnabled()
    // Hovering a card shows the whole card, here and in the tray.
    const card = cardById(hand.filter((c): c is number => Boolean(c)).sort((a, b) => Math.min(...cardById(a).empire.ages) - Math.min(...cardById(b).empire.ages) || a - b)[0])
    fireEvent.mouseMove(first, { clientX: 10, clientY: 10 })
    const tip = screen.getByRole('tooltip', { name: `${card.empire.name} card` })
    expect(tip.textContent).toContain(card.event.text.slice(0, 20))
    fireEvent.mouseLeave(first)
    expect(screen.queryByRole('tooltip', { name: `${card.empire.name} card` })).toBeNull()
    // Kismet needs no target: one click to choose it, one to play it.
    const events = screen.getByRole('group', { name: 'Play an event' })
    fireEvent.click(within(events).getByRole('button', { name: /^Kismet!/ }))
    fireEvent.click(within(events).getByRole('button', { name: 'Play Kismet!' }))
    expect(sent.at(-1)).toMatchObject({ type: 'PLAY_EVENT', cardId: KISMET })
    expect(sent.at(-1)).not.toHaveProperty('target')
  }, 30000)

  it('Kismet: the card drawn is the standard card, with its pop-up, beside keep and discard', () => {
    const s = arrange(until('destiny'), (g) => {
      if (g.step.kind === 'destiny') g.step.kismet = { card: GOLD_MINE, want: 2, left: 2 }
    })
    const st = s.game.step
    if (st.kind !== 'destiny') throw new Error('not Destiny')
    const sent: GameAction[] = []
    render(view(s, st.player, sent))
    expect(screen.queryByText('Pick the cards to discard')).toBeNull()
    const card = cardById(GOLD_MINE)
    const shown = screen.getByRole('group', { name: new RegExp(`^${card.empire.name}, value ${card.value}, .*: ${card.event.name}$`) })
    fireEvent.mouseMove(shown, { clientX: 10, clientY: 10 })
    expect(screen.getByRole('tooltip', { name: `${card.empire.name} card` }).textContent).toContain(card.event.text.slice(0, 20))
    fireEvent.mouseLeave(shown)
    fireEvent.click(screen.getByRole('button', { name: 'Keep it' }))
    expect(sent.at(-1)).toMatchObject({ type: 'KISMET', keep: true })
    fireEvent.click(screen.getByRole('button', { name: 'Discard it and draw another' }))
    expect(sent.at(-1)).toMatchObject({ type: 'KISMET', keep: false })
  }, 30000)

  it('Civilise: events offer exactly the targets the rules accept', () => {
    let s = until('civilise')
    const st = s.game.step
    if (st.kind !== 'civilise') throw new Error('not Civilise')
    const me = st.player
    s = withHand(s, me, [GOLD_MINE, PLAGUE])
    const gold = eventTargets(s, me, GOLD_MINE)
    expect(gold.free).toBe(false)
    expect(gold.empires.sort()).toEqual(Object.keys(s.game.empires).filter((e) => !problem(s, { type: 'PLAY_EVENT', playerId: me, cardId: GOLD_MINE, target: e })).sort())
    expect(gold.empires.length).toBeGreaterThan(0)
    expect(gold.areas).toEqual([])
    const plague = eventTargets(s, me, PLAGUE)
    const held = [...new Set(Object.keys(s.game.empires).flatMap((e) => areasOf(contextFor(s, null), e)))].filter((a) => s.game.map.areas.find((m) => m.id === a)?.kind === 'land')
    expect(plague.areas.sort()).toEqual(held.sort())
    expect(plague.empires).toEqual([])
    // In the planner: Gold mine, then an empire.
    const sent: GameAction[] = []
    render(view(s, me, sent))
    // The events section is open from the start: no click needed.
    const events = screen.getByRole('group', { name: 'Play an event' })
    fireEvent.click(within(events).getByRole('button', { name: 'Gold mine (the Sumerians card)' }))
    const targets = within(events).getAllByRole('button', { name: /^Play Gold mine on / })
    expect(targets).toHaveLength(gold.empires.length)
    fireEvent.click(targets[0])
    // The sample Gold mine picks a card, so it can't be previewed: it goes with the plan so far.
    const sentPlan = sent.at(-1) as { type: string; end: boolean; parts: { type: string; cardId?: number; target?: string }[] }
    expect(sentPlan).toMatchObject({ type: 'CIVILISE', end: false })
    expect(sentPlan.parts.at(-1)).toMatchObject({ type: 'PLAY_EVENT', cardId: GOLD_MINE })
    expect(gold.empires).toContain(sentPlan.parts.at(-1)!.target)
  }, 30000)

  it('Civilise: an event’s details open right under it, not under the whole list (Lior, 24 Dec 2026)', () => {
    let s = until('civilise')
    const st = s.game.step
    if (st.kind !== 'civilise') throw new Error('not Civilise')
    s = withHand(s, st.player, [GOLD_MINE, PLAGUE])
    render(view(s, st.player, []))
    const events = screen.getByRole('group', { name: 'Play an event' })
    for (const id of [GOLD_MINE, PLAGUE]) {
      const name = cardById(id).event.name
      const button = within(events).getByRole('button', { name: `${name} (the ${cardById(id).empire.name} card)` })
      fireEvent.click(button)
      const details = within(events).getAllByRole('group', { name: /: details$/ })
      expect(details).toHaveLength(1)
      expect(details[0]).toHaveAccessibleName(`${name}: details`)
      expect(details[0].previousElementSibling).toBe(button)
    }
  }, 30000)

  it('Civilise: an event’s areas can be picked from the map, filtered, and are grouped by continent when many (Lior, 19 Dec 2026)', () => {
    let s = until('civilise')
    const st = s.game.step
    if (st.kind !== 'civilise') throw new Error('not Civilise')
    const me = st.player
    // Many areas to choose from: a unit of the empire in twenty more empty land areas.
    s = arrange(withHand(s, me, [PLAGUE]), (g) => {
      const u = Object.values(g.units).find((x) => x.empireId === st.empireId)!
      const taken = new Set(Object.values(g.units).map((x) => x.area))
      const empty = g.map.areas.filter((a) => a.kind === 'land' && !taken.has(a.id)).slice(0, 20)
      empty.forEach((a, i) => (g.units[`${u.id}-t${i}`] = { ...u, id: `${u.id}-t${i}`, area: a.id }))
    })
    const areas = eventTargets(s, me, PLAGUE).areas
    const sent: GameAction[] = []
    const { container } = render(view(s, me, sent))
    const events = screen.getByRole('group', { name: 'Play an event' })
    fireEvent.click(within(events).getByRole('button', { name: /^Plague/ }))
    const buttons = within(events).getAllByRole('button', { name: /^Play Plague on / })
    expect(buttons).toHaveLength(areas.length)
    const groups = groupAreasByContinent(s.game.map, areas, (a) => s.game.map.areas.find((m) => m.id === a)!.name)
    expect(groups!.length).toBeGreaterThan(1)
    // A filter box narrows the buttons.
    const first = groups![0].areas[0]
    const name = s.game.map.areas.find((m) => m.id === first)!.name
    const box = within(events).getByRole('textbox', { name: 'Filter areas' })
    fireEvent.change(box, { target: { value: name } })
    expect(within(events).getAllByRole('button', { name: /^Play Plague on / }).length).toBeLessThan(areas.length)
    // A click on one of its areas on the map plays it there.
    const target = areas[areas.length - 1]
    fireEvent.click(container.querySelector(`[data-area="${target}"]`)!)
    const plan = sent.at(-1) as { parts?: { type: string; cardId?: number; target?: string }[] } & { type: string; target?: string }
    const playIt = plan.parts ? plan.parts.at(-1) : plan
    expect(playIt).toMatchObject({ type: 'PLAY_EVENT', cardId: PLAGUE, target })
  }, 30000)

  it('Currency Crisis: an empire with its money, then the sum and what is left (Lior, 23 Dec 2026)', () => {
    let s = buildCase(CASES.find((c) => c.id === 'Q1')!).genesis
    const st = s.game.step
    if (st.kind !== 'flip') throw new Error('not a flip')
    const me = st.player
    s = play(s, { type: 'FLIP', playerId: me, markerId: s.game.markers.find((m) => m.owner === me && !m.flipped && (m.face === 'civilise' || m.face === 'wild'))!.id })
    for (let i = 0; i < 20 && (s.game.window || s.game.reaction); i++) s = play(s, simplestMove(s, i))
    const by = (name: string) => Object.values(s.game.empires).find((e) => e.name === name)!
    const eg = by('Pharaonic Egyptians')
    const ph = by('Phoenicians')
    const half = Math.ceil(ph.money / 2)
    const sent: GameAction[] = []
    render(view(s, me, sent))
    const events = screen.getByRole('group', { name: 'Play an event' })
    fireEvent.click(within(events).getByRole('button', { name: /^Currency Crisis/ }))
    fireEvent.click(within(events).getByRole('button', { name: 'Play Currency Crisis on Pharaonic Egyptians' }))
    fireEvent.click(within(events).getByRole('button', { name: `Currency Crisis: Phoenicians ($${ph.money})` }))
    const sums = within(events).getByRole('group', { name: 'How much to take' })
    expect(within(sums).getAllByRole('button', { name: /^Take / })).toHaveLength(half + 1)
    expect(within(sums).getByRole('button', { pressed: true }).textContent).toBe(`$${half}`)
    fireEvent.click(within(sums).getByRole('button', { name: 'Take $3, they keep $3' }))
    expect(sums.textContent).toContain(`The Phoenicians keep $3 of their $${ph.money}; the Pharaonic Egyptians go from $${eg.money} to $${eg.money + 3}.`)
    expect(sent).toEqual([])
    fireEvent.click(within(sums).getByRole('button', { name: /Currency Crisis/ }))
    const seen = sent.length ? JSON.stringify(sent.at(-1)) : ''
    // Joined to the plan, or sent with it where another player could cancel it.
    if (seen) expect(seen).toContain(`"choice":"${ph.id}:3"`)
    else expect(document.body.textContent).toContain('take $3 from the Phoenicians, who keep $3')
  }, 30000)

  it('Hidden Treasure: every empire with the artefact on its card, greyed when no counter is left (Lior, 25 Dec 2026)', () => {
    let s = buildCase(CASES.find((c) => c.id === 'Q1')!).genesis
    const st = s.game.step
    if (st.kind !== 'flip') throw new Error('not a flip')
    const me = st.player
    s = play(s, { type: 'FLIP', playerId: me, markerId: s.game.markers.find((m) => m.owner === me && !m.flipped && (m.face === 'civilise' || m.face === 'wild'))!.id })
    for (let i = 0; i < 20 && (s.game.window || s.game.reaction); i++) s = play(s, simplestMove(s, i))
    const treasure = CE_ID_BASE + 133
    const artefact = (id: string) => ARTEFACT_BY_ID[cardById(s.game.empires[id].cardId).artefact]
    const spent = Object.keys(s.game.empires).find((id) => artefact(id).colour !== 'black')!
    s = withHand(arrange(s, (g) => {
      for (let i = 0; i < 6; i++) g.areas.egypt.artefacts.push({ id: artefact(spent).id, empireId: spent })
    }), me, [treasure])
    const sent: GameAction[] = []
    render(view(s, me, sent))
    const events = screen.getByRole('group', { name: 'Play an event' })
    fireEvent.click(within(events).getByRole('button', { name: /^Hidden Treasure/ }))
    const list = within(events).getByRole('group', { name: 'Empires and their artefacts' })
    const open = eventTargets(s, me, treasure).empires
    expect(open.length).toBeGreaterThan(0)
    expect(open).not.toContain(spent)
    for (const id of open) expect(within(list).getByRole('button', { name: `Play Hidden Treasure on ${s.game.empires[id].name}: ${artefact(id).name}` }).textContent).toContain(artefact(id).name)
    const off = within(list).getAllByRole('button').find((b) => b.textContent!.includes(s.game.empires[spent].name))!
    expect(off.getAttribute('aria-disabled')).toBe('true')
    expect(off.textContent).toContain('none left')
    fireEvent.click(off)
    expect(sent).toEqual([])
    expect(screen.getByRole('tooltip').textContent).toContain('has no counter left')
  }, 30000)

  it('Infiltration: the players asked to answer it are told which event it plays (Lior, 31 Dec 2026)', () => {
    let s = buildCase(CASES.find((c) => c.id === 'Q1')!).genesis
    const st = s.game.step
    if (st.kind !== 'flip') throw new Error('not a flip')
    const me = st.player
    s = play(s, { type: 'FLIP', playerId: me, markerId: s.game.markers.find((m) => m.owner === me && !m.flipped && (m.face === 'civilise' || m.face === 'wild'))!.id })
    for (let i = 0; i < 20 && (s.game.window || s.game.reaction); i++) s = play(s, simplestMove(s, i))
    const infiltration = CE_ID_BASE + 104
    const badAugury = ALL_CARDS.find((c) => c.id > CE_ID_BASE && c.event.name === 'Bad Augury')!.id
    const holder = s.game.empires[s.game.areas.egypt.heldBy!].owner
    const other = holder === me ? s.players.find((p) => p.id !== me)!.id : holder
    const [flood] = Object.keys(s.game.empires)
    s = withHand(withHand(arrange(s, (g) => {
      g.reactions = true
      g.empires[flood].cardId = CE_ID_BASE + 63
      for (const e of Object.values(g.empires)) if (e.id === g.areas.egypt.heldBy) e.owner = other
    }), me, [infiltration]), other, [badAugury])
    s = play(s, { type: 'PLAY_EVENT', playerId: me, cardId: infiltration, target: 'egypt', choice: flood })
    expect(s.game.reaction?.asked).toEqual([other])
    render(view(s, other, []))
    const from = `on the ${s.game.empires[flood].name}’ card`
    const name = s.players.find((p) => p.id === me)!.displayName
    expect(screen.getByText(`${name} played ${eventOnCard(infiltration)} for ${eventOnCard(CE_ID_BASE + 63)} on Egypt. Answer it?`)).toBeTruthy()
    expect(document.body.textContent).toContain(`Flood, ${from}: `)
    expect(document.body.textContent).toContain(cardById(CE_ID_BASE + 63).event.text)
    expect(document.body.textContent).not.toContain(cardById(infiltration).event.text)
  }, 30000)

  it('Infiltration: lists the events it can play first, then where the one picked goes (Lior, 30 Dec 2026)', () => {
    let s = buildCase(CASES.find((c) => c.id === 'Q1')!).genesis
    const st = s.game.step
    if (st.kind !== 'flip') throw new Error('not a flip')
    const me = st.player
    s = play(s, { type: 'FLIP', playerId: me, markerId: s.game.markers.find((m) => m.owner === me && !m.flipped && (m.face === 'civilise' || m.face === 'wild'))!.id })
    for (let i = 0; i < 20 && (s.game.window || s.game.reaction); i++) s = play(s, simplestMove(s, i))
    const infiltration = CE_ID_BASE + 104
    const [flood, crisis, drought] = Object.keys(s.game.empires)
    s = withHand(arrange(s, (g) => {
      g.empires[flood].cardId = CE_ID_BASE + 63
      g.empires[crisis].cardId = CE_ID_BASE + 74
      g.empires[drought].cardId = CE_ID_BASE + 100 // a Production event: not now
      for (const e of Object.values(g.empires)) e.money = 9
    }), me, [infiltration])
    const can = infiltrated(s, me, infiltration)
    expect(can).toEqual(expect.arrayContaining([flood, crisis]))
    expect(can).not.toContain(drought)
    const sent: GameAction[] = []
    render(view(s, me, sent))
    const events = screen.getByRole('group', { name: 'Play an event' })
    const open = () => fireEvent.click(within(events).getByRole('button', { name: /^Infiltration \(/ }))
    open()
    const list = within(events).getByRole('group', { name: 'Events Infiltration can play' })
    expect(within(list).getAllByRole('button')).toHaveLength(can.length)
    expect(within(list).queryByText(/^On an/)).toBeNull()
    fireEvent.click(within(list).getByRole('button', { name: `Flood (on the ${s.game.empires[flood].name}’ card)` }))
    const details = within(list).getByRole('group', { name: 'Flood: details' })
    fireEvent.click(within(details).getByRole('button', { name: /^Play Flood on Egypt/ }))
    expect(sent.at(-1) ?? null).not.toBeNull()
    const action = JSON.stringify(sent.at(-1))
    expect(action).toContain(`"cardId":${infiltration}`)
    expect(action).toContain('"target":"egypt"')
    expect(action).toContain(`"choice":"${flood}"`)
    expect(problem(s, sent.at(-1)!)).toBeNull()
    // A Vizier on an empire's card, from rules version 65: listed with the card it would take.
    const vizier = arrange(s, (g) => {
      g.empires[drought].cardId = CE_ID_BASE + 92
      g.discard.push(CE_ID_BASE + 133)
    })
    expect(infiltrated(vizier, me, infiltration)).toContain(drought)
    expect(infiltrated(arrange(vizier, (g) => void delete g.infiltratedVizier), me, infiltration)).not.toContain(drought)
    cleanup()
    render(view(vizier, me, sent))
    fireEvent.click(screen.getByRole('button', { name: /^Infiltration \(/ }))
    const its = screen.getByRole('button', { name: `Vizier (on the ${s.game.empires[drought].name}’ card)` })
    expect(its.textContent).toContain(`Take ${cardById(CE_ID_BASE + 133).empire.name}`)
    fireEvent.click(its)
    fireEvent.click(within(screen.getByRole('group', { name: 'Vizier: details' })).getByRole('button', { name: /Vizier/ }))
    cleanup()
    render(view(s, me, sent))
    // One with its own second choice: Currency Crisis asks whom to take from and how much.
    const back = screen.getByRole('group', { name: 'Play an event' })
    fireEvent.click(within(back).getByRole('button', { name: /^Infiltration \(/ }))
    const again = within(back).getByRole('group', { name: 'Events Infiltration can play' })
    fireEvent.click(within(again).getByRole('button', { name: /^Currency Crisis/ }))
    fireEvent.click(within(again).getAllByRole('button', { name: /^Play Currency Crisis on / })[0])
    fireEvent.click(within(again).getAllByRole('button', { name: /^Currency Crisis: / })[0])
    fireEvent.click(within(again).getByRole('button', { name: 'Take $4, they keep $4' }))
    fireEvent.click(within(again).getByRole('button', { name: /^(Play Currency Crisis|Add Currency Crisis to the plan)$/ }))
    // Nothing about it is random, so it joins the plan.
    expect(document.body.textContent).toContain('take $4 from the')
  }, 30000)

  it('an event good for its empire folds the other players’ empires, a harmful one the player’s own (Lior, 24 Dec 2026)', () => {
    let s = buildCase(CASES.find((c) => c.id === 'Q1')!).genesis
    const st = s.game.step
    if (st.kind !== 'flip') throw new Error('not a flip')
    const me = st.player
    s = play(s, { type: 'FLIP', playerId: me, markerId: s.game.markers.find((m) => m.owner === me && !m.flipped && (m.face === 'civilise' || m.face === 'wild'))!.id })
    for (let i = 0; i < 20 && (s.game.window || s.game.reaction); i++) s = play(s, simplestMove(s, i))
    const [goldMine, barracksRevolt] = [CE_ID_BASE + 93, CE_ID_BASE + 11]
    s = withHand(s, me, [goldMine, barracksRevolt])
    render(view(s, me, []))
    const events = screen.getByRole('group', { name: 'Play an event' })
    const sides = (event: string, id: number) => {
      const on = eventTargets(s, me, id).empires
      fireEvent.click(within(events).getByRole('button', { name: new RegExp(`^${event} \\(`) }))
      return on.map((e) => ({ mine: s.game.empires[e].owner === me, folded: within(events).getByRole('button', { hidden: true, name: `Play ${event} on ${s.game.empires[e].name}` }).closest('details') !== null }))
    }
    const gold = sides('Gold Mine', goldMine)
    expect(new Set(gold.map((x) => x.mine))).toEqual(new Set([true, false]))
    for (const x of gold) expect(x.folded).toBe(!x.mine)
    const revolt = sides('Barracks Revolt', barracksRevolt)
    expect(new Set(revolt.map((x) => x.mine))).toEqual(new Set([true, false]))
    for (const x of revolt) expect(x.folded).toBe(x.mine)
  }, 30000)

  it('every event sorted into good or bad is a printed one', () => {
    const names = new Set(ALL_CARDS.map((c) => c.event.name))
    for (const name of [...Object.keys(EVENT_TARGET_SIDE), ...Object.keys(EVENT_CHOICE_SIDE)]) expect(names, name).toContain(name)
  })

  it('Civilise: an event played meanwhile keeps the plan so far', () => {
    let s = until('civilise')
    const st = s.game.step
    if (st.kind !== 'civilise' || !st.empireId) throw new Error('not Civilise')
    const me = st.player
    const e = st.empireId
    // Something to plan: a disordered area, and money to pay for it.
    const area = areasOf(contextFor(s, null), e)[0]
    s = withHand(
      arrange(s, (g) => {
        g.areas[area].disordered = true
        g.empires[e].money = 50
      }),
      me,
      [GOLD_MINE],
    )
    const { result, rerender } = renderHook(({ state }) => useCivilisePlan(state, me), { initialProps: { state: s } })
    const part: CivilisePart = { type: 'PAY_DISORDER', areas: [area] }
    expect(result.current!.check(part)).toBeNull()
    act(() => result.current!.add(part))
    expect(result.current!.parts).toEqual([part])
    const after = play(s, { type: 'PLAY_EVENT', playerId: me, cardId: GOLD_MINE, target: e })
    rerender({ state: after })
    expect(result.current!.parts).toEqual([part])
    // Any other action still starts the plan afresh.
    const other = play(after, { type: 'CIVILISE', playerId: me, parts: [part], end: false })
    rerender({ state: other })
    expect(result.current?.parts ?? []).toEqual([])
  }, 30000)

  it('Start: the colours and the Start button open right under the picked card (Lior, 25 Dec 2026)', () => {
    let s = newGame({ players: 2 })
    for (let i = 0; i < 3000 && s.status === 'active' && s.game.step.kind !== 'startEmpire'; i++) s = play(s, simplestMove(s, 1), i)
    const me = s.pendingPlayerIds[0]
    const sent: GameAction[] = []
    render(view(s, me, sent))
    const box = screen.getByRole('group', { name: 'Cards to start' })
    const cards = within(box).getAllByRole('button').filter((b) => !b.hasAttribute('disabled'))
    expect(cards.length).toBeGreaterThan(0)
    for (const b of cards) {
      fireEvent.click(b)
      const panels = within(box).getAllByRole('group', { name: /^Start / })
      expect(panels).toHaveLength(1)
      expect(b.parentElement!.contains(panels[0])).toBe(true)
    }
    const panel = within(box).getByRole('group', { name: /^Start / })
    const colours = within(panel).getAllByRole('button').filter((b) => !/^Start/.test(b.textContent!))
    fireEvent.click(colours.at(-1)!)
    fireEvent.click(within(panel).getByRole('button', { name: /^Start/ }))
    expect(sent.at(-1)).toMatchObject({ type: 'START_EMPIRE', counterSet: colours.at(-1)!.textContent!.trim().replace(' ', '-') })
    // Picked again: closed.
    fireEvent.click(cards.at(-1)!)
    expect(within(box).queryByRole('group', { name: /^Start / })).toBeNull()
  }, 30000)

  it('Start and Trade: cards the step can’t take are disabled with the rules’ reason; a pick plays from the panel', () => {
    // Start an empire.
    let s = newGame({ players: 2 })
    for (let i = 0; i < 3000 && s.status === 'active' && s.game.step.kind !== 'startEmpire'; i++) s = play(s, simplestMove(s, 1), i)
    const st = s.game.step
    if (st.kind !== 'startEmpire') throw new Error('no Start reached')
    const me = s.pendingPlayerIds[0]
    render(view(s, me, []))
    const box = screen.getByRole('group', { name: 'Cards to start' })
    const ctx = contextFor(s, null)
    for (const id of new Set(s.game.players[me].hand.filter((c): c is number => Boolean(c)))) {
      const c = cardById(id)
      const a = startAge(ctx, c)
      const b = within(box).getByRole('button', { name: new RegExp(`^${c.empire.name.replace(/[()]/g, '.')}, value `) })
      expect(b.hasAttribute('disabled'), c.empire.name).toBe('problem' in a)
      if ('problem' in a) expect(within(box).getAllByText(a.problem).length).toBeGreaterThan(0)
    }
    cleanup()
    // A trade card.
    let x = newGame({ players: 2 })
    for (let i = 0; i < 3000 && x.status === 'active'; i++) {
      const t = x.game.step
      if (t.kind === 'trade' && t.trade.waiting.length) break
      x = play(x, simplestMove(x, 1), i)
    }
    const tr = x.game.step
    if (tr.kind !== 'trade') throw new Error('no trade reached')
    const who = tr.trade.waiting[0]
    const sent: GameAction[] = []
    render(view(x, who, sent))
    const cards = screen.getByRole('group', { name: 'Trade card' })
    const ok = within(cards).getAllByRole('button').filter((b) => !b.hasAttribute('disabled'))
    const legal = [...new Set(x.game.players[who].hand.filter((c): c is number => Boolean(c)))].filter((id) => !problem(x, { type: 'TRADE_CARD', playerId: who, prompt: tr.trade.prompt, cardId: id }))
    expect(ok).toHaveLength(legal.length)
    fireEvent.click(ok[0])
    fireEvent.click(screen.getByRole('button', { name: /^Play .+ face-down$/ }))
    expect(sent.at(-1)).toMatchObject({ type: 'TRADE_CARD', prompt: tr.trade.prompt })
    expect(legal).toContain((sent.at(-1) as { cardId: number }).cardId)
  }, 30000)
})
