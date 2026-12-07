// Harvest glory in the chronicle and the Harvest report: the 'harvest'
// chronicle event carries each empire's reasons — value, place, rivals, the
// categories it missed — in its data and its text, and the report
// (view/table/HarvestReport.tsx) reads them from the event alone.

import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CE_CARDS, CE_ID_BASE } from '../data/cards/ce/index.ts'
import { firstLevelOf } from '../data/progress.ts'
import type { Ctx } from '../engine/context.ts'
import { harvestScoring, type HarvestLine } from '../engine/harvest.ts'
import { contextFor } from '../rules.ts'
import { newGame } from '../testing.ts'
import type { Empire } from '../types.ts'
import { makeQueries, type Table } from '../view/table/context.ts'
import { HarvestReport, harvestJustHappened } from '../view/table/HarvestReport.tsx'

const card = (no: number) => CE_ID_BASE + no

function raise(ctx: Ctx, no: number, owner: string, areas: string[], set: string): Empire {
  const id = `e${no}`
  const e = {
    id,
    cardId: card(no),
    owner,
    counterSet: set,
    name: CE_CARDS.find((c) => c.id === card(no))!.empire.name,
    level: firstLevelOf(2),
    money: 10,
    capital: null,
    homeland: areas[0] ?? null,
    elites: 0,
    cardArtefacts: [],
    plusGo: 0,
    plusGoUsedTurn: 0,
    noCavalry: false,
    noShips: false,
    usedWildTurn: 0,
    tradedTurn: 0,
    startedTurn: 0,
    startAge: 2,
    lostAreaTurn: 0,
    defendedAgainst: [],
    renouncedReligions: [],
    passed49At: null,
  } as Empire
  ctx.g.empires[id] = e
  for (const a of areas) {
    ctx.g.areas[a].heldBy = id
    const uid = `u-${id}-${a}`
    ctx.g.units[uid] = { id: uid, empireId: id, type: 'spear', set, area: a, mp: 0 }
  }
  return e
}

/** Romans (c12: homeland, European land, 3 places, artefacts, grain) with 3 European areas; Celts (c14: European areas 2 places, pantheism) with 1. */
function scored() {
  const s = newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'] } })
  const ctx = contextFor(s, null)
  const europe = ctx.g.map.areas.filter((a) => a.kind === 'land' && a.regions.includes('europe') && !a.resources?.length && a.terrain !== 'desert' && a.terrain !== 'tundra').map((a) => a.id)
  raise(ctx, 12, 'p1', europe.slice(0, 3), 'red-dark')
  raise(ctx, 14, 'p2', europe.slice(3, 4), 'blue-dark')
  ctx.g.boughtGlory = { p1: 2 }
  harvestScoring(ctx)
  const ev = ctx.g.chronicle.filter((e) => e.kind === 'harvest').at(-1)!
  return { s, ctx, ev }
}

describe('harvest glory in the chronicle', () => {
  it('records each line’s value, place and rivals, and the categories an empire missed', () => {
    const { ev } = scored()
    const lines = ev.data!.lines as HarvestLine[]
    const rome = lines.filter((l) => l.empireId === 'e12')
    const land = rome.find((l) => l.what.includes('areas in europe') && l.what.startsWith('land'))!
    expect(land).toMatchObject({ value: 3, rank: 1, places: 3, glory: 3 })
    expect(land.rivals).toEqual({ e14: 1 })
    expect(rome.find((l) => l.what === 'homeland')).toMatchObject({ glory: 1, value: 1 })
    // No grain area held: missed, worth 0.
    expect(rome.find((l) => l.what === 'grain')).toMatchObject({ glory: 0, value: 0, missed: true })
    const celts = lines.filter((l) => l.empireId === 'e14')
    const all = celts.find((l) => l.what.includes('areas in europe'))!
    expect(all).toMatchObject({ value: 1, rank: 2, places: 2, glory: 1 })
    expect(ev.data!.bought).toEqual({ p1: 2 })
    expect(ev.data!.owners).toEqual({ e12: 'p1', e14: 'p2' })
    const perPlayer = ev.data!.perPlayer as Record<string, number>
    expect(perPlayer.p1).toBe(2 + rome.reduce((n, l) => n + l.glory, 0))
  })

  it('names each empire’s reasons in the text', () => {
    const { ev } = scored()
    expect(ev.text).toMatch(/Romans \d+ \(homeland \+1, land areas in europe 1st \+3/)
    expect(ev.text).toMatch(/Celts, Gauls 1 \(all areas in europe 2nd \+1\)/)
    expect(ev.text).not.toContain('grain')
  })
})

describe('the Harvest report', () => {
  function table(ctx: Ctx, s: ReturnType<typeof newGame>): Table {
    const players = s.players.map((p, i) => ({ id: p.id, display_name: p.displayName, color: i ? '#3b82f6' : '#ef4444' }))
    return { ...makeQueries(s, players), g: ctx.g, ctx, state: s, me: 'p1', players, setEmpirePeek: () => {}, goTo: () => {} } as unknown as Table
  }

  it('shows bought + harvest = total per player, and every category with its place and glory', () => {
    const { s, ctx, ev } = scored()
    const t = table(ctx, s)
    render(<HarvestReport t={t} event={ev} />)
    const total = (ev.data!.perPlayer as Record<string, number>).p1
    expect(screen.getByLabelText(/harvest total/, { selector: `[aria-label="${t.name('p1')} harvest total"]` }).textContent).toContain(`bought 2 + harvest +${total - 2} = +${total}`)
    const grain = screen.getByText('grain').closest('tr')!
    expect(within(grain).getAllByText('0').at(-1)!.className).toContain('text-neutral-500')
    const land = screen.getByText('land areas in europe').closest('tr')!
    expect(land.textContent).toContain('3 vs 1')
    expect(land.textContent).toContain('1st of 3')
    expect(within(land).getByText('+3').className).toContain('text-emerald-300')
  })

  it('is shown in Orders only until the viewer places markers in the next turn', () => {
    const { s, ctx, ev } = scored()
    const t = table(ctx, s)
    expect(harvestJustHappened(t)).toBe(ev)
    ctx.g.turn = ev.turn + 1
    ctx.g.step = { kind: 'markers', prompt: 1, waiting: ['p1', 'p2'] }
    expect(harvestJustHappened(t)).toBe(ev)
    ctx.g.step = { kind: 'markers', prompt: 1, waiting: ['p2'] }
    expect(harvestJustHappened(t)).toBeNull()
  })
})
