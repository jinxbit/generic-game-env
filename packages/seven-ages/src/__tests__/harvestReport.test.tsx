// Harvest glory in the chronicle and the Harvest report: the 'harvest'
// chronicle event carries each empire's reasons — value, place, rivals, the
// categories it missed — the standings before it, the turn's earlier glory
// and every contested category itemised, in its data and its text, and the
// report (view/table/HarvestReport.tsx) reads them from the event alone.

import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CE_CARDS, CE_ID_BASE } from '../data/cards/ce/index.ts'
import { templeGlory } from '../data/artefacts.ts'
import { firstLevelOf } from '../data/progress.ts'
import type { Ctx } from '../engine/context.ts'
import { harvestScoring, type HarvestContest, type HarvestLine } from '../engine/harvest.ts'
import { siteReligions } from '../engine/map.ts'
import { empireGlory } from '../engine/query.ts'
import { contextFor } from '../rules.ts'
import { newGame } from '../testing.ts'
import type { Empire, GloryEntry } from '../types.ts'
import { makeQueries, type Table } from '../view/table/context.ts'
import { empiresByGlory, HarvestGloryLine, HarvestOverlay, HarvestPanel, HarvestPreview, HarvestReport, harvestJustHappened, lastHarvestGlory, lastTurnGain, purchases, rankedWithBought, standings, tieBreak, type HarvestData } from '../view/table/HarvestReport.tsx'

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

/**
 * Romans (c12: homeland, European land, 3 places, artefacts, grain) with 3
 * European areas; Celts (c14: European areas 2 places, pantheism) with 1 — or
 * as many as `celtAreas`. p2 starts on 5 glory; the Romans gained 2 earlier
 * in the turn. Scored with the icons as first transcribed (a game started
 * before rules version 14), where the Romans' Europe icon is land and the
 * Celts' total — as printed it's the other way round (gloryIcons.test.ts).
 */
