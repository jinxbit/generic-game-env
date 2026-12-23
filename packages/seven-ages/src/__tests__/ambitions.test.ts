// An empire's ambitions (view/Ambitions.tsx) are the glory categories the
// Harvest scores: for an empire on the map, exactly what engine/harvest.ts
// gloryCategoriesOf hands scoreEmpire; for a card, its printed icons in words.

import { describe, expect, it } from 'vitest'
import { CE_ID_BASE } from '../data/cards/ce/index.ts'
import { cardById, hasCard } from '../data/cards/index.ts'
import { CE_MAP } from '../data/maps/ce.ts'
import { ambitionContest, ambitionExtras, ambitionStandings, gloryCategorySources, harvestScoring, gloryCategoriesOf, harvestWhat, scoreEmpire, type HarvestContest, type HarvestLine } from '../engine/harvest.ts'
import { simplestMove } from '../bots.ts'
import { contextFor } from '../rules.ts'
import { play, scenarioGame } from '../testing.ts'
import { ambitionOf, immediateAmbitions } from '../view/Ambitions.tsx'

describe('empire ambitions', () => {
  it('puts a CE card’s glory icons in words, ranked ones with their places', () => {
    // Pharaonic Egyptians: homeland AFR:all1 World:all2 artefacts2 (both area icons green on light blue: total areas).
    const egypt = cardById(CE_ID_BASE + 1)
    expect(egypt.empire.glory.map((c) => ambitionOf(c, CE_MAP))).toEqual([
      { label: 'Hold its homeland', pays: '+1 held, −1 lost', places: 0, homeland: true },
      { label: 'Most areas in Africa', pays: '1st +1', places: 1 },
      { label: 'Most areas in the world', pays: '1st +2 · 2nd +1', places: 2 },
      { label: 'Most artefacts', pays: '1st +2 · 2nd +1', places: 2 },
    ])
  })

  it('lists immediate glory, from the engine’s vocabulary or the printed text', () => {
    const all = Array.from({ length: 200 }, (_, i) => CE_ID_BASE + i + 1).filter(hasCard).map((id) => cardById(id))
    const trade = all.find((c) => c.empire.immediateGlory?.some((x) => x.on === 'winTrade'))!
    expect(immediateAmbitions(trade)[0]).toMatch(/^\+\d per trade won$/)
    const liberation = all.find((c) => c.empire.immediateGlory?.some((x) => x.on === 'liberateLandAdvanced'))!
    expect(immediateAmbitions(liberation)).toContain('+1 per land liberated from a more advanced empire')
    // Every CE box is in the engine's vocabulary now (rules version 8): none is left as printed text.
    expect(all.filter((c) => /Immediate glory:/.test(c.empire.specialText ?? '')).map((c) => c.empire.name)).toEqual([])
  })

  it('shows for an empire on the map the categories its Harvest scores', () => {
    const s = scenarioGame('standard', { players: 3 })
    const ctx = contextFor(s, null)
    for (const e of Object.values(s.game.empires)) {
      const cats = gloryCategoriesOf(ctx, e)
      const scored = scoreEmpire(ctx, e).length
      // Every scored line comes from one category (a religion the empire lacks drops out).
      expect(scored).toBeLessThanOrEqual(cats.length)
      for (const c of cats) expect(ambitionOf(c, s.game.map).label).toBeTruthy()
    }
  })

  it('finds each ambition’s standings at the last Harvest by the name the Harvest wrote', () => {
    let s = scenarioGame('standard', { players: 3 })
    for (let i = 0; i < 3000 && !s.game.chronicle.some((e) => e.kind === 'harvest'); i++) s = play(s, simplestMove(s, 1), i)
    const ev = s.game.chronicle.filter((e) => e.kind === 'harvest').at(-1)!
    expect(ev).toBeTruthy()
    const data = ev.data as { lines: HarvestLine[]; contests: HarvestContest[] }
    const scored = new Set(data.lines.map((l) => l.empireId))
    const ctx = contextFor(s, null)
    let found = 0
    for (const e of Object.values(s.game.empires)) {
      if (!scored.has(e.id)) continue
      for (const c of gloryCategoriesOf(ctx, e)) {
        const what = harvestWhat(e, c)
        const line = data.lines.find((l) => l.empireId === e.id && l.what === what)
        if (!line) continue // e.g. a religion icon while it has no religion
        found++
        if (line.contest) expect(data.contests.find((x) => x.what === what)?.competitors.some((x) => x.empireId === e.id)).toBe(true)
      }
    }
    expect(found).toBeGreaterThan(0)
  })

  it('says how each ambition stands now: red out, green scoring, gold the most it can', () => {
    let s = scenarioGame('standard', { players: 3 })
    for (let i = 0; i < 400; i++) s = play(s, simplestMove(s, 1), i)
    const ctx = contextFor(s, null)
    const seen = new Set<string>()
    for (const e of Object.values(s.game.empires)) {
      const cats = gloryCategoriesOf(ctx, e)
      const st = ambitionStandings(ctx, e)
      expect(st).toHaveLength(cats.length)
      // The standing agrees with what a Harvest now would score.
      const lines = scoreEmpire(ctx, e)
      cats.forEach((c, i) => {
        const x = st[i]
        seen.add(x.status)
        const line = lines.find((l) => l.what === harvestWhat(e, c))
        expect(x.glory).toBe(line?.glory ?? 0)
        if (x.status === 'out') expect(x.glory).toBeLessThanOrEqual(0)
        if (x.status === 'scoring') expect(x.glory).toBeGreaterThan(0)
        if (x.status === 'maxed') expect(x.glory).toBe(x.most)
        if (c.kind !== 'homeland' && c.kind !== 'resource' && line) expect(x.status === 'maxed').toBe(line.rank === 1 && x.most > 0)
      })
    }
    expect(seen.size).toBeGreaterThan(1)
  })

  it('ranks every competitor now as a Harvest now would (the ambition tooltip)', () => {
    let s = scenarioGame('standard', { players: 3, options: { artefactEffects: true, deusVult: true } })
    for (let i = 0; i < 400; i++) s = play(s, simplestMove(s, 1), i)
    const ctx = contextFor(structuredClone(s), null)
    // Two empires of one religion, so its temples and sites compete (Hinduism adds its ±1).
    for (const e of Object.values(ctx.g.empires).slice(0, 2)) e.cardArtefacts.push('hinduism')
    const now = Object.values(ctx.g.empires).flatMap((e) => gloryCategoriesOf(ctx, e).map((c) => ({ e, c, x: ambitionContest(ctx, e, c) })))
    const extras = Object.values(ctx.g.empires).map((e) => ({ e, x: ambitionExtras(ctx, e) }))
    // Score a Harvest on the same state and compare its contests.
    const before = ctx.g.chronicle.length
    harvestScoring(ctx)
    const ev = ctx.g.chronicle.slice(before).find((x) => x.kind === 'harvest')!
    const data = ev.data as { contests: HarvestContest[] }
    let ranked = 0
    for (const { e, c, x } of now) {
      const what = harvestWhat(e, c)
      const contest = data.contests.find((k) => k.what === what && k.competitors.some((m) => m.empireId === e.id))
      if (!x.line || c.kind === 'homeland' || c.kind === 'resource') {
        expect(x.rows).toEqual([])
        continue
      }
      ranked++
      expect(x.rows).toEqual(contest!.competitors.map((m) => ({ empireId: m.empireId, value: m.value, ...(m.rank ? { rank: m.rank } : {}) })))
    }
    expect(ranked).toBeGreaterThan(0)
    // The extras are the Harvest's religion and Hinduism lines.
    let seenExtras = 0
    const extraLine = /^(religious sites of|temples of) |^Hinduism$/
    for (const { e, x } of extras) {
      const lines = (ev.data as { lines: HarvestLine[] }).lines.filter((l) => l.empireId === e.id && extraLine.test(l.what))
      // Holy sites it could score but doesn't are shown at 0; the Harvest writes no line for them.
      expect(x.filter((y) => y.glory || !y.what.startsWith('religious sites')).map((y) => [y.what, y.glory])).toEqual(lines.map((l) => [l.what, l.glory]))
      seenExtras += x.length
    }
    expect(seenExtras).toBeGreaterThan(0)
  })

  it('marks what a wonder added to an empire’s categories', () => {
    let s = scenarioGame('standard', { players: 3, options: { artefactEffects: true } })
    for (let i = 0; i < 40; i++) s = play(s, simplestMove(s, 1), i)
    const g = structuredClone(s)
    const ctx = contextFor(g, null)
    const e = Object.values(ctx.g.empires)[0]
    expect(gloryCategorySources(ctx, e).every((x) => x.length === 0)).toBe(true)
    // Put the Colossus (+1 ships) on one of its areas.
    const area = Object.keys(ctx.g.areas).find((a) => ctx.g.areas[a].heldBy === e.id)!
    ctx.g.areas[area].artefacts.push({ id: 'colossus', empireId: e.id })
    expect(ctx.opts.artefactEffects).toBe(true)
    const cats = gloryCategoriesOf(ctx, e)
    const src = gloryCategorySources(ctx, e)
    expect(src).toHaveLength(cats.length)
    expect(src[cats.findIndex((c) => c.kind === 'ships')]).toEqual(['Colossus of Rhodes'])
  })
})
