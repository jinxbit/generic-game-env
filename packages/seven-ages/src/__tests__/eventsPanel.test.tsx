// The Events panel's account of an event a Blowback turned on another target
// (view/table/EventsPanel.tsx; Lior, 23 Dec 2026): who played it on what, and
// who turned it on what.

import { createRandom } from '@game-platform/sdk'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CE_CARDS, CE_ID_BASE } from '../data/cards/ce/index.ts'
import { PRINTED_CARDS } from '../data/cards/ce/printed.ts'
import { firstLevelOf } from '../data/progress.ts'
import { playEvent } from '../engine/events.ts'
import { answerReaction, contextFor } from '../rules.ts'
import { newGame } from '../testing.ts'
import { makeQueries, type Table } from '../view/table/context.ts'
import { EventsPanel } from '../view/table/EventsPanel.tsx'

const card = (no: number) => CE_ID_BASE + no
const BARRACKS_REVOLT = 11
const BLOWBACK = 28
const BAD_AUGURY = PRINTED_CARDS.find((c) => c.event.name === 'Bad Augury')!.no

/** p1 plays Barracks Revolt on p2's empire (c72); p2 turns it on p3's (c108). */
function turned(cancelled = false) {
  const s = newGame({ players: 3, playMode: 'hotseat', options: { map: 'ce', cardSets: ['ce'] } })
  const ctx = contextFor(s, createRandom('events-panel', 1))
  for (const p of Object.values(ctx.g.players)) p.hand = []
  ctx.g.firstPlayer = 'p1'
  for (const [no, owner, area] of [[72, 'p2', 'egypt'], [108, 'p3', 'greece']] as const) {
    const id = `e${no}`
    ctx.g.empires[id] = {
      id, cardId: card(no), owner, counterSet: owner === 'p2' ? 'blue-dark' : 'red-dark',
      name: CE_CARDS.find((c) => c.id === card(no))!.empire.name, level: firstLevelOf(2), money: 10,
      capital: null, homeland: area, elites: 0, cardArtefacts: [], plusGo: 0, plusGoUsedTurn: 0,
      noCavalry: false, noShips: false, usedWildTurn: 0, tradedTurn: 0, startedTurn: 0, startAge: 2, lostAreaTurn: 0,
      defendedAgainst: [], renouncedReligions: [], passed49At: null,
    }
    ctx.g.areas[area].heldBy = id
    ctx.g.units[`u${no}`] = { id: `u${no}`, empireId: id, type: 'spear', set: ctx.g.empires[id].counterSet, area, mp: 0 }
  }
  ctx.g.players.p1.hand.push(card(BARRACKS_REVOLT))
  ctx.g.players.p2.hand.push(card(BLOWBACK))
  if (cancelled) ctx.g.players.p1.hand.push(card(BAD_AUGURY))
  ctx.g.step = { kind: 'civilise', marker: 'm1', player: 'p1', empireId: null, stage: 0, used: [], leaderDraws: 0, drawnLeader: null, urbanised: [] }
  playEvent(ctx, 'p1', card(BARRACKS_REVOLT), 'e72')
  answerReaction(ctx, 'p2', card(BLOWBACK), 'e108')
  if (cancelled) answerReaction(ctx, 'p1', card(BAD_AUGURY))
  const players = s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#ef4444' }))
  const t = { ...makeQueries({ ...s, game: ctx.g }, players), g: ctx.g, ctx, state: s, me: 'p1', players } as unknown as Table
  return { ctx, t }
}

const entry = (name: string) => screen.getAllByRole('listitem').find((li) => li.textContent!.startsWith(name))!.textContent!

describe('the Events panel', () => {
  it('names both targets of an event a Blowback turned, on both cards', () => {
    const { ctx, t } = turned()
    expect(ctx.g.areas.greece.disordered).toBe(true)
    render(<EventsPanel t={t} />)
    expect(entry('Barracks Revolt')).toContain(`${t.name('p1')} played it on the Magyars${t.name('p2')} turned it on the Zhou (Chou) with Blowback.`)
    expect(entry('Blowback')).toContain(`Took over ${t.name('p1')}’s Barracks Revolt (Incas card) and turned it from the Magyars to the Zhou (Chou).`)
  })

  it('leaves the first target when the Blowback was cancelled itself', () => {
    const { ctx, t } = turned(true)
    expect(ctx.g.areas.egypt.disordered).toBe(true)
    render(<EventsPanel t={t} />)
    expect(entry('Barracks Revolt')).toContain(`${t.name('p1')} played it on the Magyars`)
    expect(entry('Barracks Revolt')).not.toContain('Blowback')
    expect(entry('Blowback')).not.toContain('Took over')
  })
})