function scored(celtAreas = 1) {
  const s = newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'] } })
  const ctx = contextFor(s, null)
  ctx.g.printedAreaIcons = false
  const europe = ctx.g.map.areas.filter((a) => a.kind === 'land' && a.regions.includes('europe') && !a.resources?.length && a.terrain !== 'desert' && a.terrain !== 'tundra').map((a) => a.id)
  const rome = raise(ctx, 12, 'p1', europe.slice(0, 3), 'red-dark')
  raise(ctx, 14, 'p2', europe.slice(3, 3 + celtAreas), 'blue-dark')
  ctx.g.players.p2.glory = 5
  empireGlory(ctx, rome, 2, 'a test triumph')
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

describe('the Harvest event’s standings and categories', () => {
  it('records glory before the Harvest and the turn’s earlier gains, then clears the ledger', () => {
    const { ctx, ev } = scored()
    expect(ev.data!.before).toEqual({ p1: 2, p2: 5 })
    const turn = ev.data!.turnGlory as GloryEntry[]
    expect(turn).toEqual([expect.objectContaining({ player: 'p1', n: 2, why: 'a test triumph', empireId: 'e12', turn: ev.turn })])
    expect(ctx.g.turnGlory).toEqual([])
    expect(ev.data!.firstPlayer).toBe(ctx.g.firstPlayer)
  })

  it('itemises each contested category for every competitor, once', () => {
    const { ctx, ev } = scored()
    const contests = ev.data!.contests as HarvestContest[]
    expect(new Set(contests.map((c) => c.what)).size).toBe(contests.length)
    const land = contests.find((c) => c.what === 'land areas in europe')!
    expect(land.competitors.map((x) => [x.empireId, x.value, x.rank])).toEqual([
      ['e12', 3, 1],
      ['e14', 1, 2],
    ])
    expect(land.competitors[0].parts).toEqual([{ what: 'land', n: 3 }])
    expect(land.competitors[0].seat).toBe(ctx.g.firstPlayer === 'p1' ? 0 : 1)
    // Each scoring line names its contest.
    const lines = ev.data!.lines as HarvestLine[]
    expect(lines.find((l) => l.empireId === 'e12' && l.what === 'land areas in europe')!.contest).toBe('land areas in europe')
  })

  it('says a tie went by seat order when Philosophers are level', () => {
    const { ev } = scored(3)
    const all = (ev.data!.contests as HarvestContest[]).find((c) => c.what === 'all areas in europe')!
    const [a, b] = all.competitors
    expect(a.value).toBe(b.value)
    expect(tieBreak(a, b)).toBe('seat')
    expect(tieBreak({ ...a, philosophers: 1 }, b)).toBe('philosophers')
  })
})

describe('the Harvest report', () => {
  function table(ctx: Ctx, s: ReturnType<typeof newGame>, extra: Partial<Table> = {}): Table {
    const players = s.players.map((p, i) => ({ id: p.id, display_name: p.displayName, color: i ? '#3b82f6' : '#ef4444' }))
    return { ...makeQueries({ ...s, game: ctx.g }, players), g: ctx.g, ctx, state: s, me: 'p1', players, setEmpirePeek: () => {}, goTo: () => {}, harvestView: null, setHarvestView: () => {}, ...extra } as unknown as Table
  }

  it('ranks the players at the start of the turn and after, with the turn’s earlier glory marked', () => {
    const { s, ctx, ev } = scored()
    const t = table(ctx, s)
    const rows = standings(t, ev.data as HarvestData)!
    const total = (ev.data!.perPlayer as Record<string, number>).p1
    expect(rows[0]).toMatchObject({ player: 'p1', start: 0, earlier: 2, bought: 2, harvest: total - 2, after: 2 + total, rankBefore: 2, rankAfter: 1 })
    render(<HarvestReport t={t} event={ev} />)
    const row = screen.getByLabelText(`${t.name('p1')} standing`)
    expect(row.textContent).toContain('▲1')
    expect(row.textContent).toContain('◆ this turn +2')
    expect(row.textContent).toContain(`0 → ${2 + total}`)
    expect(screen.getByLabelText(`${t.name('p2')} standing`).textContent).toContain('▼1')
    const earlier = screen.getByLabelText('Glory earlier this turn')
    expect(earlier.textContent).toContain('a test triumph')
    expect(earlier.textContent).toContain('Romans')
  })

  it('Empires tab: bought + harvest = total per player, and every category with its place and glory', () => {
    const { s, ctx, ev } = scored()
    const t = table(ctx, s)
    render(<HarvestReport t={t} event={ev} />)
    fireEvent.click(screen.getByRole('tab', { name: 'Empires' }))
    const total = (ev.data!.perPlayer as Record<string, number>).p1
    expect(screen.getByLabelText(`${t.name('p1')} harvest total`).textContent).toContain(`bought 2 + harvest +${total - 2} = +${total}`)
    const rome = within(screen.getByLabelText('Romans harvest'))
    const cells = (name: RegExp) => [...rome.getByRole('rowheader', { name }).closest('tr')!.querySelectorAll('td')].map((c) => c.textContent)
    // Place, its value, the best rival's, glory.
    expect(cells(/^Land areas in Europe/)).toEqual(['1st', '3', '1', '+3'])
    expect(rome.getByRole('rowheader', { name: /^Land areas in Europe/ }).textContent).toContain('●●●')
    expect(cells(/^Homeland/)).toEqual(['held', '+1'])
    expect(cells(/^Grain/).at(-1)).toBe('–')
    // What scored comes first, then, dimmed, what it missed.
    const missed = [...screen.getByLabelText('Romans harvest').querySelectorAll('tr')].slice(1).map((x) => x.hasAttribute('data-missed'))
    expect(missed).toEqual([...missed].sort((a, b) => Number(a) - Number(b)))
    expect(missed).toContain(true)
  })

  it('Empires tab: dots for temples and religious sites, hollow up to what they could have paid', () => {
    const { s, ctx, ev } = scored()
    const site = ctx.g.map.areas.find((a) => siteReligions(a).length)!
    const religion = siteReligions(site)[0]
    const printed = ctx.g.map.areas.filter((a) => siteReligions(a).includes(religion)).length
    const data = ev.data as unknown as HarvestData
    // 2nd of 6 faithful: 1st place would have paid templeGlory(6, 0).
    const rivals = { a: 9, b: 1, c: 0, d: 0, e: 0 }
    data.lines!.push({ empireId: 'e12', what: `temples of ${religion}`, glory: 1, value: 2, rank: 2, rivals }, { empireId: 'e12', what: `religious sites of ${religion}`, glory: 1, value: 1 })
    const most = templeGlory(6, 0)
    expect(most).toBeGreaterThan(1)
    const dots = () => {
      const { unmount } = render(<HarvestReport t={table(ctx, s)} event={ev} initialTab="empires" />)
      const rome = within(screen.getByLabelText('Romans harvest'))
      const out = [/^Temples of/, /^Religious sites of/].map((name) => rome.getByRole('rowheader', { name }).textContent!.replace(/^[^●○]*/, ''))
      unmount()
      return out
    }
    const row = (n: number) => (n > 5 ? `●×1 ○×${n - 1}` : `●${'○'.repeat(n - 1)}`)
    expect(dots()).toEqual([row(most), row(printed)])
    // A Great Temple makes one more site, at the latest Harvest.
    ctx.opts.artefactEffects = true
    const other = ctx.g.map.areas.find((a) => a.kind === 'land' && !siteReligions(a).includes(religion))!
    Object.assign(ctx.g.areas[other.id], { greatTemple: religion, artefacts: [{ id: 'greatTemple', empireId: 'e12' }] })
    expect(dots()[1]).toBe(row(printed + 1))
    ctx.g.chronicle.push({ ...ev, seq: ev.seq + 1, turn: ev.turn + 1, data: { ...ev.data } })
    expect(dots()[1]).toBe(row(printed))
  })

  it('lists bought glory by the empire that paid, in the Empires tab and the preview', () => {
    const { s, ctx, ev } = scored()
    // No record of who paid (an older game): the player's total still has its line.
    expect(purchases(table(ctx, s), ev)).toEqual([{ player: 'p1', empireId: null, glory: 2, cost: null }])
    const paid = { ...ev, seq: ev.seq - 0.5, kind: 'gloryBought', text: '', players: ['p1'], empires: ['e12'], data: { glory: 2, cost: 100 } } as typeof ev
    ctx.g.chronicle = [...ctx.g.chronicle.filter((e) => e !== ev), paid, ev]
    const t = table(ctx, s)
    expect(purchases(t, ev)).toEqual([{ player: 'p1', empireId: 'e12', glory: 2, cost: 100 }])
    const { unmount } = render(<HarvestReport t={t} event={ev} initialTab="empires" />)
    expect(screen.getByLabelText(`${t.name('p1')} bought glory`).textContent).toBe('Bought glory+2Romanspaid $100+2')
    expect(screen.queryByLabelText(`${t.name('p2')} bought glory`)).toBeNull()
    unmount()
    render(<HarvestPreview t={t} event={ev} onExpand={() => {}} />)
    const items = within(screen.getByRole('list', { name: 'Bought glory' })).getAllByRole('listitem')
    expect(items.map((x) => x.textContent)).toEqual([`${t.name('p1')}Romanspaid $100+2`])
  })

  it('Empires tab: "By glory" ranks every player’s empires in one list, and is remembered', () => {
    const { s, ctx, ev } = scored()
    const t = table(ctx, s)
    try {
      const { unmount } = render(<HarvestReport t={t} event={ev} initialTab="empires" />)
      expect(screen.queryByRole('table', { name: 'Empires by glory' })).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'By glory' }))
      unmount()
      render(<HarvestReport t={t} event={ev} initialTab="empires" />)
      expect(screen.getByRole('button', { name: 'By glory' }).getAttribute('aria-pressed')).toBe('true')
      const bodies = [...screen.getByRole('table', { name: 'Empires by glory' }).querySelectorAll('tbody')]
      const ranked = empiresByGlory(t, ev.data as HarvestData)
      expect(ranked.map((e) => e.owner)).toEqual(['p1', 'p2'])
      expect(bodies.map((b) => b.getAttribute('aria-label'))).toEqual([...ranked.map((e) => `${t.empireName(e.empireId)} harvest`), 'Bought glory'])
      // Its place, its name, whose it is, its glory.
      expect(bodies[0].querySelector('tr')!.textContent).toBe(`1stRomans${t.name('p1')}+${ranked[0].glory}`)
      expect(bodies.at(-1)!.textContent).toContain('+2')
      fireEvent.click(screen.getByRole('button', { name: 'By player' }))
      expect(screen.getByLabelText(`${t.name('p1')}’s empires`)).toBeTruthy()
    } finally {
      localStorage.removeItem('seven-ages:harvestOrder')
    }
  })

  it('"By glory" counts bought glory for the empire that paid, and ranks by the sum', () => {
    const { s, ctx, ev } = scored()
    const before = empiresByGlory(table(ctx, s), ev.data as HarvestData)
    const celts = before.find((e) => e.owner === 'p2')!
    // The Celts buy enough to pass the Romans.
    const n = before[0].glory - celts.glory + 1
    const bought = { ...ev, data: { ...ev.data, bought: { p2: n } } } as typeof ev
    const paid = { ...ev, seq: ev.seq - 0.5, kind: 'gloryBought', text: '', players: ['p2'], empires: [celts.empireId], data: { glory: n, cost: 100 } } as typeof ev
    ctx.g.chronicle = [...ctx.g.chronicle.filter((e) => e !== ev), paid, bought]
    const t = table(ctx, s)
    const { rows, unattributed } = rankedWithBought(t, bought)
    expect(unattributed).toEqual([])
    expect(rows.map((e) => [e.empireId, e.rank, e.glory])).toEqual([
      [celts.empireId, 1, celts.glory + n],
      [before[0].empireId, 2, before[0].glory],
    ])
    try {
      render(<HarvestReport t={t} event={bought} initialTab="empires" />)
      fireEvent.click(screen.getByRole('button', { name: 'By glory' }))
      expect(within(screen.getByLabelText(`${t.empireName(celts.empireId)} harvest`)).getByRole('rowheader', { name: /^Bought glory/ }).closest('tr')!.textContent).toBe(`Bought glory · paid $100+${n}`)
      expect(screen.queryByLabelText('Bought glory')).toBeNull()
    } finally {
      localStorage.removeItem('seven-ages:harvestOrder')
    }
  })

  it('Categories tab: every competitor by place, how its value was made, and the tie-breaker', () => {
    const { s, ctx, ev } = scored(3)
    const t = table(ctx, s)
    render(<HarvestReport t={t} event={ev} initialTab="categories" />)
    const block = screen.getByLabelText('Category Areas in Europe')
    const items = within(block).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(items[0].textContent).toContain('land 3')
    expect(items[0].textContent).toMatch(/Tie on 3 with .*same Philosophers \(0\), so seat order from/)
    // The Romans compete in it, but their card doesn't score it: dimmed; the Celts' card does: highlighted.
    const romans = within(block).getByLabelText(/^Romans in/)
    expect(romans.textContent).toContain('n/a')
    expect(romans.dataset.eligible).toBeUndefined()
    const celts = within(block).getByLabelText(/^Celts/)
    expect(celts.dataset.eligible).toBe('true')
    expect(celts.textContent).toContain('★')
  })

  it('the preview shows standings and expands into the overlay, which Esc closes', () => {
    const { s, ctx, ev } = scored()
    let view: number | null = null
    const t = table(ctx, s, { setHarvestView: (seq: number | null) => (view = seq) })
    const { unmount } = render(<HarvestPreview t={t} event={ev} onExpand={() => t.setHarvestView(ev.seq)} />)
    expect(within(screen.getByLabelText('Standings')).getAllByRole('listitem')[0].textContent).toContain(t.name('p1'))
    fireEvent.click(screen.getByLabelText('Expand the Harvest report'))
    expect(view).toBe(ev.seq)
    unmount()
    render(<HarvestOverlay t={{ ...t, harvestView: ev.seq }} />)
    expect(screen.getByRole('dialog', { name: 'Harvest report' })).toBeTruthy()
    act(() => {
      fireEvent.keyDown(window, { key: 'Escape' })
    })
    expect(view).toBeNull()
  })

  it('ranks every empire by the glory it received at the Harvest, ties sharing a place', () => {
    const { s, ctx, ev } = scored()
    const t = table(ctx, s)
    const d = ev.data as HarvestData
    const rows = empiresByGlory(t, d)
    const lines = d.lines ?? []
    expect(rows.map((r) => r.empireId).sort()).toEqual([...new Set(lines.map((l) => l.empireId))].sort())
    for (const r of rows) expect(r.glory).toBe(lines.filter((l) => l.empireId === r.empireId).reduce((n, l) => n + l.glory, 0))
    for (let i = 1; i < rows.length; i++) expect(rows[i - 1].glory).toBeGreaterThanOrEqual(rows[i].glory)
    expect(rows[0].rank).toBe(1)
    // The Romans' earlier triumph is theirs, marked apart from the Harvest's glory.
    expect(rows.find((r) => r.empireId === 'e12')!.earlier).toBe(2)
  })

  it('the Harvest panel shows the full report of the latest Harvest', () => {
    const { s, ctx, ev } = scored()
    const t = table(ctx, s)
    render(<HarvestPanel t={t} />)
    expect(screen.getByLabelText(`Harvest of turn ${ev.turn}`)).toBeTruthy()
    expect(screen.getByRole('tablist', { name: 'Harvest views' })).toBeTruthy()
    expect(screen.queryByLabelText('Expand the Harvest report')).toBeNull()
  })

  it('the top bar\'s last-turn gain is each player\'s glory after the Harvest less their glory at the start of the turn', () => {
    const { s, ctx, ev } = scored()
    const t = table(ctx, s)
    const gain = lastTurnGain(t)!
    expect(gain.turn).toBe(ev.turn)
    for (const r of standings(t, ev.data as HarvestData)!) expect(gain.byPlayer.get(r.player)).toBe(r.after - r.start)
  })

  it('the action selection shows each empire\'s glory and place at the last Harvest', () => {
    const { s, ctx, ev } = scored()
    const t = table(ctx, s)
    const last = lastHarvestGlory(t)!
    const rows = empiresByGlory(t, ev.data as HarvestData)
    expect(last.of).toBe(rows.length)
    const top = rows[0]
    render(<HarvestGloryLine t={t} id={top.empireId} last={last} />)
    expect(screen.getByLabelText(/^Last Harvest:/).getAttribute('aria-label')).toContain(`glory, 1st of ${rows.length}`)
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
